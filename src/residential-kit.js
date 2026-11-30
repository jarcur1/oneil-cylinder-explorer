// Procedural curved-hull geometry and collision builder for residential neighbourhoods
// plus the New Dawn Stadium construction hoarding.
import * as THREE from "three";
import {
  cylPoint,
  createFaceBatch,
  makeRepeatingFacade,
  obstacleFromPrism,
} from "./kit-primitives.js";
import { STADIUM_HOARDING_RECT } from "./residential-layouts.js";

const PALETTE_RGB = Object.freeze({
  brick: [0.74, 0.41, 0.33],
  cream: [0.90, 0.85, 0.75],
  sage: [0.64, 0.74, 0.63],
  ochre: [0.85, 0.68, 0.42],
});

const ROOF_RGB = Object.freeze({
  slate: [0.27, 0.31, 0.36],
  clay: [0.62, 0.31, 0.22],
  terracotta: [0.68, 0.39, 0.26],
  charcoal: [0.22, 0.24, 0.28],
  flat: [0.42, 0.44, 0.46],
});

const SURFACE_RGB = Object.freeze({
  lane: [0.33, 0.32, 0.30],
  path: [0.54, 0.50, 0.44],
  yard: [0.36, 0.49, 0.30],
  court: [0.58, 0.54, 0.48],
  green: [0.32, 0.47, 0.28],
});

function makeObstacle(sMin, sMax, yMin, yMax, base, height) {
  return obstacleFromPrism({ sMin, sMax, yMin, yMax, base, height });
}

function splitBoundarySegments(boundary) {
  const { rect, gates = [] } = boundary;
  const spanS = rect.sMax - rect.sMin;
  const spanY = rect.yMax - rect.yMin;
  const alongY = spanY >= spanS;
  const minVal = alongY ? rect.yMin : rect.sMin;
  const maxVal = alongY ? rect.yMax : rect.sMax;

  const intervals = gates
    .map((g) => {
      const c = alongY ? g.y : g.s;
      const hw = g.width * 0.5;
      return [Math.max(minVal, c - hw), Math.min(maxVal, c + hw)];
    })
    .filter(([a, b]) => b > a)
    .sort((a, b) => a[0] - b[0]);

  const segments = [];
  let cursor = minVal;
  for (let i = 0; i < intervals.length; i++) {
    const [a, b] = intervals[i];
    if (a > cursor + 0.05) {
      segments.push(
        alongY
          ? { sMin: rect.sMin, sMax: rect.sMax, yMin: cursor, yMax: a }
          : { sMin: cursor, sMax: a, yMin: rect.yMin, yMax: rect.yMax },
      );
    }
    cursor = Math.max(cursor, b);
  }
  if (maxVal > cursor + 0.05) {
    segments.push(
      alongY
        ? { sMin: rect.sMin, sMax: rect.sMax, yMin: cursor, yMax: maxVal }
        : { sMin: cursor, sMax: maxVal, yMin: rect.yMin, yMax: rect.yMax },
    );
  }
  return segments;
}

function cottagePorchRect(building) {
  const r = building.tiers[0].rect;
  const side = building.door.side;
  const depth = 1.9;
  if (side === "east") {
    return { sMin: r.sMax, sMax: r.sMax + depth, yMin: r.yMin + 0.8, yMax: r.yMax - 0.8 };
  }
  if (side === "west") {
    return { sMin: r.sMin - depth, sMax: r.sMin, yMin: r.yMin + 0.8, yMax: r.yMax - 0.8 };
  }
  if (side === "north") {
    return { sMin: r.sMin + 0.8, sMax: r.sMax - 0.8, yMin: r.yMax, yMax: r.yMax + depth };
  }
  return { sMin: r.sMin + 0.8, sMax: r.sMax - 0.8, yMin: r.yMin - depth, yMax: r.yMin };
}

function porchPostRects(building) {
  const p = cottagePorchRect(building);
  const side = building.door.side;
  const ps = 0.16;
  if (side === "east") {
    return [
      { sMin: p.sMax - ps, sMax: p.sMax, yMin: p.yMin, yMax: p.yMin + ps },
      { sMin: p.sMax - ps, sMax: p.sMax, yMin: p.yMax - ps, yMax: p.yMax },
    ];
  }
  if (side === "west") {
    return [
      { sMin: p.sMin, sMax: p.sMin + ps, yMin: p.yMin, yMax: p.yMin + ps },
      { sMin: p.sMin, sMax: p.sMin + ps, yMin: p.yMax - ps, yMax: p.yMax },
    ];
  }
  if (side === "north") {
    return [
      { sMin: p.sMin, sMax: p.sMin + ps, yMin: p.yMax - ps, yMax: p.yMax },
      { sMin: p.sMax - ps, sMax: p.sMax, yMin: p.yMax - ps, yMax: p.yMax },
    ];
  }
  return [
    { sMin: p.sMin, sMax: p.sMin + ps, yMin: p.yMin, yMax: p.yMin + ps },
    { sMin: p.sMax - ps, sMax: p.sMax, yMin: p.yMin, yMax: p.yMin + ps },
  ];
}

const GABLE_OVERHANG = 0.38;
const HIP_OVERHANG = 0.45;
const HIP_RIDGE_HALF = 1.6;

function subtractRect(a, b) {
  if (a.sMax <= b.sMin || a.sMin >= b.sMax || a.yMax <= b.yMin || a.yMin >= b.yMax) {
    return [a];
  }
  const out = [];
  if (a.sMin < b.sMin) out.push({ sMin: a.sMin, sMax: b.sMin, yMin: a.yMin, yMax: a.yMax });
  if (a.sMax > b.sMax) out.push({ sMin: b.sMax, sMax: a.sMax, yMin: a.yMin, yMax: a.yMax });
  const s0 = Math.max(a.sMin, b.sMin);
  const s1 = Math.min(a.sMax, b.sMax);
  if (s1 > s0) {
    if (a.yMin < b.yMin) out.push({ sMin: s0, sMax: s1, yMin: a.yMin, yMax: b.yMin });
    if (a.yMax > b.yMax) out.push({ sMin: s0, sMax: s1, yMin: b.yMax, yMax: a.yMax });
  }
  return out;
}

