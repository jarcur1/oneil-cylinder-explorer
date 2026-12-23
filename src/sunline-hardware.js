import * as THREE from "three";
import { LENGTH } from "./habitat.js";
import {
  SERVICE_MODULE_Y,
  SUNLINE_MODULE_COUNT,
  SUNLINE_MODULE_LENGTH,
} from "./sunline-layout.js";

// Angular convention around the Y cylinder axis:
//   phi = 0   -> (0, y, +r)  maintenance spine / corridor side (+Z)
//   phi = ±PI/2 -> (±r, y, 0) flanks (±X)
//   phi = PI  -> (0, y, -r)  living surface / promenade side (-Z, kept open)

const HALF_SPAN = (LENGTH - 8) / 2;
const MAX_RADIUS = 3.9;

// Near-black blue enamel palette
const ENAMEL_DARK = 0x0e1a28;
const ENAMEL_MAIN = 0x162638;
const ENAMEL_MID = 0x1e3248;
const ENAMEL_LIGHT = 0x28405a;

// Satin champagne metallic palette
const CHAMPAGNE_BRIGHT = 0xe3cfa8;
const CHAMPAGNE_MAIN = 0xd1ba90;
const CHAMPAGNE_MUTED = 0xb89e74;

// Amber marker palette
const AMBER_BRIGHT = 0xf0a42c;
const AMBER_MAIN = 0xd98418;
const AMBER_DEEP = 0xbc6d10;

// Bitmask flags for omitting buried faces on flush-mounted hardware
const OMIT_MIN_T = 1;
const OMIT_MAX_T = 2;
const OMIT_MIN_Y = 4;
const OMIT_MAX_Y = 8;
const OMIT_MIN_R = 16;
const OMIT_MAX_R = 32;

const _color = new THREE.Color();

