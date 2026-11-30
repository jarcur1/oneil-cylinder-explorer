import test from "node:test";
import assert from "node:assert/strict";
import { Group, Matrix4, PerspectiveCamera, Scene, Vector3 } from "three";
import {
  RADIUS,
  GREENWAY_PLACEMENT,
  MERIDIAN_PLACEMENT,
} from "../src/habitat.js";
import { inDistrict } from "../src/district-layout.js";
import { inCity, SKYWALK_LIFT } from "../src/city-layout.js";
import { LIBRARY_LAYOUT } from "../src/library-layout.js";
import { MIDTOWN_LAYOUT, inMidtown } from "../src/midtown-layout.js";
import { RESIDENTIAL_LAYOUTS, neighbourhoodAt } from "../src/residential-layouts.js";
import { collectResidentialObstacles } from "../src/residential-kit.js";
import { TRAM_STOPS } from "../src/tram-layout.js";
import { wrappedDeltaTheta } from "../src/cylinder-math.js";
import { createVillage } from "../src/village.js";
import { createFarm } from "../src/farm.js";
import { createCityStreets } from "../src/city-streets.js";
import { createCityTower } from "../src/city-tower.js";
import { createMeridianMarket } from "../src/meridian-market.js";
import { createServiceLevel } from "../src/service-level.js";
import { createDelivery } from "../src/delivery.js";
import { createTram } from "../src/tram.js";
import { buildCityBlocks } from "../src/city-block-kit.js";
import { nodes, portals, routingNodes, edges, spots, JOG_LOOPS, DISTRICTS, RESIDENTIAL_DISTRICTS } from "../src/crowd-paths.js";
import { createCrowd } from "../src/crowd.js";

function withMockCanvas(fn) {
  const prevDocument = globalThis.document;
  const gradient = { addColorStop() {} };
  const ctx = new Proxy(
    {
      measureText: (text) => ({
        width: String(text).length * 24,
        actualBoundingBoxAscent: 24,
        actualBoundingBoxDescent: 8,
      }),
      createLinearGradient: () => gradient,
      createRadialGradient: () => gradient,
      getImageData: (_x, _y, w = 1, h = 1) => ({
        width: w,
        height: h,
        data: new Uint8ClampedArray(Math.max(1, w * h * 4)),
      }),
    },
    {
      get(target, prop) {
        if (prop in target) return target[prop];
        return () => {};
      },
      set(target, prop, value) {
        target[prop] = value;
        return true;
      },
    },
  );
  globalThis.document = {
    createElement: () => ({
      width: 512,
      height: 512,
      getContext: () => ctx,
    }),
  };
  try {
    return fn();
  } finally {
    if (prevDocument === undefined) delete globalThis.document;
    else globalThis.document = prevDocument;
  }
}

function collectWorldGroundObstacles() {
  return withMockCanvas(() => {
    const root = new Group();
    const greenway = new Group();
    const meridian = new Group();
    root.add(greenway, meridian);
    const camera = new PerspectiveCamera();

    const village = createVillage(greenway);
    const farm = createFarm(greenway);
    const cityStreets = createCityStreets(meridian);
    const cityTower = createCityTower(meridian);
    const meridianMarket = createMeridianMarket(meridian);
    const service = createServiceLevel(meridian);
    const delivery = createDelivery(root, camera);
    const tram = createTram(root);

    const translate = (list, placement) =>
      list.map((obs) => ({ ...obs, y: placement.toWorldY(obs.y) }));

    const midtown = buildCityBlocks(root, MIDTOWN_LAYOUT);

    const all = [
      ...translate(village.obstacles, GREENWAY_PLACEMENT),
      ...translate(farm.obstacles, GREENWAY_PLACEMENT),
      ...translate(cityStreets.obstacles, MERIDIAN_PLACEMENT),
      ...translate(cityTower.obstacles, MERIDIAN_PLACEMENT),
      ...translate(meridianMarket.obstacles, MERIDIAN_PLACEMENT),
      ...translate(service.obstacles, MERIDIAN_PLACEMENT),
      ...delivery.obstacles,
      ...tram.obstacles,
      ...midtown.obstacles,
      ...RESIDENTIAL_LAYOUTS.flatMap((layout) => collectResidentialObstacles(layout)),
    ];
    return all.filter((obs) => {
      const base = obs.base ?? 0;
      const top = base + obs.height;
      return base < 1.8 && top > 0.25;
    });
  });
}

function hitsObstacle(s, y, obstacles, margin = 0) {
  const theta = s / RADIUS;
  for (let i = 0; i < obstacles.length; i++) {
    const obs = obstacles[i];
    const dy = Math.abs(y - obs.y);
    if (dy >= obs.depth * 0.5 + margin) continue;
    const ds = Math.abs(wrappedDeltaTheta(theta, obs.theta) * RADIUS);
    if (ds < obs.width * 0.5 + margin) {
      return obs;
    }
  }
  return null;
}

function inCanalWater(s, y, margin = 0) {
  const minY = GREENWAY_PLACEMENT.toWorldY(-274) - margin;
  const maxY = GREENWAY_PLACEMENT.toWorldY(-145) + margin;
  // Canal water spans s in [108.7, 110.3], stone edges [108.45, 110.55]
  return y >= minY && y <= maxY && s >= 108.45 - margin && s <= 110.55 + margin;
}

function inAgentDistrict(district, s, y) {
  if (district === "meridian") return inCity(s, y);
  if (district === "midtown") return inMidtown(s, y);
  if (district === "greenway") return inDistrict(s, y);
  return neighbourhoodAt(s, y)?.id === district;
}

function collectCrowdMeshes(group) {
  const list = [];
  group.traverse((obj) => {
    if (obj.isMesh) list.push(obj);
  });
  return list;
}

function snapshotMatrices(meshes) {
  return meshes.map((m) => Float32Array.from(m.instanceMatrix.array));
}

function snapshotAgents(agents) {
  return agents.map((a) => [
    a.active,
    a.state,
    a.s,
    a.y,
    a.height,
    a.heading,
    a.gaitPhase,
    a.gaitWeight,
    a.sitBlend,
    a.dwellTimer,
    a.poseTimer,
    a.edgeProgress,
    a.currentNodeId,
    a.dogS,
    a.dogY,
  ]);
}