function subtractRects(rect, blockers) {
  let pieces = [rect];
  for (let i = 0; i < blockers.length; i++) {
    const next = [];
    for (let j = 0; j < pieces.length; j++) {
      const sub = subtractRect(pieces[j], blockers[i]);
      for (let k = 0; k < sub.length; k++) next.push(sub[k]);
    }
    pieces = next;
    if (pieces.length === 0) break;
  }
  return pieces;
}

function doorCanopyRect(door) {
  if (door.side === "east" || door.side === "west") {
    const dir = door.side === "east" ? 1 : -1;
    const sMin = dir > 0 ? door.s : door.s - 0.9;
    const sMax = dir > 0 ? door.s + 0.9 : door.s;
    return { sMin, sMax, yMin: door.y - 0.95, yMax: door.y + 0.95 };
  }
  const dir = door.side === "north" ? 1 : -1;
  const yMin = dir > 0 ? door.y : door.y - 0.9;
  const yMax = dir > 0 ? door.y + 0.9 : door.y;
  return { sMin: door.s - 0.95, sMax: door.s + 0.95, yMin, yMax };
}

function pitchedRoofSlabs(rect, baseH, roof) {
  const pitchH = roof?.pitchHeight || 0;
  if (pitchH <= 0.001 || roof.kind === "flat") return [];
  const slabs = [];
  const steps = Math.max(4, Math.ceil(pitchH / 0.14));
  const dh = pitchH / steps;

  if (roof.kind === "hip") {
    const ov = HIP_OVERHANG;
    const s0 = rect.sMin - ov;
    const s1 = rect.sMax + ov;
    const y0 = rect.yMin - ov;
    const y1 = rect.yMax + ov;
    const sMid = (s0 + s1) * 0.5;
    const yMid = (y0 + y1) * 0.5;
    const r0 = Math.max(s0, sMid - HIP_RIDGE_HALF);
    const r1 = Math.min(s1, sMid + HIP_RIDGE_HALF);
    for (let k = 0; k < steps; k++) {
      const f = k / steps;
      slabs.push({
        sMin: s0 + f * (r0 - s0),
        sMax: s1 - f * (s1 - r1),
        yMin: y0 + f * (yMid - y0),
        yMax: y1 - f * (y1 - yMid),
        base: baseH + k * dh,
        height: dh,
      });
    }
    return slabs;
  }

  // Gable roof
  const ov = GABLE_OVERHANG;
  const s0 = rect.sMin - ov;
  const s1 = rect.sMax + ov;
  const y0 = rect.yMin - ov;
  const y1 = rect.yMax + ov;
  if (roof.ridgeAxis === "s") {
    const yMid = (rect.yMin + rect.yMax) * 0.5;
    for (let k = 0; k < steps; k++) {
      const f = k / steps;
      slabs.push({
        sMin: s0,
        sMax: s1,
        yMin: y0 + f * (yMid - y0),
        yMax: y1 - f * (y1 - yMid),
        base: baseH + k * dh,
        height: dh,
      });
    }
  } else {
    const sMid = (rect.sMin + rect.sMax) * 0.5;
    for (let k = 0; k < steps; k++) {
      const f = k / steps;
      slabs.push({
        sMin: s0 + f * (sMid - s0),
        sMax: s1 - f * (s1 - sMid),
        yMin: y0,
        yMax: y1,
        base: baseH + k * dh,
        height: dh,
      });
    }
  }
  return slabs;
}

// Shared solid collider prisms for props, derived from the same dimensions used to render them.
function propSolidPrisms(prop) {
  const { kind, s, y } = prop;
  if (kind === "tree") {
    return [{ sMin: s - 0.22, sMax: s + 0.22, yMin: y - 0.22, yMax: y + 0.22, base: 0, height: 2.5 }];
  }
  if (kind === "bench") {
    return [{ sMin: s - 0.85, sMax: s + 0.85, yMin: y - 0.32, yMax: y + 0.32, base: 0, height: 0.54 }];
  }
  if (kind === "planter") {
    return [{ sMin: s - 0.55, sMax: s + 0.55, yMin: y - 0.55, yMax: y + 0.55, base: 0, height: 0.58 }];
  }
  if (kind === "bin") {
    return [{ sMin: s - 0.28, sMax: s + 0.28, yMin: y - 0.28, yMax: y + 0.28, base: 0, height: 0.92 }];
  }
  if (kind === "mailbox") {
    return [{ sMin: s - 0.20, sMax: s + 0.20, yMin: y - 0.14, yMax: y + 0.14, base: 0, height: 1.28 }];
  }
  if (kind === "bike") {
    return [{ sMin: s - 0.12, sMax: s + 0.12, yMin: y - 0.78, yMax: y + 0.78, base: 0, height: 0.93 }];
  }
  if (kind === "shed") {
    return [{ sMin: s - 1.1, sMax: s + 1.1, yMin: y - 1.3, yMax: y + 1.3, base: 0, height: 2.15 }];
  }
  if (kind === "lamp") {
    return [{ sMin: s - 0.09, sMax: s + 0.09, yMin: y - 0.09, yMax: y + 0.09, base: 0, height: 3.6 }];
  }
  if (kind === "washing-line") {
    return [
      { sMin: s - 0.06, sMax: s + 0.06, yMin: y - 1.6, yMax: y - 1.48, base: 0, height: 2.0 },
      { sMin: s - 0.06, sMax: s + 0.06, yMin: y + 1.48, yMax: y + 1.6, base: 0, height: 2.0 },
    ];
  }
  return [];
}

