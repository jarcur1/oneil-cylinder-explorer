// Pure, deterministic data layouts for the four core residential neighbourhoods.
// No Three.js imports; consumed by residential-kit.js, world.js, crowd-paths.js,
// landmarks.js, habitat-map.js, and headless Node tests.
import { RADIUS } from "./habitat.js";

export const STADIUM_HOARDING_RECT = Object.freeze({
  sMin: 80,
  sMax: 220,
  yMin: 690,
  yMax: 770,
});

function freezeRect(sMin, sMax, yMin, yMax) {
  return Object.freeze({ sMin, sMax, yMin, yMax });
}

function freezeBounds(minS, maxS, minY, maxY) {
  return Object.freeze({ minS, maxS, minY, maxY });
}

function makeDoorPos(rect, side, offset = 0) {
  const sMid = (rect.sMin + rect.sMax) * 0.5;
  const yMid = (rect.yMin + rect.yMax) * 0.5;
  if (side === "east") return Object.freeze({ s: rect.sMax, y: yMid + offset, side });
  if (side === "west") return Object.freeze({ s: rect.sMin, y: yMid + offset, side });
  if (side === "north") return Object.freeze({ s: sMid + offset, y: rect.yMax, side });
  return Object.freeze({ s: sMid + offset, y: rect.yMin, side: "south" });
}

function outwardFromDoor(door, dist = 1.4) {
  if (door.side === "east") return { s: door.s + dist, y: door.y };
  if (door.side === "west") return { s: door.s - dist, y: door.y };
  if (door.side === "north") return { s: door.s, y: door.y + dist };
  return { s: door.s, y: door.y - dist };
}

function createBuilder(prefix) {
  const buildings = [];
  const surfaces = [];
  const boundaries = [];
  const props = [];
  const walkNodes = [];
  const walkEdges = [];
  const nodeIds = new Set();

  function addSurface(kind, sMin, sMax, yMin, yMax) {
    surfaces.push(Object.freeze({ kind, rect: freezeRect(sMin, sMax, yMin, yMax) }));
  }

  function addBoundary(kind, sMin, sMax, yMin, yMax, height, gates = []) {
    boundaries.push(
      Object.freeze({
        kind,
        rect: freezeRect(sMin, sMax, yMin, yMax),
        height,
        gates: Object.freeze(gates.map((g) => Object.freeze({ s: g.s, y: g.y, width: g.width }))),
      }),
    );
  }

  function addProp(kind, s, y, heading = 0) {
    props.push(Object.freeze({ kind, s, y, heading }));
  }

  function addNode(localId, s, y, role, buildingId = undefined) {
    const id = `${prefix}:${localId}`;
    if (nodeIds.has(id)) throw new Error(`Duplicate walkNode id: ${id}`);
    nodeIds.add(id);
    const node = buildingId ? { id, s, y, role, buildingId } : { id, s, y, role };
    walkNodes.push(Object.freeze(node));
    return id;
  }

  function addEdge(localA, localB) {
    const a = localA.includes(":") ? localA : `${prefix}:${localA}`;
    const b = localB.includes(":") ? localB : `${prefix}:${localB}`;
    walkEdges.push(Object.freeze([a, b]));
  }

  function addBuilding({ localId, style, tiers, roof, door, palette }) {
    const id = `${prefix}:${localId}`;
    const frozenTiers = Object.freeze(
      tiers.map((t) =>
        Object.freeze({
          rect: freezeRect(t.rect.sMin, t.rect.sMax, t.rect.yMin, t.rect.yMax),
          base: t.base,
          height: t.height,
        }),
      ),
    );
    const b = Object.freeze({
      id,
      style,
      tiers: frozenTiers,
      roof: Object.freeze({ ...roof }),
      door: Object.freeze({ ...door }),
      palette,
    });
    buildings.push(b);
    return b;
  }

  return {
    buildings,
    surfaces,
    boundaries,
    props,
    walkNodes,
    walkEdges,
    addSurface,
    addBoundary,
    addProp,
    addNode,
    addEdge,
    addBuilding,
  };
}

