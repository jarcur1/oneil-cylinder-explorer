import * as THREE from "three";
import { RADIUS } from "./habitat.js";
import { createFacadeMaterial } from "./civic-primitives.js";
import { attachFacadeNightGlow } from "./atmosphere.js";

export function cylPoint(s, y, h) {
  const theta = s / RADIUS;
  const r = RADIUS - h;
  return [r * Math.sin(theta), y, -r * Math.cos(theta)];
}

export function cylNormalUp(s) {
  const theta = s / RADIUS;
  return [-Math.sin(theta), 0, Math.cos(theta)];
}

// Indexed geometry builder for merging static curved faces by material.
export function createFaceBatch({ withColor = false, withUv = true } = {}) {
  const positions = [];
  const normals = [];
  const uvs = withUv ? [] : null;
  const colors = withColor ? [] : null;
  const indices = [];

  function addQuad(a, b, c, d, uvCoords, colorRgb, explicitNormal = null) {
    const baseIdx = positions.length / 3;
    positions.push(
      a[0], a[1], a[2],
      b[0], b[1], b[2],
      c[0], c[1], c[2],
      d[0], d[1], d[2],
    );
    let nx, ny, nz;
    if (explicitNormal) {
      nx = explicitNormal[0];
      ny = explicitNormal[1];
      nz = explicitNormal[2];
    } else {
      const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
      const acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
      nx = aby * acz - abz * acy;
      ny = abz * acx - abx * acz;
      nz = abx * acy - aby * acx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len;
      ny /= len;
      nz /= len;
    }
    for (let k = 0; k < 4; k++) {
      normals.push(nx, ny, nz);
    }
    if (withUv) {
      const uv = uvCoords || [0, 0, 1, 0, 1, 1, 0, 1];
      uvs.push(uv[0], uv[1], uv[2], uv[3], uv[4], uv[5], uv[6], uv[7]);
    }
    if (withColor) {
      const col = colorRgb || [1, 1, 1];
      for (let k = 0; k < 4; k++) {
        colors.push(col[0], col[1], col[2]);
      }
    }
    indices.push(baseIdx, baseIdx + 1, baseIdx + 2, baseIdx, baseIdx + 2, baseIdx + 3);
  }

  // Adds a hull-conforming curved surface strip at height h with smooth inward normals.
  function addCurvedPatch(sMin, sMax, yMin, yMax, h, colorRgb = null, uvScale = 4, segsOverride = null) {
    const width = sMax - sMin;
    const depth = yMax - yMin;
    if (width <= 0.001 || depth <= 0.001) return;
    const segs = segsOverride ?? Math.max(1, Math.ceil(width / 2.2));
    const startVert = positions.length / 3;
    const col = colorRgb || [1, 1, 1];

    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const s = sMin + width * t;
      const theta = s / RADIUS;
      const sinT = Math.sin(theta);
      const cosT = Math.cos(theta);
      const r = RADIUS - h;
      const x = r * sinT;
      const z = -r * cosT;
      const nx = -sinT;
      const nz = cosT;

      positions.push(x, yMin, z, x, yMax, z);
      normals.push(nx, 0, nz, nx, 0, nz);
      if (withUv) {
        const u = (width * t) / uvScale;
        const vMax = depth / uvScale;
        uvs.push(u, 0, u, vMax);
      }
      if (withColor) {
        colors.push(col[0], col[1], col[2], col[0], col[1], col[2]);
      }
      if (i < segs) {
        const a = startVert + i * 2;
        indices.push(a, a + 2, a + 3, a, a + 3, a + 1);
      }
    }
  }

  // Adds a curved radial prism's vertical walls and optional top cap.
  function addCurvedPrism({
    sMin,
    sMax,
    yMin,
    yMax,
    base,
    height,
    tileW = 20,
    tileH = 24,
    uOffset = 0,
    colorRgb = null,
    includeWalls = true,
    includeTop = true,
    topBatch = null,
    topColorRgb = null,
    segs: segsOverride = null,
  }) {
    const width = sMax - sMin;
    const depth = yMax - yMin;
    if (width <= 0.001 || depth <= 0.001 || height <= 0.001) return;
    const top = base + height;
    const segs = segsOverride ?? Math.max(1, Math.ceil(width / 2.2));
    const vTop = height / tileH;

    if (includeTop) {
      const tb = topBatch || api;
      tb.addCurvedPatch(sMin, sMax, yMin, yMax, top, topColorRgb || colorRgb, tileW, segs);
    }

    if (!includeWalls) return;

    for (let i = 0; i < segs; i++) {
      const t0 = i / segs;
      const t1 = (i + 1) / segs;
      const s0 = sMin + width * t0;
      const s1 = sMin + width * t1;
      const u0 = uOffset + (width * t0) / tileW;
      const u1 = uOffset + (width * t1) / tileW;

      // South wall (y = yMin, normal -Y)
      addQuad(
        cylPoint(s0, yMin, base),
        cylPoint(s1, yMin, base),
        cylPoint(s1, yMin, top),
        cylPoint(s0, yMin, top),
        [u0, 0, u1, 0, u1, vTop, u0, vTop],
        colorRgb,
      );

      // North wall (y = yMax, normal +Y)
      const nu0 = uOffset + (width * (1 - t1)) / tileW;
      const nu1 = uOffset + (width * (1 - t0)) / tileW;
      addQuad(
        cylPoint(s1, yMax, base),
        cylPoint(s0, yMax, base),
        cylPoint(s0, yMax, top),
        cylPoint(s1, yMax, top),
        [nu0, 0, nu1, 0, nu1, vTop, nu0, vTop],
        colorRgb,
      );
    }

    const uDepth = depth / tileW;
    // West wall (s = sMin, normal -X_tangent)
    addQuad(
      cylPoint(sMin, yMax, base),
      cylPoint(sMin, yMin, base),
      cylPoint(sMin, yMin, top),
      cylPoint(sMin, yMax, top),
      [uOffset, 0, uOffset + uDepth, 0, uOffset + uDepth, vTop, uOffset, vTop],
      colorRgb,
    );

    // East wall (s = sMax, normal +X_tangent)
    addQuad(
      cylPoint(sMax, yMin, base),
      cylPoint(sMax, yMax, base),
      cylPoint(sMax, yMax, top),
      cylPoint(sMax, yMin, top),
      [uOffset, 0, uOffset + uDepth, 0, uOffset + uDepth, vTop, uOffset, vTop],
      colorRgb,
    );
  }

  // Adds a flush architectural panel on one exterior side of a curved prism.
  function addWallPanel({
    side,
    sMin,
    sMax,
    yMin,
    yMax,
    base,
    height,
    offset = 0.035,
    cornerMargin = 0,
    tileW = 3.2,
    tileH = 3.4,
    uMin = null,
    uMax = null,
    colorRgb = null,
  }) {
    const top = base + height;
    const vTop = height / tileH;
    const uStart = uMin ?? 0;
    if (side === "west") {
      const s = sMin - offset;
      const y0 = yMin + cornerMargin;
      const y1 = yMax - cornerMargin;
      const span = y1 - y0;
      if (span <= 0.2) return;
      const uEnd = uMax ?? span / tileW;
      addQuad(
        cylPoint(s, y1, base),
        cylPoint(s, y0, base),
        cylPoint(s, y0, top),
        cylPoint(s, y1, top),
        [uStart, 0, uEnd, 0, uEnd, vTop, uStart, vTop],
        colorRgb,
      );
    } else if (side === "east") {
      const s = sMax + offset;
      const y0 = yMin + cornerMargin;
      const y1 = yMax - cornerMargin;
      const span = y1 - y0;
      if (span <= 0.2) return;
      const uEnd = uMax ?? span / tileW;
      addQuad(
        cylPoint(s, y0, base),
        cylPoint(s, y1, base),
        cylPoint(s, y1, top),
        cylPoint(s, y0, top),
        [uStart, 0, uEnd, 0, uEnd, vTop, uStart, vTop],
        colorRgb,
      );
    } else if (side === "south") {
      const y = yMin - offset;
      const s0 = sMin + cornerMargin;
      const s1 = sMax - cornerMargin;
      const span = s1 - s0;
      if (span <= 0.2) return;
      const uEnd = uMax ?? span / tileW;
      const segs = Math.max(1, Math.ceil(span / 2.2));
      for (let i = 0; i < segs; i++) {
        const a = s0 + (span * i) / segs;
        const b = s0 + (span * (i + 1)) / segs;
        const u0 = uStart + ((uEnd - uStart) * i) / segs;
        const u1 = uStart + ((uEnd - uStart) * (i + 1)) / segs;
        addQuad(
          cylPoint(a, y, base),
          cylPoint(b, y, base),
          cylPoint(b, y, top),
          cylPoint(a, y, top),
          [u0, 0, u1, 0, u1, vTop, u0, vTop],
          colorRgb,
        );
      }
    } else if (side === "north") {
      const y = yMax + offset;
      const s0 = sMin + cornerMargin;
      const s1 = sMax - cornerMargin;
      const span = s1 - s0;
      if (span <= 0.2) return;
      const uEnd = uMax ?? span / tileW;
      const segs = Math.max(1, Math.ceil(span / 2.2));
      for (let i = 0; i < segs; i++) {
        const a = s0 + (span * i) / segs;
        const b = s0 + (span * (i + 1)) / segs;
        const u0 = uStart + ((uEnd - uStart) * (segs - i - 1)) / segs;
        const u1 = uStart + ((uEnd - uStart) * (segs - i)) / segs;
        addQuad(
          cylPoint(b, y, base),
          cylPoint(a, y, base),
          cylPoint(a, y, top),
          cylPoint(b, y, top),
          [u0, 0, u1, 0, u1, vTop, u0, vTop],
          colorRgb,
        );
      }
    }
  }

  function toMesh(material, name) {
    if (indices.length === 0) return null;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
    if (withUv) {
      geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    }
    if (withColor) {
      geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    }
    geometry.setIndex(indices);
    geometry.computeBoundingBox();
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = name;
    return mesh;
  }

  const api = { addQuad, addCurvedPatch, addCurvedPrism, addWallPanel, toMesh };
  return api;
}

