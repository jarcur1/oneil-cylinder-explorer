import {
  RADIUS,
  GREENWAY_PLACEMENT,
  MERIDIAN_PLACEMENT,
} from "./habitat.js";
import { TRAM_STOPS } from "./tram-layout.js";
import { MIDTOWN_LAYOUT } from "./midtown-layout.js";
import { RESIDENTIAL_LAYOUTS } from "./residential-layouts.js";

export const RESIDENTIAL_DISTRICTS = Object.freeze(RESIDENTIAL_LAYOUTS.map((l) => l.id));
export const DISTRICTS = Object.freeze(["meridian", "greenway", "midtown", ...RESIDENTIAL_DISTRICTS]);

// Authored pedestrian street networks for Meridian Civic District and Greenway Commons.
// All coordinates are in WORLD cylindrical arc metres (s = theta * RADIUS) and WORLD y.
// Derived from city-streets.js, city-tower.js, meridian-market.js, library-layout.js,
// service-layout.js, village.js, farm.js, delivery-layout.js, and tram-layout.js to keep
// clear of every building, planter, bench, lamp, tram mast/gantry, and canal/water edge.

const mY = (localY) => MERIDIAN_PLACEMENT.toWorldY(localY);
const gY = (localY) => GREENWAY_PLACEMENT.toWorldY(localY);

const tramStopById = new Map(TRAM_STOPS.map((stop) => [stop.id, stop]));
const tramWorldS = (stopId, fallbackS) => {
  const stop = tramStopById.get(stopId);
  return stop ? stop.theta * RADIUS : fallbackS;
};
const tramWorldY = (stopId, fallbackY) =>
  tramStopById.get(stopId)?.y ?? fallbackY;
// Riders queue beside the boarding pad, outside its 1 m clear zone.
const STOP_QUEUE_OFFSET = 2.2;

function makeNode(id, district, s, y, kind, extra = null) {
  const isPortal = kind === "door" || kind === "stop";
  const node = {
    id,
    district,
    s,
    y,
    height: 0,
    kind,
    portal: isPortal,
  };
  if (extra) Object.assign(node, extra);
  return Object.freeze(node);
}