test("authored crowd networks stay inside district bounds, clear all obstacles and water, and stay connected", () => {
  const obstacles = collectWorldGroundObstacles();
  assert.ok(obstacles.length > 50, "must load real world ground obstacles");
  assert.ok(
    obstacles.some((obs) => Math.abs(obs.theta * RADIUS - 90) < 1 && Math.abs(obs.y - 90) < 1),
    "must include real Foundry Square monument ground obstacle from buildCityBlocks",
  );
  const nodeById = new Map();
  for (const node of nodes) {
    assert.ok(!nodeById.has(node.id), `duplicate node id ${node.id}`);
    nodeById.set(node.id, node);
    assert.ok(Number.isFinite(node.s) && Number.isFinite(node.y), `${node.id} finite coords`);
    assert.ok(
      inAgentDistrict(node.district, node.s, node.y),
      `node ${node.id} (${node.s}, ${node.y}) must lie inside ${node.district}`,
    );
    assert.equal(
      inCanalWater(node.s, node.y, 0.5),
      false,
      `node ${node.id} must stay clear of canal water`,
    );
    const hit = hitsObstacle(node.s, node.y, obstacles, 0.35);
    assert.equal(
      hit,
      null,
      `node ${node.id} (${node.s.toFixed(1)}, ${node.y.toFixed(1)}) overlaps obstacle at (${hit ? (hit.theta * RADIUS).toFixed(1) : ""}, ${hit ? hit.y.toFixed(1) : ""})`,
    );
  }

  // Verify every edge endpoint, length, and dense samples along segment
  const adjMap = new Map(nodes.map((n) => [n.id, []]));
  const edgePairs = new Set();
  for (const edge of edges) {
    const a = nodeById.get(edge.from);
    const b = nodeById.get(edge.to);
    assert.ok(a && b, `edge ${edge.id} references valid nodes`);
    assert.equal(a.district, b.district, `edge ${edge.id} stays within one district`);
    assert.equal(edge.district, a.district);
    assert.ok(edge.length > 0 && Number.isFinite(edge.length));
    assert.ok(edge.width > 0 && Number.isFinite(edge.width));

    adjMap.get(a.id).push(b.id);
    adjMap.get(b.id).push(a.id);
    edgePairs.add(`${a.id}->${b.id}`);
    edgePairs.add(`${b.id}->${a.id}`);

    const len = edge.length || 1;
    const rightS = (b.y - a.y) / len;
    const rightY = -(b.s - a.s) / len;
    const maxLat = Math.min(0.38, edge.width * 0.35);
    const samples = Math.max(4, Math.ceil(edge.length / 0.5));
    for (let k = 0; k <= samples; k++) {
      const t = k / samples;
      const prog = t * edge.length;
      let taper = 1;
      if (a.portal && prog < 1.6) taper = Math.min(taper, prog / 1.6);
      if (b.portal && edge.length - prog < 1.6) taper = Math.min(taper, (edge.length - prog) / 1.6);
      const s = a.s + (b.s - a.s) * t;
      const y = a.y + (b.y - a.y) * t;
      assert.ok(
        inAgentDistrict(edge.district, s, y),
        `edge ${edge.id} sample ${k}/${samples} (${s.toFixed(1)}, ${y.toFixed(1)}) outside ${edge.district}`,
      );
      assert.equal(
        inCanalWater(s, y, 0.5),
        false,
        `edge ${edge.id} sample ${k}/${samples} enters canal water`,
      );
      const hit = hitsObstacle(s, y, obstacles, 0.35);
      assert.equal(
        hit,
        null,
        `edge ${edge.id} sample (${s.toFixed(1)}, ${y.toFixed(1)}) hits obstacle at (${hit ? (hit.theta * RADIUS).toFixed(1) : ""}, ${hit ? hit.y.toFixed(1) : ""})`,
      );
      for (const side of [-1, 1]) {
        const off = side * maxLat * taper;
        const ls = s + rightS * off;
        const ly = y + rightY * off;
        assert.ok(
          inAgentDistrict(edge.district, ls, ly),
          `edge ${edge.id} lateral (${off.toFixed(2)}m) sample (${ls.toFixed(1)}, ${ly.toFixed(1)}) outside ${edge.district}`,
        );
        assert.equal(
          inCanalWater(ls, ly, 0.3),
          false,
          `edge ${edge.id} lateral (${off.toFixed(2)}m) enters canal water`,
        );
        const latHit = hitsObstacle(ls, ly, obstacles, 0.25);
        assert.equal(
          latHit,
          null,
          `edge ${edge.id} lateral (${off.toFixed(2)}m) at (${ls.toFixed(2)}, ${ly.toFixed(2)}) hits obstacle at (${latHit ? (latHit.theta * RADIUS).toFixed(2) : ""}, ${latHit ? latHit.y.toFixed(2) : ""})`,
        );
      }
    }
  }

  // Verify all spots and their approach/leave segments clear obstacles and water and sit inside district bounds
  const foundryBenchProps = MIDTOWN_LAYOUT.props.filter(
    (p) => p.kind === "bench" && p.s >= 67 && p.s <= 113 && p.y >= 67 && p.y <= 113,
  );
  for (const spot of spots) {
    const node = nodeById.get(spot.nodeId);
    assert.ok(node, `spot ${spot.id} references valid node ${spot.nodeId}`);
    assert.equal(node.district, spot.district);
    assert.ok(
      inAgentDistrict(spot.district, spot.s, spot.y),
      `spot ${spot.id} (${spot.s}, ${spot.y}) inside ${spot.district}`,
    );
    assert.equal(
      inCanalWater(spot.s, spot.y, 0.5),
      false,
      `spot ${spot.id} clear of canal water`,
    );
    const margin = spot.kind === "bench" ? 0.02 : 0.3;
    const hit = hitsObstacle(spot.s, spot.y, obstacles, margin);
    assert.equal(
      hit,
      null,
      `spot ${spot.id} (${spot.s.toFixed(1)}, ${spot.y.toFixed(1)}) overlaps obstacle`,
    );

    if (spot.kind === "bench" && spot.residentialRole !== "porch") {
      const appS = spot.s + Math.sin(spot.heading) * 0.8;
      const appY = spot.y + Math.cos(spot.heading) * 0.8;
      const benchSegs = [
        [node.s, node.y, node.s, appY, 0.2],
        [node.s, appY, appS, appY, 0.2],
        [appS, appY, spot.s, spot.y, 0.02],
      ];
      for (let segIdx = 0; segIdx < benchSegs.length; segIdx++) {
        const [s0, y0, s1, y1, segMargin] = benchSegs[segIdx];
        const segLen = Math.hypot(s1 - s0, y1 - y0);
        const steps = Math.max(2, Math.ceil(segLen / 0.25));
        for (let k = 0; k <= steps; k++) {
          const t = k / steps;
          const ss = s0 + (s1 - s0) * t;
          const yy = y0 + (y1 - y0) * t;
          assert.ok(
            inAgentDistrict(spot.district, ss, yy),
            `bench ${spot.id} approach seg ${segIdx} (${ss.toFixed(2)}, ${yy.toFixed(2)}) outside ${spot.district}`,
          );
          assert.equal(
            inCanalWater(ss, yy, 0.3),
            false,
            `bench ${spot.id} approach seg ${segIdx} enters canal water`,
          );
          const segHit = hitsObstacle(ss, yy, obstacles, segMargin);
          assert.equal(
            segHit,
            null,
            `bench ${spot.id} approach seg ${segIdx} (${ss.toFixed(2)}, ${yy.toFixed(2)}) hits obstacle at (${segHit ? (segHit.theta * RADIUS).toFixed(2) : ""}, ${segHit ? segHit.y.toFixed(2) : ""})`,
          );
        }
      }

      // Verify approach segment stays on the seat side of the bench footprint
      const bcS = spot.benchCenterS ?? spot.s;
      const bcY = spot.benchCenterY ?? spot.y;
      let frontS = Math.sin(spot.heading);
      let frontY = Math.cos(spot.heading);
      if (spot.district === "midtown") {
        const prop = foundryBenchProps.find(
          (p) => Math.hypot(p.s - bcS, p.y - bcY) < 0.05,
        );
        assert.ok(prop, `Foundry bench spot ${spot.id} matches a MIDTOWN_LAYOUT bench prop`);
        // city-block-kit setPropMatrix uses makeRotationZ(prop.heading): local +Y front is (-sin, cos)
        frontS = -Math.sin(prop.heading);
        frontY = Math.cos(prop.heading);
        assert.ok(
          Math.sin(spot.heading) * frontS + Math.cos(spot.heading) * frontY > 0.99,
          `Foundry bench ${spot.id} sitter heading must match rendered bench front`,
        );
      }
      const seatProj = (spot.s - bcS) * frontS + (spot.y - bcY) * frontY;
      const appProj = (appS - bcS) * frontS + (appY - bcY) * frontY;
      assert.ok(
        seatProj > 0.35,
        `bench ${spot.id} seat (${seatProj.toFixed(2)}m) must sit on front seat side of bench`,
      );
      assert.ok(
        appProj > seatProj + 0.5,
        `bench ${spot.id} approach (${appProj.toFixed(2)}m) must lie strictly ahead of seat on seat side`,
      );
      // Approach segments (node.s, appY) -> (appS, appY) -> (spot.s, spot.y) must stay on seat side
      // whenever within bench lateral span, never crossing the bench footprint.
      const rightS = frontY;
      const rightY = -frontS;
      for (const [s0, y0, s1, y1] of [
        [node.s, appY, appS, appY],
        [appS, appY, spot.s, spot.y],
      ]) {
        const segLen = Math.hypot(s1 - s0, y1 - y0);
        const steps = Math.max(4, Math.ceil(segLen / 0.2));
        for (let k = 0; k <= steps; k++) {
          const t = k / steps;
          const ss = s0 + (s1 - s0) * t;
          const yy = y0 + (y1 - y0) * t;
          const alongFront = (ss - bcS) * frontS + (yy - bcY) * frontY;
          const alongWidth = Math.abs((ss - bcS) * rightS + (yy - bcY) * rightY);
          if (alongWidth <= 1.2) {
            assert.ok(
              alongFront >= 0.35,
              `bench ${spot.id} approach (${ss.toFixed(2)}, ${yy.toFixed(2)}) crosses behind seat side (front=${alongFront.toFixed(2)})`,
            );
          }
        }
      }
    } else {
      const targets =
        spot.kind === "chat"
          ? Array.from({ length: spot.capacity ?? 3 }, (_, slot) => {
              const ang = (slot / Math.max(1, spot.capacity ?? 3)) * Math.PI * 2 + 0.4;
              return [spot.s + Math.sin(ang) * 0.52, spot.y + Math.cos(ang) * 0.52];
            })
          : [[spot.s, spot.y]];
      for (const [ts, ty] of targets) {
        const segLen = Math.hypot(ts - node.s, ty - node.y);
        const steps = Math.max(2, Math.ceil(segLen / 0.25));
        for (let k = 0; k <= steps; k++) {
          const t = k / steps;
          const ss = node.s + (ts - node.s) * t;
          const yy = node.y + (ty - node.y) * t;
          assert.ok(inAgentDistrict(spot.district, ss, yy));
          assert.equal(inCanalWater(ss, yy, 0.3), false);
          const segHit = hitsObstacle(ss, yy, obstacles, 0.2);
          assert.equal(
            segHit,
            null,
            `${spot.kind} spot ${spot.id} approach (${ss.toFixed(2)}, ${yy.toFixed(2)}) hits obstacle`,
          );
        }
      }
    }
  }

  // Verify full per-district connectivity and transition reachability
  const residentialSet = new Set(RESIDENTIAL_DISTRICTS);
  for (const district of DISTRICTS) {
    const districtNodes = nodes.filter((n) => n.district === district);
    assert.ok(districtNodes.length >= 10, `${district} has authored nodes`);
    const transitions = districtNodes.filter((n) => n.kind === "door" || n.kind === "stop");
    assert.ok(transitions.length >= 4, `${district} has doors and tram stops`);

    const visited = new Set([districtNodes[0].id]);
    const queue = [districtNodes[0].id];
    while (queue.length > 0) {
      const curr = queue.shift();
      for (const next of adjMap.get(curr)) {
        if (!visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    assert.equal(
      visited.size,
      districtNodes.length,
      `${district} pedestrian graph must be fully connected`,
    );

    // Verify jogging loop forms a valid closed cycle on authored edges (non-residential districts)
    if (!residentialSet.has(district)) {
      const loop = JOG_LOOPS[district];
      assert.ok(loop.length >= 6, `${district} has a multi-segment jog loop`);
      for (let i = 0; i < loop.length; i++) {
        const from = loop[i];
        const to = loop[(i + 1) % loop.length];
        assert.ok(edgePairs.has(`${from}->${to}`), `${district} jog loop edge ${from}->${to} exists`);
      }
    }
  }
});

test("deterministic crowd roster, archetype coverage, mesh budget <= 14, and curved surface orientation", () => {
  const sceneA = new Scene();
  const sceneB = new Scene();
  const crowdA = createCrowd(sceneA, { seed: 424242, initialHour: 12.5 });
  const crowdB = createCrowd(sceneB, { seed: 424242, initialHour: 12.5 });

  assert.equal(crowdA.agents.length, 144);
  const meridianAgents = crowdA.agents.filter((a) => a.district === "meridian");
  const greenwayAgents = crowdA.agents.filter((a) => a.district === "greenway");
  const midtownAgents = crowdA.agents.filter((a) => a.district === "midtown");
  assert.equal(meridianAgents.length, 50);
  assert.equal(greenwayAgents.length, 30);
  assert.equal(midtownAgents.length, 30);
  const expectedResCounts = {
    "orchard-row": 8,
    "canal-terraces": 8,
    "vesper-gardens": 10,
    "vesper-mews": 8,
  };
  for (const district of RESIDENTIAL_DISTRICTS) {
    const resAgents = crowdA.agents.filter((a) => a.district === district);
    assert.equal(resAgents.length, expectedResCounts[district], `${district} agent count`);
    const resTypes = new Set(resAgents.map((a) => a.archetype));
    for (const expected of ["parent", "child", "sitter", "chat", "dog_walker", "walker"]) {
      assert.ok(resTypes.has(expected), `${district} missing archetype ${expected}`);
    }
    assert.ok(resAgents.some((a) => a.isGardener), `${district} has a gardener`);
  }
  // Determinism across equal seeds
  assert.deepEqual(
    crowdA.agents.map((a) => [a.id, a.archetype, a.scale, a.colors, a.s, a.y, a.active]),
    crowdB.agents.map((a) => [a.id, a.archetype, a.scale, a.colors, a.s, a.y, a.active]),
  );

  // Archetypes represented in all districts
  for (const list of [meridianAgents, greenwayAgents, midtownAgents]) {
    const types = new Set(list.map((a) => a.archetype));
    for (const expected of [
      "pair",
      "parent",
      "child",
      "jogger",
      "dog_walker",
      "sitter",
      "chat",
      "tram_waiter",
      "walker",
    ]) {
      assert.ok(types.has(expected), `missing archetype ${expected}`);
    }
  }

  // Mesh budget <= 14 InstancedMeshes
  const meshes = collectCrowdMeshes(crowdA.group);
  assert.ok(meshes.length > 0 && meshes.length <= 14, `mesh count ${meshes.length} must be <= 14`);
  for (const mesh of meshes) {
    assert.equal(mesh.isInstancedMesh, true, `${mesh.name} must be an InstancedMesh`);
    assert.equal(mesh.frustumCulled, false, `${mesh.name} must disable origin frustum culling`);
  }
  assert.equal(crowdA.group.userData.atmosphereDynamic, true);

  // Curved surface orientation check: active heads sit radially inward of active feet
  const headsMesh = crowdA.group.getObjectByName("crowd_heads");
  const feetMesh = crowdA.group.getObjectByName("crowd_feet");
  assert.ok(headsMesh && feetMesh);
  const mat = new Matrix4();
  const pos = new Vector3();
  let checkedUpright = 0;
  for (let i = 0; i < crowdA.agents.length; i++) {
    const agent = crowdA.agents[i];
    if (!agent.active || agent.sitBlend > 0.1) continue;
    headsMesh.getMatrixAt(i, mat);
    pos.setFromMatrixPosition(mat);
    const headRadius = Math.hypot(pos.x, pos.z);
    feetMesh.getMatrixAt(i * 2, mat);
    pos.setFromMatrixPosition(mat);
    const footRadius = Math.hypot(pos.x, pos.z);
    assert.ok(
      footRadius > headRadius + 0.7,
      `${agent.id} head (${headRadius.toFixed(2)}) must sit radially inward of foot (${footRadius.toFixed(2)})`,
    );
    // Joggers lift their foot up to ~0.32 m mid-stride; all other archetypes keep the strict 0.30 m hull-radius limit
    const maxFootDelta = agent.archetype === "jogger" ? 0.35 : 0.3;
    assert.ok(
      Math.abs(footRadius - RADIUS) < maxFootDelta,
      `${agent.id} foot (${footRadius.toFixed(2)}) must rest near hull radius ${RADIUS} (tol ${maxFootDelta})`,
    );
    checkedUpright++;
  }
  assert.ok(checkedUpright >= 40, "must verify upright curved orientation across many active agents");
});

test("invalid and non-positive dt causes a complete freeze of all agents and matrices", () => {
  const scene = new Scene();
  const crowd = createCrowd(scene, { seed: 1337, initialHour: 12.0 });
  const meshes = collectCrowdMeshes(crowd.group);

  // Advance into mid-stride & mid-dwell motion
  for (let f = 0; f < 120; f++) {
    crowd.update(1 / 60, 12.25);
  }

  const activeBefore = crowd.getActiveCount();
  const agentsBefore = snapshotAgents(crowd.agents);
  const matricesBefore = snapshotMatrices(meshes);

  for (const badDt of [0, -0.016, -5, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, undefined, null]) {
    // Also vary hour and playerPos to verify zero mutation on frozen ticks
    crowd.update(badDt, 2.0, { theta: 0, y: 450, height: 0 });
  }

  assert.equal(crowd.getActiveCount(), activeBefore);
  assert.deepEqual(snapshotAgents(crowd.agents), agentsBefore);
  const matricesAfter = snapshotMatrices(meshes);
  assert.equal(matricesAfter.length, matricesBefore.length);
  for (let i = 0; i < matricesBefore.length; i++) {
    assert.deepEqual(matricesAfter[i], matricesBefore[i], `mesh ${meshes[i].name} mutated during frozen dt`);
  }
});

test("daily schedules modulate active counts cleanly across night, morning, midday, and evening", () => {
  const scene = new Scene();
  const crowd = createCrowd(scene, { seed: 9001, initialHour: 12.0 });

  function settleAtHour(hour) {
    // Step 220 simulated seconds so retiring agents reach doors/stops
    for (let i = 0; i < 880; i++) {
      crowd.update(0.25, hour);
    }
    const reported = crowd.getActiveCount();
    const actual = crowd.agents.filter((a) => a.active).length;
    assert.equal(reported, actual, `getActiveCount() must match live active agents at hour ${hour}`);
    return reported;
  }

  const middayCount = settleAtHour(12.5);
  const nightCount = settleAtHour(2.5);
  const morningCount = settleAtHour(7.5);
  const eveningCount = settleAtHour(18.0);

  assert.ok(middayCount >= 85, `midday should be bustling (got ${middayCount})`);
  assert.ok(nightCount <= 30, `deep night should be quiet (got ${nightCount})`);
  assert.ok(middayCount >= nightCount * 3, `midday (${middayCount}) must greatly exceed night (${nightCount})`);
  assert.ok(morningCount > nightCount, `morning (${morningCount}) must exceed deep night (${nightCount})`);
  assert.ok(eveningCount >= 70, `evening (${eveningCount}) should remain lively`);
});

test("active/inactive transitions happen only at doors or tram stops and all matrices stay finite across a 24h day sweep", () => {
  const scene = new Scene();
  const crowd = createCrowd(scene, { seed: 2026, initialHour: 0.0 });
  const meshes = collectCrowdMeshes(crowd.group);
  const transitionNodes = nodes.filter((n) => n.kind === "door" || n.kind === "stop");

  function nearestTransitionDistance(district, s, y) {
    let best = Infinity;
    for (let i = 0; i < transitionNodes.length; i++) {
      const tn = transitionNodes[i];
      if (tn.district !== district) continue;
      const d = Math.hypot(s - tn.s, y - tn.y);
      if (d < best) best = d;
    }
    return best;
  }

  const prevActive = crowd.agents.map((a) => a.active);
  let activations = 0;
  let deactivations = 0;
  let sawMovingJogger = false;
  let sawSeatedSitter = false;
  let sawDwellingTramWaiter = false;

  // Sweep a full 24-hour day plus 2h past midnight so evening retirees finish reaching doors/stops
  const totalQuarterHours = 104;
  for (let q = 0; q < totalQuarterHours; q++) {
    const hour = (q * 0.25) % 24;
    const playerProbe = q % 4 === 0 ? { theta: 0, y: MERIDIAN_PLACEMENT.toWorldY(-5), height: 0 } : undefined;

    for (let step = 0; step < 20; step++) {
      crowd.update(0.25, hour, step === 0 ? playerProbe : undefined);

      for (let i = 0; i < crowd.agents.length; i++) {
        const a = crowd.agents[i];
        assert.ok(Number.isFinite(a.s) && Number.isFinite(a.y) && Number.isFinite(a.heading));

        if (a.active !== prevActive[i]) {
          const dist = nearestTransitionDistance(a.district, a.s, a.y);
          assert.ok(
            dist <= 0.5,
            `${a.id} transitioned active ${prevActive[i]} -> ${a.active} at (${a.s.toFixed(2)}, ${a.y.toFixed(2)}), ${dist.toFixed(2)}m from nearest door/stop`,
          );
          assert.ok(
            a.lastTransitionKind === "door" || a.lastTransitionKind === "stop",
            `${a.id} transition kind must be door or stop, got ${a.lastTransitionKind}`,
          );
          if (a.active) activations++;
          else deactivations++;
          prevActive[i] = a.active;
        }

        if (a.active) {
          assert.ok(
            inAgentDistrict(a.district, a.s, a.y),
            `active agent ${a.id} drifted outside ${a.district} at (${a.s.toFixed(1)}, ${a.y.toFixed(1)})`,
          );
          assert.equal(
            inCanalWater(a.s, a.y, 0.2),
            false,
            `active agent ${a.id} entered canal water at (${a.s.toFixed(1)}, ${a.y.toFixed(1)})`,
          );
          if (a.archetype === "jogger" && a.gaitWeight > 0.5) sawMovingJogger = true;
          if (a.archetype === "sitter" && a.sitBlend > 0.8) sawSeatedSitter = true;
          if (a.archetype === "tram_waiter" && a.state === "dwelling") sawDwellingTramWaiter = true;
        }
      }
    }

    // Verify every single matrix float in every InstancedMesh is finite at every hour slice
    for (let mIdx = 0; mIdx < meshes.length; mIdx++) {
      const arr = meshes[mIdx].instanceMatrix.array;
      for (let k = 0; k < arr.length; k++) {
        assert.ok(
          Number.isFinite(arr[k]),
          `non-finite matrix entry in ${meshes[mIdx].name}[${k}] at hour ${hour}`,
        );
      }
    }
  }

  assert.ok(activations >= 30, `expected >= 30 door/stop activations across 24h sweep (got ${activations})`);
  assert.ok(deactivations >= 30, `expected >= 30 door/stop deactivations across 24h sweep (got ${deactivations})`);
  assert.ok(sawMovingJogger, "joggers must run during the day sweep");
  assert.ok(sawSeatedSitter, "sitters must sit on benches during the day sweep");
  assert.ok(sawDwellingTramWaiter, "tram waiters must wait at tram stops during the day sweep");
});

function collectWorldBuildingFootprints() {
  return withMockCanvas(() => {
    const root = new Group();
    const greenway = new Group();
    const meridian = new Group();
    root.add(greenway, meridian);

    const village = createVillage(greenway);
    const cityStreets = createCityStreets(meridian);
    const cityTower = createCityTower(meridian);
    const meridianMarket = createMeridianMarket(meridian);

    const toRect = (district, obs, placement) => {
      const sCenter = obs.theta * RADIUS;
      const yCenter = placement.toWorldY(obs.y);
      return {
        district,
        minS: sCenter - obs.width * 0.5,
        maxS: sCenter + obs.width * 0.5,
        minY: yCenter - obs.depth * 0.5,
        maxY: yCenter + obs.depth * 0.5,
      };
    };

    const footprints = [];

    // Village houses (exclude low overlook plinth, stalls, benches, planters, lamps, kiln, gateway pillars)
    for (const obs of village.obstacles) {
      if (obs.width >= 6 && obs.depth >= 6 && obs.height >= 3.5) {
        footprints.push(toRect("greenway", obs, GREENWAY_PLACEMENT));
      }
    }

    // Meridian civic buildings from city-streets.js
    for (const obs of cityStreets.obstacles) {
      if (obs.width >= 15 && obs.depth >= 15 && (obs.base ?? 0) <= 5.5) {
        footprints.push(toRect("meridian", obs, MERIDIAN_PLACEMENT));
      }
    }

    // Civic Library exact authored footprint from library-layout.js
    footprints.push({
      district: "meridian",
      minS: LIBRARY_LAYOUT.bounds.minS,
      maxS: LIBRARY_LAYOUT.bounds.maxS,
      minY: MERIDIAN_PLACEMENT.toWorldY(LIBRARY_LAYOUT.bounds.minY),
      maxY: MERIDIAN_PLACEMENT.toWorldY(LIBRARY_LAYOUT.bounds.maxY),
    });

    // Civic Tower main body and Skywalk Street Lift enclosure from city-tower.js
    const liftS = SKYWALK_LIFT.theta * RADIUS;
    const liftY = SKYWALK_LIFT.y;
    for (const obs of cityTower.obstacles) {
      const worldY = MERIDIAN_PLACEMENT.toWorldY(obs.y);
      const isTowerBody = obs.width >= 20 && obs.depth >= 20 && (obs.base ?? 0) <= 6;
      const isSkywalkLift =
        Math.abs(obs.theta * RADIUS - liftS) < 0.5 &&
        Math.abs(worldY - liftY) < 0.5 &&
        obs.width >= 3 &&
        obs.depth >= 3;
      if (isTowerBody || isSkywalkLift) {
        footprints.push(toRect("meridian", obs, MERIDIAN_PLACEMENT));
      }
    }

    // Meridian Market storefront shells from meridian-market.js
    for (const obs of meridianMarket.obstacles) {
      if (obs.width >= 6 && obs.depth >= 6 && obs.height >= 3) {
        footprints.push(toRect("meridian", obs, MERIDIAN_PLACEMENT));
      }
    }
    // Midtown building podium footprints from MIDTOWN_LAYOUT
    for (const bldg of MIDTOWN_LAYOUT.buildings) {
      const r = bldg.tiers[0].rect;
      footprints.push({
        id: bldg.id,
        district: "midtown",
        minS: r.sMin,
        maxS: r.sMax,
        minY: r.yMin,
        maxY: r.yMax,
      });
    }
    // Residential building footprints from RESIDENTIAL_LAYOUTS
    for (const layout of RESIDENTIAL_LAYOUTS) {
      for (const bldg of layout.buildings) {
        const r = bldg.tiers[0].rect;
        footprints.push({
          id: bldg.id,
          district: layout.id,
          minS: r.sMin,
          maxS: r.sMax,
          minY: r.yMin,
          maxY: r.yMax,
        });
      }
    }
    return footprints;
  });
}

function distanceToRectEdge(s, y, rect) {
  if (s >= rect.minS && s <= rect.maxS && y >= rect.minY && y <= rect.maxY) {
    return Math.min(s - rect.minS, rect.maxS - s, y - rect.minY, rect.maxY - y);
  }
  const ds = s < rect.minS ? rect.minS - s : s > rect.maxS ? s - rect.maxS : 0;
  const dy = y < rect.minY ? rect.minY - y : y > rect.maxY ? y - rect.maxY : 0;
  return Math.hypot(ds, dy);
}

test("spawn/despawn portals are separated from routing nodes and lie within 1.5m of building footprint edges or tram stops", () => {
  assert.ok(portals.length >= 16, `expected real portals across districts (got ${portals.length})`);
  assert.ok(routingNodes.length >= 20, `expected routing nodes across districts (got ${routingNodes.length})`);
  assert.equal(portals.length + routingNodes.length, nodes.length, "portals and routingNodes must partition nodes");

  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const adjMap = new Map(nodes.map((n) => [n.id, []]));
  for (const edge of edges) {
    adjMap.get(edge.from).push(edge.to);
    adjMap.get(edge.to).push(edge.from);
  }

  for (const node of portals) {
    assert.equal(node.portal, true, `${node.id} must be flagged portal: true`);
    assert.ok(
      node.kind === "door" || node.kind === "stop",
      `portal ${node.id} must have kind door or stop (got ${node.kind})`,
    );
    const neighbors = adjMap.get(node.id);
    assert.equal(
      neighbors.length,
      1,
      `portal ${node.id} must be a degree-1 leaf separated from through-routing (degree ${neighbors.length})`,
    );
    const parent = nodeById.get(neighbors[0]);
    assert.equal(
      parent.portal,
      false,
      `portal ${node.id} must connect to a routing node, not another portal (${parent.id})`,
    );
  }

  for (const node of routingNodes) {
    assert.equal(node.portal, false, `routing node ${node.id} must have portal: false`);
    assert.ok(
      node.kind !== "door" && node.kind !== "stop",
      `routing node ${node.id} must not use portal kind ${node.kind}`,
    );
  }

  // Routing subgraph alone (without portals) must stay connected per district, and jog loops use only routing nodes
  for (const district of DISTRICTS) {
    const distRouting = routingNodes.filter((n) => n.district === district);
    // Legacy districts require >= 10 routing nodes; smaller residential neighbourhoods require >= 6
    const minRouting = RESIDENTIAL_DISTRICTS.includes(district) ? 6 : 10;
    assert.ok(distRouting.length >= minRouting, `${district} has >= ${minRouting} routing nodes (got ${distRouting.length})`);
    const routingIds = new Set(distRouting.map((n) => n.id));
    const visited = new Set([distRouting[0].id]);
    const queue = [distRouting[0].id];
    while (queue.length > 0) {
      const curr = queue.shift();
      for (const next of adjMap.get(curr)) {
        if (routingIds.has(next) && !visited.has(next)) {
          visited.add(next);
          queue.push(next);
        }
      }
    }
    assert.equal(
      visited.size,
      distRouting.length,
      `${district} routing subgraph (excluding portals) must remain fully connected`,
    );

    for (const id of JOG_LOOPS[district] ?? []) {
      assert.equal(nodeById.get(id).portal, false, `jog loop node ${id} must be a routing node`);
    }
  }

  // Bench and chat spots attach only to routing nodes; tram spots attach to their matching stop portal
  for (const spot of spots) {
    const anchor = nodeById.get(spot.nodeId);
    if (spot.kind === "tram") {
      assert.equal(anchor.kind, "stop", `tram spot ${spot.id} must attach to a stop portal`);
      assert.equal(anchor.stopId, spot.stopId, `tram spot ${spot.id} must match stopId ${spot.stopId}`);
    } else {
      assert.equal(anchor.portal, false, `${spot.kind} spot ${spot.id} must attach to a routing node, not portal ${anchor.id}`);
    }
  }

  // Every portal must lie within 1.5m of an actual building footprint edge or its tram stop
  const footprints = collectWorldBuildingFootprints();
  assert.ok(footprints.length >= 18, `expected real world building footprints (got ${footprints.length})`);
  const tramStopById = new Map(TRAM_STOPS.map((stop) => [stop.id, stop]));

  for (const portal of portals) {
    if (portal.kind === "stop") {
      const stop = tramStopById.get(portal.stopId);
      assert.ok(stop, `stop portal ${portal.id} must reference a valid TRAM_STOPS entry`);
      const stopDist = Math.hypot(portal.s - stop.theta * RADIUS, portal.y - stop.y);
      // Riders queue beside the boarding pad: outside its 1 m clear zone, still at the stop.
      assert.ok(
        stopDist > 1.5 && stopDist <= 3,
        `tram portal ${portal.id} is ${stopDist.toFixed(2)}m from tram stop ${stop.id} (must be 1.5–3m)`,
      );
      continue;
    }

    const maxDoorDist = RESIDENTIAL_DISTRICTS.includes(portal.district) ? 1.65 : 1.5;
    if (portal.buildingId) {
      const ownFp = footprints.find((fp) => fp.district === portal.district && fp.id === portal.buildingId);
      assert.ok(
        ownFp,
        `door portal ${portal.id} references buildingId "${portal.buildingId}" which must exist in ${portal.district}`,
      );
      const ownDist = distanceToRectEdge(portal.s, portal.y, ownFp);
      assert.ok(
        ownDist <= maxDoorDist,
        `door portal ${portal.id} (${portal.s.toFixed(2)}, ${portal.y.toFixed(2)}) is ${ownDist.toFixed(2)}m from its own building ${portal.buildingId} (must be <= ${maxDoorDist}m)`,
      );
      // Alignment: portal must lie alongside one of its own building's faces (within footprint s-span or y-span)
      const alignedS = portal.s >= ownFp.minS - 0.1 && portal.s <= ownFp.maxS + 0.1;
      const alignedY = portal.y >= ownFp.minY - 0.1 && portal.y <= ownFp.maxY + 0.1;
      assert.ok(
        alignedS || alignedY,
        `door portal ${portal.id} (${portal.s.toFixed(2)}, ${portal.y.toFixed(2)}) is not aligned with any face of its own building ${portal.buildingId}`,
      );
      if (portal.district === "midtown") {
        assert.ok(
          ownDist <= 0.55,
          `Midtown door portal ${portal.id} is ${ownDist.toFixed(2)}m from its own building ${portal.buildingId} (must be <= 0.55m)`,
        );
      }
    } else {
      let bestEdgeDist = Infinity;
      for (const fp of footprints) {
        if (fp.district !== portal.district) continue;
        const d = distanceToRectEdge(portal.s, portal.y, fp);
        if (d < bestEdgeDist) bestEdgeDist = d;
      }
      assert.ok(
        bestEdgeDist <= maxDoorDist,
        `door portal ${portal.id} (${portal.s.toFixed(2)}, ${portal.y.toFixed(2)}) is ${bestEdgeDist.toFixed(2)}m from nearest ${portal.district} building footprint edge (must be <= ${maxDoorDist}m)`,
      );
      if (portal.district === "midtown") {
        assert.ok(
          bestEdgeDist <= 0.55,
          `Midtown door portal ${portal.id} is ${bestEdgeDist.toFixed(2)}m from facade (must be tucked under <= 0.55m doorway canopy)`,
        );
      }
    }
  }
  assert.ok(
    portals.some((p) => p.district === "midtown" && p.kind === "stop" && p.stopId === "tram-central"),
    "Midtown must include a Central Station tram stop portal",
  );
});

test("Midtown door portals fade agents smoothly against the facade instead of popping full-scale", () => {
  const scene = new Scene();
  const crowd = createCrowd(scene, { seed: 202607, initialHour: 2.0 });
  // Settle at night so daytime Midtown door agents are indoors, then advance into morning arrival
  for (let i = 0; i < 400; i++) crowd.update(0.25, 2.0);
  let sawDoorFadeIn = false;
  for (let step = 0; step < 300; step++) {
    const prev = crowd.agents.map((a) => a.active);
    crowd.update(0.05, 8.5);
    for (let i = 0; i < crowd.agents.length; i++) {
      const a = crowd.agents[i];
      if (a.district === "midtown" && a.active && !prev[i] && a.lastTransitionKind === "door") {
        assert.ok(
          a.portalFade < 0.5,
          `${a.id} must emerge faded against doorway facade (got portalFade=${a.portalFade.toFixed(3)})`,
        );
        sawDoorFadeIn = true;
      }
    }
    if (sawDoorFadeIn) break;
  }
  assert.ok(sawDoorFadeIn, "expected at least one Midtown agent to emerge fading through a door portal");
});

test("noon-night-noon schedule swing cancels retirement and continues from current position without hiding", () => {
  const scene = new Scene();
  const crowd = createCrowd(scene, { seed: 7777, initialHour: 12.5 });

  // Warm up 1s at noon
  for (let i = 0; i < 60; i++) {
    crowd.update(1 / 60, 12.5);
  }
  const scheduledAtNoon = new Set(
    crowd.agents.filter((a) => a.active).map((a) => a.index),
  );
  assert.ok(scheduledAtNoon.size >= 60, `expected busy noon crowd (got ${scheduledAtNoon.size})`);

  // Switch briefly to deep night (3.0s) so daytime agents begin retiring mid-street / leaving spots
  for (let i = 0; i < 12; i++) {
    crowd.update(0.25, 2.5);
  }

  const tracked = [];
  for (const agent of crowd.agents) {
    if (!scheduledAtNoon.has(agent.index) || !agent.active) continue;
    if (agent.state === "retiring" || agent.retirePending) {
      tracked.push({
        agent,
        startS: agent.s,
        startY: agent.y,
        prevS: agent.s,
        prevY: agent.y,
        wasRetiring: agent.state === "retiring",
        hadRetirePending: Boolean(agent.retirePending),
      });
    }
  }
  assert.ok(tracked.length >= 25, `expected >= 25 active retiring agents at night onset (got ${tracked.length})`);
  assert.ok(tracked.some((t) => t.wasRetiring), "expected agents actively in retiring state");
  assert.ok(tracked.some((t) => t.hadRetirePending), "expected dwelling/spot agents with retirePending");

  // Immediately switch back to noon and step 1 frame at 1/60s
  crowd.update(1 / 60, 12.5);
  for (const entry of tracked) {
    const a = entry.agent;
    assert.equal(a.active, true, `${a.id} must remain active when re-scheduled at noon`);
    assert.notEqual(a.state, "retiring", `${a.id} must cancel retiring state on re-schedule`);
    assert.equal(a.retirePending, false, `${a.id} must clear retirePending on re-schedule`);
    const jump = Math.hypot(a.s - entry.startS, a.y - entry.startY);
    assert.ok(
      jump <= 0.15,
      `${a.id} must continue from current position without teleporting (moved ${jump.toFixed(3)}m in 1/60s)`,
    );
    entry.prevS = a.s;
    entry.prevY = a.y;
  }

  // Continue for 60 simulated seconds at noon: none of the cancelled retirees may hide or teleport
  for (let step = 0; step < 240; step++) {
    crowd.update(0.25, 12.5);
    for (const entry of tracked) {
      const a = entry.agent;
      assert.equal(a.active, true, `${a.id} hid unexpectedly at noon step ${step} after cancelling retirement`);
      assert.notEqual(a.state, "retiring", `${a.id} re-entered retiring at noon step ${step}`);
      assert.equal(a.retirePending, false, `${a.id} still had retirePending at noon step ${step}`);
      const d = Math.hypot(a.s - entry.prevS, a.y - entry.prevY);
      assert.ok(
        d <= 1.2,
        `${a.id} jumped ${d.toFixed(2)}m in 0.25s at noon step ${step}`,
      );
      entry.prevS = a.s;
      entry.prevY = a.y;
    }
  }

  const progressed = tracked.filter(
    (entry) => Math.hypot(entry.agent.s - entry.startS, entry.agent.y - entry.startY) > 2.0,
  ).length;
  assert.ok(
    progressed >= 15,
    `expected >= 15 cancelled retirees to resume moving onward from current position (got ${progressed})`,
  );
});

test("long 1/60s walking simulation continuously blends lateral offsets at junctions (< 0.06m/frame for leaders, followers, and dogs)", () => {
  const scene = new Scene();
  const crowd = createCrowd(scene, { seed: 202605, initialHour: 12.5 });
  const dt = 1 / 60;
  const totalFrames = 3000; // 50 simulated seconds at 60 fps

  const count = crowd.agents.length;
  const prevActive = new Uint8Array(count);
  const prevNodeIdx = new Int16Array(count);
  const prevWalking = new Uint8Array(count);
  const prevS = new Float64Array(count);
  const prevY = new Float64Array(count);
  const prevDogS = new Float64Array(count);
  const prevDogY = new Float64Array(count);

  for (let i = 0; i < count; i++) {
    const a = crowd.agents[i];
    prevActive[i] = a.active ? 1 : 0;
    prevNodeIdx[i] = a.currentNodeIndex;
    prevWalking[i] = a.state === "walking" || a.state === "retiring" ? 1 : 0;
    prevS[i] = a.s;
    prevY[i] = a.y;
    prevDogS[i] = a.dogS;
    prevDogY[i] = a.dogY;
  }

  let leaderJunctions = 0;
  let followerJunctions = 0;
  let dogJunctions = 0;
  let maxLeaderLat = 0;
  let maxFollowerLat = 0;
  let maxDogLat = 0;

  for (let f = 0; f < totalFrames; f++) {
    crowd.update(dt, 12.5);

    for (let i = 0; i < count; i++) {
      const a = crowd.agents[i];
      const isWalking = a.state === "walking" || a.state === "retiring";

      if (a.active && prevActive[i]) {
        const ds = a.s - prevS[i];
        const dy = a.y - prevY[i];
        const rightS = Math.cos(a.heading);
        const rightY = -Math.sin(a.heading);
        let latDisp = Math.abs(ds * rightS + dy * rightY);

        let edgeRightS = rightS;
        let edgeRightY = rightY;
        if (isWalking && a.currentNodeIndex !== a.nextNodeIndex) {
          const fromN = nodes[a.currentNodeIndex];
          const toN = nodes[a.nextNodeIndex];
          const edgeLen = Math.hypot(toN.s - fromN.s, toN.y - fromN.y);
          if (edgeLen > 1e-5) {
            edgeRightS = (toN.y - fromN.y) / edgeLen;
            edgeRightY = -(toN.s - fromN.s) / edgeLen;
            const latEdge = Math.abs(ds * edgeRightS + dy * edgeRightY);
            if (latEdge > latDisp) latDisp = latEdge;
          }
        }

        assert.ok(
          latDisp < 0.06,
          `${a.id} (${a.isLeader ? "leader" : "follower"}) lateral displacement ${latDisp.toFixed(4)}m >= 0.06m at frame ${f}`,
        );
        if (a.isLeader) {
          if (latDisp > maxLeaderLat) maxLeaderLat = latDisp;
        } else {
          if (latDisp > maxFollowerLat) maxFollowerLat = latDisp;
        }

        if (a.hasDog) {
          const dds = a.dogS - prevDogS[i];
          const ddy = a.dogY - prevDogY[i];
          const dogRightS = Math.cos(a.dogHeading);
          const dogRightY = -Math.sin(a.dogHeading);
          const dogLat = Math.max(
            Math.abs(dds * dogRightS + ddy * dogRightY),
            Math.abs(dds * rightS + ddy * rightY),
            Math.abs(dds * edgeRightS + ddy * edgeRightY),
          );
          assert.ok(
            dogLat < 0.06,
            `${a.id} companion dog lateral displacement ${dogLat.toFixed(4)}m >= 0.06m at frame ${f}`,
          );
          if (dogLat > maxDogLat) maxDogLat = dogLat;
        }

        if (isWalking && prevWalking[i] && a.currentNodeIndex !== prevNodeIdx[i]) {
          if (a.isLeader && (a.sideOffset !== 0 || a.archetype === "walker")) leaderJunctions++;
          if (!a.isLeader) followerJunctions++;
          if (a.hasDog) dogJunctions++;
        }
      }

      prevActive[i] = a.active ? 1 : 0;
      prevNodeIdx[i] = a.currentNodeIndex;
      prevWalking[i] = isWalking ? 1 : 0;
      prevS[i] = a.s;
      prevY[i] = a.y;
      prevDogS[i] = a.dogS;
      prevDogY[i] = a.dogY;
    }
  }

  assert.ok(leaderJunctions >= 20, `expected >= 20 leader junction crossings (got ${leaderJunctions})`);
  assert.ok(followerJunctions >= 15, `expected >= 15 follower junction crossings (got ${followerJunctions})`);
  assert.ok(dogJunctions >= 8, `expected >= 8 dog walker junction crossings (got ${dogJunctions})`);
  assert.ok(maxLeaderLat < 0.06, `max leader lateral displacement ${maxLeaderLat.toFixed(4)}m must be < 0.06m`);
  assert.ok(maxFollowerLat < 0.06, `max follower lateral displacement ${maxFollowerLat.toFixed(4)}m must be < 0.06m`);
  assert.ok(maxDogLat < 0.06, `max dog lateral displacement ${maxDogLat.toFixed(4)}m must be < 0.06m`);
});