// Shopfront glazing atlas with warm interior silhouettes and matching nightGlow emissive map.
export function createShopGlazingMaterial() {
  const dayCanvas = document.createElement("canvas");
  dayCanvas.width = dayCanvas.height = 512;
  const ctx = dayCanvas.getContext("2d");

  const nightCanvas = document.createElement("canvas");
  nightCanvas.width = nightCanvas.height = 512;
  const nctx = nightCanvas.getContext("2d");
  nctx.fillStyle = "#000000";
  nctx.fillRect(0, 0, 512, 512);

  // Dark bronze-teal storefront frame surround
  ctx.fillStyle = "#203337";
  ctx.fillRect(0, 0, 512, 512);

  const bays = 4;
  const bayW = 512 / bays;
  const interiorColors = ["#d9b57c", "#caa374", "#b8c7be", "#e2be84"];
  const nightColors = ["#ffcf7a", "#ffd996", "#ffe3a8", "#ffc46e"];

  for (let i = 0; i < bays; i++) {
    const x = i * bayW;
    const gx = x + 10;
    const gw = bayW - 20;

    // Transom pane (upper band)
    const ty = 14;
    const th = 78;
    ctx.fillStyle = "#29474d";
    ctx.fillRect(gx, ty, gw, th);
    ctx.fillStyle = "rgba(235, 222, 192, 0.24)";
    ctx.fillRect(gx + 4, ty + 4, gw - 8, th - 8);

    // Main display glass
    const gy = 108;
    const gh = 372;
    const grad = ctx.createLinearGradient(gx, gy, gx, gy + gh);
    grad.addColorStop(0, "#1c3840");
    grad.addColorStop(0.55, "#2b4d52");
    grad.addColorStop(1, interiorColors[i % interiorColors.length]);
    ctx.fillStyle = grad;
    ctx.fillRect(gx, gy, gw, gh);

    // Subtle interior counter / display shelving silhouette
    ctx.fillStyle = "rgba(22, 34, 36, 0.36)";
    ctx.fillRect(gx + 10, gy + gh * 0.62, gw - 20, 12);
    ctx.fillRect(gx + 14, gy + gh * 0.34, gw - 28, 7);

    // Glass reflection diagonal
    ctx.fillStyle = "rgba(222, 242, 240, 0.14)";
    ctx.beginPath();
    ctx.moveTo(gx + 6, gy + 6);
    ctx.lineTo(gx + gw * 0.55, gy + 6);
    ctx.lineTo(gx + gw * 0.25, gy + gh - 6);
    ctx.lineTo(gx + 6, gy + gh - 6);
    ctx.closePath();
    ctx.fill();

    // Night emissive glow (most storefronts warmly lit, subtle bay-to-bay variation)
    const lit = i !== 2 ? 0.92 : 0.42;
    nctx.save();
    nctx.globalAlpha = lit;
    nctx.fillStyle = nightColors[i % nightColors.length];
    nctx.fillRect(gx + 3, ty + 3, gw - 6, th - 6);
    nctx.fillRect(gx + 3, gy + 3, gw - 6, gh - 10);
    // Warm falloff gradient from upper interior ceiling
    nctx.fillStyle = "rgba(0, 0, 0, 0.22)";
    nctx.fillRect(gx + 3, gy + gh * 0.64, gw - 6, gh * 0.34);
    nctx.restore();
  }

  // Mullion horizontal rail
  ctx.fillStyle = "#17272a";
  ctx.fillRect(0, 96, 512, 10);
  ctx.fillRect(0, 484, 512, 28);

  const map = new THREE.CanvasTexture(dayCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 4;

  const emissiveMap = new THREE.CanvasTexture(nightCanvas);
  emissiveMap.colorSpace = THREE.SRGBColorSpace;
  emissiveMap.wrapS = THREE.RepeatWrapping;
  emissiveMap.wrapT = THREE.ClampToEdgeWrapping;
  emissiveMap.anisotropy = 4;

  const mat = new THREE.MeshStandardMaterial({
    map,
    emissive: 0xffffff,
    emissiveMap,
    emissiveIntensity: 0,
    roughness: 0.34,
    metalness: 0.22,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  });
  mat.userData.nightGlow = {
    baseEmissiveIntensity: 0,
    nightEmissiveIntensity: 1.45,
  };
  return mat;
}

export function makeRepeatingFacade(wallHex, winHex, cols, rows, style, seed, nightIntensity) {
  const mat = createFacadeMaterial(wallHex, winHex, cols, rows, style);
  attachFacadeNightGlow(mat, cols, rows, style, seed, nightIntensity);
  mat.map.wrapS = THREE.RepeatWrapping;
  mat.map.wrapT = THREE.RepeatWrapping;
  mat.emissiveMap.wrapS = THREE.RepeatWrapping;
  mat.emissiveMap.wrapT = THREE.RepeatWrapping;
  return mat;
}

export function obstacleFromPrism({ sMin, sMax, yMin, yMax, base, height }) {
  return {
    theta: ((sMin + sMax) * 0.5) / RADIUS,
    y: (yMin + yMax) * 0.5,
    width: sMax - sMin,
    depth: yMax - yMin,
    height,
    base,
  };
}

export function emitSolidPrism(batch, obstacles, spec) {
  if (batch) {
    batch.addCurvedPrism(spec);
  }
  obstacles.push(obstacleFromPrism(spec));
}

// Composes a local-to-world matrix aligned with the cylinder hull at (s, y, base), rotated by heading around inward up.
const _frameMat = new THREE.Matrix4();
const _rotMat = new THREE.Matrix4();
const _localMat = new THREE.Matrix4();
const _scaleVec = new THREE.Vector3();
const _posVec = new THREE.Vector3();
const _quat = new THREE.Quaternion();

export function setPropMatrix(out, s, y, base, heading, lx, ly, lz, sx, sy, sz) {
  const theta = s / RADIUS;
  const c = Math.cos(theta);
  const sn = Math.sin(theta);
  const r = RADIUS - base;
  _frameMat.set(
    c, 0, -sn, r * sn,
    0, 1, 0, y,
    sn, 0, c, -r * c,
    0, 0, 0, 1,
  );
  _rotMat.makeRotationZ(heading);
  _posVec.set(lx, ly, lz);
  _scaleVec.set(sx, sy, sz);
  _localMat.compose(_posVec, _quat, _scaleVec);
  out.copy(_frameMat).multiply(_rotMat).multiply(_localMat);
  return out;
}