const RAW_NODES = [
  // =========================================================================
  // MERIDIAN CIVIC DISTRICT (world y = localY + 455; bounds s[-100,120], y[375,590])
  // =========================================================================
  // Promenade spine (s = 0; clear corridor s in [-4.0, 3.6]; routing nodes only)
  makeNode("m-prom-south", "meridian", 0, mY(-76), "path", { label: "South Promenade" }),
  makeNode("m-prom-hsouth", "meridian", 0, mY(-62), "junction"),
  makeNode("m-prom-heast", "meridian", 0, mY(-45.5), "junction"),
  makeNode("m-prom-plaza-s", "meridian", 0, tramWorldY("tram-plaza", mY(-20)), "junction"),
  makeNode("m-stop-plaza", "meridian", tramWorldS("tram-plaza", 2.7), tramWorldY("tram-plaza", mY(-20)) - STOP_QUEUE_OFFSET, "stop", {
    stopId: "tram-plaza",
    label: "Meridian Plaza Tram Stop",
  }),
  makeNode("m-plaza-s", "meridian", 0, mY(-16.5), "plaza"),
  makeNode("m-plaza-c", "meridian", 0, mY(-5), "plaza"),
  makeNode("m-plaza-n", "meridian", 0, mY(5.8), "plaza"),
  makeNode("m-prom-work", "meridian", 0, mY(10.6), "junction"),
  makeNode("m-prom-mid", "meridian", 0, mY(26), "junction"),
  makeNode("m-prom-tower", "meridian", 0, tramWorldY("tram-tower", mY(40)), "junction"),
  makeNode("m-stop-tower", "meridian", tramWorldS("tram-tower", 2.7), tramWorldY("tram-tower", mY(40)) - STOP_QUEUE_OFFSET, "stop", {
    stopId: "tram-tower",
    label: "Civic Tower Tram Stop",
  }),
  makeNode("m-prom-sky", "meridian", 0, mY(63.4), "junction"),
  makeNode("m-prom-transit", "meridian", 0, mY(98), "junction"),
  makeNode("m-prom-north", "meridian", 0, mY(122), "path", { label: "North Promenade" }),

  // Civic Plaza ring & Library forecourt
  makeNode("m-plaza-sw", "meridian", -10.5, mY(-16.5), "plaza"),
  makeNode("m-plaza-w", "meridian", -11.5, mY(-5), "plaza"),
  makeNode("m-plaza-nw", "meridian", -10.5, mY(5.8), "plaza"),
  makeNode("m-lib-court", "meridian", -15.5, mY(-20.0), "path"),
  makeNode("m-door-library", "meridian", -22.4, mY(-20.0), "door", { label: "Civic Library Portico" }),
  makeNode("m-plaza-se", "meridian", 10.5, mY(-16.5), "plaza"),
  makeNode("m-plaza-e", "meridian", 18.0, mY(-5.5), "plaza"),
  makeNode("m-plaza-ne", "meridian", 12.0, mY(5.8), "plaza"),

  // Side streets, Market Lane, Civic Tower, Skywalk Lift & Transit Terminal
  makeNode("m-door-hsouth", "meridian", -26.5, mY(-62.0), "door", { label: "Commons Residences South" }),
  makeNode("m-heast-mid", "meridian", 12.0, mY(-45.5), "path"),
  makeNode("m-market-n", "meridian", 21.0, mY(-49.0), "junction"),
  makeNode("m-door-lantern", "meridian", 35.8, mY(-49.0), "door", { label: "Lantern Court Entrance" }),
  makeNode("m-market-mid", "meridian", 21.0, mY(-64.0), "path"),
  makeNode("m-market-s", "meridian", 21.0, mY(-77.5), "path", { label: "Meridian Market South" }),
  makeNode("m-east-corner", "meridian", 23.0, mY(-5.5), "junction"),
  makeNode("m-door-exchange", "meridian", 82.0, mY(-7.0), "door", { label: "Meridian Exchange" }),
  makeNode("m-east-st", "meridian", 23.0, mY(5.8), "junction"),
  makeNode("m-tower-turn", "meridian", 48.0, mY(5.8), "junction"),
  makeNode("m-tower-plaza", "meridian", 48.0, mY(15.0), "junction"),
  makeNode("m-door-tower", "meridian", 48.0, mY(21.8), "door", { label: "Civic Tower Lobby" }),
  makeNode("m-work-mid", "meridian", -25.0, mY(10.6), "path"),
  makeNode("m-door-workshop", "meridian", -70.0, mY(9.0), "door", { label: "Civic Workshop" }),
  makeNode("m-hnorth-mid", "meridian", -25.5, mY(63.4), "path"),
  makeNode("m-door-hnorth", "meridian", -29.9, mY(63.6), "door", { label: "Residential Quad 03" }),
  makeNode("m-sky-e", "meridian", 18.0, mY(62.8), "path"),
  makeNode("m-door-skywalk", "meridian", 18.0, mY(64.5), "door", { label: "Skywalk Street Lift" }),
  makeNode("m-transit-mid", "meridian", 22.0, mY(98), "path"),
  makeNode("m-transit-plaza", "meridian", 36.0, mY(98), "junction"),
  makeNode("m-door-transit", "meridian", 43.0, mY(98), "door", { label: "Meridian Transit Terminal" }),

  // =========================================================================
  // GREENWAY COMMONS (world y = localY - 220; bounds s[-90,145], y[-512,-330])
  // =========================================================================
  // Promenade spine (s = 0; clear corridor s in [-3.4, 3.4]; routing nodes only)
  makeNode("g-prom-gate", "greenway", 0, gY(-285), "path", { label: "Greenway Gateway" }),
  makeNode("g-prom-south", "greenway", 0, gY(-272), "junction"),
  makeNode("g-prom-pre-sq", "greenway", 0, gY(-257.5), "junction"),
  makeNode("g-prom-tram-mkt", "greenway", 0, tramWorldY("tram-market", gY(-250)), "junction"),
  makeNode("g-stop-market", "greenway", tramWorldS("tram-market", 2.7), tramWorldY("tram-market", gY(-250)) - STOP_QUEUE_OFFSET, "stop", {
    stopId: "tram-market",
    label: "Market Square Tram Stop",
  }),
  makeNode("g-sq-east-lane", "greenway", 0, gY(-245.8), "junction"),
  makeNode("g-sq-s", "greenway", 0, gY(-236), "plaza"),
  makeNode("g-sq-c", "greenway", 0, gY(-230), "plaza"),
  makeNode("g-sq-n", "greenway", 0, gY(-223), "plaza"),
  makeNode("g-prom-tram-gh", "greenway", 0, tramWorldY("tram-glasshouse", gY(-214)), "junction"),
  makeNode("g-stop-glasshouse", "greenway", tramWorldS("tram-glasshouse", 2.7), tramWorldY("tram-glasshouse", gY(-214)) - STOP_QUEUE_OFFSET, "stop", {
    stopId: "tram-glasshouse",
    label: "Glasshouse 01 Tram Stop",
  }),
  makeNode("g-prom-archives", "greenway", 0, gY(-206.5), "junction"),
  makeNode("g-prom-ceramics", "greenway", 0, gY(-189), "junction"),
  makeNode("g-prom-cross", "greenway", 0, gY(-174), "junction"),
  makeNode("g-prom-cider", "greenway", 0, gY(-151), "junction"),
  makeNode("g-prom-honey", "greenway", 0, gY(-145), "junction"),
  makeNode("g-prom-workshop", "greenway", 0, gY(-134.8), "junction"),
  makeNode("g-prom-north", "greenway", 0, gY(-124), "path", { label: "North Promenade Trail" }),

  // Market Square perimeter loop
  makeNode("g-sq-sw", "greenway", -8.5, gY(-236), "plaza"),
  makeNode("g-sq-nw", "greenway", -8.5, gY(-223), "plaza"),
  makeNode("g-sq-ne", "greenway", 8.5, gY(-223), "plaza"),
  makeNode("g-sq-se", "greenway", 8.5, gY(-236), "plaza"),

  // Village doors (leaf portals aligned 0.80m outside actual village.js entrances)
  makeNode("g-door-bakery", "greenway", -6.2, gY(-272.0), "door", { label: "Spindle Bakery & Cafe" }),
  makeNode("g-door-provisioner", "greenway", 8.2, gY(-272.0), "door", { label: "Outpost Provisioner" }),
  makeNode("g-door-apothecary", "greenway", -6.95, gY(-257.0), "door", { label: "Apothecary & Herbalist" }),
  makeNode("g-door-seedshop", "greenway", 8.45, gY(-257.9), "door", { label: "Seed & Tea Merchant" }),
  makeNode("g-tavern-approach", "greenway", -8.5, gY(-214.0), "path"),
  makeNode("g-door-tavern", "greenway", -13.0, gY(-210.3), "door", { label: "Meridian Tavern" }),
  makeNode("g-door-archives", "greenway", 8.45, gY(-205.0), "door", { label: "Botanical Archives" }),
  makeNode("g-door-ceramics", "greenway", -8.45, gY(-189.0), "door", { label: "Ceramics Studio" }),
  makeNode("g-door-cider", "greenway", -8.7, gY(-151.0), "door", { label: "Cider Press & Store" }),
  makeNode("g-door-honey", "greenway", 9.45, gY(-145.0), "door", { label: "Meadow Honey House" }),
  makeNode("g-door-workshop", "greenway", -9.45, gY(-132.4), "door", { label: "Horticultural Workshop" }),

  // Orchard crosslane & Overlook approach
  makeNode("g-orchard-mid", "greenway", -28.0, gY(-174), "path"),
  makeNode("g-orchard-turn", "greenway", -58.0, gY(-174), "junction"),
  makeNode("g-overlook-base", "greenway", -58.0, gY(-165), "path"),

  // Glasshouse 01 aisle (open see-through passage, routing nodes only) & Canal Bank Footpath
  makeNode("g-gh-south-jct", "greenway", 64.0, gY(-245.8), "junction"),
  makeNode("g-gh-south-door", "greenway", 64.0, gY(-232.0), "path", { label: "Glasshouse 01 South Arch" }),
  makeNode("g-gh-center", "greenway", 64.0, gY(-214.0), "plaza"),
  makeNode("g-gh-north-door", "greenway", 64.0, gY(-196.0), "path", { label: "Glasshouse 01 North Arch" }),
  makeNode("g-gh-north-jct", "greenway", 64.0, gY(-174.0), "junction"),
  makeNode("g-canal-south", "greenway", 106.2, gY(-245.8), "junction"),
  makeNode("g-canal-mid", "greenway", 106.2, gY(-210.0), "path"),
  makeNode("g-canal-north", "greenway", 106.2, gY(-174.0), "junction"),
];

