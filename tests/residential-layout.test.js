import test from "node:test";
import assert from "node:assert/strict";
import { RADIUS } from "../src/habitat.js";
import { DISTRICT_BOUNDS } from "../src/district-layout.js";
import { CITY_BOUNDS } from "../src/city-layout.js";
import { MIDTOWN_LAYOUT } from "../src/midtown-layout.js";
import {
  RESIDENTIAL_LAYOUTS,
  RESIDENTIAL_NEIGHBOURHOODS,
  RESIDENTIAL_STOPS,
  STADIUM_HOARDING_RECT,
  neighbourhoodAt,
  inNeighbourhoods,
} from "../src/residential-layouts.js";
import {
  collectResidentialObstacles,
  collectStadiumHoardingObstacles,
} from "../src/residential-kit.js";

function rectsOverlap(a, b) {
  return a.sMin < b.sMax && a.sMax > b.sMin && a.yMin < b.yMax && a.yMax > b.yMin;
}
function pointInObstacle(s, y, obs, pad = 0.05) {
  const cs = obs.theta * RADIUS;
  const sMin = cs - obs.width * 0.5 - pad;
  const sMax = cs + obs.width * 0.5 + pad;
  const yMin = obs.y - obs.depth * 0.5 - pad;
  const yMax = obs.y + obs.depth * 0.5 + pad;
  return s >= sMin && s <= sMax && y >= yMin && y <= yMax;
}

function segmentHitsObstacle(ax, ay, bx, by, obs, pad = 0.05) {
  const cs = obs.theta * RADIUS;
  const sMin = cs - obs.width * 0.5 - pad;
  const sMax = cs + obs.width * 0.5 + pad;
  const yMin = obs.y - obs.depth * 0.5 - pad;
  const yMax = obs.y + obs.depth * 0.5 + pad;
  let t0 = 0;
  let t1 = 1;
  const dx = bx - ax;
  const dy = by - ay;
  const checks = [
    [-dx, ax - sMin],
    [dx, sMax - ax],
    [-dy, ay - yMin],
    [dy, yMax - ay],
  ];
  for (const [p, q] of checks) {
    if (Math.abs(p) < 1e-9) {
      if (q < 0) return false;
    } else {
      const r = q / p;
      if (p < 0) {
        if (r > t1) return false;
        if (r > t0) t0 = r;
      } else {
        if (r < t0) return false;
        if (r < t1) t1 = r;
      }
    }
  }
  return t0 <= t1;
}

test("four residential neighbourhoods exported with matching metadata and stops", () => {
  assert.equal(RESIDENTIAL_LAYOUTS.length, 4);
  assert.deepEqual(
    RESIDENTIAL_NEIGHBOURHOODS.map((n) => n.id),
    ["orchard-row", "canal-terraces", "vesper-gardens", "vesper-mews"],
  );
  assert.deepEqual(
    RESIDENTIAL_STOPS.map((s) => s.id),
    ["orchard-row", "canal-terraces", "vesper-gardens", "vesper-mews"],
  );
  for (const layout of RESIDENTIAL_LAYOUTS) {
    const midS = (layout.bounds.minS + layout.bounds.maxS) * 0.5;
    const midY = (layout.bounds.minY + layout.bounds.maxY) * 0.5;
    assert.equal(neighbourhoodAt(midS, midY)?.id, layout.id);
    assert.equal(inNeighbourhoods(midS, midY), true);
  }
});

test("neighbourhood bounds respect all keep-outs", () => {
  const keepOuts = [
    { name: "Line 01 track", sMin: -8, sMax: 8, yMin: -900, yMax: 900 },
    { name: "Gateway pad", sMin: -2, sMax: 8, yMin: -528, yMax: -512 },
    { name: "Emerald Spire", sMin: 8.8, sMax: 48.8, yMin: -305, yMax: -265 },
    {
      name: "Greenway Commons",
      sMin: DISTRICT_BOUNDS.minS,
      sMax: DISTRICT_BOUNDS.maxS,
      yMin: DISTRICT_BOUNDS.minY,
      yMax: DISTRICT_BOUNDS.maxY,
    },
    {
      name: "Midtown",
      sMin: MIDTOWN_LAYOUT.bounds.sMin,
      sMax: MIDTOWN_LAYOUT.bounds.sMax,
      yMin: MIDTOWN_LAYOUT.bounds.yMin,
      yMax: MIDTOWN_LAYOUT.bounds.yMax,
    },
    {
      name: "Meridian",
      sMin: CITY_BOUNDS.minS,
      sMax: CITY_BOUNDS.maxS,
      yMin: CITY_BOUNDS.minY,
      yMax: CITY_BOUNDS.maxY,
    },
    { name: "Stadium site", ...STADIUM_HOARDING_RECT },
  ];

  for (const layout of RESIDENTIAL_LAYOUTS) {
    const rect = {
      sMin: layout.bounds.minS,
      sMax: layout.bounds.maxS,
      yMin: layout.bounds.minY,
      yMax: layout.bounds.maxY,
    };
    assert.ok(rect.yMin >= -580, `${layout.id} intrudes into Aurora Fields`);
    assert.ok(rect.yMax <= 840, `${layout.id} exceeds y <= 840`);
    for (const ko of keepOuts) {
      assert.equal(
        rectsOverlap(rect, ko),
        false,
        `${layout.id} overlaps keep-out ${ko.name}`,
      );
    }
  }
});