// Pure headless obstacle collector (walls, sloped roof slabs, porch roofs & posts, door canopies, fences, garden walls, solid props).
export function collectResidentialObstacles(layout) {
  const obstacles = [];

  for (let i = 0; i < layout.buildings.length; i++) {
    const bld = layout.buildings[i];
    for (let t = 0; t < bld.tiers.length; t++) {
      const tier = bld.tiers[t];
      obstacles.push(
        makeObstacle(
          tier.rect.sMin,
          tier.rect.sMax,
          tier.rect.yMin,
          tier.rect.yMax,
          tier.base,
          tier.height,
        ),
      );
    }
    const topTier = bld.tiers[bld.tiers.length - 1];
    const roofSlabs = pitchedRoofSlabs(topTier.rect, topTier.base + topTier.height, bld.roof);
    for (let k = 0; k < roofSlabs.length; k++) {
      const sl = roofSlabs[k];
      obstacles.push(makeObstacle(sl.sMin, sl.sMax, sl.yMin, sl.yMax, sl.base, sl.height));
    }
    if (bld.style === "cottage") {
      const pr = cottagePorchRect(bld);
      obstacles.push(makeObstacle(pr.sMin, pr.sMax, pr.yMin, pr.yMax, 2.48, 0.24));
      const posts = porchPostRects(bld);
      for (let p = 0; p < posts.length; p++) {
        const post = posts[p];
        obstacles.push(makeObstacle(post.sMin, post.sMax, post.yMin, post.yMax, 0, 2.52));
      }
    } else if (bld.door) {
      const cr = doorCanopyRect(bld.door);
      obstacles.push(makeObstacle(cr.sMin, cr.sMax, cr.yMin, cr.yMax, 2.38, 0.18));
    }
  }

  for (let i = 0; i < layout.boundaries.length; i++) {
    const bound = layout.boundaries[i];
    if (bound.kind === "hedge") continue;
    const segs = splitBoundarySegments(bound);
    for (let j = 0; j < segs.length; j++) {
      const seg = segs[j];
      obstacles.push(makeObstacle(seg.sMin, seg.sMax, seg.yMin, seg.yMax, 0, bound.height));
    }
  }

  for (let i = 0; i < layout.props.length; i++) {
    const prisms = propSolidPrisms(layout.props[i]);
    for (let j = 0; j < prisms.length; j++) {
      const pr = prisms[j];
      obstacles.push(makeObstacle(pr.sMin, pr.sMax, pr.yMin, pr.yMax, pr.base, pr.height));
    }
  }

  return obstacles;
}

export function collectStadiumHoardingObstacles() {
  const r = STADIUM_HOARDING_RECT;
  const t = 0.6;
  const h = 3.4;
  return [
    makeObstacle(r.sMin, r.sMax, r.yMin, r.yMin + t, 0, h),
    makeObstacle(r.sMin, r.sMax, r.yMax - t, r.yMax, 0, h),
    makeObstacle(r.sMin, r.sMin + t, r.yMin, r.yMax, 0, h),
    makeObstacle(r.sMax - t, r.sMax, r.yMin, r.yMax, 0, h),
  ];
}

function addTri(batch, a, b, c, colorRgb) {
  batch.addQuad(a, b, c, c, null, colorRgb);
}

function addGableRoof(roofBatch, wallBatch, rect, baseH, pitchH, ridgeAxis, roofRgb, wallRgb) {
  const ov = GABLE_OVERHANG;
  const s0 = rect.sMin - ov;
  const s1 = rect.sMax + ov;
  const y0 = rect.yMin - ov;
  const y1 = rect.yMax + ov;
  const topH = baseH + pitchH;
  const aoRgb = [roofRgb[0] * 0.68, roofRgb[1] * 0.68, roofRgb[2] * 0.68];
  const segs = Math.max(1, Math.ceil((s1 - s0) / 2.2));

  if (ridgeAxis === "s") {
    const yMid = (rect.yMin + rect.yMax) * 0.5;
    for (let i = 0; i < segs; i++) {
      const sa = s0 + ((s1 - s0) * i) / segs;
      const sb = s0 + ((s1 - s0) * (i + 1)) / segs;
      const sw = cylPoint(sa, y0, baseH);
      const se = cylPoint(sb, y0, baseH);
      const nw = cylPoint(sa, y1, baseH);
      const ne = cylPoint(sb, y1, baseH);
      const rw = cylPoint(sa, yMid, topH);
      const re = cylPoint(sb, yMid, topH);
      roofBatch.addQuad(sw, se, re, rw, null, roofRgb);
      roofBatch.addQuad(ne, nw, rw, re, null, roofRgb);
      roofBatch.addQuad(se, sw, nw, ne, null, aoRgb);
    }

    const gsw = cylPoint(rect.sMin, rect.yMin, baseH);
    const gnw = cylPoint(rect.sMin, rect.yMax, baseH);
    const grw = cylPoint(rect.sMin, yMid, topH);
    addTri(wallBatch, gnw, gsw, grw, wallRgb);

    const gse = cylPoint(rect.sMax, rect.yMin, baseH);
    const gne = cylPoint(rect.sMax, rect.yMax, baseH);
    const gre = cylPoint(rect.sMax, yMid, topH);
    addTri(wallBatch, gse, gne, gre, wallRgb);
  } else {
    const sMid = (rect.sMin + rect.sMax) * 0.5;
    const halfSegs = Math.max(1, Math.ceil((sMid - s0) / 2.2));
    for (let i = 0; i < halfSegs; i++) {
      const t0 = i / halfSegs;
      const t1 = (i + 1) / halfSegs;
      // West slope (s0 -> sMid)
      const wsa = s0 + (sMid - s0) * t0;
      const wsb = s0 + (sMid - s0) * t1;
      const wha = baseH + pitchH * t0;
      const whb = baseH + pitchH * t1;
      roofBatch.addQuad(
        cylPoint(wsa, y0, wha),
        cylPoint(wsb, y0, whb),
        cylPoint(wsb, y1, whb),
        cylPoint(wsa, y1, wha),
        null,
        roofRgb,
      );
      // East slope (sMid -> s1)
      const esa = sMid + (s1 - sMid) * t0;
      const esb = sMid + (s1 - sMid) * t1;
      const eha = topH - pitchH * t0;
      const ehb = topH - pitchH * t1;
      roofBatch.addQuad(
        cylPoint(esa, y0, eha),
        cylPoint(esb, y0, ehb),
        cylPoint(esb, y1, ehb),
        cylPoint(esa, y1, eha),
        null,
        roofRgb,
      );
    }
    for (let i = 0; i < segs; i++) {
      const sa = s0 + ((s1 - s0) * i) / segs;
      const sb = s0 + ((s1 - s0) * (i + 1)) / segs;
      roofBatch.addQuad(
        cylPoint(sb, y0, baseH),
        cylPoint(sa, y0, baseH),
        cylPoint(sa, y1, baseH),
        cylPoint(sb, y1, baseH),
        null,
        aoRgb,
      );
    }

    const wallSegs = Math.max(1, Math.ceil((rect.sMax - rect.sMin) / 2.2));
    const grs = cylPoint(sMid, rect.yMin, topH);
    const grn = cylPoint(sMid, rect.yMax, topH);
    for (let i = 0; i < wallSegs; i++) {
      const sa = rect.sMin + ((rect.sMax - rect.sMin) * i) / wallSegs;
      const sb = rect.sMin + ((rect.sMax - rect.sMin) * (i + 1)) / wallSegs;
      addTri(wallBatch, cylPoint(sa, rect.yMin, baseH), cylPoint(sb, rect.yMin, baseH), grs, wallRgb);
      addTri(wallBatch, cylPoint(sb, rect.yMax, baseH), cylPoint(sa, rect.yMax, baseH), grn, wallRgb);
    }
  }
}