function buildMidtownNetwork() {
  const mtNodes = [];
  const mtEdges = [];
  const mtSpots = [];
  const mtNodeById = new Map();
  const edgeKeys = new Set();
  const round2 = (v) => Math.round(v * 100) / 100;

  function addNode(id, s, y, kind, extra = null) {
    const node = makeNode(id, "midtown", round2(s), round2(y), kind, extra);
    mtNodes.push(node);
    mtNodeById.set(id, node);
    return node;
  }

  function addEdgeSpec(id, fromId, toId, width, kind) {
    if (fromId === toId) return;
    const key = fromId < toId ? `${fromId}|${toId}` : `${toId}|${fromId}`;
    if (edgeKeys.has(key)) return;
    edgeKeys.add(key);
    mtEdges.push({ id, fromId, toId, width, kind });
  }

  const blockById = new Map();
  const blockState = new Map();

  for (const block of MIDTOWN_LAYOUT.blocks) {
    blockById.set(block.id, block);
    const wr = block.walkRect;
    const sw = addNode(`mt-${block.id}-sw`, wr.sMin, wr.yMin, "junction");
    const se = addNode(`mt-${block.id}-se`, wr.sMax, wr.yMin, "junction");
    const ne = addNode(`mt-${block.id}-ne`, wr.sMax, wr.yMax, "junction");
    const nw = addNode(`mt-${block.id}-nw`, wr.sMin, wr.yMax, "junction");
    blockState.set(block.id, {
      block,
      corners: { sw: sw.id, se: se.id, ne: ne.id, nw: nw.id },
      sides: {
        south: [sw, se],
        north: [nw, ne],
        west: [sw, nw],
        east: [se, ne],
      },
      splitCounter: 0,
    });
  }

  function registerWalkPoint(blockId, rawS, rawY, kind = "junction") {
    const st = blockState.get(blockId);
    if (!st) throw new Error(`Unknown Midtown block ${blockId}`);
    const wr = st.block.walkRect;
    const s = Math.max(wr.sMin, Math.min(wr.sMax, rawS));
    const y = Math.max(wr.yMin, Math.min(wr.yMax, rawY));
    const dSouth = Math.abs(y - wr.yMin);
    const dNorth = Math.abs(y - wr.yMax);
    const dWest = Math.abs(s - wr.sMin);
    const dEast = Math.abs(s - wr.sMax);
    const minD = Math.min(dSouth, dNorth, dWest, dEast);
    const sideName =
      minD === dSouth
        ? "south"
        : minD === dNorth
          ? "north"
          : minD === dWest
            ? "west"
            : "east";
    const snappedS = sideName === "west" ? wr.sMin : sideName === "east" ? wr.sMax : round2(s);
    const snappedY = sideName === "south" ? wr.yMin : sideName === "north" ? wr.yMax : round2(y);
    const list = st.sides[sideName];
    for (let i = 0; i < list.length; i++) {
      if (Math.hypot(list[i].s - snappedS, list[i].y - snappedY) <= 0.15) {
        return list[i].id;
      }
    }
    const id = `mt-${blockId}-${sideName[0]}${st.splitCounter++}`;
    const node = addNode(id, snappedS, snappedY, kind);
    list.push(node);
    return id;
  }

  // 1. Register crossings and split the east-avenue y = 0 crossing at y = 2 for Central Station approach.
  let centralApproachId = null;
  const centralS = tramWorldS("tram-central", MIDTOWN_LAYOUT.stationPad.s);
  const centralY = tramWorldY("tram-central", MIDTOWN_LAYOUT.stationPad.y);
  const centralApproachY = centralY + 2.0;

  for (let i = 0; i < MIDTOWN_LAYOUT.crossings.length; i++) {
    const c = MIDTOWN_LAYOUT.crossings[i];
    const fromId = registerWalkPoint(c.fromBlock, c.from.s, c.from.y, "junction");
    const toId = registerWalkPoint(c.toBlock, c.to.s, c.to.y, "junction");
    const fromNode = mtNodeById.get(fromId);
    const toNode = mtNodeById.get(toId);
    const isEastAvenueCentralCrossing =
      centralApproachId === null &&
      Math.abs(fromNode.s - 10) < 0.25 &&
      Math.abs(toNode.s - 10) < 0.25 &&
      Math.min(fromNode.y, toNode.y) < centralApproachY &&
      Math.max(fromNode.y, toNode.y) > centralApproachY;

    if (isEastAvenueCentralCrossing) {
      const approachNode = addNode("mt-central-approach", fromNode.s, centralApproachY, "junction");
      centralApproachId = approachNode.id;
      addEdgeSpec(`mte-cross-${i}a`, fromId, centralApproachId, 3.4, "crossing");
      addEdgeSpec(`mte-cross-${i}b`, centralApproachId, toId, 3.4, "crossing");
    } else {
      const isAvenueCross = Math.abs(fromNode.s - toNode.s) > 15;
      addEdgeSpec(`mte-cross-${i}`, fromId, toId, isAvenueCross ? 3.4 : 3.0, "crossing");
    }
  }

  if (!centralApproachId) {
    throw new Error("Midtown layout is missing the east-avenue crossing past Central Station");
  }

  // 2. Central Station portal approached via y = 2 to (2.7, 2), avoiding the mast at (4.4, 0).
  addNode("mt-stop-central", centralS, centralApproachY, "stop", {
    stopId: "tram-central",
    label: "Central Station Tram Stop",
  });
  addEdgeSpec("mte-stop-central", centralApproachId, "mt-stop-central", 2.6, "access");
  mtSpots.push({
    id: "mt-tram-central-1",
    kind: "tram",
    s: centralS,
    y: centralApproachY + 0.45,
    heading: Math.PI / 2,
    nodeId: "mt-stop-central",
    extra: { stopId: "tram-central" },
  });
  mtSpots.push({
    id: "mt-tram-central-2",
    kind: "tram",
    s: centralS,
    y: centralApproachY - 0.4,
    heading: Math.PI / 2,
    nodeId: "mt-stop-central",
    extra: { stopId: "tram-central" },
  });

  // 3. Building door portals: tucked under the 0.55 m entrance canopy right against the facade,
  // clearing the podium collider (0.35 m test margin) while hiding spawns/retirements at the doorway.
  const DOOR_PORTAL_OFFSET = 0.38;
  const lotToBlock = new Map(MIDTOWN_LAYOUT.lots.map((lot) => [lot.id, lot.blockId]));
  for (const bldg of MIDTOWN_LAYOUT.buildings) {
    const blockId = lotToBlock.get(bldg.lotId);
    const block = blockById.get(blockId);
    if (!block) continue;
    const wr = block.walkRect;
    const { s: ds, y: dy, side } = bldg.door;
    let nx = 0;
    let ny = 0;
    let approachS = ds;
    let approachY = dy;
    if (side === "west") {
      nx = -1;
      approachS = wr.sMin;
    } else if (side === "east") {
      nx = 1;
      approachS = wr.sMax;
    } else if (side === "south") {
      ny = -1;
      approachY = wr.yMin;
    } else {
      ny = 1;
      approachY = wr.yMax;
    }
    const approachId = registerWalkPoint(blockId, approachS, approachY, "path");
    const doorId = `mt-door-${bldg.id}`;
    addNode(doorId, ds + nx * DOOR_PORTAL_OFFSET, dy + ny * DOOR_PORTAL_OFFSET, "door", {
      buildingId: bldg.id,
    });
    addEdgeSpec(`mte-door-${bldg.id}`, approachId, doorId, 2.2, "access");
  }

  // 4. Foundry Square interior plaza loop, seating spots, and social chat spots.
  const squareBlock = MIDTOWN_LAYOUT.blocks.find((b) => b.use === "square");
  if (squareBlock) {
    const wr = squareBlock.walkRect;
    const cx = round2((wr.sMin + wr.sMax) / 2);
    const cy = round2((wr.yMin + wr.yMax) / 2);
    const sqW = registerWalkPoint(squareBlock.id, wr.sMin, cy, "plaza");
    const sqE = registerWalkPoint(squareBlock.id, wr.sMax, cy, "plaza");
    const sqS = registerWalkPoint(squareBlock.id, cx, wr.yMin, "plaza");
    const sqN = registerWalkPoint(squareBlock.id, cx, wr.yMax, "plaza");

    const ringMinS = cx - 11;
    const ringMaxS = cx + 11;
    const ringMinY = cy - 11;
    const ringMaxY = cy + 11;
    const ringSpecs = [
      ["mt-sq-sw", ringMinS, ringMinY],
      ["mt-sq-s1", cx - 6, ringMinY],
      ["mt-sq-sc", cx, ringMinY],
      ["mt-sq-s2", cx + 6, ringMinY],
      ["mt-sq-se", ringMaxS, ringMinY],
      ["mt-sq-e1", ringMaxS, cy - 6],
      ["mt-sq-ec", ringMaxS, cy],
      ["mt-sq-e2", ringMaxS, cy + 6],
      ["mt-sq-ne", ringMaxS, ringMaxY],
      ["mt-sq-n2", cx + 6, ringMaxY],
      ["mt-sq-nc", cx, ringMaxY],
      ["mt-sq-n1", cx - 6, ringMaxY],
      ["mt-sq-nw", ringMinS, ringMaxY],
      ["mt-sq-w2", ringMinS, cy + 6],
      ["mt-sq-wc", ringMinS, cy],
      ["mt-sq-w1", ringMinS, cy - 6],
    ];
    for (const [id, rs, ry] of ringSpecs) {
      addNode(id, rs, ry, "plaza");
    }
    for (let i = 0; i < ringSpecs.length; i++) {
      const a = ringSpecs[i][0];
      const b = ringSpecs[(i + 1) % ringSpecs.length][0];
      addEdgeSpec(`mte-sq-ring-${i}`, a, b, 3.6, "plaza");
    }
    addEdgeSpec("mte-sq-spoke-w", sqW, "mt-sq-wc", 4.0, "plaza");
    addEdgeSpec("mte-sq-spoke-e", sqE, "mt-sq-ec", 4.0, "plaza");
    addEdgeSpec("mte-sq-spoke-s", sqS, "mt-sq-sc", 4.0, "plaza");
    addEdgeSpec("mte-sq-spoke-n", sqN, "mt-sq-nc", 4.0, "plaza");

    // Bench spots from Foundry Square bench props, anchored to aligned inner-ring nodes.
    const sr = squareBlock.rect;
    const squareBenches = MIDTOWN_LAYOUT.props.filter(
      (p) => p.kind === "bench" && p.s >= sr.sMin && p.s <= sr.sMax && p.y >= sr.yMin && p.y <= sr.yMax,
    );
    const ringNodeObjs = ringSpecs.map(([id]) => mtNodeById.get(id));
    for (let i = 0; i < squareBenches.length; i++) {
      const b = squareBenches[i];
      // Rendered bench uses makeRotationZ(b.heading), so its seat front (+Y local) faces (-sin, cos).
      const frontS = -Math.sin(b.heading);
      const frontY = Math.cos(b.heading);
      const seatS = round2(b.s + frontS * 0.65);
      const seatY = round2(b.y + frontY * 0.65);
      const sitterHeading = Math.atan2(frontS, frontY);
      let bestNode = ringNodeObjs[0];
      let bestDist = Infinity;
      for (const rn of ringNodeObjs) {
        const d = Math.hypot(rn.s - seatS, rn.y - seatY);
        if (d < bestDist) {
          bestDist = d;
          bestNode = rn;
        }
      }
      mtSpots.push({
        id: `mt-bench-sq-${i}`,
        kind: "bench",
        s: seatS,
        y: seatY,
        heading: sitterHeading,
        nodeId: bestNode.id,
        extra: { benchCenterS: b.s, benchCenterY: b.y },
      });
    }

    // Foundry Square social chat spots in open plaza corners.
    mtSpots.push(
      { id: "mt-chat-sq-sw", kind: "chat", s: cx - 8, y: cy - 8, heading: Math.PI / 4, nodeId: "mt-sq-w1", extra: { capacity: 3 } },
      { id: "mt-chat-sq-se", kind: "chat", s: cx + 8, y: cy - 8, heading: -Math.PI / 4, nodeId: "mt-sq-e1", extra: { capacity: 2 } },
      { id: "mt-chat-sq-ne", kind: "chat", s: cx + 8, y: cy + 8, heading: (-3 * Math.PI) / 4, nodeId: "mt-sq-e2", extra: { capacity: 3 } },
      { id: "mt-chat-sq-nw", kind: "chat", s: cx - 8, y: cy + 8, heading: (3 * Math.PI) / 4, nodeId: "mt-sq-w2", extra: { capacity: 2 } },
    );
  }

  // Central Station plaza social chat spots off the avenue sidewalks (outside |s| < 12).
  const plazaChatEastAnchor = registerWalkPoint("block-2-4", 10.0, 11.0, "plaza");
  const plazaChatWestAnchor = registerWalkPoint("block-1-3", -10.0, -11.0, "plaza");
  mtSpots.push(
    { id: "mt-chat-station-ne", kind: "chat", s: 14.5, y: 11.0, heading: -Math.PI / 2, nodeId: plazaChatEastAnchor, extra: { capacity: 3 } },
    { id: "mt-chat-station-sw", kind: "chat", s: -14.5, y: -11.0, heading: Math.PI / 2, nodeId: plazaChatWestAnchor, extra: { capacity: 2 } },
  );

  // 5. Connect each block's split walkRect perimeter edges into a closed loop.
  for (const st of blockState.values()) {
    const { block, sides } = st;
    const sideDefs = [
      ["south", sides.south, (a, b) => a.s - b.s],
      ["north", sides.north, (a, b) => a.s - b.s],
      ["west", sides.west, (a, b) => a.y - b.y],
      ["east", sides.east, (a, b) => a.y - b.y],
    ];
    for (const [sideName, list, cmp] of sideDefs) {
      list.sort(cmp);
      const isAvenueSide =
        (sideName === "west" && Math.abs(block.walkRect.sMin) <= 10.5) ||
        (sideName === "east" && Math.abs(block.walkRect.sMax) <= 10.5);
      const edgeWidth = isAvenueSide ? 3.4 : 2.6;
      for (let i = 0; i < list.length - 1; i++) {
        addEdgeSpec(`mte-${block.id}-${sideName[0]}${i}`, list[i].id, list[i + 1].id, edgeWidth, "sidewalk");
      }
    }
  }

  // 6. Build a connected closed jogging loop around the central avenue & Foundry Square.
  const routingAdj = new Map();
  for (const n of mtNodes) {
    if (!n.portal) routingAdj.set(n.id, []);
  }
  for (const e of mtEdges) {
    if (routingAdj.has(e.fromId) && routingAdj.has(e.toId)) {
      routingAdj.get(e.fromId).push(e.toId);
      routingAdj.get(e.toId).push(e.fromId);
    }
  }
  function findRoutingNodeAt(targetS, targetY) {
    let best = null;
    let bestD = Infinity;
    for (const n of mtNodes) {
      if (n.portal) continue;
      const d = Math.hypot(n.s - targetS, n.y - targetY);
      if (d < bestD) {
        bestD = d;
        best = n;
      }
    }
    if (!best || bestD > 0.25) {
      throw new Error(`Missing Midtown jog waypoint near (${targetS}, ${targetY})`);
    }
    return best.id;
  }
  function traceStraightLeg(fromId, toId) {
    const from = mtNodeById.get(fromId);
    const to = mtNodeById.get(toId);
    const sameS = Math.abs(from.s - to.s) < 0.2;
    const sameY = Math.abs(from.y - to.y) < 0.2;
    const minS = Math.min(from.s, to.s) - 0.2;
    const maxS = Math.max(from.s, to.s) + 0.2;
    const minY = Math.min(from.y, to.y) - 0.2;
    const maxY = Math.max(from.y, to.y) + 0.2;
    const queue = [fromId];
    const parent = new Map([[fromId, null]]);
    while (queue.length > 0) {
      const cur = queue.shift();
      if (cur === toId) break;
      for (const next of routingAdj.get(cur)) {
        if (parent.has(next)) continue;
        const nn = mtNodeById.get(next);
        if (nn.s < minS || nn.s > maxS || nn.y < minY || nn.y > maxY) continue;
        if (sameS && Math.abs(nn.s - from.s) > 0.2) continue;
        if (sameY && Math.abs(nn.y - from.y) > 0.2) continue;
        parent.set(next, cur);
        queue.push(next);
      }
    }
    if (!parent.has(toId)) {
      throw new Error(`Could not trace Midtown jog leg ${fromId} -> ${toId}`);
    }
    const path = [];
    for (let cur = toId; cur !== null; cur = parent.get(cur)) {
      path.push(cur);
    }
    path.reverse();
    return path;
  }

  const jogWaypoints = [
    findRoutingNodeAt(-10.0, -54.5),
    findRoutingNodeAt(10.0, -54.5),
    findRoutingNodeAt(10.0, 65.5),
    findRoutingNodeAt(65.5, 65.5),
    findRoutingNodeAt(65.5, 114.5),
    findRoutingNodeAt(10.0, 114.5),
    findRoutingNodeAt(10.0, 90.0),
    findRoutingNodeAt(-10.0, 90.0),
  ];
  const jogLoop = [];
  for (let i = 0; i < jogWaypoints.length; i++) {
    const leg = traceStraightLeg(jogWaypoints[i], jogWaypoints[(i + 1) % jogWaypoints.length]);
    for (let j = 0; j < leg.length - 1; j++) {
      jogLoop.push(leg[j]);
    }
  }

  return { nodes: mtNodes, edges: mtEdges, spots: mtSpots, jogLoop };
}