// ---------------------------------------------------------------------------
// 1. Orchard Row (west of Greenway Commons, s -175..-95, y -540..-335)
// ---------------------------------------------------------------------------
function buildOrchardRow() {
  const id = "orchard-row";
  const b = createBuilder(id);
  const bounds = freezeBounds(-175, -95, -540, -335);

  // Main spine lane along y at s = -136..-128, plus east-west cross lanes
  b.addSurface("lane", -136, -128, -528, -346);
  // East connector lane to Greenway's west edge (y -394 crosslane)
  b.addSurface("path", -128, -86, -396.5, -391.5);
  // Secondary south cross path
  b.addSurface("path", -166, -100, -464, -459);
  // Pocket orchard green at the north end
  b.addSurface("green", -124, -100, -384, -352);

  const palettes = ["brick", "cream", "sage", "ochre"];

  // West side of spine: rowhouse terrace (10 units, 6m along y, 10m along s)
  // s: -150..-140, facing east onto spine lane (-136..-128)
  const westRowYs = [-518, -512, -506, -500, -494, -448, -442, -436, -430, -424];
  b.addSurface("yard", -164, -150, -520, -488);
  b.addSurface("yard", -164, -150, -450, -418);
  // Rear yard fences with gates
  b.addBoundary("fence", -164.3, -163.7, -520, -488, 1.35, [{ s: -164, y: -504, width: 2.6 }]);
  b.addBoundary("fence", -164.3, -163.7, -450, -418, 1.35, [{ s: -164, y: -434, width: 2.6 }]);

  // Spine junction nodes
  b.addNode("j-south", -132, -522, "junction");
  b.addNode("j-cross-s", -132, -461.5, "junction");
  b.addNode("j-cross-n", -132, -394, "junction");
  b.addNode("j-north", -132, -356, "junction");
  b.addNode("link-greenway", -88, -394, "link");
  b.addNode("j-east-link", -104, -394, "junction");

  b.addEdge("j-south", "j-cross-s");
  b.addEdge("j-cross-s", "j-cross-n");
  b.addEdge("j-cross-n", "j-north");
  b.addEdge("j-cross-n", "j-east-link");
  b.addEdge("j-east-link", "link-greenway");

  let prevSpine = "j-south";
  westRowYs.forEach((yMin, idx) => {
    const rect = { sMin: -150, sMax: -140, yMin, yMax: yMin + 6 };
    const door = makeDoorPos(rect, "east");
    const bld = b.addBuilding({
      localId: `row-w-${idx}`,
      style: "rowhouse",
      tiers: [{ rect, base: 0, height: 6.4 }],
      roof: { kind: "gable", ridgeAxis: "s", pitchHeight: 2.2 },
      door,
      palette: palettes[idx % palettes.length],
    });
    const dp = outwardFromDoor(door, 1.5);
    const doorNode = b.addNode(`door-rw-${idx}`, dp.s, dp.y, "door", bld.id);
    const spineNode = b.addNode(`sp-rw-${idx}`, -132, dp.y, "junction");
    b.addEdge(doorNode, spineNode);
    if (idx === 5) {
      b.addEdge(prevSpine, "j-cross-s");
      b.addEdge("j-cross-s", spineNode);
    } else {
      b.addEdge(prevSpine, spineNode);
    }
    prevSpine = spineNode;

    // Signs of life along stoops and rear yards
    if (idx % 2 === 0) b.addProp("mailbox", -138.6, yMin + 1.2, Math.PI * 0.5);
    if (idx % 3 === 0) b.addProp("planter", -138.8, yMin + 4.8, 0);
    if (idx % 3 === 1) b.addProp("bin", -151.4, yMin + 1.5, 0);
    if (idx % 4 === 0) b.addProp("washing-line", -157, yMin + 3, 0);
    if (idx === 2 || idx === 7) b.addProp("bike", -138.2, yMin + 5.1, 0.3);
  });
  b.addEdge(prevSpine, "j-cross-n");

  // East side of spine: garden cottages (south of crosslane)
  const cottageYs = [-518, -496, -478, -446, -422];
  cottageYs.forEach((yMin, idx) => {
    const rect = { sMin: -116, sMax: -107, yMin, yMax: yMin + 8 };
    const door = makeDoorPos(rect, "west");
    const bld = b.addBuilding({
      localId: `cot-e-${idx}`,
      style: "cottage",
      tiers: [{ rect, base: 0, height: 3.8 }],
      roof: { kind: "gable", ridgeAxis: "y", pitchHeight: 2.1 },
      door,
      palette: palettes[(idx + 1) % palettes.length],
    });
    // Front yard + picket fence with 2.6 m gate
    b.addSurface("yard", -125, -116, yMin - 1, yMin + 9);
    b.addBoundary("fence", -125.25, -124.75, yMin - 1, yMin + 9, 1.05, [
      { s: -125, y: yMin + 4, width: 2.6 },
    ]);
    const dp = outwardFromDoor(door, 1.5);
    const doorNode = b.addNode(`door-ce-${idx}`, dp.s, dp.y, "door", bld.id);
    const gateNode = b.addNode(`gate-ce-${idx}`, -125, yMin + 4, "gate");
    const laneNode = b.addNode(`ln-ce-${idx}`, -132, yMin + 4, "junction");
    b.addEdge(doorNode, gateNode);
    b.addEdge(gateNode, laneNode);
    b.addEdge(laneNode, idx < 3 ? "j-cross-s" : "j-cross-n");

    b.addProp("planter", -117.6, yMin + 6.5, 0);
    b.addProp("tree", -121.5, yMin + 7.2, 0);
    if (idx % 2 === 0) b.addProp("shed", -103.5, yMin + 2, 0);
    if (idx === 1) b.addNode("porch-ce-1", -118.2, yMin + 2.2, "porch", bld.id);
    if (idx === 1) b.addEdge("porch-ce-1", doorNode);
    if (idx === 3) b.addNode("garden-ce-3", -121, yMin + 1.2, "garden");
    if (idx === 3) b.addEdge("garden-ce-3", gateNode);
  });

  // North-west cottages facing east onto north spine
  const northCotYs = [-384, -364];
  northCotYs.forEach((yMin, idx) => {
    const rect = { sMin: -152, sMax: -143, yMin, yMax: yMin + 8 };
    const door = makeDoorPos(rect, "east");
    const bld = b.addBuilding({
      localId: `cot-nw-${idx}`,
      style: "cottage",
      tiers: [{ rect, base: 0, height: 3.8 }],
      roof: { kind: "gable", ridgeAxis: "y", pitchHeight: 2.1 },
      door,
      palette: palettes[(idx + 2) % palettes.length],
    });
    b.addSurface("yard", -143, -137, yMin - 1, yMin + 9);
    const dp = outwardFromDoor(door, 1.5);
    const doorNode = b.addNode(`door-cnw-${idx}`, dp.s, dp.y, "door", bld.id);
    const laneNode = b.addNode(`ln-cnw-${idx}`, -132, yMin + 4, "junction");
    b.addEdge(doorNode, laneNode);
    b.addEdge(laneNode, "j-north");
    b.addProp("mailbox", -138, yMin + 1, 0);
  });

  // Orchard green play & garden spots + benches + trees
  b.addNode("green-center", -112, -368, "play");
  b.addNode("green-garden", -106, -360, "garden");
  b.addEdge("j-north", "green-center");
  b.addEdge("j-east-link", "green-center");
  b.addEdge("green-center", "green-garden");
  b.addProp("bench", -118, -368, Math.PI * 0.5);
  b.addProp("bench", -106, -376, 0);
  b.addProp("tree", -120, -356, 0);
  b.addProp("tree", -103, -356, 0);
  b.addProp("tree", -103, -378, 0);
  b.addProp("lamp", -127, -460, 0);
  b.addProp("lamp", -127, -392, 0);

  return Object.freeze({
    id,
    name: "Orchard Row",
    bounds,
    connectors: Object.freeze([freezeRect(-95, -86, -398, -390)]),
    buildings: Object.freeze(b.buildings),
    surfaces: Object.freeze(b.surfaces),
    boundaries: Object.freeze(b.boundaries),
    props: Object.freeze(b.props),
    landmark: Object.freeze({ id, name: "Orchard Row", s: -112, y: -368 }),
    walkNodes: Object.freeze(b.walkNodes),
    walkEdges: Object.freeze(b.walkEdges),
  });
}