function createBatch() {
  const positions = [];
  const normals = [];
  const colors = [];

  const indices = [];
  const edge = new THREE.Vector3();
  const normal = new THREE.Vector3();

  // Quad winding is selected from the intended outward normal. Share the
  // diagonal vertices, but retain discontinuities at trim and material edges.
  function face(a, b, c, d, nx, ny, nz, hex) {
    edge.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    normal.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]).crossVectors(edge, normal);
    const base = positions.length / 3;
    if (normal.x * nx + normal.y * ny + normal.z * nz < 0) {
      normal.negate();
      indices.push(base, base + 2, base + 1, base, base + 3, base + 2);
    } else {
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    positions.push(...a, ...b, ...c, ...d);
    _color.setHex(hex);
    for (let i = 0; i < 4; i++) colors.push(_color.r, _color.g, _color.b);
  }

  function addFlatQuad(a, b, c, d, nx, ny, nz, hex) {
    face(a, b, c, d, nx, ny, nz, hex);
    normal.normalize();
    for (let i = 0; i < 4; i++) normals.push(normal.x, normal.y, normal.z);
  }

  function addSmoothQuad(a, b, c, d, n0, n1, n2, n3, hex) {
    face(a, b, c, d, n0[0], n0[1], n0[2], hex);
    normals.push(...n0, ...n1, ...n2, ...n3);
  }

  // Oriented box in a local (u, v, w) orthonormal basis
  function addBasisBox(cx, cy, cz, ux, uy, uz, vx, vy, vz, wx, wy, wz, su, sv, sw, hex, omit = 0) {
    const hu = su * 0.5;
    const hv = sv * 0.5;
    const hw = sw * 0.5;
    const pt = (a, b, c) => [
      cx + a * hu * ux + b * hv * vx + c * hw * wx,
      cy + a * hu * uy + b * hv * vy + c * hw * wy,
      cz + a * hu * uz + b * hv * vz + c * hw * wz,
    ];
    const p000 = pt(-1, -1, -1);
    const p100 = pt(1, -1, -1);
    const p010 = pt(-1, 1, -1);
    const p110 = pt(1, 1, -1);
    const p001 = pt(-1, -1, 1);
    const p101 = pt(1, -1, 1);
    const p011 = pt(-1, 1, 1);
    const p111 = pt(1, 1, 1);

    if (!(omit & OMIT_MAX_R)) addFlatQuad(p001, p101, p111, p011, wx, wy, wz, hex);
    if (!(omit & OMIT_MIN_R)) addFlatQuad(p000, p010, p110, p100, -wx, -wy, -wz, hex);
    if (!(omit & OMIT_MAX_T)) addFlatQuad(p100, p110, p111, p101, ux, uy, uz, hex);
    if (!(omit & OMIT_MIN_T)) addFlatQuad(p000, p001, p011, p010, -ux, -uy, -uz, hex);
    if (!(omit & OMIT_MAX_Y)) addFlatQuad(p010, p011, p111, p110, vx, vy, vz, hex);
    if (!(omit & OMIT_MIN_Y)) addFlatQuad(p000, p100, p101, p001, -vx, -vy, -vz, hex);
  }

  // Axis-aligned box in cylindrical frame at angle phi
  function addCylBox(phi, yCenter, rCenter, wT, lenY, hR, hex, omit = 0) {
    const s = Math.sin(phi);
    const c = Math.cos(phi);
    addBasisBox(
      rCenter * s, yCenter, rCenter * c,
      c, 0, -s,
      0, 1, 0,
      s, 0, c,
      wT, lenY, hR,
      hex,
      omit,
    );
  }

  // Box offset from a tilted cylindrical frame so trim lips sit flush on wing edges
  function addTiltedCylBoxOffset(phi, tiltRad, yCenter, rCenter, offsetU, offsetW, wT, lenY, hR, hex, omit = 0) {
    const s = Math.sin(phi);
    const c = Math.cos(phi);
    const a = phi + tiltRad;
    const sa = Math.sin(a);
    const ca = Math.cos(a);
    const ux = ca;
    const uz = -sa;
    const wx = sa;
    const wz = ca;
    addBasisBox(
      rCenter * s + offsetU * ux + offsetW * wx,
      yCenter,
      rCenter * c + offsetU * uz + offsetW * wz,
      ux, 0, uz,
      0, 1, 0,
      wx, 0, wz,
      wT, lenY, hR,
      hex,
      omit,
    );
  }

  // Cylindrical pipe parallel to Y axis
  function addAxialPipe(phi, y0, y1, rCenter, pipeRadius, sides, hex) {
    const cx = rCenter * Math.sin(phi);
    const cz = rCenter * Math.cos(phi);
    for (let i = 0; i < sides; i++) {
      const a0 = (i / sides) * Math.PI * 2;
      const a1 = ((i + 1) / sides) * Math.PI * 2;
      const nx0 = Math.sin(a0);
      const nz0 = Math.cos(a0);
      const nx1 = Math.sin(a1);
      const nz1 = Math.cos(a1);
      const p0 = [cx + pipeRadius * nx0, y0, cz + pipeRadius * nz0];
      const p1 = [cx + pipeRadius * nx1, y0, cz + pipeRadius * nz1];
      const p2 = [cx + pipeRadius * nx1, y1, cz + pipeRadius * nz1];
      const p3 = [cx + pipeRadius * nx0, y1, cz + pipeRadius * nz0];
      addSmoothQuad(p0, p1, p2, p3, [nx0, 0, nz0], [nx1, 0, nz1], [nx1, 0, nz1], [nx0, 0, nz0], hex);
    }
  }

  // Full-revolution lathe segment list: [{ y0, r0, y1, r1, color }, ...]
  // Profile follows counter-clockwise contour in (y, r): left wall up -> outer top (+y) -> right wall down -> inner bore (-y).
  function addProfileRing(yOffset, segs, segments, smoothRadial = true) {
    const twoPi = Math.PI * 2;
    const sinA = new Float64Array(segments + 1);
    const cosA = new Float64Array(segments + 1);
    for (let i = 0; i <= segments; i++) {
      const a = (i / segments) * twoPi;
      sinA[i] = Math.sin(a);
      cosA[i] = Math.cos(a);
    }
    for (let s = 0; s < segs.length; s++) {
      const seg = segs[s];
      const y0 = yOffset + seg.y0;
      const y1 = yOffset + seg.y1;
      const r0 = Math.min(seg.r0, MAX_RADIUS);
      const r1 = Math.min(seg.r1, MAX_RADIUS);
      const dy = y1 - y0;
      const dr = r1 - r0;
      const len = Math.hypot(dy, dr);
      if (len < 1e-6) continue;
      const ny = -dr / len;
      const nr = dy / len;
      const useSmooth = smoothRadial && Math.abs(nr) > 0.25;
      for (let i = 0; i < segments; i++) {
        const s0 = sinA[i];
        const c0 = cosA[i];
        const s1 = sinA[i + 1];
        const c1 = cosA[i + 1];
        const p0 = [r0 * s0, y0, r0 * c0];
        const p1 = [r0 * s1, y0, r0 * c1];
        const p2 = [r1 * s1, y1, r1 * c1];
        const p3 = [r1 * s0, y1, r1 * c0];
        if (useSmooth) {
          addSmoothQuad(
            p0, p1, p2, p3,
            [nr * s0, ny, nr * c0],
            [nr * s1, ny, nr * c1],
            [nr * s1, ny, nr * c1],
            [nr * s0, ny, nr * c0],
            seg.color,
          );
        } else {
          const sm = (s0 + s1) * 0.5;
          const cm = (c0 + c1) * 0.5;
          addFlatQuad(p0, p1, p2, p3, nr * sm, ny, nr * cm, seg.color);
        }
      }
    }
  }

  // Open partial cylindrical arc sector (thick curved rib / baffle shell)
  function addArcSector(phiStart, phiEnd, y0, y1, rInner, rOuter, steps, hex, capSides = true) {
    const rOut = Math.min(rOuter, MAX_RADIUS);
    const sinA = new Float64Array(steps + 1);
    const cosA = new Float64Array(steps + 1);
    for (let i = 0; i <= steps; i++) {
      const a = phiStart + ((phiEnd - phiStart) * i) / steps;
      sinA[i] = Math.sin(a);
      cosA[i] = Math.cos(a);
    }
    for (let i = 0; i < steps; i++) {
      const s0 = sinA[i];
      const c0 = cosA[i];
      const s1 = sinA[i + 1];
      const c1 = cosA[i + 1];
      const sm = (s0 + s1) * 0.5;
      const cm = (c0 + c1) * 0.5;
      const o00 = [rOut * s0, y0, rOut * c0];
      const o10 = [rOut * s1, y0, rOut * c1];
      const o11 = [rOut * s1, y1, rOut * c1];
      const o01 = [rOut * s0, y1, rOut * c0];
      const i00 = [rInner * s0, y0, rInner * c0];
      const i10 = [rInner * s1, y0, rInner * c1];
      const i11 = [rInner * s1, y1, rInner * c1];
      const i01 = [rInner * s0, y1, rInner * c0];
      addFlatQuad(o00, o10, o11, o01, sm, 0, cm, hex);
      addFlatQuad(i00, i01, i11, i10, -sm, 0, -cm, hex);
      addFlatQuad(i01, o01, o11, i11, 0, 1, 0, hex);
      addFlatQuad(i00, i10, o10, o00, 0, -1, 0, hex);
    }
    if (capSides) {
      const sS = sinA[0];
      const cS = cosA[0];
      addFlatQuad(
        [rInner * sS, y0, rInner * cS],
        [rOut * sS, y0, rOut * cS],
        [rOut * sS, y1, rOut * cS],
        [rInner * sS, y1, rInner * cS],
        -cS, 0, sS, hex,
      );
      const sE = sinA[steps];
      const cE = cosA[steps];
      addFlatQuad(
        [rInner * sE, y0, rInner * cE],
        [rInner * sE, y1, rInner * cE],
        [rOut * sE, y1, rOut * cE],
        [rOut * sE, y0, rOut * cE],
        cE, 0, -sE, hex,
      );
    }
  }

  // Single curved inner reflector sheet facing radially inward toward the core
  function addArcInnerSheet(phiStart, phiEnd, y0, y1, rSheet, steps, hex) {
    const sinA = new Float64Array(steps + 1);
    const cosA = new Float64Array(steps + 1);
    for (let i = 0; i <= steps; i++) {
      const a = phiStart + ((phiEnd - phiStart) * i) / steps;
      sinA[i] = Math.sin(a);
      cosA[i] = Math.cos(a);
    }
    for (let i = 0; i < steps; i++) {
      const s0 = sinA[i];
      const c0 = cosA[i];
      const s1 = sinA[i + 1];
      const c1 = cosA[i + 1];
      const sm = (s0 + s1) * 0.5;
      const cm = (c0 + c1) * 0.5;
      addFlatQuad(
        [rSheet * s0, y0, rSheet * c0],
        [rSheet * s0, y1, rSheet * c0],
        [rSheet * s1, y1, rSheet * c1],
        [rSheet * s1, y0, rSheet * c1],
        -sm, 0, -cm, hex,
      );
    }
  }

  function toGeometry() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    return geometry;
  }

  return {
    addCylBox,
    addTiltedCylBoxOffset,
    addAxialPipe,
    addProfileRing,
    addArcSector,
    addArcInnerSheet,
    toGeometry,
  };
}