const MIDTOWN_NETWORK = buildMidtownNetwork();
RAW_NODES.push(...MIDTOWN_NETWORK.nodes);

function buildResidentialNetwork(layout) {
  const district = layout.id;
  const rawById = new Map(layout.walkNodes.map((n) => [n.id, n]));
  const rawAdj = new Map(layout.walkNodes.map((n) => [n.id, []]));
  for (const [a, b] of layout.walkEdges) {
    if (!rawById.has(a) || !rawById.has(b)) continue;
    rawAdj.get(a).push(b);
    rawAdj.get(b).push(a);
  }

  const resNodes = [];
  const emittedIds = new Set();
  const routingIds = new Set();
  const canonicalId = new Map();
  const routingByCoord = new Map();

  for (const n of layout.walkNodes) {
    if (n.role === "link" || n.role === "porch" || n.role === "garden") continue;
    if (n.role === "door") {
      canonicalId.set(n.id, n.id);
      resNodes.push(
        makeNode(n.id, district, n.s, n.y, "door", {
          buildingId: n.buildingId ?? null,
          residentialRole: "door",
        }),
      );
      emittedIds.add(n.id);
    } else {
      const coordKey = `${Math.round(n.s * 100)},${Math.round(n.y * 100)}`;
      if (routingByCoord.has(coordKey)) {
        canonicalId.set(n.id, routingByCoord.get(coordKey));
        continue;
      }
      routingByCoord.set(coordKey, n.id);
      canonicalId.set(n.id, n.id);
      resNodes.push(
        makeNode(n.id, district, n.s, n.y, "junction", {
          residentialRole: n.role,
        }),
      );
      emittedIds.add(n.id);
      routingIds.add(n.id);
    }
  }

  const resEdges = [];
  const edgeSeen = new Set();
  let edgeIdx = 0;
  for (const [rawA, rawB] of layout.walkEdges) {
    const a = canonicalId.get(rawA);
    const b = canonicalId.get(rawB);
    if (!a || !b || a === b || !emittedIds.has(a) || !emittedIds.has(b)) continue;
    const key = a < b ? `${a}|${b}` : `${b}|${a}`;
    if (edgeSeen.has(key)) continue;
    edgeSeen.add(key);
    const roleA = rawById.get(a).role;
    const roleB = rawById.get(b).role;
    const isDoor = roleA === "door" || roleB === "door";
    const isGate = roleA === "gate" || roleB === "gate";
    resEdges.push({
      id: `${district}-e-${edgeIdx++}`,
      fromId: a,
      toId: b,
      width: isDoor || isGate ? 0.7 : 1.6,
      kind: isDoor ? "door" : "lane",
    });
  }

  function findAnchorRoutingId(startId) {
    const mapped = canonicalId.get(startId);
    if (mapped && routingIds.has(mapped)) return mapped;
    const visited = new Set([startId]);
    const queue = [startId];
    while (queue.length > 0) {
      const cur = queue.shift();
      for (const next of rawAdj.get(cur) ?? []) {
        if (visited.has(next)) continue;
        const nextMapped = canonicalId.get(next);
        if (nextMapped && routingIds.has(nextMapped)) return nextMapped;
        visited.add(next);
        queue.push(next);
      }
    }
    return null;
  }

  const resSpots = [];
  let porchIdx = 0;
  let gateIdx = 0;
  let playIdx = 0;
  let gardenIdx = 0;

  for (const n of layout.walkNodes) {
    if (n.role === "porch") {
      const anchorId = findAnchorRoutingId(n.id);
      if (!anchorId) continue;
      const anchor = rawById.get(anchorId);
      const heading = Math.atan2(anchor.s - n.s, anchor.y - n.y);
      resSpots.push({
        id: `${district}-porch-${porchIdx++}`,
        district,
        kind: "bench",
        s: n.s,
        y: n.y,
        heading,
        nodeId: anchorId,
        extra: { residentialRole: "porch" },
      });
    } else if (n.role === "gate") {
      const anchorId = canonicalId.get(n.id) ?? n.id;
      const neighbors = (rawAdj.get(n.id) ?? [])
        .map((id) => canonicalId.get(id))
        .filter((id) => id && id !== anchorId && routingIds.has(id));
      const ref = neighbors.length > 0 ? rawById.get(neighbors[0]) : null;
      const heading = ref ? Math.atan2(ref.s - n.s, ref.y - n.y) : 0;
      resSpots.push({
        id: `${district}-gate-${gateIdx++}`,
        district,
        kind: "chat",
        s: n.s,
        y: n.y,
        heading,
        nodeId: anchorId,
        extra: { residentialRole: "gate" },
      });
    } else if (n.role === "play") {
      const anchorId = canonicalId.get(n.id) ?? n.id;
      resSpots.push({
        id: `${district}-play-${playIdx++}`,
        district,
        kind: "play",
        s: n.s,
        y: n.y,
        heading: 0,
        nodeId: anchorId,
        extra: { residentialRole: "play" },
      });
    } else if (n.role === "garden") {
      const anchorId = findAnchorRoutingId(n.id);
      if (!anchorId) continue;
      const anchor = rawById.get(anchorId);
      const heading = Math.atan2(anchor.s - n.s, anchor.y - n.y);
      resSpots.push({
        id: `${district}-garden-${gardenIdx++}`,
        district,
        kind: "garden",
        s: n.s,
        y: n.y,
        heading,
        nodeId: anchorId,
        extra: { residentialRole: "garden" },
      });
    }
  }

  return { nodes: resNodes, edges: resEdges, spots: resSpots };
}

