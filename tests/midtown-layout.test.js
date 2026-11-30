import test from "node:test";
import assert from "node:assert/strict";
import {
  MIDTOWN_LAYOUT,
  MIDTOWN_BOUNDS,
  MIDTOWN_RESERVATIONS,
  MIDTOWN_STOPS,
  BUILDING_STYLES,
  inMidtown,
} from "../src/midtown-layout.js";
import {
  TRAM_GANTRY_YS,
  TRAM_GANTRY_ARC,
  TRAM_GANTRY_COLUMN_SIZE,
} from "../src/tram-layout.js";
import * as THREE from "three";
import {
  buildCityBlocks,
  collectCityBlockObstacles,
  collectKerbSegments,
} from "../src/city-block-kit.js";
import { RADIUS } from "../src/habitat.js";

function rectIntersects(a, b, margin = 0) {
  return (
    a.sMin < b.sMax + margin &&
    a.sMax > b.sMin - margin &&
    a.yMin < b.yMax + margin &&
    a.yMax > b.yMin - margin
  );
}

function pointOnRectPerimeter(pt, r, eps = 1e-6) {
  const onLeft = Math.abs(pt.s - r.sMin) <= eps && pt.y >= r.yMin - eps && pt.y <= r.yMax + eps;
  const onRight = Math.abs(pt.s - r.sMax) <= eps && pt.y >= r.yMin - eps && pt.y <= r.yMax + eps;
  const onBottom = Math.abs(pt.y - r.yMin) <= eps && pt.s >= r.sMin - eps && pt.s <= r.sMax + eps;
  const onTop = Math.abs(pt.y - r.yMax) <= eps && pt.s >= r.sMin - eps && pt.s <= r.sMax + eps;
  return onLeft || onRight || onBottom || onTop;
}

function segmentDistanceToPoint(ax, ay, bx, by, px, py) {
  const vx = bx - ax;
  const vy = by - ay;
  const lenSq = vx * vx + vy * vy;
  if (lenSq === 0) return Math.hypot(px - ax, py - ay);
  const t = Math.max(0, Math.min(1, ((px - ax) * vx + (py - ay) * vy) / lenSq));
  return Math.hypot(px - (ax + vx * t), py - (ay + vy * t));
}

test("MIDTOWN_LAYOUT exposes the frozen data contract and inMidtown inclusive bounds", () => {
  assert.equal(Object.isFrozen(MIDTOWN_LAYOUT), true);
  assert.deepEqual(MIDTOWN_LAYOUT.bounds, {
    sMin: -120,
    sMax: 120,
    yMin: -240,
    yMax: 240,
  });
  assert.deepEqual(MIDTOWN_BOUNDS, {
    minS: -120,
    maxS: 120,
    minY: -240,
    maxY: 240,
  });
  assert.deepEqual(MIDTOWN_LAYOUT.stationPad, { s: 2.7, y: 0 });

  assert.equal(MIDTOWN_LAYOUT.blocks.length, 32);
  assert.equal(MIDTOWN_LAYOUT.streets.length, 5 + 9);
  assert.ok(MIDTOWN_LAYOUT.lots.length >= 80);
  assert.equal(MIDTOWN_LAYOUT.buildings.length, MIDTOWN_LAYOUT.lots.length);
  assert.ok(MIDTOWN_LAYOUT.props.length >= 60);
  assert.ok(MIDTOWN_LAYOUT.crossings.length >= 80);

  // Inclusive boundary checks and margins
  assert.equal(inMidtown(-120, -240), true);
  assert.equal(inMidtown(120, 240), true);
  assert.equal(inMidtown(0, 0), true);
  assert.equal(inMidtown(120.01, 0), false);
  assert.equal(inMidtown(0, -240.01), false);
  assert.equal(inMidtown(125, 0, 5), true);
  assert.equal(inMidtown(125.01, 0, 5), false);
  assert.equal(inMidtown(0, -250, 10), true);
  assert.equal(inMidtown(0, -250.01, 10), false);

  // Foundry Square landmark entry
  const foundryStop = MIDTOWN_STOPS.find((s) => s.id === "midtown-foundry");
  assert.ok(foundryStop, "midtown-foundry stop must exist");
  assert.ok(Math.abs(foundryStop.theta * RADIUS - 90) < 1e-6);
  assert.equal(foundryStop.y, 90);
  assert.equal(foundryStop.height, 0);
});