// ---------------------------------------------------------------------------
// 2. Canal Terraces (east of Greenway farm, s 150..215, y -520..-340)
// ---------------------------------------------------------------------------
function buildCanalTerraces() {
  const id = "canal-terraces";
  const b = createBuilder(id);
  const bounds = freezeBounds(150, 215, -520, -340);

  // Main spine lane along y at s = 176..184
  b.addSurface("lane", 176, 184, -508, -352);
  // Two connectors west to farm service lanes (y -466 and y -394), clear of canal (s 86..132)
  b.addSurface("path", 136, 176, -468.5, -463.5);
  b.addSurface("path", 136, 176, -396.5, -391.5);
  // Terrace green overlooking the farm
  b.addSurface("green", 154, 174, -448, -412);

  const palettes = ["cream", "ochre", "brick", "sage"];

  b.addNode("j-south", 180, -502, "junction");
  b.addNode("j-farm-s", 180, -466, "junction");
  b.addNode("j-mid", 180, -430, "junction");
  b.addNode("j-farm-n", 180, -394, "junction");
  b.addNode("j-north", 180, -358, "junction");
  b.addNode("link-farm-s", 138, -466, "link");
  b.addNode("link-farm-n", 138, -394, "link");

  b.addEdge("j-south", "j-farm-s");
  b.addEdge("j-farm-s", "j-mid");
  b.addEdge("j-mid", "j-farm-n");
  b.addEdge("j-farm-n", "j-north");
  b.addEdge("j-farm-s", "link-farm-s");
  b.addEdge("j-farm-n", "link-farm-n");

  // East side of spine: rowhouses (8 units, 6m along y, 10m along s)
  const eastRowYs = [-504, -498, -492, -486, -444, -438, -432, -426];
  b.addSurface("yard", 198, 210, -506, -478);
  b.addSurface("yard", 198, 210, -446, -418);
  b.addBoundary("fence", 209.7, 210.3, -506, -478, 1.35, [{ s: 210, y: -492, width: 2.6 }]);
  b.addBoundary("fence", 209.7, 210.3, -446, -418, 1.35, [{ s: 210, y: -432, width: 2.6 }]);

  eastRowYs.forEach((yMin, idx) => {
    const rect = { sMin: 188, sMax: 198, yMin, yMax: yMin + 6 };
    const door = makeDoorPos(rect, "west");
    const bld = b.addBuilding({
      localId: `row-e-${idx}`,
      style: "rowhouse",
      tiers: [{ rect, base: 0, height: 6.4 }],
      roof: { kind: "gable", ridgeAxis: "s", pitchHeight: 2.2 },
      door,
      palette: palettes[idx % palettes.length],
    });
    const dp = outwardFromDoor(door, 1.5);
    const doorNode = b.addNode(`door-re-${idx}`, dp.s, dp.y, "door", bld.id);
    const laneNode = b.addNode(`ln-re-${idx}`, 180, dp.y, "junction");
    b.addEdge(doorNode, laneNode);
    b.addEdge(laneNode, idx < 4 ? "j-south" : "j-mid");

    if (idx % 2 === 0) b.addProp("mailbox", 186.6, yMin + 1.2, -Math.PI * 0.5);
    if (idx % 3 === 0) b.addProp("bin", 199.4, yMin + 1.4, 0);
    if (idx % 4 === 1) b.addProp("washing-line", 204, yMin + 3, 0);
    if (idx === 2) b.addProp("bike", 186.2, yMin + 4.8, 0.2);
  });

  // North-east cottages
  const neCotYs = [-384, -364];
  neCotYs.forEach((yMin, idx) => {
    const rect = { sMin: 191, sMax: 200, yMin, yMax: yMin + 8 };
    const door = makeDoorPos(rect, "west");
    const bld = b.addBuilding({
      localId: `cot-ne-${idx}`,
      style: "cottage",
      tiers: [{ rect, base: 0, height: 3.8 }],
      roof: { kind: "gable", ridgeAxis: "y", pitchHeight: 2.1 },
      door,
      palette: palettes[(idx + 2) % palettes.length],
    });
    b.addSurface("yard", 185, 191, yMin - 1, yMin + 9);
    b.addBoundary("fence", 184.75, 185.25, yMin - 1, yMin + 9, 1.05, [
      { s: 185, y: yMin + 4, width: 2.6 },
    ]);
    const dp = outwardFromDoor(door, 1.5);
    const doorNode = b.addNode(`door-cne-${idx}`, dp.s, dp.y, "door", bld.id);
    const gateNode = b.addNode(`gate-cne-${idx}`, 185, yMin + 4, "gate");
    const laneNode = b.addNode(`ln-cne-${idx}`, 180, yMin + 4, "junction");
    b.addEdge(doorNode, gateNode);
    b.addEdge(gateNode, laneNode);
    b.addEdge(laneNode, "j-north");
    b.addProp("planter", 189.4, yMin + 1.6, 0);
    if (idx === 0) {
      b.addNode("porch-cne-0", 189.2, yMin + 6, "porch", bld.id);
      b.addEdge("porch-cne-0", doorNode);
    }
  });

  // West side cottages (south of -466 and north of -394)
  const westCotYs = [-506, -486, -384, -364];
  westCotYs.forEach((yMin, idx) => {
    const rect = { sMin: 158, sMax: 167, yMin, yMax: yMin + 8 };
    const door = makeDoorPos(rect, "east");
    const bld = b.addBuilding({
      localId: `cot-w-${idx}`,
      style: "cottage",
      tiers: [{ rect, base: 0, height: 3.8 }],
      roof: { kind: "gable", ridgeAxis: "y", pitchHeight: 2.1 },
      door,
      palette: palettes[(idx + 1) % palettes.length],
    });
    b.addSurface("yard", 167, 174, yMin - 1, yMin + 9);
    const dp = outwardFromDoor(door, 1.5);
    const doorNode = b.addNode(`door-cw-${idx}`, dp.s, dp.y, "door", bld.id);
    const laneNode = b.addNode(`ln-cw-${idx}`, 180, yMin + 4, "junction");
    b.addEdge(doorNode, laneNode);
    b.addEdge(laneNode, idx < 2 ? "j-south" : "j-north");
    b.addProp("tree", 171, yMin + 7, 0);
    if (idx === 1) b.addProp("shed", 154.5, yMin + 2, 0);
  });

  // Green play & garden spots
  b.addNode("green-play", 164, -430, "play");
  b.addNode("green-garden", 160, -420, "garden");
  b.addEdge("j-mid", "green-play");
  b.addEdge("green-play", "green-garden");
  b.addProp("bench", 171, -424, -Math.PI * 0.5);
  b.addProp("tree", 157, -442, 0);
  b.addProp("tree", 157, -416, 0);
  b.addProp("lamp", 175, -464, 0);
  b.addProp("lamp", 175, -392, 0);

  return Object.freeze({
    id,
    name: "Canal Terraces",
    bounds,
    connectors: Object.freeze([
      freezeRect(136, 152, -470, -462),
      freezeRect(136, 152, -398, -390),
    ]),
    buildings: Object.freeze(b.buildings),
    surfaces: Object.freeze(b.surfaces),
    boundaries: Object.freeze(b.boundaries),
    props: Object.freeze(b.props),
    landmark: Object.freeze({ id, name: "Canal Terraces", s: 164, y: -430 }),
    walkNodes: Object.freeze(b.walkNodes),
    walkEdges: Object.freeze(b.walkEdges),
  });
}