test("doors sit on building frontage and no ridge is longer than 12 m along s", () => {
  for (const layout of RESIDENTIAL_LAYOUTS) {
    for (const bld of layout.buildings) {
      assert.ok(bld.id.startsWith(`${layout.id}:`), `building id not prefixed: ${bld.id}`);
      const r = bld.tiers[0].rect;
      const d = bld.door;
      if (d.side === "east") {
        assert.ok(Math.abs(d.s - r.sMax) < 1e-6 && d.y >= r.yMin && d.y <= r.yMax);
      } else if (d.side === "west") {
        assert.ok(Math.abs(d.s - r.sMin) < 1e-6 && d.y >= r.yMin && d.y <= r.yMax);
      } else if (d.side === "north") {
        assert.ok(Math.abs(d.y - r.yMax) < 1e-6 && d.s >= r.sMin && d.s <= r.sMax);
      } else if (d.side === "south") {
        assert.ok(Math.abs(d.y - r.yMin) < 1e-6 && d.s >= r.sMin && d.s <= r.sMax);
      } else {
        assert.fail(`Invalid door side ${d.side}`);
      }

      if (bld.roof.kind !== "flat" && bld.roof.ridgeAxis === "s") {
        const spanS = r.sMax - r.sMin;
        assert.ok(
          spanS <= 12,
          `${bld.id} has ridge along s of ${spanS}m (> 12m)`,
        );
      }
    }
  }
});

test("all boundary gate openings are >= 2 m", () => {
  for (const layout of RESIDENTIAL_LAYOUTS) {
    for (const bound of layout.boundaries) {
      for (const gate of bound.gates) {
        assert.ok(gate.width >= 2.0, `${layout.id} gate width ${gate.width} < 2m`);
      }
    }
  }
});

test("walk graph is connected, district-prefixed, and clear of obstacles with player and crowd width", () => {
  const PLAYER_HALF_W = 0.3; // 0.6 m player width
  const CROWD_HALF_W = 0.35; // 0.7 m crowd door/gate width
  for (const layout of RESIDENTIAL_LAYOUTS) {
    const obstacles = collectResidentialObstacles(layout);
    const groundObstacles = obstacles.filter((obs) => (obs.base ?? 0) < 2.0);
    const nodeById = new Map(layout.walkNodes.map((n) => [n.id, n]));
    assert.ok(layout.walkNodes.length >= 10, `${layout.id} too few walkNodes`);

    // Check prefix & obstacle clearance for nodes
    for (const n of layout.walkNodes) {
      assert.ok(n.id.startsWith(`${layout.id}:`), `node id not prefixed: ${n.id}`);
      for (const obs of groundObstacles) {
        assert.equal(
          pointInObstacle(n.s, n.y, obs, CROWD_HALF_W),
          false,
          `${n.id} (${n.s},${n.y}) violates clearance against obstacle at (${(obs.theta * RADIUS).toFixed(1)},${obs.y.toFixed(1)})`,
        );
      }
    }

    // Build adjacency and check edge obstacle clearance for player-width (0.6m) and crowd-width (0.7m)
    const adj = new Map(layout.walkNodes.map((n) => [n.id, []]));
    for (const [a, b] of layout.walkEdges) {
      const na = nodeById.get(a);
      const nb = nodeById.get(b);
      assert.ok(na && nb, `${layout.id} edge references missing node: ${a} -> ${b}`);
      adj.get(a).push(b);
      adj.get(b).push(a);
      for (const obs of groundObstacles) {
        assert.equal(
          segmentHitsObstacle(na.s, na.y, nb.s, nb.y, obs, PLAYER_HALF_W),
          false,
          `${layout.id} edge ${a} -> ${b} violates 0.6m player clearance against obstacle at (${(obs.theta * RADIUS).toFixed(1)},${obs.y.toFixed(1)})`,
        );
        assert.equal(
          segmentHitsObstacle(na.s, na.y, nb.s, nb.y, obs, CROWD_HALF_W),
          false,
          `${layout.id} edge ${a} -> ${b} violates 0.7m crowd clearance against obstacle at (${(obs.theta * RADIUS).toFixed(1)},${obs.y.toFixed(1)})`,
        );
      }
    }
    // BFS connectivity
    const visited = new Set([layout.walkNodes[0].id]);
    const queue = [layout.walkNodes[0].id];
    while (queue.length > 0) {
      const cur = queue.shift();
      for (const nxt of adj.get(cur)) {
        if (!visited.has(nxt)) {
          visited.add(nxt);
          queue.push(nxt);
        }
      }
    }
    assert.equal(
      visited.size,
      layout.walkNodes.length,
      `${layout.id} walk graph not connected (${visited.size}/${layout.walkNodes.length})`,
    );
  }
});