test("Midtown reservations: nothing vertical in |s| < 12, Central Station plaza and Foundry Square free of buildings", () => {
  const stationPlaza = MIDTOWN_RESERVATIONS.stationPlaza;
  const foundrySquare = MIDTOWN_RESERVATIONS.foundrySquare;

  const squareBlocks = MIDTOWN_LAYOUT.blocks.filter((b) => b.use === "square");
  assert.equal(squareBlocks.length, 1);
  const foundryBlock = squareBlocks[0];
  assert.deepEqual(foundryBlock.rect, { sMin: 67, sMax: 113, yMin: 67, yMax: 113 });
  assert.deepEqual(foundryBlock.walkRect, { sMin: 65.5, sMax: 114.5, yMin: 65.5, yMax: 114.5 });

  for (const lot of MIDTOWN_LAYOUT.lots) {
    assert.notEqual(lot.blockId, foundryBlock.id, "Foundry Square must have no lots");
    assert.equal(
      rectIntersects(lot.rect, stationPlaza),
      false,
      `lot ${lot.id} intersects Central Station plaza`,
    );
    assert.equal(
      rectIntersects(lot.rect, foundrySquare),
      false,
      `lot ${lot.id} intersects Foundry Square`,
    );
    assert.ok(
      lot.rect.sMax <= -12 || lot.rect.sMin >= 12,
      `lot ${lot.id} intrudes into |s| < 12 corridor`,
    );
  }

  for (const b of MIDTOWN_LAYOUT.buildings) {
    for (let i = 0; i < b.tiers.length; i++) {
      const r = b.tiers[i].rect;
      assert.ok(
        r.sMax <= -12 || r.sMin >= 12,
        `building ${b.id} tier ${i} intrudes into |s| < 12 corridor`,
      );
      assert.equal(
        rectIntersects(r, stationPlaza),
        false,
        `building ${b.id} tier ${i} intersects Central Station plaza`,
      );
      assert.equal(
        rectIntersects(r, foundrySquare),
        false,
        `building ${b.id} tier ${i} intersects Foundry Square`,
      );
      assert.ok(
        r.sMin >= MIDTOWN_LAYOUT.bounds.sMin &&
          r.sMax <= MIDTOWN_LAYOUT.bounds.sMax &&
          r.yMin >= MIDTOWN_LAYOUT.bounds.yMin &&
          r.yMax <= MIDTOWN_LAYOUT.bounds.yMax,
        `building ${b.id} tier ${i} exits Midtown bounds`,
      );
    }
  }

  for (const p of MIDTOWN_LAYOUT.props) {
    assert.ok(
      Math.abs(p.s) >= 12,
      `prop ${p.kind} at (${p.s}, ${p.y}) intrudes into |s| < 12 corridor`,
    );
    assert.equal(
      p.s > stationPlaza.sMin &&
        p.s < stationPlaza.sMax &&
        p.y > stationPlaza.yMin &&
        p.y < stationPlaza.yMax,
      false,
      `prop ${p.kind} at (${p.s}, ${p.y}) intrudes into Central Station plaza`,
    );
    assert.equal(
      inMidtown(p.s, p.y),
      true,
      `prop ${p.kind} at (${p.s}, ${p.y}) outside Midtown bounds`,
    );
  }
});