// ---------------------------------------------------------------------------
// 3. Vesper Gardens (west of promenade, s -150..-20, y 600..720)
//    Villas + one court walk-up
// ---------------------------------------------------------------------------
function buildVesperGardens() {
  const id = "vesper-gardens";
  const b = createBuilder(id);
  const bounds = freezeBounds(-150, -20, 600, 720);

  // Main east-west boulevard at y = 646..654 and north-south loop lane at s = -82..-74
  b.addSurface("lane", -142, -20, 646, 654);
  b.addSurface("lane", -82, -74, 606, 712);
  // Connectors: east to promenade near s -8, south to Meridian's north edge (y 590)
  b.addSurface("path", -20, -7, 647.5, 652.5);
  b.addSurface("path", -80.5, -75.5, 588, 606);
  // Court walk-up central courtyard (≥ 12x16 m: s -60..-40 = 20m, y 664..692 = 28m)
  b.addSurface("court", -62, -38, 662, 694);

  const palettes = ["cream", "sage", "ochre", "brick"];

  b.addNode("link-prom", -8, 650, "link");
  b.addNode("link-meridian", -78, 590, "link");
  b.addNode("j-east", -28, 650, "junction");
  b.addNode("j-court-ent", -50, 650, "junction");
  b.addNode("j-center", -78, 650, "junction");
  b.addNode("j-south", -78, 616, "junction");
  b.addNode("j-west", -118, 650, "junction");
  b.addNode("j-north", -78, 694, "junction");

  b.addEdge("link-prom", "j-east");
  b.addEdge("j-east", "j-court-ent");
  b.addEdge("j-court-ent", "j-center");
  b.addEdge("j-center", "j-west");
  b.addEdge("j-center", "j-south");
  b.addEdge("j-south", "link-meridian");
  b.addEdge("j-center", "j-north");

  // Court walk-up (3 wings around open court s -62..-38, y 662..694, open to south at y 654..662)
  const walkupWings = [
    { localId: "walkup-w", rect: { sMin: -70, sMax: -62, yMin: 662, yMax: 696 }, doorSide: "east", height: 10.2 },
    { localId: "walkup-e", rect: { sMin: -38, sMax: -30, yMin: 662, yMax: 696 }, doorSide: "west", height: 10.2 },
    { localId: "walkup-n", rect: { sMin: -62, sMax: -38, yMin: 696, yMax: 706 }, doorSide: "south", height: 13.4 },
  ];
  b.addNode("court-mid", -50, 678, "play");
  b.addEdge("j-court-ent", "court-mid");

  walkupWings.forEach((w, idx) => {
    const door = makeDoorPos(w.rect, w.doorSide);
    const bld = b.addBuilding({
      localId: w.localId,
      style: "walkup",
      tiers: [{ rect: w.rect, base: 0, height: w.height }],
      roof: { kind: "flat", ridgeAxis: "y", pitchHeight: 0 },
      door,
      palette: idx === 2 ? "brick" : idx === 0 ? "ochre" : "cream",
    });
    const dp = outwardFromDoor(door, 1.5);
    const dn = b.addNode(`door-${w.localId}`, dp.s, dp.y, "door", bld.id);
    b.addEdge(dn, "court-mid");
  });
  b.addSurface("green", -56, -44, 668, 688);
  b.addProp("bench", -57, 673, Math.PI * 0.5);
  b.addProp("bench", -43, 673, -Math.PI * 0.5);
  b.addProp("planter", -57, 666, 0);
  b.addProp("planter", -43, 666, 0);
  b.addProp("tree", -53, 684, 0);
  b.addProp("tree", -47, 684, 0);
  b.addProp("tree", -53, 671, 0);
  b.addProp("bike", -41, 664, 0);
  // Street trees & lamps along the boulevard
  for (const ts of [-134, -104, -64, -36, -24]) {
    b.addProp("tree", ts, 644.2, 0);
    b.addProp("tree", ts, 655.8, 0);
  }
  b.addProp("lamp", -114, 645, 0);
  b.addProp("lamp", -50, 645, 0);

  // Detached Villas (~12x12 m, 2 storeys, hip roof, garden wall with gate, trees)
  const villas = [
    { localId: "villa-sw", sMin: -124, yMin: 616, doorSide: "north", wallSide: "north", gateY: 642, gateS: -118, laneNode: "j-west" },
    { localId: "villa-se", sMin: -58, yMin: 616, doorSide: "north", wallSide: "north", gateY: 642, gateS: -52, laneNode: "j-court-ent" },
    { localId: "villa-nw", sMin: -124, yMin: 668, doorSide: "south", wallSide: "south", gateY: 658, gateS: -118, laneNode: "j-west" },
    { localId: "villa-nnw", sMin: -124, yMin: 694, doorSide: "east", wallSide: "east", gateY: 700, gateS: -96, laneNode: "j-north" },
  ];

  villas.forEach((v, idx) => {
    const rect = { sMin: v.sMin, sMax: v.sMin + 12, yMin: v.yMin, yMax: v.yMin + 12 };
    const door = makeDoorPos(rect, v.doorSide);
    const bld = b.addBuilding({
      localId: v.localId,
      style: "villa",
      tiers: [{ rect, base: 0, height: 6.8 }],
      roof: { kind: "hip", ridgeAxis: "s", pitchHeight: 2.4 },
      door,
      palette: palettes[idx % palettes.length],
    });
    // Yard & garden wall along frontage with 2.8m gate
    b.addSurface("yard", rect.sMin - 4, rect.sMax + 4, rect.yMin - 4, rect.yMax + 4);
    if (v.wallSide === "north") {
      b.addBoundary("wall", rect.sMin - 4, rect.sMax + 4, v.gateY - 0.3, v.gateY + 0.3, 1.5, [
        { s: v.gateS, y: v.gateY, width: 2.8 },
      ]);
    } else if (v.wallSide === "south") {
      b.addBoundary("wall", rect.sMin - 4, rect.sMax + 4, v.gateY - 0.3, v.gateY + 0.3, 1.5, [
        { s: v.gateS, y: v.gateY, width: 2.8 },
      ]);
    } else {
      b.addBoundary("wall", v.gateS - 0.3, v.gateS + 0.3, rect.yMin - 4, rect.yMax + 4, 1.5, [
        { s: v.gateS, y: v.gateY, width: 2.8 },
      ]);
    }

    const dp = outwardFromDoor(door, 1.6);
    const doorNode = b.addNode(`door-${v.localId}`, dp.s, dp.y, "door", bld.id);
    const gateNode = b.addNode(`gate-${v.localId}`, v.gateS, v.gateY, "gate");
    b.addEdge(doorNode, gateNode);
    b.addEdge(gateNode, v.laneNode);

    b.addProp("tree", rect.sMin - 2, rect.yMin + 2, 0);
    b.addProp("tree", rect.sMax + 2, rect.yMax - 2, 0);
    b.addProp("planter", dp.s + (v.doorSide === "east" ? 0 : idx === 0 ? -2.2 : 2.2), dp.y + (v.doorSide === "east" ? 2.2 : 0), 0);
    if (idx === 0) {
      b.addNode("garden-v0", rect.sMax + 1.5, rect.yMax + 2.2, "garden");
      b.addEdge("garden-v0", doorNode);
    }
    if (idx === 1) {
      b.addNode("porch-v1", dp.s - 2.5, dp.y, "porch", bld.id);
      b.addEdge("porch-v1", doorNode);
    }
  });

  b.addProp("lamp", -73, 645, 0);
  b.addProp("lamp", -30, 645, 0);
  b.addProp("lamp", -73, 616, 0);
  b.addProp("lamp", -73, 688, 0);

  return Object.freeze({
    id,
    name: "Vesper Gardens",
    bounds,
    connectors: Object.freeze([
      freezeRect(-20, -7, 646, 654),
      freezeRect(-82, -74, 588, 602),
    ]),
    buildings: Object.freeze(b.buildings),
    surfaces: Object.freeze(b.surfaces),
    boundaries: Object.freeze(b.boundaries),
    props: Object.freeze(b.props),
    landmark: Object.freeze({ id, name: "Vesper Gardens", s: -50, y: 678 }),
    walkNodes: Object.freeze(b.walkNodes),
    walkEdges: Object.freeze(b.walkEdges),
  });
}

