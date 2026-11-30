import { RADIUS } from "./habitat.js";

export const MIDTOWN_NAME = "Midtown";

export const MIDTOWN_BOUNDS = Object.freeze({
  minS: -120,
  maxS: 120,
  minY: -240,
  maxY: 240,
});

export const MIDTOWN_RESERVATIONS = Object.freeze({
  avenueClearHalfS: 12,
  stationPlaza: Object.freeze({ sMin: -24, sMax: 24, yMin: -18, yMax: 18 }),
  foundrySquare: Object.freeze({ sMin: 60, sMax: 120, yMin: 60, yMax: 120 }),
  foundryCenter: Object.freeze({ s: 90, y: 90 }),
});

export const BUILDING_STYLES = Object.freeze([
  "row-shops",
  "apartments",
  "workshop",
  "library",
  "offices",
  "stepped-tower",
]);

export const MIDTOWN_STOPS = Object.freeze([
  Object.freeze({
    id: "midtown-foundry",
    name: "Foundry Square",
    theta: 90 / RADIUS,
    y: 90,
    height: 0,
    color: 0xe6a85c,
    radius: 14,
    minHeight: 0,
    maxHeight: 2,
    hint: "Walk north from Central Station along the Midtown avenue, then turn east along the y = 60 street to Foundry Square.",
  }),
]);