test("buildings cover all six styles, respect setbacks, 4-6 m podiums, recessed upper tiers, <= 40 m height, and exposed doors", () => {
  const lotById = new Map(MIDTOWN_LAYOUT.lots.map((l) => [l.id, l]));
  const blockById = new Map(MIDTOWN_LAYOUT.blocks.map((b) => [b.id, b]));
  const styleCounts = new Map(BUILDING_STYLES.map((s) => [s, 0]));

  for (const b of MIDTOWN_LAYOUT.buildings) {
    assert.ok(styleCounts.has(b.style), `unknown style ${b.style}`);
    styleCounts.set(b.style, styleCounts.get(b.style) + 1);

    const lot = lotById.get(b.lotId);
    assert.ok(lot, `missing lot ${b.lotId}`);
    const block = blockById.get(lot.blockId);
    assert.ok(block, `missing block ${lot.blockId}`);

    assert.ok(b.tiers.length >= 2, `building ${b.id} needs podium + upper body`);
    const podium = b.tiers[0];
    assert.equal(podium.base, 0, `building ${b.id} podium base must be 0`);
    assert.ok(
      podium.height >= 4 && podium.height <= 6,
      `building ${b.id} podium height ${podium.height} must be within 4..6 m`,
    );

    // Podium setback strictly inside lot
    assert.ok(
      podium.rect.sMin > lot.rect.sMin &&
        podium.rect.sMax < lot.rect.sMax &&
        podium.rect.yMin > lot.rect.yMin &&
        podium.rect.yMax < lot.rect.yMax,
      `building ${b.id} podium must have positive setback inside lot ${lot.id}`,
    );

    // Upper tiers stacked contiguously, recessed, and capped at 40 m
    for (let i = 1; i < b.tiers.length; i++) {
      const prev = b.tiers[i - 1];
      const cur = b.tiers[i];
      assert.ok(
        Math.abs(cur.base - (prev.base + prev.height)) < 1e-3,
        `building ${b.id} tier ${i} base must sit atop previous tier`,
      );
      assert.ok(
        cur.rect.sMin >= prev.rect.sMin &&
          cur.rect.sMax <= prev.rect.sMax &&
          cur.rect.yMin >= prev.rect.yMin &&
          cur.rect.yMax <= prev.rect.yMax,
        `building ${b.id} tier ${i} must not overhang previous tier`,
      );
      assert.ok(
        cur.rect.sMin > prev.rect.sMin ||
          cur.rect.sMax < prev.rect.sMax ||
          cur.rect.yMin > prev.rect.yMin ||
          cur.rect.yMax < prev.rect.yMax,
        `building ${b.id} tier ${i} must be recessed from previous tier`,
      );
    }

    const topTier = b.tiers[b.tiers.length - 1];
    assert.ok(
      topTier.base + topTier.height <= 40,
      `building ${b.id} total height ${topTier.base + topTier.height} exceeds 40 m`,
    );

    // Door lies on exposed podium frontage within the lot edge
    const { s, y, side } = b.door;
    assert.ok(
      s >= lot.rect.sMin && s <= lot.rect.sMax && y >= lot.rect.yMin && y <= lot.rect.yMax,
      `building ${b.id} door (${s}, ${y}) must lie within lot edge`,
    );
    const eps = 0.05;
    if (side === "west") {
      assert.equal(s, podium.rect.sMin);
      assert.ok(y > podium.rect.yMin && y < podium.rect.yMax);
      assert.ok(Math.abs(lot.rect.sMin - block.rect.sMin) < eps, `${b.id} west door must be exposed`);
    } else if (side === "east") {
      assert.equal(s, podium.rect.sMax);
      assert.ok(y > podium.rect.yMin && y < podium.rect.yMax);
      assert.ok(Math.abs(lot.rect.sMax - block.rect.sMax) < eps, `${b.id} east door must be exposed`);
    } else if (side === "south") {
      assert.equal(y, podium.rect.yMin);
      assert.ok(s > podium.rect.sMin && s < podium.rect.sMax);
      assert.ok(Math.abs(lot.rect.yMin - block.rect.yMin) < eps, `${b.id} south door must be exposed`);
    } else if (side === "north") {
      assert.equal(y, podium.rect.yMax);
      assert.ok(s > podium.rect.sMin && s < podium.rect.sMax);
      assert.ok(Math.abs(lot.rect.yMax - block.rect.yMax) < eps, `${b.id} north door must be exposed`);
    } else {
      assert.fail(`invalid door side ${side}`);
    }
  }

  for (const style of BUILDING_STYLES) {
    assert.ok(
      styleCounts.get(style) >= 2,
      `expected at least 2 buildings of style "${style}", got ${styleCounts.get(style)}`,
    );
  }

  // No two building podiums overlap
  for (let i = 0; i < MIDTOWN_LAYOUT.buildings.length; i++) {
    const a = MIDTOWN_LAYOUT.buildings[i];
    for (let j = i + 1; j < MIDTOWN_LAYOUT.buildings.length; j++) {
      const b = MIDTOWN_LAYOUT.buildings[j];
      assert.equal(
        rectIntersects(a.tiers[0].rect, b.tiers[0].rect, 0.5),
        false,
        `buildings ${a.id} and ${b.id} overlap or sit closer than 0.5 m`,
      );
    }
  }
});