function addOpenBand(batch, yOffset, y0, y1, rBase, rOuter, segments, colorMain, colorSide) {
  batch.addProfileRing(yOffset, [
    { y0, r0: rBase, y1: y0, r1: rOuter, color: colorSide },
    { y0, r0: rOuter, y1, r1: rOuter, color: colorMain },
    { y0: y1, r0: rOuter, y1, r1: rBase, color: colorSide },
  ], segments, true);
}

// Heavy stepped inter-module structural joint collar (7.2m span across seam)
function buildInterModuleCollar(batch, yJoint, isPerf) {
  const segs = isPerf ? 10 : 14;

  // Main dark-blue enamel stepped cuff with recessed center seam groove
  const cuffProfile = [
    { y0: -3.6, r0: 1.66, y1: -3.6, r1: 2.08, color: ENAMEL_DARK },
    { y0: -3.6, r0: 2.08, y1: -2.6, r1: 2.58, color: ENAMEL_MID },
    { y0: -2.6, r0: 2.58, y1: -0.48, r1: 2.58, color: ENAMEL_MAIN },
    { y0: -0.48, r0: 2.58, y1: -0.48, r1: 2.38, color: ENAMEL_DARK },
    { y0: -0.48, r0: 2.38, y1: 0.48, r1: 2.38, color: ENAMEL_DARK },
    { y0: 0.48, r0: 2.38, y1: 0.48, r1: 2.58, color: ENAMEL_DARK },
    { y0: 0.48, r0: 2.58, y1: 2.6, r1: 2.58, color: ENAMEL_MAIN },
    { y0: 2.6, r0: 2.58, y1: 3.6, r1: 2.08, color: ENAMEL_MID },
    { y0: 3.6, r0: 2.08, y1: 3.6, r1: 1.66, color: ENAMEL_DARK },
    { y0: 3.6, r0: 1.66, y1: -3.6, r1: 1.66, color: ENAMEL_DARK },
  ];
  batch.addProfileRing(yJoint, cuffProfile, segs, true);

  // Dual proud satin champagne clamping bands flanking the seam
  addOpenBand(batch, yJoint, -1.92, -1.04, 2.54, 2.94, segs, CHAMPAGNE_BRIGHT, CHAMPAGNE_MUTED);
  addOpenBand(batch, yJoint, 1.04, 1.92, 2.54, 2.94, segs, CHAMPAGNE_BRIGHT, CHAMPAGNE_MUTED);

  // Outer satin champagne shoulder trim rings (high/cinematic)
  if (!isPerf) {
    addOpenBand(batch, yJoint, -3.12, -2.76, 2.26, 2.48, segs, CHAMPAGNE_MAIN, CHAMPAGNE_MUTED);
    addOpenBand(batch, yJoint, 2.76, 3.12, 2.26, 2.48, segs, CHAMPAGNE_MAIN, CHAMPAGNE_MUTED);
  }

  // Prominent amber center seam marker band legible from 360m
  addOpenBand(batch, yJoint, -0.32, 0.32, 2.38, 2.82, segs, AMBER_BRIGHT, AMBER_DEEP);

  // Radial structural gusset lugs & metal cap plates
  const lugCount = isPerf ? 4 : 8;
  for (let k = 0; k < lugCount; k++) {
    const phi = (k / lugCount) * Math.PI * 2;
    batch.addCylBox(phi, yJoint, 2.92, 0.38, 3.9, 1.04, ENAMEL_MID, OMIT_MIN_R);
    if (!isPerf) {
      batch.addCylBox(phi, yJoint, 3.47, 0.24, 3.4, 0.08, CHAMPAGNE_MAIN, OMIT_MIN_R);
    }
  }

  // Four cardinal amber alignment fiducial pips on the main cuff shoulders
  for (let k = 0; k < 4; k++) {
    const phi = (k / 4) * Math.PI * 2;
    batch.addCylBox(phi, yJoint - 2.26, 2.66, 0.42, 0.42, 0.16, AMBER_MAIN, OMIT_MIN_R);
    batch.addCylBox(phi, yJoint + 2.26, 2.66, 0.42, 0.42, 0.16, AMBER_MAIN, OMIT_MIN_R);
  }

  // Transition boots tying collar cleanly into dorsal twin spine rails (+Z)
  if (!isPerf) {
    for (const side of [-1, 1]) {
      const phi = side * 0.4538; // ±26 deg
      batch.addCylBox(phi, yJoint, 2.74, 0.46, 7.6, 0.38, ENAMEL_LIGHT, OMIT_MIN_R);
    }
  }
}