function addHipRoof(roofBatch, rect, baseH, pitchH, roofRgb) {
  const ov = HIP_OVERHANG;
  const s0 = rect.sMin - ov;
  const s1 = rect.sMax + ov;
  const y0 = rect.yMin - ov;
  const y1 = rect.yMax + ov;
  const sMid = (s0 + s1) * 0.5;
  const yMid = (y0 + y1) * 0.5;
  const topH = baseH + pitchH;
  const aoRgb = [roofRgb[0] * 0.68, roofRgb[1] * 0.68, roofRgb[2] * 0.68];
  const segs = Math.max(1, Math.ceil((s1 - s0) / 2.2));
  const rMin = sMid - HIP_RIDGE_HALF;
  const rMax = sMid + HIP_RIDGE_HALF;

  for (let i = 0; i < segs; i++) {
    const t0 = i / segs;
    const t1 = (i + 1) / segs;
    const sa = s0 + (s1 - s0) * t0;
    const sb = s0 + (s1 - s0) * t1;
    const ra = rMin + (rMax - rMin) * t0;
    const rb = rMin + (rMax - rMin) * t1;
    const sw = cylPoint(sa, y0, baseH);
    const se = cylPoint(sb, y0, baseH);
    const nw = cylPoint(sa, y1, baseH);
    const ne = cylPoint(sb, y1, baseH);
    const pRa = cylPoint(ra, yMid, topH);
    const pRb = cylPoint(rb, yMid, topH);
    roofBatch.addQuad(sw, se, pRb, pRa, null, roofRgb);
    roofBatch.addQuad(ne, nw, pRa, pRb, null, roofRgb);
    roofBatch.addQuad(se, sw, nw, ne, null, aoRgb);
  }
  const sw0 = cylPoint(s0, y0, baseH);
  const nw0 = cylPoint(s0, y1, baseH);
  const se1 = cylPoint(s1, y0, baseH);
  const ne1 = cylPoint(s1, y1, baseH);
  const r0 = cylPoint(rMin, yMid, topH);
  const r1 = cylPoint(rMax, yMid, topH);
  addTri(roofBatch, nw0, sw0, r0, roofRgb);
  addTri(roofBatch, se1, ne1, r1, roofRgb);
}

function addTree(trunksBatch, foliageBatch, s, y, scale = 1.0) {
  const tw = 0.22 * scale;
  const th = 2.5 * scale;
  trunksBatch.addCurvedPrism({
    sMin: s - tw,
    sMax: s + tw,
    yMin: y - tw,
    yMax: y + tw,
    base: 0,
    height: th,
    colorRgb: [0.35, 0.25, 0.17],
    includeTop: false,
    segs: 1,
  });
  const cw = 1.65 * scale;
  const ch = 2.2 * scale;
  foliageBatch.addCurvedPrism({
    sMin: s - cw,
    sMax: s + cw,
    yMin: y - cw,
    yMax: y + cw,
    base: th - 0.3 * scale,
    height: ch,
    colorRgb: [0.25, 0.44, 0.23],
    topColorRgb: [0.32, 0.52, 0.27],
    segs: 1,
  });
  const cw2 = 1.05 * scale;
  foliageBatch.addCurvedPrism({
    sMin: s - cw2,
    sMax: s + cw2,
    yMin: y - cw2,
    yMax: y + cw2,
    base: th + ch - 0.35 * scale,
    height: 1.2 * scale,
    colorRgb: [0.33, 0.53, 0.28],
    segs: 1,
  });
}