test("walkRects are connected via crossings, crossings terminate on walkRects, and nothing intrudes within 1 m of Line 01 gantries", () => {
  const blockById = new Map(MIDTOWN_LAYOUT.blocks.map((b) => [b.id, b]));
  const adj = new Map(MIDTOWN_LAYOUT.blocks.map((b) => [b.id, new Set()]));

  const gantryColumns = [];
  for (const gy of TRAM_GANTRY_YS) {
    if (gy < MIDTOWN_LAYOUT.bounds.yMin - 20 || gy > MIDTOWN_LAYOUT.bounds.yMax + 20) continue;
    gantryColumns.push({ s: -TRAM_GANTRY_ARC, y: gy });
    gantryColumns.push({ s: TRAM_GANTRY_ARC, y: gy });
  }
  const halfCol = TRAM_GANTRY_COLUMN_SIZE * 0.5;

  for (const c of MIDTOWN_LAYOUT.crossings) {
    const fromB = blockById.get(c.fromBlock);
    const toB = blockById.get(c.toBlock);
    assert.ok(fromB, `missing fromBlock ${c.fromBlock}`);
    assert.ok(toB, `missing toBlock ${c.toBlock}`);
    assert.equal(
      pointOnRectPerimeter(c.from, fromB.walkRect, 1e-4),
      true,
      `crossing from (${c.from.s}, ${c.from.y}) must lie on ${fromB.id} walkRect`,
    );
    assert.equal(
      pointOnRectPerimeter(c.to, toB.walkRect, 1e-4),
      true,
      `crossing to (${c.to.s}, ${c.to.y}) must lie on ${toB.id} walkRect`,
    );
    adj.get(c.fromBlock).add(c.toBlock);
    adj.get(c.toBlock).add(c.fromBlock);

    // Every crossing segment clears every Line 01 gantry column by > 1 m + pedestrian clearance
    for (const col of gantryColumns) {
      const dist = segmentDistanceToPoint(c.from.s, c.from.y, c.to.s, c.to.y, col.s, col.y);
      assert.ok(
        dist > halfCol + 1.5,
        `crossing ${c.fromBlock}->${c.toBlock} at (${c.from.s},${c.from.y})->(${c.to.s},${c.to.y}) passes too close (${dist.toFixed(2)} m) to gantry (${col.s}, ${col.y})`,
      );
    }

    // Crossings also clear Central Station mast (4.4, 0) and boarding pad (2.7, 0)
    const mastDist = segmentDistanceToPoint(c.from.s, c.from.y, c.to.s, c.to.y, 4.4, 0);
    assert.ok(mastDist > 2.0, `crossing passes too close (${mastDist.toFixed(2)} m) to Central Station mast`);
  }

  // BFS connectivity across all 32 blocks (including Foundry Square)
  const startId = MIDTOWN_LAYOUT.blocks[0].id;
  const visited = new Set([startId]);
  const queue = [startId];
  while (queue.length > 0) {
    const cur = queue.shift();
    for (const nxt of adj.get(cur)) {
      if (!visited.has(nxt)) {
        visited.add(nxt);
        queue.push(nxt);
      }
    }
  }
  assert.equal(visited.size, MIDTOWN_LAYOUT.blocks.length, "all 32 block walkRects must be connected");

  // No building tier or prop within 1 m of any Line 01 gantry column
  for (const col of gantryColumns) {
    const colRect = {
      sMin: col.s - halfCol,
      sMax: col.s + halfCol,
      yMin: col.y - halfCol,
      yMax: col.y + halfCol,
    };
    for (const b of MIDTOWN_LAYOUT.buildings) {
      for (const t of b.tiers) {
        assert.equal(
          rectIntersects(t.rect, colRect, 1.0),
          false,
          `building ${b.id} within 1 m of Line 01 gantry (${col.s}, ${col.y})`,
        );
      }
    }
    for (const p of MIDTOWN_LAYOUT.props) {
      const dist = Math.hypot(p.s - col.s, p.y - col.y);
      assert.ok(
        dist > halfCol + 1.0,
        `prop ${p.kind} at (${p.s}, ${p.y}) within 1 m of Line 01 gantry (${col.s}, ${col.y})`,
      );
    }
  }
});