// Terminal bulkhead collar sealing each end of the 9-module array
function buildEndcapCollar(batch, yEdge, dir, isPerf) {
  const segs = isPerf ? 10 : 16;
  const order = (arr) => (dir > 0 ? arr : arr.slice().reverse().map((s) => ({
    y0: -s.y1,
    r0: s.r1,
    y1: -s.y0,
    r1: s.r0,
    color: s.color,
  })));

  const bellProfile = isPerf
    ? [
        { y0: 0, r0: 1.66, y1: 0, r1: 3.62, color: ENAMEL_DARK },
        { y0: 0, r0: 3.62, y1: 1.8, r1: 3.62, color: ENAMEL_MAIN },
        { y0: 1.8, r0: 3.62, y1: 4.2, r1: 2.38, color: ENAMEL_MID },
        { y0: 4.2, r0: 2.38, y1: 5.2, r1: 2.02, color: ENAMEL_MAIN },
        { y0: 5.2, r0: 2.02, y1: 5.2, r1: 1.66, color: ENAMEL_DARK },
        { y0: 5.2, r0: 1.66, y1: 0, r1: 1.66, color: ENAMEL_DARK },
      ]
    : [
        { y0: 0, r0: 1.66, y1: 0, r1: 3.66, color: ENAMEL_DARK },
        { y0: 0, r0: 3.66, y1: 1.4, r1: 3.66, color: ENAMEL_MAIN },
        { y0: 1.4, r0: 3.66, y1: 1.4, r1: 3.12, color: ENAMEL_DARK },
        { y0: 1.4, r0: 3.12, y1: 2.8, r1: 3.12, color: ENAMEL_MAIN },
        { y0: 2.8, r0: 3.12, y1: 4.3, r1: 2.38, color: ENAMEL_MID },
        { y0: 4.3, r0: 2.38, y1: 5.2, r1: 2.02, color: ENAMEL_MAIN },
        { y0: 5.2, r0: 2.02, y1: 5.2, r1: 1.66, color: ENAMEL_DARK },
        { y0: 5.2, r0: 1.66, y1: 0, r1: 1.66, color: ENAMEL_DARK },
      ];
  batch.addProfileRing(yEdge, order(bellProfile), segs, true);

  // Heavy champagne flange band + inner accent ring
  const b0 = Math.min(dir * 0.42, dir * 1.18);
  const b1 = Math.max(dir * 0.42, dir * 1.18);
  addOpenBand(batch, yEdge, b0, b1, 3.62, 3.74, segs, CHAMPAGNE_BRIGHT, CHAMPAGNE_MUTED);
  if (!isPerf) {
    const s0 = Math.min(dir * 2.95, dir * 3.55);
    const s1 = Math.max(dir * 2.95, dir * 3.55);
    addOpenBand(batch, yEdge, s0, s1, 2.74, 3.04, segs, CHAMPAGNE_MAIN, CHAMPAGNE_MUTED);
  }

  // Amber terminal alignment band & cardinal docking blocks
  const a0 = Math.min(dir * 1.92, dir * 2.48);
  const a1 = Math.max(dir * 1.92, dir * 2.48);
  addOpenBand(batch, yEdge, a0, a1, 3.08, 3.24, segs, AMBER_BRIGHT, AMBER_DEEP);
  if (!isPerf) {
    for (let k = 0; k < 4; k++) {
      const phi = (k / 4) * Math.PI * 2;
      batch.addCylBox(phi, yEdge + dir * 2.2, 3.32, 0.56, 0.72, 0.22, AMBER_MAIN, OMIT_MIN_R);
    }
  }

  // Radial bulkhead gussets (max corner radius ~3.78m <= 3.9m)
  const gussetCount = isPerf ? 4 : 8;
  for (let k = 0; k < gussetCount; k++) {
    const phi = (k / gussetCount) * Math.PI * 2;
    batch.addCylBox(phi, yEdge + dir * 2.65, 3.28, 0.36, 3.2, 0.96, ENAMEL_MID, OMIT_MIN_R);
    if (!isPerf) {
      batch.addCylBox(phi, yEdge + dir * 2.65, 3.76, 0.22, 2.8, 0.06, CHAMPAGNE_MUTED, OMIT_MIN_R);
    }
  }
}