// Deterministic PRNG (Mulberry32) so layout generation never drifts across runs.
function createRng(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function round2(v) {
  return Math.round(v * 100) / 100;
}

function freezeRect(sMin, sMax, yMin, yMax) {
  return Object.freeze({
    sMin: round2(sMin),
    sMax: round2(sMax),
    yMin: round2(yMin),
    yMax: round2(yMax),
  });
}

function freezePoint(s, y) {
  return Object.freeze({ s: round2(s), y: round2(y) });
}

function rectIntersects(a, b, margin = 0) {
  return (
    a.sMin < b.sMax + margin &&
    a.sMax > b.sMin - margin &&
    a.yMin < b.yMax + margin &&
    a.yMax > b.yMin - margin
  );
}

function pointInRect(s, y, r, margin = 0) {
  return (
    s >= r.sMin - margin &&
    s <= r.sMax + margin &&
    y >= r.yMin - margin &&
    y <= r.yMax + margin
  );
}

function buildStreets() {
  const streets = [];
  const nsSpecs = [
    { id: "street-ns-w2", s: -120, width: 8, sidewalkWidth: 3 },
    { id: "street-ns-w1", s: -60, width: 8, sidewalkWidth: 3 },
    { id: "avenue-line01", s: 0, width: 16, sidewalkWidth: 4 },
    { id: "street-ns-e1", s: 60, width: 8, sidewalkWidth: 3 },
    { id: "street-ns-e2", s: 120, width: 8, sidewalkWidth: 3 },
  ];
  for (const st of nsSpecs) {
    streets.push(
      Object.freeze({
        id: st.id,
        from: freezePoint(st.s, -240),
        to: freezePoint(st.s, 240),
        width: st.width,
        sidewalkWidth: st.sidewalkWidth,
      }),
    );
  }
  for (let row = 0; row <= 8; row++) {
    const y = -240 + row * 60;
    streets.push(
      Object.freeze({
        id: `street-ew-${row}`,
        from: freezePoint(-120, y),
        to: freezePoint(120, y),
        width: 8,
        sidewalkWidth: 3,
      }),
    );
  }
  return Object.freeze(streets);
}

// Column geometry for the 4x8 grid at 60 m pitch.
// Ordinary streets: 4 m half-carriageway + 3 m sidewalk = 7 m to block edge, 5.5 m to sidewalk centre.
// Avenue (s = 0): 8 m half-strip + 4 m sidewalk = 12 m to block edge, 10 m to sidewalk centre.
const COL_GEOM = [
  { cellMin: -120, cellMax: -60, sMin: -113, sMax: -67, walkMin: -114.5, walkMax: -65.5 },
  { cellMin: -60, cellMax: 0, sMin: -53, sMax: -12, walkMin: -54.5, walkMax: -10.0 },
  { cellMin: 0, cellMax: 60, sMin: 12, sMax: 53, walkMin: 10.0, walkMax: 54.5 },
  { cellMin: 60, cellMax: 120, sMin: 67, sMax: 113, walkMin: 65.5, walkMax: 114.5 },
];

// Curated urban land-use matrix across [row][col] (row 0 = y[-240,-180] south, row 7 = y[180,240] north).
const BLOCK_USES = [
  ["residential", "mixed", "mixed", "workshop"], // row 0: y[-240,-180]
  ["residential", "commercial", "commercial", "residential"], // row 1: y[-180,-120]
  ["mixed", "office", "office", "mixed"], // row 2: y[-120,-60]
  ["office", "station-front", "station-front", "office"], // row 3: y[-60,0]
  ["office", "station-front", "station-front", "workshop"], // row 4: y[0,60]
  ["mixed", "civic", "civic", "square"], // row 5: y[60,120] (col 3 = Foundry Square)
  ["residential", "commercial", "office", "workshop"], // row 6: y[120,180]
  ["residential", "mixed", "mixed", "residential"], // row 7: y[180,240]
];

function blockId(col, row) {
  return `block-${col}-${row}`;
}

function buildBlocks() {
  const blocks = [];
  for (let row = 0; row < 8; row++) {
    const y0 = -240 + row * 60;
    const y1 = y0 + 60;
    for (let col = 0; col < 4; col++) {
      const cg = COL_GEOM[col];
      blocks.push(
        Object.freeze({
          id: blockId(col, row),
          rect: freezeRect(cg.sMin, cg.sMax, y0 + 7, y1 - 7),
          walkRect: freezeRect(cg.walkMin, cg.walkMax, y0 + 5.5, y1 - 5.5),
          use: BLOCK_USES[row][col],
        }),
      );
    }
  }
  return Object.freeze(blocks);
}

function exposedSidesForLot(lotRect, blockRect) {
  const eps = 0.05;
  const sides = [];
  if (Math.abs(lotRect.sMin - blockRect.sMin) < eps) sides.push("west");
  if (Math.abs(lotRect.sMax - blockRect.sMax) < eps) sides.push("east");
  if (Math.abs(lotRect.yMin - blockRect.yMin) < eps) sides.push("south");
  if (Math.abs(lotRect.yMax - blockRect.yMax) < eps) sides.push("north");
  return sides;
}

function chooseDoorSide(exposedSides, col, row, rng) {
  // Prefer avenue-facing frontage for blocks adjacent to the central avenue.
  if (col === 1 && exposedSides.includes("east")) return "east";
  if (col === 2 && exposedSides.includes("west")) return "west";
  // Prefer Foundry Square frontage for blocks directly adjacent to Foundry Square (col 3, row 5).
  if (col === 2 && row === 5 && exposedSides.includes("east")) return "east";
  if (col === 3 && row === 4 && exposedSides.includes("north")) return "north";
  if (col === 3 && row === 6 && exposedSides.includes("south")) return "south";
  // Prefer the central y = 0 cross street when available.
  if (row === 3 && exposedSides.includes("north")) return "north";
  if (row === 4 && exposedSides.includes("south")) return "south";
  return exposedSides[Math.floor(rng() * exposedSides.length)];
}

function makeBuildingTiers(lotRect, style, rng) {
  const lotW = lotRect.sMax - lotRect.sMin;
  const lotD = lotRect.yMax - lotRect.yMin;

  // Setback from every lot edge: keeps clean gaps between neighboring buildings
  // and keeps podiums strictly inside lot bounds and outside |s| < 12.
  const padS = Math.min(1.5, Math.max(1.0, lotW * 0.08));
  const padY = Math.min(1.5, Math.max(1.0, lotD * 0.08));
  const pSMin = lotRect.sMin + padS;
  const pSMax = lotRect.sMax - padS;
  const pYMin = lotRect.yMin + padY;
  const pYMax = lotRect.yMax - padY;
  const pW = pSMax - pSMin;
  const pD = pYMax - pYMin;

  const tiers = [];
  const insetRect = (r, ds, dy) => {
    const rw = r.sMax - r.sMin;
    const rd = r.yMax - r.yMin;
    const safeDs = Math.min(ds, Math.max(0.4, (rw - 4.5) * 0.5));
    const safeDy = Math.min(dy, Math.max(0.4, (rd - 4.5) * 0.5));
    return freezeRect(
      r.sMin + safeDs,
      r.sMax - safeDs,
      r.yMin + safeDy,
      r.yMax - safeDy,
    );
  };

  const podiumRect = freezeRect(pSMin, pSMax, pYMin, pYMax);

  if (style === "row-shops") {
    const podH = round2(4.4 + rng() * 0.8);
    const upperH = round2(4.2 + rng() * 2.8);
    const crownH = round2(1.0 + rng() * 0.5);
    const upperRect = insetRect(podiumRect, 0.9 + rng() * 0.4, 0.9 + rng() * 0.4);
    const crownRect = insetRect(upperRect, 0.8, 0.8);
    tiers.push({ rect: podiumRect, base: 0, height: podH });
    tiers.push({ rect: upperRect, base: podH, height: upperH });
    tiers.push({ rect: crownRect, base: round2(podH + upperH), height: crownH });
  } else if (style === "workshop") {
    const podH = round2(5.2 + rng() * 0.8);
    const clerestoryH = round2(2.6 + rng() * 1.4);
    const ridgeH = round2(1.1 + rng() * 0.4);
    const upperRect = insetRect(podiumRect, Math.max(1.2, pW * 0.14), Math.max(1.0, pD * 0.1));
    const ridgeRect = insetRect(upperRect, Math.max(0.9, pW * 0.1), 0.7);
    tiers.push({ rect: podiumRect, base: 0, height: podH });
    tiers.push({ rect: upperRect, base: podH, height: clerestoryH });
    tiers.push({ rect: ridgeRect, base: round2(podH + clerestoryH), height: ridgeH });
  } else if (style === "library") {
    const podH = round2(5.2 + rng() * 0.6);
    const hallH = round2(8.5 + rng() * 2.5);
    const lanternH = round2(2.4 + rng() * 0.8);
    const hallRect = insetRect(podiumRect, 1.8, 1.8);
    const lanternRect = insetRect(hallRect, Math.max(2.0, pW * 0.16), Math.max(2.0, pD * 0.16));
    tiers.push({ rect: podiumRect, base: 0, height: podH });
    tiers.push({ rect: hallRect, base: podH, height: hallH });
    tiers.push({ rect: lanternRect, base: round2(podH + hallH), height: lanternH });
  } else if (style === "apartments") {
    const podH = round2(4.6 + rng() * 0.7);
    const bodyH = round2(11.5 + rng() * 6.5);
    const penthouseH = round2(2.2 + rng() * 1.0);
    const bodyRect = insetRect(podiumRect, 1.2 + rng() * 0.5, 1.2 + rng() * 0.5);
    const pentRect = insetRect(bodyRect, Math.max(1.6, pW * 0.16), Math.max(1.6, pD * 0.16));
    tiers.push({ rect: podiumRect, base: 0, height: podH });
    tiers.push({ rect: bodyRect, base: podH, height: bodyH });
    tiers.push({ rect: pentRect, base: round2(podH + bodyH), height: penthouseH });
  } else if (style === "offices") {
    const podH = round2(5.0 + rng() * 0.8);
    const shaftH = round2(15.0 + rng() * 7.5);
    const crownH = round2(2.6 + rng() * 1.2);
    const shaftRect = insetRect(podiumRect, 1.4 + rng() * 0.5, 1.4 + rng() * 0.5);
    const crownRect = insetRect(shaftRect, Math.max(1.8, pW * 0.15), Math.max(1.8, pD * 0.15));
    tiers.push({ rect: podiumRect, base: 0, height: podH });
    tiers.push({ rect: shaftRect, base: podH, height: shaftH });
    tiers.push({ rect: crownRect, base: round2(podH + shaftH), height: crownH });
  } else {
    // stepped-tower: grand podium + two recessed tower tiers + architectural crown, capped <= 40 m.
    const podH = round2(5.4 + rng() * 0.6);
    const midH = round2(15.5 + rng() * 3.5);
    const upperH = round2(9.5 + rng() * 3.0);
    const rawCrown = round2(2.4 + rng() * 0.8);
    const maxCrown = Math.max(1.5, round2(40 - (podH + midH + upperH)));
    const crownH = round2(Math.min(rawCrown, maxCrown));
    const midRect = insetRect(podiumRect, 1.6, 1.6);
    const upperRect = insetRect(midRect, Math.max(1.8, pW * 0.11), Math.max(1.8, pD * 0.11));
    const crownRect = insetRect(upperRect, Math.max(1.5, pW * 0.09), Math.max(1.5, pD * 0.09));
    tiers.push({ rect: podiumRect, base: 0, height: podH });
    tiers.push({ rect: midRect, base: podH, height: midH });
    tiers.push({ rect: upperRect, base: round2(podH + midH), height: upperH });
    tiers.push({ rect: crownRect, base: round2(podH + midH + upperH), height: crownH });
  }

  return Object.freeze(tiers.map((t) => Object.freeze(t)));
}

function createDoorOnPodium(podiumRect, side, rng) {
  const sSpan = podiumRect.sMax - podiumRect.sMin;
  const ySpan = podiumRect.yMax - podiumRect.yMin;
  const offsetT = 0.35 + rng() * 0.3;
  if (side === "west") {
    return Object.freeze({
      s: podiumRect.sMin,
      y: round2(podiumRect.yMin + ySpan * offsetT),
      side,
    });
  }
  if (side === "east") {
    return Object.freeze({
      s: podiumRect.sMax,
      y: round2(podiumRect.yMin + ySpan * offsetT),
      side,
    });
  }
  if (side === "south") {
    return Object.freeze({
      s: round2(podiumRect.sMin + sSpan * offsetT),
      y: podiumRect.yMin,
      side,
    });
  }
  return Object.freeze({
    s: round2(podiumRect.sMin + sSpan * offsetT),
    y: podiumRect.yMax,
    side,
  });
}

function chooseStyleForLot(block, col, row, lotIndex, lotRect, rng) {
  const isCoreRow = row >= 2 && row <= 5;
  const isAvenueCol = col === 1 || col === 2;
  const lotW = lotRect.sMax - lotRect.sMin;
  const lotD = lotRect.yMax - lotRect.yMin;
  const isNarrowStrip = Math.min(lotW, lotD) < 15;

  if (isNarrowStrip) return "row-shops";

  // Dedicated Midtown branch library facing Foundry Square.
  if (col === 2 && row === 5 && lotIndex === 1) return "library";
  // Second civic library annex on west avenue spine.
  if (col === 1 && row === 5 && lotIndex === 0) return "library";

  if (block.use === "station-front") {
    if (lotIndex === 0 || lotIndex === 1) return "row-shops";
    if (lotIndex === 2) return "stepped-tower";
    return "offices";
  }

  if (block.use === "office") {
    if (isCoreRow && lotIndex === 0 && (isAvenueCol || row === 3)) {
      return "stepped-tower";
    }
    return lotIndex % 2 === 0 ? "offices" : "apartments";
  }

  if (block.use === "civic") {
    return lotIndex === 0 ? "offices" : "row-shops";
  }

  if (block.use === "workshop") {
    return lotIndex === 0 || lotIndex === 2 ? "workshop" : "row-shops";
  }

  if (block.use === "commercial") {
    if (lotIndex === 0 && isAvenueCol) return "offices";
    return rng() < 0.5 ? "row-shops" : "apartments";
  }

  if (block.use === "mixed") {
    const r = rng();
    if (r < 0.38) return "row-shops";
    if (r < 0.72) return "apartments";
    if (r < 0.88) return "offices";
    return "workshop";
  }

  // residential
  return rng() < 0.72 ? "apartments" : "row-shops";
}

function subdivideBlockLots(block, col, row) {
  if (block.use === "square") return [];

  const r = block.rect;
  const lots = [];

  if (block.use === "station-front") {
    // Carve out Central Station plaza s[-24, 24], y[-18, 18] cleanly into an L of lots.
    // Every lot touches at least one outer block edge so its door opens onto a sidewalk.
    const isEast = col === 2;
    const isNorth = row === 4;

    const stripSMin = isEast ? 12 : -24;
    const stripSMax = isEast ? 24 : -12;
    const outerSMin = isEast ? 25 : -53;
    const outerSMax = isEast ? 53 : -25;

    const stripYMin = isNorth ? 19 : -53;
    const stripYMax = isNorth ? 53 : -19;
    const stripMidY = (stripYMin + stripYMax) / 2;

    const fullMidY = (r.yMin + r.yMax) / 2;

    // Two avenue-facing row-shop lots outside |y| <= 18
    lots.push(freezeRect(stripSMin, stripSMax, stripYMin, stripMidY - 0.5));
    lots.push(freezeRect(stripSMin, stripSMax, stripMidY + 0.5, stripYMax));

    // Two deeper tower/office lots outside |s| <= 24
    if (isNorth) {
      lots.push(freezeRect(outerSMin, outerSMax, r.yMin, fullMidY - 0.5));
      lots.push(freezeRect(outerSMin, outerSMax, fullMidY + 0.5, r.yMax));
    } else {
      lots.push(freezeRect(outerSMin, outerSMax, fullMidY + 0.5, r.yMax));
      lots.push(freezeRect(outerSMin, outerSMax, r.yMin, fullMidY - 0.5));
    }
    return lots;
  }

  const midS = (r.sMin + r.sMax) / 2;
  const midY = (r.yMin + r.yMax) / 2;

  // Civic library blocks get two grand half-block lots (west & east).
  if (block.use === "civic") {
    lots.push(freezeRect(r.sMin, midS - 0.5, r.yMin, r.yMax));
    lots.push(freezeRect(midS + 0.5, r.sMax, r.yMin, r.yMax));
    return lots;
  }

  // Office / downtown core blocks get one wide anchor lot + two complementary lots.
  if (block.use === "office") {
    if (col <= 1) {
      // Anchor on east (avenue/inner side), two lots on west
      lots.push(freezeRect(midS + 0.5, r.sMax, r.yMin, r.yMax));
      lots.push(freezeRect(r.sMin, midS - 0.5, r.yMin, midY - 0.5));
      lots.push(freezeRect(r.sMin, midS - 0.5, midY + 0.5, r.yMax));
    } else {
      // Anchor on west (avenue/inner side), two lots on east
      lots.push(freezeRect(r.sMin, midS - 0.5, r.yMin, r.yMax));
      lots.push(freezeRect(midS + 0.5, r.sMax, r.yMin, midY - 0.5));
      lots.push(freezeRect(midS + 0.5, r.sMax, midY + 0.5, r.yMax));
    }
    return lots;
  }

  // Standard 2x2 quadrant subdivision so every lot is a corner lot with 2 exposed street sides.
  lots.push(freezeRect(r.sMin, midS - 0.5, r.yMin, midY - 0.5));
  lots.push(freezeRect(midS + 0.5, r.sMax, r.yMin, midY - 0.5));
  lots.push(freezeRect(r.sMin, midS - 0.5, midY + 0.5, r.yMax));
  lots.push(freezeRect(midS + 0.5, r.sMax, midY + 0.5, r.yMax));
  return lots;
}

function buildLotsAndBuildings(blocks, rng) {
  const lots = [];
  const buildings = [];

  for (let row = 0; row < 8; row++) {
    for (let col = 0; col < 4; col++) {
      const block = blocks[row * 4 + col];
      const lotRects = subdivideBlockLots(block, col, row);
      for (let i = 0; i < lotRects.length; i++) {
        const lotRect = lotRects[i];
        const lId = `lot-${col}-${row}-${i}`;
        lots.push(
          Object.freeze({
            id: lId,
            blockId: block.id,
            rect: lotRect,
          }),
        );

        const style = chooseStyleForLot(block, col, row, i, lotRect, rng);
        const tiers = makeBuildingTiers(lotRect, style, rng);
        const exposedSides = exposedSidesForLot(lotRect, block.rect);
        const doorSide = chooseDoorSide(exposedSides, col, row, rng);
        const door = createDoorOnPodium(tiers[0].rect, doorSide, rng);

        buildings.push(
          Object.freeze({
            id: `bldg-${col}-${row}-${i}`,
            lotId: lId,
            style,
            tiers,
            door,
          }),
        );
      }
    }
  }

  return {
    lots: Object.freeze(lots),
    buildings: Object.freeze(buildings),
  };
}

function buildCrossings(blocks) {
  const crossings = [];
  const blockAt = (c, r) => blocks[r * 4 + c];

  // 1. North-south crossings across interior E-W streets (y = -180..180).
  for (let row = 0; row < 7; row++) {
    for (let col = 0; col < 4; col++) {
      const southBlock = blockAt(col, row);
      const northBlock = blockAt(col, row + 1);
      for (const s of [southBlock.walkRect.sMin, southBlock.walkRect.sMax]) {
        crossings.push(
          Object.freeze({
            fromBlock: southBlock.id,
            toBlock: northBlock.id,
            from: freezePoint(s, southBlock.walkRect.yMax),
            to: freezePoint(s, northBlock.walkRect.yMin),
          }),
        );
      }
    }
  }

  // 2. East-west crossings across ordinary N-S streets (s = -60 and s = +60).
  for (let row = 0; row < 8; row++) {
    for (const [westCol, eastCol] of [
      [0, 1],
      [2, 3],
    ]) {
      const westBlock = blockAt(westCol, row);
      const eastBlock = blockAt(eastCol, row);
      for (const y of [westBlock.walkRect.yMin, westBlock.walkRect.yMax]) {
        crossings.push(
          Object.freeze({
            fromBlock: westBlock.id,
            toBlock: eastBlock.id,
            from: freezePoint(westBlock.walkRect.sMax, y),
            to: freezePoint(eastBlock.walkRect.sMin, y),
          }),
        );
      }
    }
  }

  // 3. East-west crossings across the Line 01 pedestrian avenue (s = 0).
  // Chosen explicitly to clear every Line 01 gantry column (s = +-5.2, y = -532 + 36k)
  // and Central Station's pad (2.7, 0) and mast (4.4, 0) by >= 3.9 m (gantries by >= 9.5 m).
  const avenueCrossingYsByRow = [
    [-234.5, -185.5], // row 0: gantries at -244, -208, -172
    [-154.0, -125.5], // row 1: gantries at -172, -136
    [-114.5, -82.0], // row 2: gantries at -100, -64
    [-54.5, -5.5], // row 3: gantries at -64, -28, +8; pad/mast at 0
    [20.0, 54.5], // row 4: gantries at +8, +44
    [65.5, 90.0], // row 5: gantries at +80, +116 (90 aligns with Foundry Square)
    [125.5, 174.5], // row 6: gantries at +116, +152, +188
    [206.0, 234.5], // row 7: gantries at +188, +224
  ];

  for (let row = 0; row < 8; row++) {
    const westBlock = blockAt(1, row);
    const eastBlock = blockAt(2, row);
    for (const y of avenueCrossingYsByRow[row]) {
      crossings.push(
        Object.freeze({
          fromBlock: westBlock.id,
          toBlock: eastBlock.id,
          from: freezePoint(westBlock.walkRect.sMax, y),
          to: freezePoint(eastBlock.walkRect.sMin, y),
        }),
      );
    }
  }

  return Object.freeze(crossings);
}

function buildProps(blocks, buildings, crossings) {
  const props = [];
  const stationPlaza = MIDTOWN_RESERVATIONS.stationPlaza;
  const doors = buildings.map((b) => b.door);

  function nearDoor(s, y, minDist = 4.2) {
    for (let i = 0; i < doors.length; i++) {
      if (Math.hypot(s - doors[i].s, y - doors[i].y) < minDist) return true;
    }
    return false;
  }

  function nearCrossingEndpoint(s, y, minDist = 3.2) {
    for (let i = 0; i < crossings.length; i++) {
      const c = crossings[i];
      if (
        Math.hypot(s - c.from.s, y - c.from.y) < minDist ||
        Math.hypot(s - c.to.s, y - c.to.y) < minDist
      ) {
        return true;
      }
    }
    return false;
  }

  function insideAnyBuilding(s, y, margin = 1.0) {
    for (let i = 0; i < buildings.length; i++) {
      if (pointInRect(s, y, buildings[i].tiers[0].rect, margin)) return true;
    }
    return false;
  }

  function nearProp(s, y, minDist = 2.4) {
    for (let i = 0; i < props.length; i++) {
      if (Math.hypot(s - props[i].s, y - props[i].y) < minDist) return true;
    }
    return false;
  }

  function addProp(kind, s, y, heading, { allowAvenue = false, allowMedian = false } = {}) {
    // Hard safety invariants: nothing in Central Station plaza, strictly inside Midtown bounds,
    // and |s| < 12 only permitted in the planted median (|s| <= 1.2) or 8 <= |s| < 12 pockets.
    if (Math.abs(s) < 12.25) {
      const inMedian = allowMedian && Math.abs(s) <= 1.2;
      const inAvenuePocket = allowAvenue && Math.abs(s) >= 8.0 && Math.abs(s) < 12.25;
      if (!inMedian && !inAvenuePocket) return false;
    }
    if (pointInRect(s, y, stationPlaza, 0.5)) return false;
    if (Math.abs(s) > 119 || Math.abs(y) > 239) return false;
    props.push(
      Object.freeze({
        kind,
        s: round2(s),
        y: round2(y),
        heading: round2(heading),
      }),
    );
    return true;
  }

  // 1. Foundry Square focal furniture (landmark sculpture at (90, 90) is built by the kit).
  // Perimeter trees framing the 46 x 46 m plaza inside [67, 113] x [67, 113], leaving wide
  // cardinal axes clear into (90, 90) and keeping >= 5.5 m inside the square's walkRect.
  const squareTrees = [
    [71.5, 71.5], [80.0, 71.5], [100.0, 71.5], [108.5, 71.5],
    [71.5, 80.0], [108.5, 80.0],
    [71.5, 100.0], [108.5, 100.0],
    [71.5, 108.5], [80.0, 108.5], [100.0, 108.5], [108.5, 108.5],
  ];
  for (const [s, y] of squareTrees) {
    addProp("tree", s, y, 0);
  }

  // Foundry Square benches facing inward toward the central sculpture at (90, 90).
  const squareBenches = [
    { s: 84, y: 76, heading: 0 },
    { s: 96, y: 76, heading: 0 },
    { s: 84, y: 104, heading: Math.PI },
    { s: 96, y: 104, heading: Math.PI },
    { s: 76, y: 84, heading: -Math.PI / 2 },
    { s: 76, y: 96, heading: -Math.PI / 2 },
    { s: 104, y: 84, heading: Math.PI / 2 },
    { s: 104, y: 96, heading: Math.PI / 2 },
  ];
  for (const b of squareBenches) {
    addProp("bench", b.s, b.y, b.heading);
  }

  // Foundry Square perimeter lamps illuminating approaches and corners.
  const squareLamps = [
    [75.5, 75.5], [104.5, 75.5],
    [75.5, 104.5], [104.5, 104.5],
    [86.0, 68.5], [94.0, 111.5],
    [68.5, 94.0], [111.5, 86.0],
  ];
  for (const [s, y] of squareLamps) {
    addProp("lamp", s, y, 0);
  }

  // 2. Avenue-edge lamps outside |s| < 12 (at s = +-12.5, strictly outside the |s| < 12 corridor
  // and 2.5 m outside walkRect at s = +-10, never blocking doors).
  for (let row = 0; row < 8; row++) {
    const y0 = -240 + row * 60;
    for (const dy of [15, 30, 45]) {
      const y = y0 + dy;
      for (const side of [-1, 1]) {
        const s = side * 12.5;
        if (pointInRect(s, y, stationPlaza, 1.0)) continue;
        if (nearDoor(s, y, 4.0) || nearCrossingEndpoint(s, y, 3.0) || insideAnyBuilding(s, y, 0.35)) {
          continue;
        }
        addProp("lamp", s, y, side < 0 ? Math.PI / 2 : -Math.PI / 2);
      }
    }
  }

  // 3. Ordinary N-S street trees and lamps along s = -60 and s = +60 (kerb line +-4.35 m
  // from street centreline, leaving 1.15 m to walkRect at +-5.5 m -> > 0.95 m net clearance).
  for (const streetS of [-60, 60]) {
    for (let row = 0; row < 8; row++) {
      const y0 = -240 + row * 60;
      const slots = [
        { dy: 16, kind: "lamp" },
        { dy: 26, kind: "tree" },
        { dy: 34, kind: "tree" },
        { dy: 44, kind: "lamp" },
      ];
      for (const slot of slots) {
        const y = y0 + slot.dy;
        for (const side of [-1, 1]) {
          const s = streetS + side * 4.35;
          if (nearDoor(s, y, 4.5) || nearCrossingEndpoint(s, y, 3.5) || insideAnyBuilding(s, y, 0.8)) {
            continue;
          }
          addProp(slot.kind, s, y, side < 0 ? -Math.PI / 2 : Math.PI / 2);
        }
      }
    }
  }

  // 4. Ordinary E-W street lamps and trees along interior cross streets y = -180..180.
  for (let row = 1; row <= 7; row++) {
    const streetY = -240 + row * 60;
    for (let col = 0; col < 4; col++) {
      const cg = COL_GEOM[col];
      const midS = (cg.sMin + cg.sMax) / 2;
      const slots = [
        { s: midS - 10, kind: "lamp" },
        { s: midS, kind: "tree" },
        { s: midS + 10, kind: "lamp" },
      ];
      for (const slot of slots) {
        for (const side of [-1, 1]) {
          const y = streetY + side * 4.35;
          if (pointInRect(slot.s, y, stationPlaza, 1.0)) continue;
          if (Math.abs(slot.s) < 14) continue;
          if (nearDoor(slot.s, y, 4.5) || nearCrossingEndpoint(slot.s, y, 3.5) || insideAnyBuilding(slot.s, y, 0.8)) {
            continue;
          }
          addProp(slot.kind, slot.s, y, side < 0 ? Math.PI : 0);
        }
      }
    }
  }

  // 5. Perimeter sidewalk lamps along s = +-120 and y = +-240 (inner kerb +-4.35 m from perimeter).
  for (let row = 0; row < 8; row++) {
    const y = -240 + row * 60 + 30;
    for (const s of [-115.65, 115.65]) {
      if (!nearDoor(s, y, 4.5)) addProp("lamp", s, y, s < 0 ? Math.PI / 2 : -Math.PI / 2);
    }
  }

  // 6. Selected street benches set back along quiet street frontages (outside walkRect, clear of doors).
  for (let row = 0; row < 8; row++) {
    const yMid = -240 + row * 60 + 30;
    for (const [s, heading] of [
      [-67.3, -Math.PI / 2],
      [67.3, Math.PI / 2],
    ]) {
      // Skip Foundry Square outer edge (square already has inward benches)
      if (row === 5 && s > 60) continue;
      if (nearDoor(s, yMid, 4.5) || insideAnyBuilding(s, yMid, 0.6)) continue;
      addProp("bench", s, yMid, heading);
    }
  }

  // 7. Planted median trees along s = 0 inside median beds (reuses existing tree instances).
  const medianBeds = buildMedianBeds(crossings);
  for (const bed of medianBeds) {
    const span = bed.yMax - bed.yMin;
    if (span >= 14) {
      addProp("tree", 0, bed.yMin + 3.5, 0, { allowMedian: true });
      addProp("tree", 0, bed.yMax - 3.5, 0, { allowMedian: true });
    } else if (span >= 6) {
      addProp("tree", 0, (bed.yMin + bed.yMax) * 0.5, 0, { allowMedian: true });
    }
  }

  // 8. Avenue walk & frontage pocket furniture (8 <= |s| < 12), clear of s = +-10 crowd edges,
  //    door approaches, crossings, and building footprints.
  // 8a. Two kiosks in avenue frontage pockets (s = +-11.45, clear of s = +-10 by 1.45 m).
  let kioskCount = 0;
  const kioskCandidates = [
    { s: -11.45, y: -38, heading: Math.PI / 2 },
    { s: 11.45, y: 38, heading: -Math.PI / 2 },
    { s: -11.45, y: 82, heading: Math.PI / 2 },
    { s: 11.45, y: -82, heading: -Math.PI / 2 },
  ];
  for (const cand of kioskCandidates) {
    if (kioskCount >= 2) break;
    if (
      pointInRect(cand.s, cand.y, stationPlaza, 1.5) ||
      nearDoor(cand.s, cand.y, 4.8) ||
      nearCrossingEndpoint(cand.s, cand.y, 4.5) ||
      insideAnyBuilding(cand.s, cand.y, 0.9) ||
      nearProp(cand.s, cand.y, 3.0)
    ) {
      continue;
    }
    if (addProp("kiosk", cand.s, cand.y, cand.heading, { allowAvenue: true })) {
      kioskCount++;
    }
  }

  // 8b. Six bike racks along the curbside amenity strip (s = +-8.55, clear of s = +-10 by 1.45 m).
  let bikeRackCount = 0;
  const bikeRackRows = [1, 2, 3, 4, 5, 6];
  for (let i = 0; i < bikeRackRows.length && bikeRackCount < 6; i++) {
    const row = bikeRackRows[i];
    const side = i % 2 === 0 ? -1 : 1;
    const y0 = -240 + row * 60;
    const yCandidates = [y0 + 18, y0 + 42, y0 + 30];
    for (const y of yCandidates) {
      const s = side * 8.55;
      if (
        pointInRect(s, y, stationPlaza, 1.5) ||
        nearDoor(s, y, 4.2) ||
        nearCrossingEndpoint(s, y, 4.2) ||
        insideAnyBuilding(s, y, 0.5) ||
        nearProp(s, y, 2.8)
      ) {
        continue;
      }
      if (addProp("bike-rack", s, y, side < 0 ? Math.PI / 2 : -Math.PI / 2, { allowAvenue: true })) {
        bikeRackCount++;
        break;
      }
    }
  }

  // 8c. Café terraces (tables with chairs & parasols) in avenue frontage pockets (s = +-11.55).
  for (let row = 1; row <= 6; row++) {
    const y0 = -240 + row * 60;
    for (const side of [-1, 1]) {
      const s = side * 11.55;
      for (const dy of [22, 27, 33, 38]) {
        const y = y0 + dy;
        if (
          pointInRect(s, y, stationPlaza, 1.5) ||
          nearDoor(s, y, 4.6) ||
          nearCrossingEndpoint(s, y, 4.2) ||
          insideAnyBuilding(s, y, 0.95) ||
          nearProp(s, y, 3.2)
        ) {
          continue;
        }
        addProp("cafe-table", s, y, side < 0 ? Math.PI / 2 : -Math.PI / 2, { allowAvenue: true });
      }
    }
  }

  // 8d. Avenue curbside benches & planters along s = +-8.55.
  for (let row = 0; row < 8; row++) {
    const y0 = -240 + row * 60;
    for (const side of [-1, 1]) {
      const s = side * 8.55;
      const heading = side < 0 ? -Math.PI / 2 : Math.PI / 2;
      for (const [dy, kind] of [
        [14, "planter"],
        [24, "bench"],
        [36, "bench"],
        [46, "planter"],
      ]) {
        const y = y0 + dy;
        if (
          pointInRect(s, y, stationPlaza, 1.5) ||
          nearDoor(s, y, 4.2) ||
          nearCrossingEndpoint(s, y, 4.0) ||
          insideAnyBuilding(s, y, 0.5) ||
          nearProp(s, y, 2.8)
        ) {
          continue;
        }
        addProp(kind, s, y, heading, { allowAvenue: true });
      }
    }
  }

  return Object.freeze(props);
}

function buildMedianBeds(crossings) {
  const stationPlaza = MIDTOWN_RESERVATIONS.stationPlaza;
  // Collect all forbidden Y intervals along s = 0: E-W avenue crossings (+-4.5 m) and station plaza (+-6 m)
  const blocked = [
    [-240, -234],
    [stationPlaza.yMin - 6, stationPlaza.yMax + 6],
    [234, 240],
  ];
  for (const c of crossings) {
    const isEWAvenue = Math.abs(c.from.y - c.to.y) < 1e-4 && Math.abs((c.from.s + c.to.s) * 0.5) < 12;
    if (isEWAvenue) {
      blocked.push([c.from.y - 4.5, c.from.y + 4.5]);
    }
  }
  blocked.sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const [a, b] of blocked) {
    if (merged.length === 0 || a > merged[merged.length - 1][1]) {
      merged.push([a, b]);
    } else {
      merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], b);
    }
  }
  const beds = [];
  for (let i = 0; i < merged.length - 1; i++) {
    const yMin = round2(merged[i][1]);
    const yMax = round2(merged[i + 1][0]);
    if (yMax - yMin < 6.0) continue;
    beds.push(
      Object.freeze({
        id: `median-bed-${beds.length}`,
        sMin: -1.15,
        sMax: 1.15,
        yMin,
        yMax,
        height: 0.36,
      }),
    );
  }
  return Object.freeze(beds);
}

function buildMidtownLayout() {
  const rng = createRng(0x4d494454); // "MIDT"
  const bounds = freezeRect(
    MIDTOWN_BOUNDS.minS,
    MIDTOWN_BOUNDS.maxS,
    MIDTOWN_BOUNDS.minY,
    MIDTOWN_BOUNDS.maxY,
  );
  const streets = buildStreets();
  const blocks = buildBlocks();
  const { lots, buildings } = buildLotsAndBuildings(blocks, rng);
  const crossings = buildCrossings(blocks);
  const medianBeds = buildMedianBeds(crossings);
  const props = buildProps(blocks, buildings, crossings);

  return Object.freeze({
    bounds,
    blocks,
    lots,
    buildings,
    streets,
    props,
    medianBeds,
    crossings,
    stationPad: freezePoint(2.7, 0),
  });
}

export const MIDTOWN_LAYOUT = buildMidtownLayout();

export function inMidtown(s, y, margin = 0) {
  const b = MIDTOWN_LAYOUT.bounds;
  return (
    s >= b.sMin - margin &&
    s <= b.sMax + margin &&
    y >= b.yMin - margin &&
    y <= b.yMax + margin
  );
}