test("stadium hoarding emits 4 perimeter obstacles", () => {
  const obs = collectStadiumHoardingObstacles();
  assert.equal(obs.length, 4);
});

test("cottage porch and gable roof collider tops match rendered heights within 0.15 m", () => {
  const orchard = RESIDENTIAL_LAYOUTS.find((l) => l.id === "orchard-row");
  assert.ok(orchard);
  const obstacles = collectResidentialObstacles(orchard);

  function maxColliderTopAt(s, y) {
    let top = 0;
    for (const obs of obstacles) {
      if (pointInObstacle(s, y, obs, 0)) {
        const obsTop = (obs.base ?? 0) + obs.height;
        if (obsTop > top) top = obsTop;
      }
    }
    return top;
  }

  // 1. Cottage porch: overhead roof at base 2.48, height 0.24 (rendered top = 2.72 m)
  const cottage = orchard.buildings.find((b) => b.style === "cottage");
  assert.ok(cottage, "expected a cottage in orchard-row");
  const cr = cottage.tiers[0].rect;
  const porchCenterS = cottage.door.side === "west" ? cr.sMin - 0.95 : cr.sMax + 0.95;
  const porchCenterY = (cr.yMin + cr.yMax) * 0.5;
  const porchRoofObs = obstacles.find(
    (obs) =>
      pointInObstacle(porchCenterS, porchCenterY, obs, 0) &&
      (obs.base ?? 0) >= 2.4 &&
      (obs.base ?? 0) <= 2.55,
  );
  assert.ok(porchRoofObs, "cottage porch should emit an overhead roof collider at base ~2.48m");
  const porchTop = (porchRoofObs.base ?? 0) + porchRoofObs.height;
  assert.ok(
    Math.abs(porchTop - 2.72) <= 0.15,
    `cottage porch collider top ${porchTop} differs from rendered 2.72 by > 0.15m`,
  );

  // 2. Gable roof: sample across slope from eave to ridge
  const gable = orchard.buildings.find((b) => b.style === "cottage" && b.roof?.kind === "gable" && b.roof.pitchHeight > 0);
  assert.ok(gable, "expected a gable-roofed building in orchard-row");
  const gr = gable.tiers[gable.tiers.length - 1].rect;
  const baseH = gable.tiers[gable.tiers.length - 1].base + gable.tiers[gable.tiers.length - 1].height;
  const pitchH = gable.roof.pitchHeight;
  const ov = 0.38;
  const sMid = (gr.sMin + gr.sMax) * 0.5;
  const yMid = (gr.yMin + gr.yMax) * 0.5;

  for (let i = 0; i <= 10; i++) {
    const u = i / 10; // 0 = ridge, 1 = eave
    const sampleS =
      gable.roof.ridgeAxis === "y" ? sMid + u * (gr.sMax + ov - sMid - 0.02) : sMid;
    const sampleY =
      gable.roof.ridgeAxis === "s" ? yMid + u * (gr.yMax + ov - yMid - 0.02) : yMid;
    const renderedH = baseH + pitchH * (1 - u);
    const colTop = maxColliderTopAt(sampleS, sampleY);
    assert.ok(
      Math.abs(colTop - renderedH) <= 0.15,
      `gable slope u=${u.toFixed(1)}: collider top ${colTop.toFixed(3)} vs rendered ${renderedH.toFixed(3)} (> 0.15m)`,
    );
  }
});