// Detailed dorsal service hatch assembly facing the +Z maintenance corridor
function buildServiceHatch(batch, yCenter, isPerf) {
  if (isPerf) {
    batch.addCylBox(0, yCenter, 2.68, 1.85, 6.2, 0.34, ENAMEL_MAIN, OMIT_MIN_R);
    batch.addCylBox(0, yCenter, 2.89, 1.48, 5.4, 0.08, CHAMPAGNE_MAIN, OMIT_MIN_R);
    batch.addCylBox(0, yCenter, 2.95, 0.14, 4.8, 0.04, ENAMEL_LIGHT, OMIT_MIN_R);
    batch.addCylBox(0, yCenter - 2.6, 2.95, 1.42, 0.34, 0.04, AMBER_MAIN, OMIT_MIN_R);
    return;
  }

  // Chamfered dark-blue enamel hatch coaming frame
  batch.addCylBox(0, yCenter, 2.62, 1.92, 6.8, 0.38, ENAMEL_MAIN, OMIT_MIN_R);
  // Raised satin champagne service door plate
  batch.addCylBox(0, yCenter, 2.83, 1.54, 5.8, 0.09, CHAMPAGNE_MAIN, OMIT_MIN_R);
  // Twin longitudinal enamel stiffener ribs across door
  batch.addCylBox(-0.11, yCenter, 2.88, 0.13, 5.1, 0.05, ENAMEL_LIGHT, OMIT_MIN_R);
  batch.addCylBox(0.11, yCenter, 2.88, 0.13, 5.1, 0.05, ENAMEL_LIGHT, OMIT_MIN_R);
  // Three hinge knuckles along left (-X) edge of hatch
  for (const hy of [-2.0, 0.0, 2.0]) {
    batch.addCylBox(-0.275, yCenter + hy, 2.84, 0.14, 0.56, 0.1, CHAMPAGNE_MUTED, OMIT_MIN_R);
  }
  // Continuous dogging latch bar along right (+X) edge of hatch
  batch.addCylBox(0.27, yCenter, 2.86, 0.12, 3.6, 0.08, CHAMPAGNE_BRIGHT, OMIT_MIN_R);
  // Flanking EVA/maintenance grab rails seated on the hatch coaming
  for (const side of [-1, 1]) {
    batch.addCylBox(side * 0.318, yCenter, 2.89, 0.06, 5.0, 0.16, CHAMPAGNE_MUTED, OMIT_MIN_R);
  }
  // Crisp amber corner index / warning strips flush on the enamel border
  batch.addCylBox(0, yCenter - 3.12, 2.825, 1.56, 0.36, 0.04, AMBER_MAIN, OMIT_MIN_R);
  batch.addCylBox(0, yCenter + 3.12, 2.825, 1.56, 0.36, 0.04, AMBER_MAIN, OMIT_MIN_R);
}