const RESIDENTIAL_NETWORKS = RESIDENTIAL_LAYOUTS.map((layout) => buildResidentialNetwork(layout));
for (const net of RESIDENTIAL_NETWORKS) {
  RAW_NODES.push(...net.nodes);
}

export const nodes = Object.freeze(RAW_NODES);
export const portals = Object.freeze(RAW_NODES.filter((node) => node.portal));
export const routingNodes = Object.freeze(RAW_NODES.filter((node) => !node.portal));

const nodeMap = new Map(nodes.map((node) => [node.id, node]));

function makeEdge(id, fromId, toId, width, kind) {
  const from = nodeMap.get(fromId);
  const to = nodeMap.get(toId);
  if (!from || !to) {
    throw new Error(`Invalid crowd edge ${id}: missing node ${fromId} or ${toId}`);
  }
  if (from.district !== to.district) {
    throw new Error(`Cross-district crowd edge ${id} is not permitted`);
  }
  const length = Math.hypot(to.s - from.s, to.y - from.y);
  return Object.freeze({
    id,
    district: from.district,
    from: fromId,
    to: toId,
    width,
    kind,
    length,
  });
}

const RAW_EDGES = [
  // =========================================================================
  // MERIDIAN EDGES
  // =========================================================================
  // Promenade spine
  makeEdge("me-prom-01", "m-prom-south", "m-prom-hsouth", 6.0, "promenade"),
  makeEdge("me-prom-02", "m-prom-hsouth", "m-prom-heast", 6.0, "promenade"),
  makeEdge("me-prom-03", "m-prom-heast", "m-prom-plaza-s", 6.0, "promenade"),
  makeEdge("me-prom-04", "m-prom-plaza-s", "m-plaza-s", 6.0, "promenade"),
  makeEdge("me-prom-05", "m-plaza-s", "m-plaza-c", 6.0, "plaza"),
  makeEdge("me-prom-06", "m-plaza-c", "m-plaza-n", 6.0, "plaza"),
  makeEdge("me-prom-07", "m-plaza-n", "m-prom-work", 6.0, "promenade"),
  makeEdge("me-prom-08", "m-prom-work", "m-prom-mid", 6.0, "promenade"),
  makeEdge("me-prom-09", "m-prom-mid", "m-prom-tower", 6.0, "promenade"),
  makeEdge("me-prom-10", "m-prom-tower", "m-prom-sky", 6.0, "promenade"),
  makeEdge("me-prom-11", "m-prom-sky", "m-prom-transit", 6.0, "promenade"),
  makeEdge("me-prom-12", "m-prom-transit", "m-prom-north", 6.0, "promenade"),

  // Tram stop spurs
  makeEdge("me-stop-plaza", "m-prom-plaza-s", "m-stop-plaza", 2.4, "access"),
  makeEdge("me-stop-tower", "m-prom-tower", "m-stop-tower", 2.4, "access"),

  // Plaza west loop & Library approach
  makeEdge("me-plaza-sw1", "m-plaza-s", "m-plaza-sw", 4.5, "plaza"),
  makeEdge("me-plaza-sw2", "m-plaza-sw", "m-plaza-w", 4.5, "plaza"),
  makeEdge("me-plaza-nw1", "m-plaza-w", "m-plaza-nw", 4.5, "plaza"),
  makeEdge("me-plaza-nw2", "m-plaza-nw", "m-plaza-n", 4.5, "plaza"),
  makeEdge("me-lib-1", "m-plaza-sw", "m-lib-court", 3.0, "access"),
  makeEdge("me-lib-2", "m-lib-court", "m-door-library", 3.0, "access"),

  // Plaza east loop & Civic Tower / Exchange
  makeEdge("me-plaza-se1", "m-plaza-s", "m-plaza-se", 4.5, "plaza"),
  makeEdge("me-plaza-se2", "m-plaza-se", "m-plaza-e", 3.2, "plaza"),
  makeEdge("me-plaza-e2", "m-plaza-e", "m-east-corner", 4.0, "street"),
  makeEdge("me-east-link", "m-east-corner", "m-east-st", 4.0, "street"),
  makeEdge("me-plaza-ne1", "m-plaza-n", "m-plaza-ne", 2.8, "plaza"),
  makeEdge("me-plaza-ne2", "m-plaza-ne", "m-east-st", 2.8, "street"),
  makeEdge("me-east-tower1", "m-east-st", "m-tower-turn", 4.5, "street"),
  makeEdge("me-east-tower2", "m-tower-turn", "m-tower-plaza", 4.5, "street"),
  makeEdge("me-east-tower3", "m-tower-plaza", "m-door-tower", 4.5, "access"),
  makeEdge("me-exchange", "m-east-corner", "m-door-exchange", 4.5, "street"),

  // Side streets & Meridian Market Lane
  makeEdge("me-hsouth", "m-prom-hsouth", "m-door-hsouth", 4.0, "street"),
  makeEdge("me-heast-1", "m-prom-heast", "m-heast-mid", 4.0, "street"),
  makeEdge("me-heast-2", "m-heast-mid", "m-market-n", 4.0, "street"),
  makeEdge("me-lantern", "m-market-n", "m-door-lantern", 4.0, "street"),
  makeEdge("me-market-1", "m-market-n", "m-market-mid", 3.2, "lane"),
  makeEdge("me-market-2", "m-market-mid", "m-market-s", 3.2, "lane"),
  makeEdge("me-work-1", "m-prom-work", "m-work-mid", 3.6, "street"),
  makeEdge("me-work-2", "m-work-mid", "m-door-workshop", 4.0, "street"),
  makeEdge("me-hnorth-1", "m-prom-sky", "m-hnorth-mid", 2.4, "street"),
  makeEdge("me-hnorth-2", "m-hnorth-mid", "m-door-hnorth", 2.0, "access"),
  makeEdge("me-sky-1", "m-prom-sky", "m-sky-e", 2.2, "street"),
  makeEdge("me-sky-2", "m-sky-e", "m-door-skywalk", 1.8, "access"),
  makeEdge("me-transit-1", "m-prom-transit", "m-transit-mid", 5.0, "street"),
  makeEdge("me-transit-2", "m-transit-mid", "m-transit-plaza", 5.0, "street"),
  makeEdge("me-transit-3", "m-transit-plaza", "m-door-transit", 5.0, "access"),

  // =========================================================================
  // GREENWAY EDGES
  // =========================================================================
  // Promenade spine
  makeEdge("ge-prom-01", "g-prom-gate", "g-prom-south", 5.4, "promenade"),
  makeEdge("ge-prom-02", "g-prom-south", "g-prom-pre-sq", 5.4, "promenade"),
  makeEdge("ge-prom-03", "g-prom-pre-sq", "g-prom-tram-mkt", 5.4, "promenade"),
  makeEdge("ge-prom-04", "g-prom-tram-mkt", "g-sq-east-lane", 5.4, "promenade"),
  makeEdge("ge-prom-05", "g-sq-east-lane", "g-sq-s", 5.4, "promenade"),
  makeEdge("ge-prom-06", "g-sq-s", "g-sq-c", 6.0, "plaza"),
  makeEdge("ge-prom-07", "g-sq-c", "g-sq-n", 6.0, "plaza"),
  makeEdge("ge-prom-08", "g-sq-n", "g-prom-tram-gh", 5.4, "promenade"),
  makeEdge("ge-prom-09", "g-prom-tram-gh", "g-prom-archives", 5.4, "promenade"),
  makeEdge("ge-prom-10", "g-prom-archives", "g-prom-ceramics", 5.4, "promenade"),
  makeEdge("ge-prom-11", "g-prom-ceramics", "g-prom-cross", 5.4, "promenade"),
  makeEdge("ge-prom-12", "g-prom-cross", "g-prom-cider", 5.4, "promenade"),
  makeEdge("ge-prom-13", "g-prom-cider", "g-prom-honey", 5.4, "promenade"),
  makeEdge("ge-prom-14", "g-prom-honey", "g-prom-workshop", 5.4, "promenade"),
  makeEdge("ge-prom-15", "g-prom-workshop", "g-prom-north", 5.4, "promenade"),

  // Tram stop spurs
  makeEdge("ge-stop-mkt", "g-prom-tram-mkt", "g-stop-market", 2.4, "access"),
  makeEdge("ge-stop-gh", "g-prom-tram-gh", "g-stop-glasshouse", 2.4, "access"),

  // Market Square loop
  makeEdge("ge-sq-sw1", "g-sq-s", "g-sq-sw", 4.5, "plaza"),
  makeEdge("ge-sq-w", "g-sq-sw", "g-sq-nw", 4.5, "plaza"),
  makeEdge("ge-sq-nw1", "g-sq-nw", "g-sq-n", 4.5, "plaza"),
  makeEdge("ge-sq-ne1", "g-sq-n", "g-sq-ne", 4.5, "plaza"),
  makeEdge("ge-sq-e", "g-sq-ne", "g-sq-se", 4.5, "plaza"),
  makeEdge("ge-sq-se1", "g-sq-se", "g-sq-s", 4.5, "plaza"),

  // Village doors
  makeEdge("ge-door-bakery", "g-prom-south", "g-door-bakery", 2.6, "access"),
  makeEdge("ge-door-prov", "g-prom-south", "g-door-provisioner", 2.6, "access"),
  makeEdge("ge-door-apoth", "g-prom-pre-sq", "g-door-apothecary", 2.6, "access"),
  makeEdge("ge-door-seed", "g-prom-pre-sq", "g-door-seedshop", 2.6, "access"),
  makeEdge("ge-tavern-1", "g-prom-tram-gh", "g-tavern-approach", 3.6, "lane"),
  makeEdge("ge-tavern-2", "g-tavern-approach", "g-door-tavern", 2.8, "access"),
  makeEdge("ge-door-arch", "g-prom-archives", "g-door-archives", 2.6, "access"),
  makeEdge("ge-door-ceram", "g-prom-ceramics", "g-door-ceramics", 2.6, "access"),
  makeEdge("ge-door-cider", "g-prom-cider", "g-door-cider", 2.6, "access"),
  makeEdge("ge-door-honey", "g-prom-honey", "g-door-honey", 2.6, "access"),
  makeEdge("ge-door-work", "g-prom-workshop", "g-door-workshop", 2.6, "access"),

  // Orchard crosslane & Overlook approach
  makeEdge("ge-orch-1", "g-prom-cross", "g-orchard-mid", 4.4, "lane"),
  makeEdge("ge-orch-2", "g-orchard-mid", "g-orchard-turn", 4.4, "lane"),
  makeEdge("ge-orch-3", "g-orchard-turn", "g-overlook-base", 4.0, "lane"),

  // Farm East Service Lane, Glasshouse 01 central aisle, North Crosslane, Canal Footpath
  makeEdge("ge-east-1", "g-sq-east-lane", "g-gh-south-jct", 4.2, "lane"),
  makeEdge("ge-east-2", "g-gh-south-jct", "g-canal-south", 4.0, "lane"),
  makeEdge("ge-gh-1", "g-gh-south-jct", "g-gh-south-door", 3.6, "lane"),
  makeEdge("ge-gh-2", "g-gh-south-door", "g-gh-center", 3.2, "lane"),
  makeEdge("ge-gh-3", "g-gh-center", "g-gh-north-door", 3.2, "lane"),
  makeEdge("ge-gh-4", "g-gh-north-door", "g-gh-north-jct", 3.6, "lane"),
  makeEdge("ge-ncross-1", "g-prom-cross", "g-gh-north-jct", 4.4, "lane"),
  makeEdge("ge-ncross-2", "g-gh-north-jct", "g-canal-north", 4.0, "lane"),
  makeEdge("ge-canal-1", "g-canal-south", "g-canal-mid", 2.0, "jog"),
  makeEdge("ge-canal-2", "g-canal-mid", "g-canal-north", 2.0, "jog"),
  ...MIDTOWN_NETWORK.edges.map((e) => makeEdge(e.id, e.fromId, e.toId, e.width, e.kind)),
  ...RESIDENTIAL_NETWORKS.flatMap((net) =>
    net.edges.map((e) => makeEdge(e.id, e.fromId, e.toId, e.width, e.kind)),
  ),
];
export const edges = Object.freeze(RAW_EDGES);