test("MIDTOWN_LAYOUT is deterministic across fresh module reloads", async () => {
  const fresh = await import(`../src/midtown-layout.js?reload=${Date.now()}`);
  assert.deepEqual(fresh.MIDTOWN_LAYOUT, MIDTOWN_LAYOUT);
});

test("Foundry Square benches face inward and props maintain separation from each other and central monument", () => {
  const { props } = MIDTOWN_LAYOUT;
  for (let i = 0; i < props.length; i++) {
    const a = props[i];
    if (a.kind === "bench" && a.s >= 70 && a.s <= 110 && a.y >= 70 && a.y <= 110) {
      // Local forward is (+sin(-heading)? Wait: rotationZ(heading) maps local +Y (0,1,0) -> (-sin(h), cos(h), 0))
      const fx = -Math.sin(a.heading);
      const fy = Math.cos(a.heading);
      const toCenterS = 90 - a.s;
      const toCenterY = 90 - a.y;
      assert.ok(
        fx * toCenterS + fy * toCenterY > 0,
        `Foundry bench at (${a.s}, ${a.y}) heading=${a.heading} should face (90, 90)`,
      );
    }
    if (Math.hypot(a.s - 90, a.y - 90) < 50) {
      assert.ok(
        Math.hypot(a.s - 90, a.y - 90) > 6.5,
        `prop ${a.kind} at (${a.s}, ${a.y}) too close to Foundry Square fountain`,
      );
    }
    for (let j = i + 1; j < props.length; j++) {
      const b = props[j];
      assert.ok(
        Math.hypot(a.s - b.s, a.y - b.y) >= 1.2,
        `props ${a.kind}(${a.s},${a.y}) and ${b.kind}(${b.s},${b.y}) overlap`,
      );
    }
  }
});

test("buildCityBlocks meets <= 32 draw-call budget, shadow exclusions, nightGlow tags, and obstacle parity", () => {
  const prevDocument = globalThis.document;
  const noopCtx = {
    fillStyle: "",
    strokeStyle: "",
    lineWidth: 0,
    globalAlpha: 1,
    fillRect() {},
    strokeRect() {},
    beginPath() {},
    moveTo() {},
    lineTo() {},
    closePath() {},
    fill() {},
    save() {},
    restore() {},
    createLinearGradient: () => ({ addColorStop() {} }),
  };
  globalThis.document = {
    createElement(tag) {
      if (tag === "canvas") {
        return { width: 0, height: 0, getContext: () => noopCtx };
      }
      return {};
    },
  };
  try {
    const parent = new THREE.Group();
    const { group, obstacles } = buildCityBlocks(parent, MIDTOWN_LAYOUT);
    let drawCalls = 0;
    const shadowCasters = [];
    const nonCasters = [];
    const nightGlowNames = new Set();

    group.traverse((node) => {
      if (!node.isMesh) return;
      drawCalls++;
      let isDynamic = Boolean(node.userData?.atmosphereDynamic);
      let curr = node.parent;
      while (curr && curr !== group) {
        if (curr.userData?.atmosphereDynamic) isDynamic = true;
        curr = curr.parent;
      }
      if (isDynamic) nonCasters.push(node.name);
      else shadowCasters.push(node.name);
      if (node.material?.userData?.nightGlow) nightGlowNames.add(node.name);
    });

    assert.ok(drawCalls <= 32, `expected <= 32 Midtown draw calls, got ${drawCalls}`);
    assert.ok(drawCalls >= 15, `expected batched meshes + instanced props, got ${drawCalls}`);
    assert.ok(shadowCasters.some((n) => n.includes("podium_west")));
    assert.ok(shadowCasters.some((n) => n.includes("podium_east")));
    assert.ok(nonCasters.includes("midtown_roads"));
    assert.ok(nonCasters.includes("midtown_shop_glazing_west"));
    assert.ok(nonCasters.includes("midtown_shop_glazing_east"));
    assert.ok(nonCasters.includes("midtown_lamp_heads"));
    assert.ok(nightGlowNames.has("midtown_shop_glazing_west"));
    assert.ok(nightGlowNames.has("midtown_facade_residential_west"));
    assert.ok(nightGlowNames.has("midtown_facade_office_east"));
    assert.ok(nightGlowNames.has("midtown_lamp_heads"));
    assert.ok(nightGlowNames.has("midtown_foundry_accent"));

    const expectedTierObs = MIDTOWN_LAYOUT.buildings.reduce((acc, b) => {
      let count = 0;
      for (let ti = 0; ti < b.tiers.length; ti++) {
        const isCrown = ti === b.tiers.length - 1 && b.tiers.length >= 3;
        count += isCrown && b.style !== "workshop" ? 2 : 1;
      }
      return acc + count;
    }, 0);
    assert.equal(
      obstacles.length,
      expectedTierObs + 8 + MIDTOWN_LAYOUT.props.length,
      "obstacles must match building solid sub-tiers + 8 Foundry monument sub-pieces + solid props",
    );
    assert.deepEqual(
      obstacles,
      collectCityBlockObstacles(MIDTOWN_LAYOUT),
      "buildCityBlocks and pure collectCityBlockObstacles must emit identical colliders",
    );
  } finally {
    globalThis.document = prevDocument;
  }
});