// ---------------------------------------------------------------------------
// 4. Vesper Mews (east of promenade, s 20..150, y 600..680)
//    Rowhouse mews + cottages; stadium hoarding sits immediately north (y 690..770)
// ---------------------------------------------------------------------------
function buildVesperMews() {
  const id = "vesper-mews";
  const b = createBuilder(id);
  const bounds = freezeBounds(20, 150, 600, 680);

  // Main east-west mews lane at y = 636..644
  b.addSurface("lane", 20, 142, 636, 644);
  // North-south mews court lane at s = 76..84
  b.addSurface("lane", 76, 84, 604, 676);
  // Connectors: west to promenade near s +8, south to Meridian's north edge (y 590)
  b.addSurface("path", 7, 20, 637.5, 642.5);
  b.addSurface("path", 77.5, 82.5, 588, 604);
  // Pocket green at east end
  b.addSurface("green", 118, 142, 610, 632);

  const palettes = ["brick", "ochre", "cream", "sage"];

  b.addNode("link-prom", 8, 640, "link");
  b.addNode("link-meridian", 80, 590, "link");
  b.addNode("j-west", 32, 640, "junction");
  b.addNode("j-mid", 80, 640, "junction");
  b.addNode("j-south", 80, 614, "junction");
  b.addNode("j-north", 80, 666, "junction");
  b.addNode("j-east", 126, 640, "junction");

  b.addEdge("link-prom", "j-west");
  b.addEdge("j-west", "j-mid");
  b.addEdge("j-mid", "j-east");
  b.addEdge("j-mid", "j-south");
  b.addEdge("j-south", "link-meridian");
  b.addEdge("j-mid", "j-north");

  // West mews rowhouses (north and south of y=640, running along y on s=56..66)
  const mewsRowYs = [608, 614, 620, 650, 656, 662];
  b.addSurface("yard", 46, 56, 606, 628);
  b.addSurface("yard", 46, 56, 648, 670);
  b.addBoundary("fence", 45.7, 46.3, 606, 628, 1.35, [{ s: 46, y: 617, width: 2.6 }]);
  b.addBoundary("fence", 45.7, 46.3, 648, 670, 1.35, [{ s: 46, y: 659, width: 2.6 }]);

  mewsRowYs.forEach((yMin, idx) => {
    const rect = { sMin: 56, sMax: 66, yMin, yMax: yMin + 6 };
    const door = makeDoorPos(rect, "east");
    const bld = b.addBuilding({
      localId: `row-w-${idx}`,
      style: "rowhouse",
      tiers: [{ rect, base: 0, height: 6.4 }],
      roof: { kind: "gable", ridgeAxis: "s", pitchHeight: 2.2 },
      door,
      palette: palettes[idx % palettes.length],
    });
    const dp = outwardFromDoor(door, 1.5);
    const doorNode = b.addNode(`door-rw-${idx}`, dp.s, dp.y, "door", bld.id);
    const laneNode = b.addNode(`ln-rw-${idx}`, 80, dp.y, "junction");
    b.addEdge(doorNode, laneNode);
    b.addEdge(laneNode, idx < 3 ? "j-south" : "j-north");
    if (idx % 2 === 0) b.addProp("mailbox", 67.4, yMin + 1.2, Math.PI * 0.5);
    if (idx % 3 === 0) b.addProp("bin", 54.6, yMin + 1.5, 0);
    if (idx === 1) b.addProp("washing-line", 51, yMin + 3, 0);
    if (idx === 4) b.addProp("bike", 67.8, yMin + 4.8, 0.25);
  });

  // East mews rowhouses (s = 94..104, facing west onto s=76..84 lane)
  const eastRowYs = [608, 614, 620, 650, 656, 662];
  eastRowYs.forEach((yMin, idx) => {
    const rect = { sMin: 94, sMax: 104, yMin, yMax: yMin + 6 };
    const door = makeDoorPos(rect, "west");
    const bld = b.addBuilding({
      localId: `row-e-${idx}`,
      style: "rowhouse",
      tiers: [{ rect, base: 0, height: 6.4 }],
      roof: { kind: "gable", ridgeAxis: "s", pitchHeight: 2.2 },
      door,
      palette: palettes[(idx + 2) % palettes.length],
    });
    const dp = outwardFromDoor(door, 1.5);
    const doorNode = b.addNode(`door-re-${idx}`, dp.s, dp.y, "door", bld.id);
    const laneNode = b.addNode(`ln-re-${idx}`, 80, dp.y, "junction");
    b.addEdge(doorNode, laneNode);
    b.addEdge(laneNode, idx < 3 ? "j-south" : "j-north");
    if (idx % 2 === 1) b.addProp("planter", 92.6, yMin + 4.8, 0);
  });

  // Cottages near the west entrance and east end
  const cottages = [
    { localId: "cot-nw", sMin: 24, yMin: 652, doorSide: "south", gateS: 28.5, gateY: 646, laneNode: "j-west" },
    { localId: "cot-sw", sMin: 24, yMin: 616, doorSide: "north", gateS: 28.5, gateY: 634, laneNode: "j-west" },
    { localId: "cot-mw", sMin: 38, yMin: 652, doorSide: "south", gateS: 42.5, gateY: 646, laneNode: "j-west" },
    { localId: "cot-msw", sMin: 38, yMin: 616, doorSide: "north", gateS: 42.5, gateY: 634, laneNode: "j-west" },
    { localId: "cot-ne", sMin: 122, yMin: 652, doorSide: "south", gateS: 126.5, gateY: 646, laneNode: "j-east" },
  ];
  cottages.forEach((c, idx) => {
    const rect = { sMin: c.sMin, sMax: c.sMin + 9, yMin: c.yMin, yMax: c.yMin + 8 };
    const door = makeDoorPos(rect, c.doorSide);
    const bld = b.addBuilding({
      localId: c.localId,
      style: "cottage",
      tiers: [{ rect, base: 0, height: 3.4 }],
      roof: { kind: "gable", ridgeAxis: "s", pitchHeight: 2.2 },
      door,
      palette: palettes[(idx + 1) % palettes.length],
    });
    b.addSurface("yard", rect.sMin - 1, rect.sMax + 1, Math.min(rect.yMin, c.gateY), Math.max(rect.yMax, c.gateY));
    b.addBoundary("fence", rect.sMin - 1, rect.sMax + 1, c.gateY - 0.25, c.gateY + 0.25, 1.05, [
      { s: c.gateS, y: c.gateY, width: 3.4 },
    ]);
    const dp = outwardFromDoor(door, 1.5);
    const doorNode = b.addNode(`door-${c.localId}`, dp.s, dp.y, "door", bld.id);
    const gateNode = b.addNode(`gate-${c.localId}`, c.gateS, c.gateY, "gate");
    b.addEdge(doorNode, gateNode);
    b.addEdge(gateNode, c.laneNode);
    b.addProp("tree", rect.sMax + 2, rect.yMin + 4, 0);
    if (idx === 0) {
      b.addNode("porch-cnw", dp.s + 2.2, dp.y, "porch", bld.id);
      b.addEdge("porch-cnw", doorNode);
    }
  });

  // East pocket green
  b.addNode("green-play", 130, 622, "play");
  b.addNode("green-garden", 136, 616, "garden");
  b.addEdge("j-east", "green-play");
  b.addEdge("green-play", "green-garden");
  b.addProp("bench", 124, 622, Math.PI * 0.5);
  b.addProp("tree", 138, 628, 0);
  b.addProp("tree", 122, 614, 0);
  b.addProp("shed", 139, 612, 0);
  // Street trees & lamps along Vesper Mews lanes
  for (const ts of [22, 50, 72, 90, 114, 134]) {
    b.addProp("tree", ts, 634.5, 0);
    b.addProp("tree", ts, 645.5, 0);
  }
  b.addProp("lamp", 75, 635, 0);
  b.addProp("lamp", 32, 635, 0);
  b.addProp("lamp", 116, 635, 0);
  b.addProp("lamp", 75, 666, 0);

  return Object.freeze({
    id,
    name: "Vesper Mews",
    bounds,
    connectors: Object.freeze([
      freezeRect(7, 20, 636, 644),
      freezeRect(76, 84, 588, 602),
    ]),
    buildings: Object.freeze(b.buildings),
    surfaces: Object.freeze(b.surfaces),
    boundaries: Object.freeze(b.boundaries),
    props: Object.freeze(b.props),
    landmark: Object.freeze({ id, name: "Vesper Mews", s: 80, y: 640 }),
    walkNodes: Object.freeze(b.walkNodes),
    walkEdges: Object.freeze(b.walkEdges),
  });
}