function makeSpot(id, district, kind, s, y, heading, nodeId, extra = null) {
  const node = nodeMap.get(nodeId);
  if (!node || node.district !== district) {
    throw new Error(`Invalid crowd spot ${id}: invalid nodeId ${nodeId}`);
  }
  const spot = {
    id,
    district,
    kind,
    s,
    y,
    height: 0,
    heading,
    nodeId,
  };
  if (extra) Object.assign(spot, extra);
  return Object.freeze(spot);
}

const RAW_SPOTS = [
  // =========================================================================
  // MERIDIAN BENCH SPOTS (0.50m in front of bench center; bench backrest on +Y)
  // =========================================================================
  makeSpot("m-bench-prom-sw1", "meridian", "bench", -6.8, mY(-64.5), Math.PI, "m-prom-hsouth", {
    benchCenterS: -6.8,
    benchCenterY: mY(-64),
  }),
  makeSpot("m-bench-prom-se1", "meridian", "bench", 6.8, mY(-42.5), Math.PI, "m-prom-heast", {
    benchCenterS: 6.8,
    benchCenterY: mY(-42),
  }),
  makeSpot("m-bench-prom-sw2", "meridian", "bench", -6.8, mY(-26.5), Math.PI, "m-prom-plaza-s", {
    benchCenterS: -6.8,
    benchCenterY: mY(-26),
  }),
  makeSpot("m-bench-plaza-sw", "meridian", "bench", -15.0, mY(-14.5), Math.PI, "m-plaza-sw", {
    benchCenterS: -15.0,
    benchCenterY: mY(-14),
  }),
  makeSpot("m-bench-plaza-nw", "meridian", "bench", -15.0, mY(3.5), Math.PI, "m-plaza-nw", {
    benchCenterS: -15.0,
    benchCenterY: mY(4),
  }),
  makeSpot("m-bench-plaza-se", "meridian", "bench", 15.0, mY(-14.5), Math.PI, "m-plaza-se", {
    benchCenterS: 15.0,
    benchCenterY: mY(-14),
  }),
  makeSpot("m-bench-plaza-ne", "meridian", "bench", 15.0, mY(3.5), Math.PI, "m-plaza-ne", {
    benchCenterS: 15.0,
    benchCenterY: mY(4),
  }),
  makeSpot("m-bench-prom-ne2", "meridian", "bench", 6.8, mY(77.5), Math.PI, "m-prom-sky", {
    benchCenterS: 6.8,
    benchCenterY: mY(78),
  }),
  makeSpot("m-bench-prom-nw1", "meridian", "bench", -6.8, mY(45.5), Math.PI, "m-prom-tower", {
    benchCenterS: -6.8,
    benchCenterY: mY(46),
  }),
  makeSpot("m-bench-prom-ne1", "meridian", "bench", 6.8, mY(45.5), Math.PI, "m-prom-tower", {
    benchCenterS: 6.8,
    benchCenterY: mY(46),
  }),
  makeSpot("m-bench-prom-nw2", "meridian", "bench", -6.8, mY(77.5), Math.PI, "m-prom-sky", {
    benchCenterS: -6.8,
    benchCenterY: mY(78),
  }),
  makeSpot("m-bench-transit-s", "meridian", "bench", 35.0, mY(91.5), Math.PI, "m-transit-mid", {
    benchCenterS: 35.0,
    benchCenterY: mY(92),
  }),

  // MERIDIAN CHAT SPOTS
  makeSpot("m-chat-plaza-w", "meridian", "chat", -6.5, mY(-11.5), 0, "m-plaza-sw", { capacity: 3 }),
  makeSpot("m-chat-plaza-ne", "meridian", "chat", 6.5, mY(2.0), Math.PI, "m-plaza-n", { capacity: 3 }),
  makeSpot("m-chat-market-cafe", "meridian", "chat", 22.0, mY(-58.0), Math.PI / 2, "m-market-mid", { capacity: 2 }),
  makeSpot("m-chat-market-produce", "meridian", "chat", 22.0, mY(-75.0), Math.PI / 2, "m-market-s", { capacity: 2 }),
  makeSpot("m-chat-tower", "meridian", "chat", 46.2, mY(14.5), 0, "m-tower-plaza", { capacity: 2 }),
  makeSpot("m-chat-transit", "meridian", "chat", 36.0, mY(98.5), Math.PI / 2, "m-transit-plaza", { capacity: 3 }),

  // MERIDIAN TRAM WAITING SPOTS
  makeSpot("m-tram-plaza-1", "meridian", "tram", tramWorldS("tram-plaza", 2.7), tramWorldY("tram-plaza", mY(-20)) - STOP_QUEUE_OFFSET + 0.5, Math.PI / 2, "m-stop-plaza", {
    stopId: "tram-plaza",
  }),
  makeSpot("m-tram-plaza-2", "meridian", "tram", tramWorldS("tram-plaza", 2.7), tramWorldY("tram-plaza", mY(-20)) - STOP_QUEUE_OFFSET - 0.5, Math.PI / 2, "m-stop-plaza", {
    stopId: "tram-plaza",
  }),
  makeSpot("m-tram-tower-1", "meridian", "tram", tramWorldS("tram-tower", 2.7), tramWorldY("tram-tower", mY(40)) - STOP_QUEUE_OFFSET + 0.5, Math.PI / 2, "m-stop-tower", {
    stopId: "tram-tower",
  }),
  makeSpot("m-tram-tower-2", "meridian", "tram", tramWorldS("tram-tower", 2.7), tramWorldY("tram-tower", mY(40)) - STOP_QUEUE_OFFSET - 0.5, Math.PI / 2, "m-stop-tower", {
    stopId: "tram-tower",
  }),

  // =========================================================================
  // GREENWAY BENCH SPOTS (0.50m on open square-facing side of bench center)
  // =========================================================================
  makeSpot("g-bench-sq-w", "greenway", "bench", -12.5, gY(-230.5), 0, "g-sq-sw", {
    benchCenterS: -12.5,
    benchCenterY: gY(-231.0),
  }),
  makeSpot("g-bench-sq-nw", "greenway", "bench", -5.8, gY(-219.0), Math.PI, "g-sq-nw", {
    benchCenterS: -5.8,
    benchCenterY: gY(-218.5),
  }),
  makeSpot("g-bench-sq-ne", "greenway", "bench", 5.8, gY(-219.0), Math.PI, "g-sq-ne", {
    benchCenterS: 5.8,
    benchCenterY: gY(-218.5),
  }),
  makeSpot("g-bench-sq-e", "greenway", "bench", 12.5, gY(-226.5), Math.PI, "g-sq-se", {
    benchCenterS: 12.5,
    benchCenterY: gY(-226.0),
  }),

  // GREENWAY CHAT SPOTS
  makeSpot("g-chat-sq-sw", "greenway", "chat", -6.0, gY(-232.0), Math.PI / 2, "g-sq-sw", { capacity: 3 }),
  makeSpot("g-chat-sq-ne", "greenway", "chat", 6.0, gY(-227.0), -Math.PI / 2, "g-sq-ne", { capacity: 2 }),
  makeSpot("g-chat-gh", "greenway", "chat", 64.0, gY(-214.0), 0, "g-gh-center", { capacity: 2 }),
  makeSpot("g-chat-bakery", "greenway", "chat", -4.2, gY(-270.0), Math.PI / 2, "g-prom-south", { capacity: 2 }),

  // GREENWAY TRAM WAITING SPOTS
  makeSpot("g-tram-mkt-1", "greenway", "tram", tramWorldS("tram-market", 2.7), tramWorldY("tram-market", gY(-250)) - STOP_QUEUE_OFFSET + 0.5, Math.PI / 2, "g-stop-market", {
    stopId: "tram-market",
  }),
  makeSpot("g-tram-mkt-2", "greenway", "tram", tramWorldS("tram-market", 2.7), tramWorldY("tram-market", gY(-250)) - STOP_QUEUE_OFFSET - 0.5, Math.PI / 2, "g-stop-market", {
    stopId: "tram-market",
  }),
  makeSpot("g-tram-gh-1", "greenway", "tram", tramWorldS("tram-glasshouse", 2.7), tramWorldY("tram-glasshouse", gY(-214)) - STOP_QUEUE_OFFSET + 0.5, Math.PI / 2, "g-stop-glasshouse", {
    stopId: "tram-glasshouse",
  }),
  makeSpot("g-tram-gh-2", "greenway", "tram", tramWorldS("tram-glasshouse", 2.7), tramWorldY("tram-glasshouse", gY(-214)) - STOP_QUEUE_OFFSET - 0.5, Math.PI / 2, "g-stop-glasshouse", {
    stopId: "tram-glasshouse",
  }),
  ...MIDTOWN_NETWORK.spots.map((sp) => makeSpot(sp.id, "midtown", sp.kind, sp.s, sp.y, sp.heading, sp.nodeId, sp.extra)),
  ...RESIDENTIAL_NETWORKS.flatMap((net) =>
    net.spots.map((sp) => makeSpot(sp.id, sp.district, sp.kind, sp.s, sp.y, sp.heading, sp.nodeId, sp.extra)),
  ),
];
export const spots = Object.freeze(RAW_SPOTS);

// Dedicated continuous closed jogging circuits per district (every consecutive pair is an authored edge)
export const JOG_LOOPS = Object.freeze({
  meridian: Object.freeze([
    "m-plaza-s",
    "m-plaza-sw",
    "m-plaza-w",
    "m-plaza-nw",
    "m-plaza-n",
    "m-plaza-ne",
    "m-east-st",
    "m-east-corner",
    "m-plaza-e",
    "m-plaza-se",
  ]),
  greenway: Object.freeze([
    "g-sq-east-lane",
    "g-gh-south-jct",
    "g-canal-south",
    "g-canal-mid",
    "g-canal-north",
    "g-gh-north-jct",
    "g-prom-cross",
    "g-prom-ceramics",
    "g-prom-archives",
    "g-prom-tram-gh",
    "g-sq-n",
    "g-sq-c",
    "g-sq-s",
  ]),
  midtown: Object.freeze(MIDTOWN_NETWORK.jogLoop),
});

export const CROWD_WORLD_RADIUS = RADIUS;

export function getNodeById(id) {
  return nodeMap.get(id) ?? null;
}