// Dorsal reflector hood, angled side wing fins, spine rails, yokes and maintenance hatches per module
function buildModuleHardware(batch, isPerf) {
  const yB = SUNLINE_MODULE_LENGTH / 2 - 5.2;
  const yA = -yB;
  const span = yB - yA;
  const yMid = (yA + yB) * 0.5;
  const bays = isPerf ? 4 : 6;
  const bayLen = span / bays;

  // Twin continuous longitudinal spine box-rails along the +Z dorsal hemisphere
  const spinePhi = 0.4538; // ±26 deg
  for (const side of [-1, 1]) {
    const phi = side * spinePhi;
    batch.addCylBox(phi, yMid, 2.55, 0.38, span, 0.24, ENAMEL_MAIN, OMIT_MIN_R);
    batch.addCylBox(phi, yMid, 2.69, 0.2, span, 0.06, CHAMPAGNE_MUTED, OMIT_MIN_R);
    if (!isPerf) {
      // Longitudinal power bus conduit pipe inside each spine rail
      batch.addAxialPipe(side * 0.2967, yA, yB, 2.74, 0.085, 6, ENAMEL_LIGHT);
    }
  }

  // Open C-frame dorsal bay yokes (bottom 188 deg facing -Z stays completely open)
  const yokeArc = 1.501; // ±86 deg from +Z
  for (let b = 1; b < bays; b++) {
    const yYoke = yA + b * bayLen;
    batch.addArcSector(-yokeArc, yokeArc, yYoke - 0.34, yYoke + 0.34, 2.18, 2.58, isPerf ? 4 : 5, ENAMEL_MID, true);
    if (!isPerf) {
      batch.addCylBox(0, yYoke, 2.62, 1.05, 0.44, 0.08, CHAMPAGNE_MAIN, OMIT_MIN_R);
    }
  }

  // Per-bay sculpted dorsal baffle shell, reflector wing fins, and cooling fins
  const wingGap = isPerf ? 2.4 : 2.2;
  const segLen = bayLen - wingGap;
  for (let b = 0; b < bays; b++) {
    const yb0 = yA + b * bayLen + wingGap * 0.5;
    const yb1 = yb0 + segLen;
    const ybc = (yb0 + yb1) * 0.5;

    if (isPerf) {
      // Simplified dorsal baffle hood + inner reflector sheet
      batch.addArcSector(-0.4, 0.4, yb0, yb1, 2.28, 2.46, 1, ENAMEL_MAIN, true);
      batch.addArcInnerSheet(-0.4, 0.4, yb0 + 0.4, yb1 - 0.4, 2.26, 1, CHAMPAGNE_BRIGHT);

      // Single angled flanking wing deflector blade per side, cupping the core from behind (z > 0)
      for (const side of [-1, 1]) {
        batch.addTiltedCylBoxOffset(side * 1.012, -side * 0.2, ybc, 2.48, 0, 0, 1.38, segLen, 0.14, ENAMEL_MID);
        batch.addTiltedCylBoxOffset(side * 1.012, -side * 0.2, ybc, 2.48, side * 0.72, -0.02, 0.18, segLen, 0.12, CHAMPAGNE_BRIGHT);
      }
      continue;
    }

    // Faceted dorsal reflector baffle hood (+Z crown) with crisp inner satin champagne lining
    batch.addArcSector(-0.405, 0.405, yb0, yb1, 2.26, 2.48, 2, ENAMEL_MAIN, true);
    batch.addArcInnerSheet(-0.38, 0.38, yb0 + 0.4, yb1 - 0.4, 2.24, 2, CHAMPAGNE_BRIGHT);

    // Symmetrical two-tier sculpted reflector wing fins cupping the core from behind (z > +0.55m)
    for (const side of [-1, 1]) {
      // Inner curved reflector hood panel (±42 deg)
      batch.addTiltedCylBoxOffset(side * 0.733, -side * 0.1, ybc, 2.46, 0, 0, 0.92, segLen, 0.16, ENAMEL_MAIN);
      // Outer flared deflector wing blade (±68 deg) with flush satin champagne leading-edge reflector lip
      batch.addTiltedCylBoxOffset(side * 1.187, -side * 0.35, ybc, 2.66, 0, 0, 1.08, segLen * 0.96, 0.14, ENAMEL_MID);
      batch.addTiltedCylBoxOffset(side * 1.187, -side * 0.35, ybc, 2.66, side * 0.58, -0.02, 0.18, segLen * 0.96, 0.12, CHAMPAGNE_BRIGHT);
    }

    // Twin dorsal cooling/radiator fins on non-hatch bays (bays 0, 2, 3, 5) so hatch decks stay clear
    if (b !== 1 && b !== 4) {
      for (const side of [-1, 1]) {
        const fPhi = side * 0.192; // ±11 deg
        batch.addCylBox(fPhi, ybc, 2.86, 0.14, segLen * 0.62, 0.78, ENAMEL_MID, OMIT_MIN_R);
        batch.addCylBox(fPhi, ybc, 3.27, 0.16, segLen * 0.6, 0.05, CHAMPAGNE_MUTED, OMIT_MIN_R);
      }
    }
  }

  // Service hatches mounted directly along the +Z dorsal spine (visible from maintenance corridor)
  if (isPerf) {
    buildServiceHatch(batch, yMid, true);
    batch.addCylBox(0, yMid + 16, 2.5, 1.24, 0.56, 0.08, AMBER_BRIGHT, OMIT_MIN_R);
  } else {
    buildServiceHatch(batch, yA + 1.5 * bayLen, false);
    buildServiceHatch(batch, yA + 4.5 * bayLen, false);

    // Module center inspection port saddling the center yoke rib (static double amber bar on SL-02)
    batch.addCylBox(0, yMid, 2.64, 1.32, 2.9, 0.24, ENAMEL_LIGHT, OMIT_MIN_R);
    batch.addCylBox(0, yMid, 2.79, 1.04, 2.2, 0.06, CHAMPAGNE_MAIN, OMIT_MIN_R);
    batch.addCylBox(0, yMid + 0.72, 2.83, 0.96, 0.34, 0.04, AMBER_BRIGHT, OMIT_MIN_R);
  }
}