function pointInObstacle(obs, s, y, h) {
  const obsS = obs.theta * RADIUS;
  return (
    s > obsS - obs.width * 0.5 + 1e-6 &&
    s < obsS + obs.width * 0.5 - 1e-6 &&
    y > obs.y - obs.depth * 0.5 + 1e-6 &&
    y < obs.y + obs.depth * 0.5 - 1e-6 &&
    h > obs.base + 1e-6 &&
    h < obs.base + obs.height - 1e-6
  );
}

test("collectCityBlockObstacles emits true sub-piece dimensions for Foundry Square monument and stepped building crowns without DOM", () => {
  const obstacles = collectCityBlockObstacles(MIDTOWN_LAYOUT);
  const approx = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

  // 1. Foundry Square monument sub-pieces centered around (90, 90)
  const foundryObs = obstacles.filter((o) => {
    const s = o.theta * RADIUS;
    return Math.abs(s - 90) < 4 && Math.abs(o.y - 90) < 4;
  });
  assert.equal(foundryObs.length, 8, "Foundry Square monument should emit 8 solid sub-piece colliders");

  const hasBox = (list, exp) =>
    list.some(
      (o) =>
        approx(o.theta * RADIUS, exp.s) &&
        approx(o.y, exp.y) &&
        approx(o.width, exp.width) &&
        approx(o.depth, exp.depth) &&
        approx(o.base, exp.base) &&
        approx(o.height, exp.height),
    );

  assert.ok(hasBox(foundryObs, { s: 90, y: 90, width: 6.8, depth: 6.8, base: 0, height: 0.55 }), "lower plinth ledge");
  assert.ok(hasBox(foundryObs, { s: 90, y: 90, width: 5.8, depth: 5.8, base: 0.55, height: 0.35 }), "upper plinth step");
  assert.ok(hasBox(foundryObs, { s: 90, y: 90, width: 2.3, depth: 2.3, base: 0.9, height: 2.3 }), "pedestal");
  assert.ok(hasBox(foundryObs, { s: 90 - 0.585, y: 90, width: 0.53, depth: 0.7, base: 3.2, height: 5.4 }), "west pylon");
  assert.ok(hasBox(foundryObs, { s: 90 + 0.585, y: 90, width: 0.53, depth: 0.7, base: 3.2, height: 5.4 }), "east pylon");
  assert.ok(hasBox(foundryObs, { s: 90, y: 90, width: 2.5, depth: 1.1, base: 8.1, height: 0.65 }), "cross-collar");
  assert.ok(hasBox(foundryObs, { s: 90, y: 90, width: 0.9, depth: 0.9, base: 8.75, height: 0.95 }), "finial");
  assert.ok(hasBox(foundryObs, { s: 90, y: 90, width: 0.48, depth: 0.48, base: 4.4, height: 3.2 }), "core beacon");

  // Outer ledge top is 0.55 m (must not block at 0.7 m), and space between pylons is open below/around beacon
  assert.equal(foundryObs.some((o) => pointInObstacle(o, 90 - 3.15, 90, 0.7)), false, "outer plinth ledge ends at 0.55 m");
  assert.equal(foundryObs.some((o) => pointInObstacle(o, 90, 90, 3.8)), false, "open gap between pylons below beacon");
  assert.equal(foundryObs.some((o) => pointInObstacle(o, 90, 90 + 0.3, 5.5)), false, "open gap beside core beacon");

  // 2. Stepped-tower crown emits two stepped colliders matching crown body and inset spire
  const steppedTower = MIDTOWN_LAYOUT.buildings.find((b) => b.style === "stepped-tower" && b.tiers.length >= 3);
  assert.ok(steppedTower, "expected a stepped-tower building");
  const crown = steppedTower.tiers[steppedTower.tiers.length - 1];
  const cr = crown.rect;
  const cw = cr.sMax - cr.sMin;
  const cd = cr.yMax - cr.yMin;
  const ccs = (cr.sMin + cr.sMax) * 0.5;
  const ccy = (cr.yMin + cr.yMax) * 0.5;
  const crownBodyH = crown.height * 0.68;
  const spireH = crown.height - crownBodyH;
  const spireInsetS = Math.min(2.2, cw * 0.28);
  const spireInsetY = Math.min(2.2, cd * 0.28);

  const towerObs = obstacles.filter((o) => Math.abs(o.theta * RADIUS - ccs) < 0.01 && Math.abs(o.y - ccy) < 0.01);
  assert.ok(
    hasBox(towerObs, { s: ccs, y: ccy, width: cw, depth: cd, base: crown.base, height: crownBodyH }),
    "stepped-tower crown body collider",
  );
  assert.ok(
    hasBox(towerObs, {
      s: ccs,
      y: ccy,
      width: cw - 2 * spireInsetS,
      depth: cd - 2 * spireInsetY,
      base: crown.base + crownBodyH,
      height: spireH,
    }),
    "stepped-tower inset spire collider",
  );
  assert.equal(
    towerObs.some((o) => pointInObstacle(o, cr.sMin + 0.2, ccy, crown.base + crownBodyH + spireH * 0.5)),
    false,
    "airspace outside inset spire must remain open",
  );

  // 3. Offices & row-shops stepped crowns also emit sub-piece colliders matching rendered geometry
  const officeBldg = MIDTOWN_LAYOUT.buildings.find((b) => b.style === "offices" && b.tiers.length >= 3);
  assert.ok(officeBldg);
  const offCrown = officeBldg.tiers[officeBldg.tiers.length - 1];
  const or = offCrown.rect;
  const ow = or.sMax - or.sMin;
  const od = or.yMax - or.yMin;
  const ocs = (or.sMin + or.sMax) * 0.5;
  const ocy = (or.yMin + or.yMax) * 0.5;
  const skirtH = offCrown.height * 0.56;
  const insetS = Math.min(1.8, ow * 0.2);
  const insetY = Math.min(1.8, od * 0.2);
  assert.ok(
    hasBox(obstacles, {
      s: ocs,
      y: ocy,
      width: ow - 2 * insetS,
      depth: od - 2 * insetY,
      base: offCrown.base + skirtH,
      height: offCrown.height - skirtH,
    }),
    "offices inset penthouse core collider",
  );
});

test("collectKerbSegments trims corners so no kerb segments overlap", () => {
  const kerbs = collectKerbSegments(MIDTOWN_LAYOUT);
  assert.ok(kerbs.length > 0);
  for (let i = 0; i < kerbs.length; i++) {
    for (let j = i + 1; j < kerbs.length; j++) {
      assert.equal(
        rectIntersects(kerbs[i], kerbs[j], -1e-6),
        false,
        `kerb ${i} (${kerbs[i].sMin}..${kerbs[i].sMax}, ${kerbs[i].yMin}..${kerbs[i].yMax}) overlaps kerb ${j}`,
      );
    }
  }
});