function addPropGeometry(trimBatch, trunksBatch, foliageBatch, lampsBatch, prop) {
  const { kind, s, y } = prop;
  if (kind === "tree") {
    addTree(trunksBatch, foliageBatch, s, y, 1.0);
  } else if (kind === "bench") {
    trimBatch.addCurvedPrism({
      sMin: s - 0.85,
      sMax: s + 0.85,
      yMin: y - 0.32,
      yMax: y + 0.32,
      base: 0.42,
      height: 0.12,
      colorRgb: [0.46, 0.32, 0.21],
      segs: 1,
    });
    trimBatch.addCurvedPrism({
      sMin: s - 0.78,
      sMax: s - 0.66,
      yMin: y - 0.26,
      yMax: y + 0.26,
      base: 0,
      height: 0.42,
      colorRgb: [0.24, 0.26, 0.28],
      segs: 1,
    });
    trimBatch.addCurvedPrism({
      sMin: s + 0.66,
      sMax: s + 0.78,
      yMin: y - 0.26,
      yMax: y + 0.26,
      base: 0,
      height: 0.42,
      colorRgb: [0.24, 0.26, 0.28],
      segs: 1,
    });
  } else if (kind === "planter") {
    trimBatch.addCurvedPrism({
      sMin: s - 0.55,
      sMax: s + 0.55,
      yMin: y - 0.55,
      yMax: y + 0.55,
      base: 0,
      height: 0.58,
      colorRgb: [0.60, 0.44, 0.34],
      segs: 1,
    });
    foliageBatch.addCurvedPrism({
      sMin: s - 0.48,
      sMax: s + 0.48,
      yMin: y - 0.48,
      yMax: y + 0.48,
      base: 0.55,
      height: 0.55,
      colorRgb: [0.30, 0.50, 0.26],
      segs: 1,
    });
  } else if (kind === "bin") {
    trimBatch.addCurvedPrism({
      sMin: s - 0.28,
      sMax: s + 0.28,
      yMin: y - 0.28,
      yMax: y + 0.28,
      base: 0,
      height: 0.92,
      colorRgb: [0.26, 0.32, 0.28],
      segs: 1,
    });
  } else if (kind === "mailbox") {
    trimBatch.addCurvedPrism({
      sMin: s - 0.08,
      sMax: s + 0.08,
      yMin: y - 0.08,
      yMax: y + 0.08,
      base: 0,
      height: 1.05,
      colorRgb: [0.28, 0.30, 0.32],
      segs: 1,
    });
    trimBatch.addCurvedPrism({
      sMin: s - 0.20,
      sMax: s + 0.20,
      yMin: y - 0.14,
      yMax: y + 0.14,
      base: 1.02,
      height: 0.26,
      colorRgb: [0.68, 0.26, 0.22],
      segs: 1,
    });
  } else if (kind === "bike") {
    trimBatch.addCurvedPrism({
      sMin: s - 0.12,
      sMax: s + 0.12,
      yMin: y - 0.78,
      yMax: y + 0.78,
      base: 0.28,
      height: 0.65,
      colorRgb: [0.25, 0.44, 0.56],
      segs: 1,
    });
  } else if (kind === "washing-line") {
    trimBatch.addCurvedPrism({
      sMin: s - 0.06,
      sMax: s + 0.06,
      yMin: y - 1.6,
      yMax: y - 1.48,
      base: 0,
      height: 2.0,
      colorRgb: [0.42, 0.44, 0.46],
      segs: 1,
    });
    trimBatch.addCurvedPrism({
      sMin: s - 0.06,
      sMax: s + 0.06,
      yMin: y + 1.48,
      yMax: y + 1.6,
      base: 0,
      height: 2.0,
      colorRgb: [0.42, 0.44, 0.46],
      segs: 1,
    });
    trimBatch.addCurvedPrism({
      sMin: s - 0.04,
      sMax: s + 0.04,
      yMin: y - 1.4,
      yMax: y + 1.4,
      base: 1.45,
      height: 0.48,
      colorRgb: [0.88, 0.86, 0.82],
      segs: 1,
    });
  } else if (kind === "shed") {
    trimBatch.addCurvedPrism({
      sMin: s - 1.1,
      sMax: s + 1.1,
      yMin: y - 1.3,
      yMax: y + 1.3,
      base: 0,
      height: 2.15,
      colorRgb: [0.48, 0.37, 0.26],
      topColorRgb: [0.32, 0.34, 0.36],
      segs: 1,
    });
  } else if (kind === "lamp") {
    trimBatch.addCurvedPrism({
      sMin: s - 0.09,
      sMax: s + 0.09,
      yMin: y - 0.09,
      yMax: y + 0.09,
      base: 0,
      height: 3.6,
      colorRgb: [0.22, 0.24, 0.27],
      segs: 1,
    });
    lampsBatch.addCurvedPrism({
      sMin: s - 0.22,
      sMax: s + 0.22,
      yMin: y - 0.22,
      yMax: y + 0.22,
      base: 3.55,
      height: 0.38,
      colorRgb: [1.0, 0.88, 0.64],
      segs: 1,
    });
  }
}