// Collar-adjacent conduit junction cabinets along the +Z spine
function buildJunctionBox(batch, yPos) {
  batch.addCylBox(0, yPos, 2.72, 1.28, 2.2, 0.44, ENAMEL_LIGHT, OMIT_MIN_R);
  batch.addCylBox(0, yPos, 2.96, 0.92, 1.64, 0.05, CHAMPAGNE_MUTED, OMIT_MIN_R);
  batch.addCylBox(0, yPos, 2.99, 0.86, 0.3, 0.03, AMBER_DEEP, OMIT_MIN_R);
}

/**
 * Adds batched, vertex-colored physical Sunline hardware (reflector fins,
 * dorsal hood segments, structural joint collars, metal bands, service hatches,
 * and amber fiducial markers) around the 9-module axial Sunline core.
 *
 * Uses three draws (reflector banks, joints, end assemblies), keeps radial extent <= 3.9m,
 * leaves the lower (-Z promenade-facing) sightline wide open, and omits lights,
 * glow, panels, and state logic.
 *
 * @param {THREE.Object3D} parent
 * @param {{ id?: string }} [graphics]
 */
export function addSunlineHardware(parent, graphics) {
  const isPerf = graphics?.id === "performance";
  const group = new THREE.Group();
  group.name = "sunline_hardware";

  const material = isPerf
    ? new THREE.MeshLambertMaterial({ vertexColors: true })
    : new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.28, roughness: 0.38 });
  const matrix = new THREE.Matrix4();
  function repeat(batch, name, count, offset) {
    const mesh = new THREE.InstancedMesh(batch.toGeometry(), material, count);
    mesh.name = name;
    for (let i = 0; i < count; i++) {
      matrix.makeTranslation(0, -HALF_SPAN + (i + offset) * SUNLINE_MODULE_LENGTH, 0);
      mesh.setMatrixAt(i, matrix);
    }
    group.add(mesh);
  }

  const bays = createBatch();
  buildModuleHardware(bays, isPerf);
  repeat(bays, "sunline_reflectors", SUNLINE_MODULE_COUNT, 0.5);

  const joint = createBatch();
  buildInterModuleCollar(joint, 0, isPerf);
  if (!isPerf) {
    buildJunctionBox(joint, -5.4);
    buildJunctionBox(joint, 5.4);
  }
  repeat(joint, "sunline_collars", SUNLINE_MODULE_COUNT - 1, 1);

  const ends = createBatch();
  buildEndcapCollar(ends, -HALF_SPAN, 1, isPerf);
  buildEndcapCollar(ends, HALF_SPAN, -1, isPerf);
  ends.addCylBox(0, SERVICE_MODULE_Y - (isPerf ? 16 : 0.72), isPerf ? 2.5 : 2.83,
    0.96, 0.34, 0.04, AMBER_BRIGHT, OMIT_MIN_R);
  group.add(new THREE.Mesh(ends.toGeometry(), material));
  parent.add(group);
}