export const RESIDENTIAL_LAYOUTS = Object.freeze([
  buildOrchardRow(),
  buildCanalTerraces(),
  buildVesperGardens(),
  buildVesperMews(),
]);

export const RESIDENTIAL_NEIGHBOURHOODS = Object.freeze(
  RESIDENTIAL_LAYOUTS.map((l) =>
    Object.freeze({ id: l.id, name: l.name, bounds: l.bounds }),
  ),
);

const STOP_META = Object.freeze({
  "orchard-row": {
    color: 0xe8b57c,
    hint: "Take the west lane from Greenway Commons into Orchard Row.",
  },
  "canal-terraces": {
    color: 0x8ad6c0,
    hint: "Follow the farm service lane east past the canal to Canal Terraces.",
  },
  "vesper-gardens": {
    color: 0xc2d892,
    hint: "Head north past Meridian on the west side of the promenade into Vesper Gardens.",
  },
  "vesper-mews": {
    color: 0xe6a88c,
    hint: "Head north past Meridian on the east side of the promenade into Vesper Mews.",
  },
});

export const RESIDENTIAL_STOPS = Object.freeze(
  RESIDENTIAL_LAYOUTS.map((l) =>
    Object.freeze({
      id: l.landmark.id,
      name: l.landmark.name,
      theta: l.landmark.s / RADIUS,
      y: l.landmark.y,
      height: 0,
      color: STOP_META[l.id].color,
      radius: 10,
      minHeight: 0,
      maxHeight: 2,
      hint: STOP_META[l.id].hint,
    }),
  ),
);

export function neighbourhoodAt(s, y, margin = 0) {
  for (let i = 0; i < RESIDENTIAL_LAYOUTS.length; i++) {
    const l = RESIDENTIAL_LAYOUTS[i];
    const b = l.bounds;
    if (
      s >= b.minS - margin &&
      s <= b.maxS + margin &&
      y >= b.minY - margin &&
      y <= b.maxY + margin
    ) {
      return l;
    }
  }
  return null;
}

export function inNeighbourhoods(s, y, margin = 0) {
  return neighbourhoodAt(s, y, margin) !== null;
}

export function inNeighbourhoodOrConnector(s, y, margin = 0) {
  if (neighbourhoodAt(s, y, margin) !== null) return true;
  for (let i = 0; i < RESIDENTIAL_LAYOUTS.length; i++) {
    const connectors = RESIDENTIAL_LAYOUTS[i].connectors;
    for (let j = 0; j < connectors.length; j++) {
      const r = connectors[j];
      if (
        s >= r.sMin - margin &&
        s <= r.sMax + margin &&
        y >= r.yMin - margin &&
        y <= r.yMax + margin
      ) {
        return true;
      }
    }
  }
  return false;
}