export function buildResidential(parent, layout) {
  const group = new THREE.Group();
  group.name = `residential_${layout.id}`;

  const surfacesBatch = createFaceBatch({ withColor: true, withUv: false });
  const wallsBatch = createFaceBatch({ withColor: true, withUv: true });
  const walkupBatch = createFaceBatch({ withColor: true, withUv: true });
  const roofsBatch = createFaceBatch({ withColor: true, withUv: false });
  const trimBatch = createFaceBatch({ withColor: true, withUv: false });
  const trunksBatch = createFaceBatch({ withColor: true, withUv: false });
  const foliageBatch = createFaceBatch({ withColor: true, withUv: false });
  const lampsBatch = createFaceBatch({ withColor: true, withUv: false });

  // 1. Ground surfaces with warm stone kerbs along lanes, partitioned at lane intersections
  const surfHeights = { yard: 0.03, green: 0.035, court: 0.045, path: 0.05, lane: 0.055 };
  const kerbRgb = [0.64, 0.60, 0.54];
  const laneRects = layout.surfaces.filter((sf) => sf.kind === "lane").map((sf) => sf.rect);
  let laneIdx = 0;
  for (let i = 0; i < layout.surfaces.length; i++) {
    const sf = layout.surfaces[i];
    const rgb = SURFACE_RGB[sf.kind] || SURFACE_RGB.lane;
    const h = surfHeights[sf.kind] || 0.04;
    if (sf.kind !== "lane") {
      surfacesBatch.addCurvedPatch(sf.rect.sMin, sf.rect.sMax, sf.rect.yMin, sf.rect.yMax, h, rgb);
      continue;
    }
    const priorLanes = laneRects.slice(0, laneIdx);
    const otherLanes = laneRects.filter((_, idx) => idx !== laneIdx);
    laneIdx++;

    const patchPieces = subtractRects(sf.rect, priorLanes);
    for (let p = 0; p < patchPieces.length; p++) {
      const r = patchPieces[p];
      surfacesBatch.addCurvedPatch(r.sMin, r.sMax, r.yMin, r.yMax, h, rgb);
    }

    // Raised kerbs along the long edges of each lane, clipped where another lane crosses
    const spanS = sf.rect.sMax - sf.rect.sMin;
    const spanY = sf.rect.yMax - sf.rect.yMin;
    const kerbRects =
      spanY >= spanS
        ? [
            { sMin: sf.rect.sMin - 0.25, sMax: sf.rect.sMin, yMin: sf.rect.yMin, yMax: sf.rect.yMax, segs: 1 },
            { sMin: sf.rect.sMax, sMax: sf.rect.sMax + 0.25, yMin: sf.rect.yMin, yMax: sf.rect.yMax, segs: 1 },
          ]
        : [
            { sMin: sf.rect.sMin, sMax: sf.rect.sMax, yMin: sf.rect.yMin - 0.25, yMax: sf.rect.yMin, segs: null },
            { sMin: sf.rect.sMin, sMax: sf.rect.sMax, yMin: sf.rect.yMax, yMax: sf.rect.yMax + 0.25, segs: null },
          ];
    for (let k = 0; k < kerbRects.length; k++) {
      const kr = kerbRects[k];
      const clipped = subtractRects(kr, otherLanes);
      for (let c = 0; c < clipped.length; c++) {
        const seg = clipped[c];
        trimBatch.addCurvedPrism({
          sMin: seg.sMin,
          sMax: seg.sMax,
          yMin: seg.yMin,
          yMax: seg.yMax,
          base: 0,
          height: 0.14,
          colorRgb: kerbRgb,
          segs: kr.segs,
        });
      }
    }
  }

  // 2. Buildings (domestic scale: 2x2 windows per 6x6.6m tile for houses; 4x3 per 12x10.2m for walk-ups)
  const roofPalette = [ROOF_RGB.slate, ROOF_RGB.clay, ROOF_RGB.terracotta, ROOF_RGB.charcoal];
  let hasWalkup = false;
  for (let i = 0; i < layout.buildings.length; i++) {
    const bld = layout.buildings[i];
    const baseRgb = PALETTE_RGB[bld.palette] || PALETTE_RGB.cream;
    const aoBaseRgb = [baseRgb[0] * 0.72, baseRgb[1] * 0.72, baseRgb[2] * 0.72];
    const targetWallBatch = bld.style === "walkup" ? walkupBatch : wallsBatch;
    if (bld.style === "walkup") hasWalkup = true;

    for (let t = 0; t < bld.tiers.length; t++) {
      const tier = bld.tiers[t];
      const r = tier.rect;
      // Plinth / base AO strip (0..0.42m)
      trimBatch.addCurvedPrism({
        sMin: r.sMin - 0.04,
        sMax: r.sMax + 0.04,
        yMin: r.yMin - 0.04,
        yMax: r.yMax + 0.04,
        base: tier.base,
        height: 0.42,
        colorRgb: aoBaseRgb,
        includeTop: false,
        segs: 1,
      });

      targetWallBatch.addCurvedPrism({
        sMin: r.sMin,
        sMax: r.sMax,
        yMin: r.yMin,
        yMax: r.yMax,
        base: tier.base,
        height: tier.height,
        tileW: bld.style === "walkup" ? 12.0 : 6.0,
        tileH: bld.style === "walkup" ? 10.2 : 6.6,
        uOffset: (i % 4) * 0.25,
        colorRgb: baseRgb,
        includeTop: bld.roof.kind === "flat",
        topBatch: bld.roof.kind === "flat" ? roofsBatch : null,
        topColorRgb: ROOF_RGB.flat,
      });

      // Rowhouse party-wall pilasters so adjacent units read as individual houses
      if (bld.style === "rowhouse") {
        const pilRgb = [0.84, 0.81, 0.76];
        const sideS = bld.door.side === "east" ? r.sMax : r.sMin;
        const ps0 = bld.door.side === "east" ? sideS : sideS - 0.14;
        const ps1 = bld.door.side === "east" ? sideS + 0.14 : sideS;
        trimBatch.addCurvedPrism({
          sMin: ps0,
          sMax: ps1,
          yMin: r.yMin - 0.08,
          yMax: r.yMin + 0.12,
          base: 0,
          height: tier.height,
          colorRgb: pilRgb,
          segs: 1,
        });
      }

      if (t === bld.tiers.length - 1) {
        const roofRgb =
          bld.roof.kind === "flat"
            ? ROOF_RGB.flat
            : roofPalette[i % roofPalette.length];
        const topH = tier.base + tier.height;
        const pitchVar = bld.style === "rowhouse" ? (i % 3) * 0.18 : 0;
        if (bld.roof.kind === "gable") {
          addGableRoof(
            roofsBatch,
            trimBatch,
            r,
            topH,
            bld.roof.pitchHeight + pitchVar,
            bld.roof.ridgeAxis,
            roofRgb,
            baseRgb,
          );
          // Domestic brick chimney on alternating houses
          if (i % 2 === 0) {
            const cs = (r.sMin + r.sMax) * 0.5 + (bld.door.side === "east" ? -1.5 : 1.5);
            const cy = r.yMin + 1.2;
            trimBatch.addCurvedPrism({
              sMin: cs - 0.35,
              sMax: cs + 0.35,
              yMin: cy - 0.35,
              yMax: cy + 0.35,
              base: topH + bld.roof.pitchHeight * 0.5,
              height: 1.5,
              colorRgb: [0.58, 0.32, 0.25],
              segs: 1,
            });
          }
        } else if (bld.roof.kind === "hip") {
          addHipRoof(roofsBatch, r, topH, bld.roof.pitchHeight, roofRgb);
        } else if (bld.style === "walkup") {
          // Warm roof parapet & courtyard balconies on 2nd/3rd storeys
          trimBatch.addCurvedPrism({
            sMin: r.sMin - 0.12,
            sMax: r.sMax + 0.12,
            yMin: r.yMin - 0.12,
            yMax: r.yMax + 0.12,
            base: topH - 0.1,
            height: 0.55,
            colorRgb: [0.76, 0.72, 0.66],
            includeTop: false,
            segs: 1,
          });
          const balcRgb = [0.78, 0.75, 0.70];
          const storeys = tier.height > 12 ? [3.4, 6.8, 10.2] : [3.4, 6.8];
          for (const bh of storeys) {
            if (bld.door.side === "east" || bld.door.side === "west") {
              const bs0 = bld.door.side === "east" ? r.sMax : r.sMin - 1.1;
              const bs1 = bld.door.side === "east" ? r.sMax + 1.1 : r.sMin;
              for (const by of [r.yMin + 7, r.yMin + 17, r.yMin + 27]) {
                if (by + 2.5 < r.yMax) {
                  trimBatch.addCurvedPrism({ sMin: bs0, sMax: bs1, yMin: by - 2.0, yMax: by + 2.0, base: bh, height: 0.95, colorRgb: balcRgb, segs: 1 });
                }
              }
            } else {
              const by0 = bld.door.side === "south" ? r.yMin - 1.1 : r.yMax;
              const by1 = bld.door.side === "south" ? r.yMin : r.yMax + 1.1;
              for (const bs of [r.sMin + 6, r.sMin + 18]) {
                if (bs + 2.5 < r.sMax) {
                  trimBatch.addCurvedPrism({ sMin: bs - 2.2, sMax: bs + 2.2, yMin: by0, yMax: by1, base: bh, height: 0.95, colorRgb: balcRgb, segs: 1 });
                }
              }
            }
          }
        }
      }
    }

    // Door panel + frame + stoop + porch hood
    const door = bld.door;
    const doorPalette = [
      [0.24, 0.34, 0.42],
      [0.48, 0.22, 0.18],
      [0.22, 0.36, 0.26],
      [0.32, 0.24, 0.18],
    ];
    const doorRgb = doorPalette[i % doorPalette.length];
    const dHalf = 0.52;
    if (door.side === "east" || door.side === "west") {
      const ds = door.side === "east" ? 0.08 : -0.08;
      trimBatch.addCurvedPrism({
        sMin: Math.min(door.s, door.s + ds),
        sMax: Math.max(door.s, door.s + ds),
        yMin: door.y - dHalf,
        yMax: door.y + dHalf,
        base: 0.18,
        height: 2.1,
        colorRgb: doorRgb,
        segs: 1,
      });
      const st0 = door.side === "east" ? door.s : door.s - 0.95;
      const st1 = door.side === "east" ? door.s + 0.95 : door.s;
      trimBatch.addCurvedPrism({
        sMin: st0,
        sMax: st1,
        yMin: door.y - 0.9,
        yMax: door.y + 0.9,
        base: 0,
        height: 0.2,
        colorRgb: [0.62, 0.58, 0.52],
        segs: 1,
      });
      // Door canopy hood for rowhouses/villas/walk-ups
      if (bld.style !== "cottage") {
        trimBatch.addCurvedPrism({
          sMin: st0,
          sMax: st1,
          yMin: door.y - 0.95,
          yMax: door.y + 0.95,
          base: 2.38,
          height: 0.18,
          colorRgb: [0.36, 0.38, 0.40],
          segs: 1,
        });
      }
    } else {
      const dy = door.side === "north" ? 0.08 : -0.08;
      trimBatch.addCurvedPrism({
        sMin: door.s - dHalf,
        sMax: door.s + dHalf,
        yMin: Math.min(door.y, door.y + dy),
        yMax: Math.max(door.y, door.y + dy),
        base: 0.18,
        height: 2.1,
        colorRgb: doorRgb,
        segs: 1,
      });
      const st0 = door.side === "north" ? door.y : door.y - 0.95;
      const st1 = door.side === "north" ? door.y + 0.95 : door.y;
      trimBatch.addCurvedPrism({
        sMin: door.s - 0.9,
        sMax: door.s + 0.9,
        yMin: st0,
        yMax: st1,
        base: 0,
        height: 0.2,
        colorRgb: [0.62, 0.58, 0.52],
        segs: 1,
      });
      if (bld.style !== "cottage") {
        trimBatch.addCurvedPrism({
          sMin: door.s - 0.95,
          sMax: door.s + 0.95,
          yMin: st0,
          yMax: st1,
          base: 2.38,
          height: 0.18,
          colorRgb: [0.36, 0.38, 0.40],
          segs: 1,
        });
      }
    }

    // Cottage covered porch (roof + posts + baked-AO underside)
    if (bld.style === "cottage") {
      const pr = cottagePorchRect(bld);
      trimBatch.addCurvedPrism({
        sMin: pr.sMin,
        sMax: pr.sMax,
        yMin: pr.yMin,
        yMax: pr.yMax,
        base: 2.48,
        height: 0.24,
        colorRgb: [0.48, 0.44, 0.40],
        topColorRgb: ROOF_RGB.slate,
        segs: 1,
      });
      const posts = porchPostRects(bld);
      for (let p = 0; p < posts.length; p++) {
        trimBatch.addCurvedPrism({
          ...posts[p],
          base: 0,
          height: 2.52,
          colorRgb: [0.88, 0.86, 0.82],
          segs: 1,
        });
      }
    }
  }

  // 3. Fences, garden walls, hedges
  for (let i = 0; i < layout.boundaries.length; i++) {
    const bound = layout.boundaries[i];
    const segs = splitBoundarySegments(bound);
    const rgb =
      bound.kind === "wall"
        ? [0.74, 0.69, 0.61]
        : bound.kind === "hedge"
          ? [0.24, 0.43, 0.21]
          : [0.78, 0.75, 0.69];
    const target = bound.kind === "hedge" ? foliageBatch : trimBatch;
    for (let j = 0; j < segs.length; j++) {
      target.addCurvedPrism({
        ...segs[j],
        base: 0,
        height: bound.height,
        colorRgb: rgb,
        segs: 1,
      });
    }
  }

  // 4. Props
  for (let i = 0; i < layout.props.length; i++) {
    addPropGeometry(trimBatch, trunksBatch, foliageBatch, lampsBatch, layout.props[i]);
  }

  // Materials (7-8 total draw calls per neighbourhood, well under <= 12)
  const surfMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  // Domestic 2x2 window atlas: 2 windows wide per 6m frontage, 2 storeys per 6.6m height!
  const wallMat = makeRepeatingFacade("#ffffff", "#5a6c7a", 2, 2, "residential", 17, 1.3);
  wallMat.vertexColors = true;
  const roofMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const trimMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const trunkMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const foliageMat = new THREE.MeshLambertMaterial({ vertexColors: true });
  const lampMat = new THREE.MeshLambertMaterial({
    vertexColors: true,
    emissive: new THREE.Color(0xffd28a),
    emissiveIntensity: 0.25,
  });
  lampMat.userData.nightGlow = {
    baseEmissiveIntensity: 0.15,
    nightEmissiveIntensity: 1.6,
  };

  function addBatchMesh(batch, mat, name, castShadow = true) {
    const mesh = batch.toMesh(mat, name);
    if (!mesh) return;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  addBatchMesh(surfacesBatch, surfMat, `${layout.id}_surfaces`, false);
  addBatchMesh(wallsBatch, wallMat, `${layout.id}_walls`, true);
  if (hasWalkup) {
    // 4x3 window atlas: 3 storeys per 10.2m height (4 storeys at 13.4m)
    const walkupMat = makeRepeatingFacade("#ffffff", "#586b78", 4, 3, "residential", 31, 1.35);
    walkupMat.vertexColors = true;
    addBatchMesh(walkupBatch, walkupMat, `${layout.id}_walkup_walls`, true);
  }
  addBatchMesh(roofsBatch, roofMat, `${layout.id}_roofs`, true);
  addBatchMesh(trimBatch, trimMat, `${layout.id}_trim_props`, true);
  addBatchMesh(trunksBatch, trunkMat, `${layout.id}_trunks`, true);
  addBatchMesh(foliageBatch, foliageMat, `${layout.id}_foliage`, true);
  addBatchMesh(lampsBatch, lampMat, `${layout.id}_lamps`, false);

  parent.add(group);
  return { group, obstacles: collectResidentialObstacles(layout) };
}

function createHoardingSignMaterial() {
  const canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#1b3a4b";
  ctx.fillRect(0, 0, 512, 128);
  ctx.fillStyle = "#e6a83a";
  ctx.fillRect(0, 0, 512, 14);
  ctx.fillRect(0, 114, 512, 14);
  ctx.fillStyle = "#f7f2e7";
  ctx.font = "bold 30px sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("New Dawn Stadium · opening soon", 256, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return new THREE.MeshLambertMaterial({ map: tex });
}

export function buildStadiumHoarding(parent) {
  const group = new THREE.Group();
  group.name = "stadium_hoarding";

  const r = STADIUM_HOARDING_RECT;
  const t = 0.6;
  const h = 3.4;
  const fenceBatch = createFaceBatch({ withColor: true, withUv: false });
  const panelColors = [
    [0.16, 0.34, 0.44],
    [0.24, 0.45, 0.52],
    [0.84, 0.63, 0.25],
    [0.19, 0.38, 0.46],
  ];
  const postRgb = [0.14, 0.18, 0.22];
  const stripeRgb = [0.90, 0.68, 0.24];

  // Segmented coloured hoarding panels along south & north walls
  const segW = 14;
  let idx = 0;
  for (let s = r.sMin; s < r.sMax; s += segW) {
    const s1 = Math.min(r.sMax, s + segW);
    const col = panelColors[idx++ % panelColors.length];
    fenceBatch.addCurvedPrism({ sMin: s, sMax: s1, yMin: r.yMin, yMax: r.yMin + t, base: 0, height: h, colorRgb: col });
    fenceBatch.addCurvedPrism({ sMin: s, sMax: s1, yMin: r.yMax - t, yMax: r.yMax, base: 0, height: h, colorRgb: col });
    fenceBatch.addCurvedPrism({ sMin: s - 0.15, sMax: s + 0.15, yMin: r.yMin - 0.1, yMax: r.yMin + t + 0.1, base: 0, height: h + 0.2, colorRgb: postRgb, segs: 1 });
  }
  // West & east walls
  fenceBatch.addCurvedPrism({ sMin: r.sMin, sMax: r.sMin + t, yMin: r.yMin, yMax: r.yMax, base: 0, height: h, colorRgb: panelColors[0] });
  fenceBatch.addCurvedPrism({ sMin: r.sMax - t, sMax: r.sMax, yMin: r.yMin, yMax: r.yMax, base: 0, height: h, colorRgb: panelColors[1] });

  // Top amber safety band around full perimeter
  fenceBatch.addCurvedPrism({ sMin: r.sMin, sMax: r.sMax, yMin: r.yMin - 0.06, yMax: r.yMin + t + 0.06, base: h - 0.35, height: 0.35, colorRgb: stripeRgb });
  fenceBatch.addCurvedPrism({ sMin: r.sMin - 0.06, sMax: r.sMin + t + 0.06, yMin: r.yMin, yMax: r.yMax, base: h - 0.35, height: 0.35, colorRgb: stripeRgb });

  const fenceMesh = fenceBatch.toMesh(
    new THREE.MeshLambertMaterial({ vertexColors: true }),
    "stadium_hoarding_fence",
  );
  if (fenceMesh) {
    fenceMesh.castShadow = true;
    fenceMesh.receiveShadow = true;
    group.add(fenceMesh);
  }

  // Painted sign boards facing south toward Vesper Mews and west toward the promenade
  const signBatch = createFaceBatch({ withColor: false, withUv: true });
  signBatch.addWallPanel({
    side: "south",
    sMin: 102,
    sMax: 126,
    yMin: r.yMin,
    yMax: r.yMin + t,
    base: 0.65,
    height: 2.3,
    offset: 0.08,
    uMin: 0,
    uMax: 1,
  });
  signBatch.addWallPanel({
    side: "west",
    sMin: r.sMin,
    sMax: r.sMin + t,
    yMin: 710,
    yMax: 734,
    base: 0.65,
    height: 2.3,
    offset: 0.08,
    uMin: 0,
    uMax: 1,
  });
  const signMesh = signBatch.toMesh(createHoardingSignMaterial(), "stadium_hoarding_sign");
  if (signMesh) {
    group.add(signMesh);
  }

  parent.add(group);
  return { group, obstacles: collectStadiumHoardingObstacles() };
}
