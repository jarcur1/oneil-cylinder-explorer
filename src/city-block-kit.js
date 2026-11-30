import * as THREE from "three";
import { RADIUS } from "./habitat.js";
import { createFacadeMaterial } from "./civic-primitives.js";
import { attachFacadeNightGlow } from "./atmosphere.js";
import { MIDTOWN_RESERVATIONS } from "./midtown-layout.js";

function cylPoint(s, y, h) {
  const theta = s / RADIUS;
  const r = RADIUS - h;
  return [r * Math.sin(theta), y, -r * Math.cos(theta)];
}

function cylNormalUp(s) {
  const theta = s / RADIUS;
  return [-Math.sin(theta), 0, Math.cos(theta)];
}

// Indexed geometry builder for merging static curved faces by material.
function createFaceBatch({ withColor = false, withUv = true } = {}) {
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
function createShopGlazingMaterial() {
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

function makeRepeatingFacade(wallHex, winHex, cols, rows, style, seed, nightIntensity) {
  const mat = createFacadeMaterial(wallHex, winHex, cols, rows, style);
  attachFacadeNightGlow(mat, cols, rows, style, seed, nightIntensity);
  mat.map.wrapS = THREE.RepeatWrapping;
  mat.map.wrapT = THREE.RepeatWrapping;
  mat.emissiveMap.wrapS = THREE.RepeatWrapping;
  mat.emissiveMap.wrapT = THREE.RepeatWrapping;
  return mat;
}

function createKitMaterials() {
  const lampHead = new THREE.MeshStandardMaterial({
    color: 0xeae4cf,
    emissive: 0xffd088,
    emissiveIntensity: 0.08,
    roughness: 0.3,
    metalness: 0.1,
  });
  lampHead.userData.nightGlow = {
    baseEmissiveIntensity: 0.08,
    nightEmissiveIntensity: 1.85,
  };

  const foundryAccent = new THREE.MeshStandardMaterial({
    color: 0x3b8a92,
    emissive: 0xffc97a,
    emissiveIntensity: 0.05,
    roughness: 0.22,
    metalness: 0.45,
  });
  foundryAccent.userData.nightGlow = {
    baseEmissiveIntensity: 0.05,
    nightEmissiveIntensity: 1.15,
  };

  return {
    roadAsphalt: new THREE.MeshStandardMaterial({
      color: 0x454d52,
      roughness: 0.92,
      metalness: 0.04,
    }),
    sidewalkStone: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.86,
      metalness: 0.04,
    }),
    kerbStone: new THREE.MeshStandardMaterial({
      color: 0xb7b2a2,
      roughness: 0.84,
      metalness: 0.05,
    }),
    crossingPaint: new THREE.MeshStandardMaterial({
      color: 0xebe4d2,
      roughness: 0.78,
      metalness: 0.04,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
    podiumStone: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.82,
      metalness: 0.06,
    }),
    roofMetal: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.56,
      metalness: 0.24,
    }),
    facadeResidential: makeRepeatingFacade("#dcd0bc", "#1f444c", 8, 8, "residential", 311, 1.38),
    facadeOffice: makeRepeatingFacade("#c7d0d2", "#183b47", 8, 8, "tower", 419, 1.42),
    facadeWorkshop: makeRepeatingFacade("#c9bfb0", "#224348", 6, 6, "workshop", 521, 1.25),
    facadeLibrary: makeRepeatingFacade("#e0d6c2", "#1a3c45", 8, 6, "library", 617, 1.48),
    shopGlazing: createShopGlazingMaterial(),
    foundryAccent,
    treeTrunk: new THREE.MeshStandardMaterial({
      color: 0x543c2a,
      roughness: 0.92,
      metalness: 0.04,
    }),
    treeCanopy: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.84,
      metalness: 0.04,
    }),
    lampPole: new THREE.MeshStandardMaterial({
      color: 0x263f43,
      roughness: 0.5,
      metalness: 0.45,
    }),
    lampHead,
    benchFrame: new THREE.MeshStandardMaterial({
      color: 0x253e42,
      roughness: 0.52,
      metalness: 0.4,
    }),
    benchSeat: new THREE.MeshStandardMaterial({
      color: 0x9c6e46,
      roughness: 0.8,
      metalness: 0.04,
    }),
  };
}

// Builds a non-overlapping curved paving grid over layout.bounds so zero coplanar faces overlap.
// All avenue and Central Station plaza paving sits at h = 0.020 m, cleanly below Line 01's
// boarding pad paint (h = 0.028 / 0.032 / 0.036 m) and above terrain chord sagitta (0.012 m).
/**
 * Computes non-overlapping raised kerb prism bounds along ordinary street edges of each block
 * (never inside |s| < 12 or Central Station plaza), trimming E-W runs inside N-S corner joins.
 */
export function collectKerbSegments(layout) {
  const stationPlaza = MIDTOWN_RESERVATIONS.stationPlaza;
  const kerbW = 0.26;
  const halfK = kerbW * 0.5;
  const kerbBase = 0.018;
  const kerbH = 0.044;
  const segments = [];

  const inPlaza = (s, y) =>
    s > stationPlaza.sMin - 0.5 &&
    s < stationPlaza.sMax + 0.5 &&
    y > stationPlaza.yMin - 0.5 &&
    y < stationPlaza.yMax + 0.5;

  const pushSegment = (ks0, ks1, ky0, ky1) => {
    if (ks1 - ks0 < 0.05 || ky1 - ky0 < 0.05) return;
    const ms = (ks0 + ks1) * 0.5;
    const my = (ky0 + ky1) * 0.5;
    if (Math.abs(ms) < 12.05) return;
    if (inPlaza(ms, my)) return;
    segments.push({
      sMin: ks0,
      sMax: ks1,
      yMin: ky0,
      yMax: ky1,
      base: kerbBase,
      height: kerbH,
    });
  };

  for (const blk of layout.blocks) {
    // Sidewalk outer edge sits 3 m outside block.rect on ordinary streets (4 m on avenue, flush).
    const westEdge = blk.walkRect.sMin - 1.5;
    const eastEdge = blk.walkRect.sMax + 1.5;
    const southEdge = blk.walkRect.yMin - 1.5;
    const northEdge = blk.walkRect.yMax + 1.5;

    const hasWestKerb = Math.abs(westEdge) > 12.2;
    const hasEastKerb = Math.abs(eastEdge) > 12.2;

    // N-S kerbs own corner squares [sEdge - halfK, sEdge + halfK] x [yEdge - halfK, yEdge + halfK].
    const clippedY = (sEdge) => {
      const y0 = southEdge - halfK;
      const y1 = northEdge + halfK;
      if (sEdge > stationPlaza.sMin - 0.5 && sEdge < stationPlaza.sMax + 0.5) {
        if (y0 < stationPlaza.yMin) {
          pushSegment(sEdge - halfK, sEdge + halfK, y0, Math.min(y1, stationPlaza.yMin));
        }
        if (y1 > stationPlaza.yMax) {
          pushSegment(sEdge - halfK, sEdge + halfK, Math.max(y0, stationPlaza.yMax), y1);
        }
      } else {
        pushSegment(sEdge - halfK, sEdge + halfK, y0, y1);
      }
    };

    // E-W kerbs trim cleanly inside perpendicular N-S kerbs so corner top faces never overlap.
    const clippedS = (yEdge) => {
      const westBlocksCorner = hasWestKerb && !inPlaza(westEdge, yEdge);
      const eastBlocksCorner = hasEastKerb && !inPlaza(eastEdge, yEdge);
      const sStart = westBlocksCorner
        ? westEdge + halfK
        : Math.abs(westEdge) < 12.1
          ? (westEdge < 0 ? -12.1 : 12.1)
          : westEdge - halfK;
      const sEnd = eastBlocksCorner
        ? eastEdge - halfK
        : Math.abs(eastEdge) < 12.1
          ? (eastEdge < 0 ? -12.1 : 12.1)
          : eastEdge + halfK;

      if (yEdge > stationPlaza.yMin - 0.5 && yEdge < stationPlaza.yMax + 0.5) {
        if (sStart < stationPlaza.sMin) {
          pushSegment(sStart, Math.min(sEnd, stationPlaza.sMin), yEdge - halfK, yEdge + halfK);
        }
        if (sEnd > stationPlaza.sMax) {
          pushSegment(Math.max(sStart, stationPlaza.sMax), sEnd, yEdge - halfK, yEdge + halfK);
        }
      } else {
        pushSegment(sStart, sEnd, yEdge - halfK, yEdge + halfK);
      }
    };

    if (hasWestKerb) clippedY(westEdge);
    if (hasEastKerb) clippedY(eastEdge);
    clippedS(southEdge);
    clippedS(northEdge);
  }

  return segments;
}

function buildPavingAndCrossings(layout, batches) {
  const b = layout.bounds;
  const stationPlaza = MIDTOWN_RESERVATIONS.stationPlaza;
  const squareBlock = layout.blocks.find((blk) => blk.use === "square");

  const sCutsSet = new Set([b.sMin, b.sMax]);
  const yCutsSet = new Set([b.yMin, b.yMax]);

  for (const st of layout.streets) {
    const halfW = st.width * 0.5;
    if (Math.abs(st.from.s - st.to.s) < 1e-4) {
      const s = st.from.s;
      sCutsSet.add(Math.max(b.sMin, s - halfW));
      sCutsSet.add(Math.min(b.sMax, s + halfW));
      if (st.width >= 12) {
        // Avenue sidewalk boundaries (s = +-12)
        sCutsSet.add(Math.max(b.sMin, s - halfW - st.sidewalkWidth));
        sCutsSet.add(Math.min(b.sMax, s + halfW + st.sidewalkWidth));
      }
    } else {
      const y = st.from.y;
      yCutsSet.add(Math.max(b.yMin, y - halfW));
      yCutsSet.add(Math.min(b.yMax, y + halfW));
    }
  }

  // Add Central Station plaza reservation cuts if inside layout bounds
  if (
    stationPlaza.sMin >= b.sMin &&
    stationPlaza.sMax <= b.sMax &&
    stationPlaza.yMin >= b.yMin &&
    stationPlaza.yMax <= b.yMax
  ) {
    sCutsSet.add(stationPlaza.sMin);
    sCutsSet.add(stationPlaza.sMax);
    yCutsSet.add(stationPlaza.yMin);
    yCutsSet.add(stationPlaza.yMax);
  }

  const sCuts = [...sCutsSet].sort((a, c) => a - c);
  const yCuts = [...yCutsSet].sort((a, c) => a - c);

  const nsRoads = layout.streets.filter((st) => Math.abs(st.from.s - st.to.s) < 1e-4);
  const ewRoads = layout.streets.filter((st) => Math.abs(st.from.y - st.to.y) < 1e-4);

  const COL_SIDEWALK = [0.84, 0.8, 0.72];
  const COL_AVENUE_CENTER = [0.8, 0.77, 0.7];
  const COL_AVENUE_WALK = [0.73, 0.72, 0.67];
  const COL_STATION_PLAZA = [0.87, 0.83, 0.75];
  const COL_FOUNDRY_SQUARE = [0.89, 0.82, 0.7];

  for (let i = 0; i < sCuts.length - 1; i++) {
    const s0 = sCuts[i];
    const s1 = sCuts[i + 1];
    if (s1 - s0 < 0.05) continue;
    const sMid = (s0 + s1) * 0.5;

    for (let j = 0; j < yCuts.length - 1; j++) {
      const y0 = yCuts[j];
      const y1 = yCuts[j + 1];
      if (y1 - y0 < 0.05) continue;
      const yMid = (y0 + y1) * 0.5;

      const inStationPlaza =
        sMid > stationPlaza.sMin &&
        sMid < stationPlaza.sMax &&
        yMid > stationPlaza.yMin &&
        yMid < stationPlaza.yMax;

      if (inStationPlaza) {
        batches.sidewalks.addCurvedPatch(s0, s1, y0, y1, 0.02, COL_STATION_PLAZA, 4);
        continue;
      }

      // Central pedestrian avenue strip (|s| < 8) and its flush sidewalks (8 <= |s| < 12)
      if (Math.abs(sMid) < 8) {
        batches.sidewalks.addCurvedPatch(s0, s1, y0, y1, 0.02, COL_AVENUE_CENTER, 4);
        continue;
      }
      if (Math.abs(sMid) < 12) {
        batches.sidewalks.addCurvedPatch(s0, s1, y0, y1, 0.02, COL_AVENUE_WALK, 4);
        continue;
      }

      let isRoad = false;
      for (const st of nsRoads) {
        if (st.width < 12 && Math.abs(sMid - st.from.s) < st.width * 0.5) {
          isRoad = true;
          break;
        }
      }
      if (!isRoad) {
        for (const st of ewRoads) {
          if (Math.abs(yMid - st.from.y) < st.width * 0.5) {
            isRoad = true;
            break;
          }
        }
      }

      if (isRoad) {
        batches.roads.addCurvedPatch(s0, s1, y0, y1, 0.018, null, 4);
      } else {
        const inFoundry =
          squareBlock &&
          sMid > squareBlock.walkRect.sMin - 1.6 &&
          sMid < squareBlock.walkRect.sMax + 1.6 &&
          yMid > squareBlock.walkRect.yMin - 1.6 &&
          yMid < squareBlock.walkRect.yMax + 1.6;
        batches.sidewalks.addCurvedPatch(
          s0,
          s1,
          y0,
          y1,
          0.055,
          inFoundry ? COL_FOUNDRY_SQUARE : COL_SIDEWALK,
          4,
        );
      }
    }
  }

  // Raised kerbs along ordinary street edges of each block (never inside |s| < 12 or station plaza).
  for (const seg of collectKerbSegments(layout)) {
    batches.kerbs.addCurvedPrism({
      ...seg,
      tileW: 2,
      tileH: 1,
    });
  }

  // Zebra crossing markings on ordinary streets and subtle flush bands across the pedestrian avenue.
  for (const c of layout.crossings) {
    const isEW = Math.abs(c.from.y - c.to.y) < 1e-4;
    if (isEW) {
      const y = c.from.y;
      const sMid = (c.from.s + c.to.s) * 0.5;
      const isAvenue = Math.abs(sMid) < 12;
      if (isAvenue) {
        // Flush stone-cream crossing stripes across the 16 m avenue strip (h = 0.024, clear of pad).
        for (let k = -2; k <= 2; k++) {
          const sy = y + k * 0.68;
          batches.markings.addCurvedPatch(-7.2, 7.2, sy - 0.18, sy + 0.18, 0.024);
        }
      } else {
        const s0 = sMid - 3.2;
        const s1 = sMid + 3.2;
        for (let k = -2; k <= 2; k++) {
          const sy = y + k * 0.72;
          batches.markings.addCurvedPatch(s0, s1, sy - 0.2, sy + 0.2, 0.023);
        }
      }
    } else {
      const s = c.from.s;
      const yMid = (c.from.y + c.to.y) * 0.5;
      if (Math.abs(s) < 12.5) continue;
      // Skip markings inside station plaza (flush plaza paving)
      if (
        s > stationPlaza.sMin &&
        s < stationPlaza.sMax &&
        yMid > stationPlaza.yMin &&
        yMid < stationPlaza.yMax
      ) {
        continue;
      }
      const y0 = yMid - 3.2;
      const y1 = yMid + 3.2;
      for (let k = -2; k <= 2; k++) {
        const xs = s + k * 0.72;
        batches.markings.addCurvedPatch(xs - 0.2, xs + 0.2, y0, y1, 0.023);
      }
    }
  }

  // Foundry Square radial paving inlays around (90, 90)
  if (squareBlock) {
    const cx = (squareBlock.rect.sMin + squareBlock.rect.sMax) * 0.5;
    const cy = (squareBlock.rect.yMin + squareBlock.rect.yMax) * 0.5;
    // Cardinal walkway borders
    batches.markings.addCurvedPatch(cx - 2.6, cx + 2.6, squareBlock.rect.yMin + 1, cy - 4.2, 0.06);
    batches.markings.addCurvedPatch(cx - 2.6, cx + 2.6, cy + 4.2, squareBlock.rect.yMax - 1, 0.06);
    batches.markings.addCurvedPatch(squareBlock.rect.sMin + 1, cx - 4.2, cy - 2.6, cy + 2.6, 0.06);
    batches.markings.addCurvedPatch(cx + 4.2, squareBlock.rect.sMax - 1, cy - 2.6, cy + 2.6, 0.06);
  }
}

// Architectural palette tints (applied as vertex colors on shared opaque podium & roof batches).
const PODIUM_PALETTES = {
  "row-shops": [
    [0.86, 0.77, 0.66],
    [0.82, 0.71, 0.62],
    [0.88, 0.82, 0.72],
  ],
  apartments: [
    [0.86, 0.82, 0.74],
    [0.81, 0.78, 0.71],
    [0.89, 0.85, 0.78],
  ],
  workshop: [
    [0.74, 0.73, 0.69],
    [0.78, 0.74, 0.68],
  ],
  library: [
    [0.9, 0.86, 0.78],
  ],
  offices: [
    [0.81, 0.83, 0.82],
    [0.85, 0.84, 0.79],
  ],
  "stepped-tower": [
    [0.84, 0.82, 0.77],
    [0.79, 0.82, 0.83],
  ],
};

const ROOF_PALETTES = {
  "row-shops": [
    [0.58, 0.34, 0.25], // terracotta
    [0.19, 0.44, 0.47], // civic teal
    [0.44, 0.42, 0.38], // warm slate
  ],
  apartments: [
    [0.24, 0.43, 0.47],
    [0.34, 0.41, 0.43],
    [0.52, 0.37, 0.29],
  ],
  workshop: [
    [0.26, 0.38, 0.41],
    [0.32, 0.42, 0.43],
  ],
  library: [
    [0.2, 0.48, 0.49], // verdigris bronze
  ],
  offices: [
    [0.22, 0.35, 0.4],
    [0.29, 0.4, 0.44],
  ],
  "stepped-tower": [
    [0.18, 0.46, 0.51],
    [0.64, 0.53, 0.34], // warm brass crown
  ],
};

function facadeConfigForStyle(style) {
  if (style === "offices" || style === "stepped-tower") {
    return { bucket: "office", tileW: 19.2, tileH: 27.2, cols: 8 };
  }
  if (style === "workshop") {
    return { bucket: "workshop", tileW: 18.0, tileH: 22.8, cols: 6 };
  }
  if (style === "library") {
    return { bucket: "library", tileW: 20.8, tileH: 22.8, cols: 8 };
  }
  return { bucket: "residential", tileW: 20.0, tileH: 25.6, cols: 8 };
}

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function exposedSidesForLot(lotRect, blockRect) {
  const eps = 0.1;
  const sides = [];
  if (Math.abs(lotRect.sMin - blockRect.sMin) < eps) sides.push("west");
  if (Math.abs(lotRect.sMax - blockRect.sMax) < eps) sides.push("east");
  if (Math.abs(lotRect.yMin - blockRect.yMin) < eps) sides.push("south");
  if (Math.abs(lotRect.yMax - blockRect.yMax) < eps) sides.push("north");
  return sides;
}

function obstacleFromPrism({ sMin, sMax, yMin, yMax, base, height }) {
  return {
    theta: ((sMin + sMax) * 0.5) / RADIUS,
    y: (yMin + yMax) * 0.5,
    width: sMax - sMin,
    depth: yMax - yMin,
    height,
    base,
  };
}

function emitSolidPrism(batch, obstacles, spec) {
  if (batch) {
    batch.addCurvedPrism(spec);
  }
  obstacles.push(obstacleFromPrism(spec));
}

function buildBuildingsAndFoundryLandmark(layout, sideBatches, obstacles) {
  const lotById = new Map(layout.lots.map((l) => [l.id, l]));
  const blockById = new Map(layout.blocks.map((b) => [b.id, b]));

  for (const bldg of layout.buildings) {
    const podium = bldg.tiers[0];
    const centerS = (podium.rect.sMin + podium.rect.sMax) * 0.5;
    const sideKey = centerS < 0 ? "west" : "east";
    const sb = sideBatches?.[sideKey] ?? null;
    const h = hashString(bldg.id);

    const podPal = PODIUM_PALETTES[bldg.style] || PODIUM_PALETTES.apartments;
    const roofPal = ROOF_PALETTES[bldg.style] || ROOF_PALETTES.apartments;
    const podColor = podPal[h % podPal.length];
    const roofColor = roofPal[(h >>> 4) % roofPal.length];
    const bandColor = [
      Math.min(1, podColor[0] * 1.06),
      Math.min(1, podColor[1] * 1.06),
      Math.min(1, podColor[2] * 1.06),
    ];

    const facadeCfg = facadeConfigForStyle(bldg.style);
    const facadeBatch = sb?.[facadeCfg.bucket] ?? null;
    const uOffset = ((h >>> 8) % facadeCfg.cols) / facadeCfg.cols;

    const lot = lotById.get(bldg.lotId);
    const block = lot ? blockById.get(lot.blockId) : null;
    const exposedSides = lot && block ? exposedSidesForLot(lot.rect, block.rect) : [bldg.door.side];
    if (!exposedSides.includes(bldg.door.side)) exposedSides.push(bldg.door.side);

    // 1. Solid tiers + matching physical obstacles (colliders emitted per rendered solid sub-piece)
    for (let ti = 0; ti < bldg.tiers.length; ti++) {
      const tier = bldg.tiers[ti];
      const r = tier.rect;
      const isPodium = ti === 0;
      const isCrown = ti === bldg.tiers.length - 1 && bldg.tiers.length >= 3;

      if (isPodium) {
        // Opaque stone podium body
        emitSolidPrism(sb?.podium ?? null, obstacles, {
          sMin: r.sMin,
          sMax: r.sMax,
          yMin: r.yMin,
          yMax: r.yMax,
          base: tier.base,
          height: tier.height,
          colorRgb: podColor,
          includeWalls: true,
          includeTop: false,
          topBatch: sb?.podium ?? null,
          topColorRgb: bandColor,
        });

        // Subtle cornice belt at top of podium (decorative, no collider)
        if (sb) {
          sb.podium.addCurvedPrism({
            sMin: r.sMin - 0.16,
            sMax: r.sMax + 0.16,
            yMin: r.yMin - 0.16,
            yMax: r.yMax + 0.16,
            base: tier.base + tier.height - 0.34,
            height: 0.34,
            colorRgb: bandColor,
            includeWalls: true,
            includeTop: true,
          });
        }
      } else if (isCrown) {
        // Distinct architectural roofline / penthouse / clerestory cap
        if (bldg.style === "library") {
          // Glowing civic clerestory lantern + overhanging verdigris eaves
          emitSolidPrism(sb?.podium ?? null, obstacles, {
            sMin: r.sMin,
            sMax: r.sMax,
            yMin: r.yMin,
            yMax: r.yMax,
            base: tier.base,
            height: tier.height * 0.72,
            colorRgb: podColor,
            includeWalls: true,
            includeTop: false,
          });
          if (sb) {
            for (const side of ["west", "east", "south", "north"]) {
              sb.shopGlazing.addWallPanel({
                side,
                sMin: r.sMin,
                sMax: r.sMax,
                yMin: r.yMin,
                yMax: r.yMax,
                base: tier.base + 0.35,
                height: Math.max(0.8, tier.height * 0.48),
                offset: 0.04,
                cornerMargin: 0.6,
                tileW: 11.2,
                tileH: 2.2,
              });
            }
          }
          emitSolidPrism(sb?.roof ?? null, obstacles, {
            sMin: r.sMin - 0.45,
            sMax: r.sMax + 0.45,
            yMin: r.yMin - 0.45,
            yMax: r.yMax + 0.45,
            base: tier.base + tier.height * 0.72,
            height: tier.height * 0.28,
            colorRgb: roofColor,
            includeWalls: true,
            includeTop: true,
          });
        } else if (bldg.style === "workshop") {
          // Industrial clerestory monitor ridge + metal cap
          emitSolidPrism(sb?.roof ?? null, obstacles, {
            sMin: r.sMin,
            sMax: r.sMax,
            yMin: r.yMin,
            yMax: r.yMax,
            base: tier.base,
            height: tier.height,
            colorRgb: roofColor,
            includeWalls: true,
            includeTop: true,
          });
          if (sb) {
            sb.shopGlazing.addWallPanel({
              side: "north",
              sMin: r.sMin,
              sMax: r.sMax,
              yMin: r.yMin,
              yMax: r.yMax,
              base: tier.base + 0.15,
              height: Math.max(0.55, tier.height * 0.55),
              offset: 0.04,
              cornerMargin: 0.8,
              tileW: 12.0,
              tileH: 1.8,
            });
          }
        } else if (bldg.style === "row-shops") {
          // Cornice trim + stepped pitched mansard cap
          const lowerH = tier.height * 0.48;
          const upperH = tier.height - lowerH;
          emitSolidPrism(sb?.podium ?? null, obstacles, {
            sMin: r.sMin - 0.14,
            sMax: r.sMax + 0.14,
            yMin: r.yMin - 0.14,
            yMax: r.yMax + 0.14,
            base: tier.base,
            height: lowerH,
            colorRgb: bandColor,
            includeWalls: true,
            includeTop: true,
          });
          emitSolidPrism(sb?.roof ?? null, obstacles, {
            sMin: r.sMin + 0.35,
            sMax: r.sMax - 0.35,
            yMin: r.yMin + 0.35,
            yMax: r.yMax - 0.35,
            base: tier.base + lowerH,
            height: upperH,
            colorRgb: roofColor,
            includeWalls: true,
            includeTop: true,
          });
        } else if (bldg.style === "apartments") {
          // Recessed penthouse shell with overhanging roof terrace slab
          const coreH = tier.height * 0.78;
          const slabH = tier.height - coreH;
          emitSolidPrism(sb?.podium ?? null, obstacles, {
            sMin: r.sMin,
            sMax: r.sMax,
            yMin: r.yMin,
            yMax: r.yMax,
            base: tier.base,
            height: coreH,
            colorRgb: podColor,
            includeWalls: true,
            includeTop: false,
          });
          emitSolidPrism(sb?.roof ?? null, obstacles, {
            sMin: r.sMin - 0.32,
            sMax: r.sMax + 0.32,
            yMin: r.yMin - 0.32,
            yMax: r.yMax + 0.32,
            base: tier.base + coreH,
            height: slabH,
            colorRgb: roofColor,
            includeWalls: true,
            includeTop: true,
          });
        } else if (bldg.style === "offices") {
          // Parapet skirt + inset mechanical penthouse core
          const skirtH = tier.height * 0.56;
          const coreH = tier.height - skirtH;
          emitSolidPrism(sb?.roof ?? null, obstacles, {
            sMin: r.sMin,
            sMax: r.sMax,
            yMin: r.yMin,
            yMax: r.yMax,
            base: tier.base,
            height: skirtH,
            colorRgb: roofColor,
            includeWalls: true,
            includeTop: true,
          });
          const insetS = Math.min(1.8, (r.sMax - r.sMin) * 0.2);
          const insetY = Math.min(1.8, (r.yMax - r.yMin) * 0.2);
          emitSolidPrism(sb?.podium ?? null, obstacles, {
            sMin: r.sMin + insetS,
            sMax: r.sMax - insetS,
            yMin: r.yMin + insetY,
            yMax: r.yMax - insetY,
            base: tier.base + skirtH,
            height: coreH,
            colorRgb: bandColor,
            includeWalls: true,
            includeTop: true,
          });
        } else {
          // stepped-tower: lit frieze crown + stepped architectural spire cap (within tier.height)
          const crownBodyH = tier.height * 0.68;
          const spireH = tier.height - crownBodyH;
          emitSolidPrism(sb?.roof ?? null, obstacles, {
            sMin: r.sMin,
            sMax: r.sMax,
            yMin: r.yMin,
            yMax: r.yMax,
            base: tier.base,
            height: crownBodyH,
            colorRgb: roofColor,
            includeWalls: true,
            includeTop: true,
          });
          if (sb) {
            for (const side of ["west", "east", "south", "north"]) {
              sb.shopGlazing.addWallPanel({
                side,
                sMin: r.sMin,
                sMax: r.sMax,
                yMin: r.yMin,
                yMax: r.yMax,
                base: tier.base + 0.25,
                height: Math.max(0.6, crownBodyH * 0.52),
                offset: 0.04,
                cornerMargin: 0.5,
                tileW: 12.0,
                tileH: 2.0,
              });
            }
          }
          const spireInsetS = Math.min(2.2, (r.sMax - r.sMin) * 0.28);
          const spireInsetY = Math.min(2.2, (r.yMax - r.yMin) * 0.28);
          emitSolidPrism(sb?.roof ?? null, obstacles, {
            sMin: r.sMin + spireInsetS,
            sMax: r.sMax - spireInsetS,
            yMin: r.yMin + spireInsetY,
            yMax: r.yMax - spireInsetY,
            base: tier.base + crownBodyH,
            height: spireH,
            colorRgb: [0.64, 0.53, 0.34],
            includeWalls: true,
            includeTop: true,
          });
        }
      } else {
        // Recessed upper architectural body with metre-based repeating facade UVs
        emitSolidPrism(facadeBatch, obstacles, {
          sMin: r.sMin,
          sMax: r.sMax,
          yMin: r.yMin,
          yMax: r.yMax,
          base: tier.base,
          height: tier.height,
          tileW: facadeCfg.tileW,
          tileH: facadeCfg.tileH,
          uOffset: uOffset + ti * 0.25,
          includeWalls: true,
          includeTop: true,
          topBatch: sb?.roof ?? null,
          topColorRgb: roofColor,
        });

        // Projecting cornice collar at the top of each upper body (decorative, no collider)
        if (sb) {
          sb.podium.addCurvedPrism({
            sMin: r.sMin - 0.14,
            sMax: r.sMax + 0.14,
            yMin: r.yMin - 0.14,
            yMax: r.yMax + 0.14,
            base: tier.base + tier.height - 0.26,
            height: 0.26,
            colorRgb: bandColor,
            includeWalls: true,
            includeTop: false,
          });
        }
      }
    }

    if (sb) {
      // 2. Ground-floor shopfront glazing on all exposed podium faces (non-shadow-casting, nightGlow)
      // 4 atlas bays over 12.8 m repeat gives 3.2 m shopfront bays.
      const pr = podium.rect;
      const glassBase = 0.55;
      const glassH = Math.max(2.1, podium.height - 1.45);
      for (const side of ["west", "east", "south", "north"]) {
        sb.shopGlazing.addWallPanel({
          side,
          sMin: pr.sMin,
          sMax: pr.sMax,
          yMin: pr.yMin,
          yMax: pr.yMax,
          base: glassBase,
          height: glassH,
          offset: 0.04,
          cornerMargin: 0.75,
          tileW: 12.8,
          tileH: glassH,
        });
      }

      // Street-level glazed entrance portal beneath the door canopy (mapped to a single warm atlas cell)
      const door = bldg.door;
      const doorHalfSpan = 1.05;
      const doorH = Math.min(podium.height - 0.85, 2.7);
      const entranceCell = [0, 1, 3][(h >>> 12) % 3];
      const entranceUMin = entranceCell * 0.25;
      const entranceUMax = entranceUMin + 0.25;
      if (door.side === "west" || door.side === "east") {
        const dy0 = Math.max(pr.yMin + 0.5, door.y - doorHalfSpan);
        const dy1 = Math.min(pr.yMax - 0.5, door.y + doorHalfSpan);
        sb.shopGlazing.addWallPanel({
          side: door.side,
          sMin: pr.sMin,
          sMax: pr.sMax,
          yMin: dy0,
          yMax: dy1,
          base: 0.06,
          height: doorH,
          offset: 0.055,
          tileW: 12.8,
          tileH: doorH,
          uMin: entranceUMin,
          uMax: entranceUMax,
        });
      } else {
        const ds0 = Math.max(pr.sMin + 0.5, door.s - doorHalfSpan);
        const ds1 = Math.min(pr.sMax - 0.5, door.s + doorHalfSpan);
        sb.shopGlazing.addWallPanel({
          side: door.side,
          sMin: ds0,
          sMax: ds1,
          yMin: pr.yMin,
          yMax: pr.yMax,
          base: 0.06,
          height: doorH,
          offset: 0.055,
          tileW: 12.8,
          tileH: doorH,
          uMin: entranceUMin,
          uMax: entranceUMax,
        });
      }

      // 3. Entrance canopy above the building's door (decorative overhead overhang at h = 3.2 m, no collider)
      const canopyBase = Math.min(podium.height - 0.55, 3.25);
      const canopyThick = 0.16;
      const canopyHalfSpan = 1.6;
      const canopyDepth = 0.55;
      if (door.side === "west") {
        sb.roof.addCurvedPrism({
          sMin: door.s - canopyDepth,
          sMax: door.s,
          yMin: door.y - canopyHalfSpan,
          yMax: door.y + canopyHalfSpan,
          base: canopyBase,
          height: canopyThick,
          colorRgb: roofColor,
        });
      } else if (door.side === "east") {
        sb.roof.addCurvedPrism({
          sMin: door.s,
          sMax: door.s + canopyDepth,
          yMin: door.y - canopyHalfSpan,
          yMax: door.y + canopyHalfSpan,
          base: canopyBase,
          height: canopyThick,
          colorRgb: roofColor,
        });
      } else if (door.side === "south") {
        sb.roof.addCurvedPrism({
          sMin: door.s - canopyHalfSpan,
          sMax: door.s + canopyHalfSpan,
          yMin: door.y - canopyDepth,
          yMax: door.y,
          base: canopyBase,
          height: canopyThick,
          colorRgb: roofColor,
        });
      } else {
        sb.roof.addCurvedPrism({
          sMin: door.s - canopyHalfSpan,
          sMax: door.s + canopyHalfSpan,
          yMin: door.y,
          yMax: door.y + canopyDepth,
          base: canopyBase,
          height: canopyThick,
          colorRgb: roofColor,
        });
      }
    }
  }

  // 4. Foundry Square central civic fountain & cast-bronze monument at square centre (90, 90)
  const squareBlock = layout.blocks.find((blk) => blk.use === "square");
  if (squareBlock) {
    const cx = (squareBlock.rect.sMin + squareBlock.rect.sMax) * 0.5;
    const cy = (squareBlock.rect.yMin + squareBlock.rect.yMax) * 0.5;
    const sb = sideBatches?.[cx < 0 ? "west" : "east"] ?? null;

    const stoneDark = [0.62, 0.61, 0.57];
    const stoneWarm = [0.85, 0.8, 0.7];
    const bronze = [0.64, 0.51, 0.31];
    const patina = [0.22, 0.5, 0.52];

    // Stepped outer fountain basin plinth (each visible step emits its own collider)
    emitSolidPrism(sb?.podium ?? null, obstacles, {
      sMin: cx - 3.4,
      sMax: cx + 3.4,
      yMin: cy - 3.4,
      yMax: cy + 3.4,
      base: 0,
      height: 0.55,
      colorRgb: stoneDark,
    });
    emitSolidPrism(sb?.podium ?? null, obstacles, {
      sMin: cx - 2.9,
      sMax: cx + 2.9,
      yMin: cy - 2.9,
      yMax: cy + 2.9,
      base: 0.55,
      height: 0.35,
      colorRgb: stoneWarm,
    });

    // Illuminated shallow basin water surface (non-casting, glows warmly at night)
    if (sideBatches) {
      sideBatches.foundryAccent.addCurvedPatch(cx - 2.6, cx + 2.6, cy - 2.6, cy + 2.6, 0.93, null, 2);
    }

    // Central carved stone pedestal (stops at 3.2 m so space between pylons stays open)
    emitSolidPrism(sb?.podium ?? null, obstacles, {
      sMin: cx - 1.15,
      sMax: cx + 1.15,
      yMin: cy - 1.15,
      yMax: cy + 1.15,
      base: 0.9,
      height: 2.3,
      colorRgb: stoneWarm,
    });

    // Twin Foundry bronze pylons + cantilevered lintel crown (evoking habitat frame fabrication)
    emitSolidPrism(sb?.roof ?? null, obstacles, {
      sMin: cx - 0.85,
      sMax: cx - 0.32,
      yMin: cy - 0.35,
      yMax: cy + 0.35,
      base: 3.2,
      height: 5.4,
      colorRgb: bronze,
    });
    emitSolidPrism(sb?.roof ?? null, obstacles, {
      sMin: cx + 0.32,
      sMax: cx + 0.85,
      yMin: cy - 0.35,
      yMax: cy + 0.35,
      base: 3.2,
      height: 5.4,
      colorRgb: bronze,
    });
    // Cross-collar & crowning finial
    emitSolidPrism(sb?.roof ?? null, obstacles, {
      sMin: cx - 1.25,
      sMax: cx + 1.25,
      yMin: cy - 0.55,
      yMax: cy + 0.55,
      base: 8.1,
      height: 0.65,
      colorRgb: patina,
    });
    emitSolidPrism(sb?.roof ?? null, obstacles, {
      sMin: cx - 0.45,
      sMax: cx + 0.45,
      yMin: cy - 0.45,
      yMax: cy + 0.45,
      base: 8.75,
      height: 0.95,
      colorRgb: bronze,
    });
    // Glowing core beacon between the twin pylons
    emitSolidPrism(sideBatches?.foundryAccent ?? null, obstacles, {
      sMin: cx - 0.24,
      sMax: cx + 0.24,
      yMin: cy - 0.24,
      yMax: cy + 0.24,
      base: 4.4,
      height: 3.2,
    });
  }
}

function propGroups(layout) {
  const trees = [];
  const lamps = [];
  const benches = [];
  for (const p of layout.props) {
    if (p.kind === "tree") trees.push(p);
    else if (p.kind === "lamp") lamps.push(p);
    else if (p.kind === "bench") benches.push(p);
  }
  return { trees, lamps, benches };
}

function collectPropObstacles(layout, obstacles) {
  const { trees, lamps, benches } = propGroups(layout);
  for (let i = 0; i < trees.length; i++) {
    const t = trees[i];
    const sc = 0.92 + ((i * 37) % 10) * 0.025;
    obstacles.push({
      theta: t.s / RADIUS,
      y: t.y,
      width: 0.44,
      depth: 0.44,
      height: 2.75 * sc,
      base: 0,
    });
  }
  for (const l of lamps) {
    obstacles.push({
      theta: l.s / RADIUS,
      y: l.y,
      width: 0.26,
      depth: 0.26,
      height: 4.6,
      base: 0,
    });
  }
  for (const b of benches) {
    const rotated90 = Math.abs(Math.sin(b.heading)) > 0.7;
    obstacles.push({
      theta: b.s / RADIUS,
      y: b.y,
      width: rotated90 ? 0.7 : 2.06,
      depth: rotated90 ? 2.06 : 0.7,
      height: 0.85,
      base: 0,
    });
  }
}

/**
 * Pure DOM-free helper returning the exact solid collision boxes emitted for a layout.
 */
export function collectCityBlockObstacles(layout) {
  const obstacles = [];
  buildBuildingsAndFoundryLandmark(layout, null, obstacles);
  collectPropObstacles(layout, obstacles);
  return obstacles;
}

// Composes a local-to-world matrix aligned with the cylinder hull at (s, y, base), rotated by heading around inward up.
const _frameMat = new THREE.Matrix4();
const _rotMat = new THREE.Matrix4();
const _localMat = new THREE.Matrix4();
const _scaleVec = new THREE.Vector3();
const _posVec = new THREE.Vector3();
const _quat = new THREE.Quaternion();

function setPropMatrix(out, s, y, base, heading, lx, ly, lz, sx, sy, sz) {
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

function buildInstancedProps(noShadowGroup, layout, mats, obstacles) {
  const trees = [];
  const lamps = [];
  const benches = [];

  for (const p of layout.props) {
    if (p.kind === "tree") trees.push(p);
    else if (p.kind === "lamp") lamps.push(p);
    else if (p.kind === "bench") benches.push(p);
  }

  const m = new THREE.Matrix4();

  // 1. Instanced Street Trees (trunks solid, canopies walk-through)
  if (trees.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.22, 1, 7).rotateX(Math.PI / 2);
    const canopyGeo = new THREE.IcosahedronGeometry(0.5, 1);

    const trunkMesh = new THREE.InstancedMesh(trunkGeo, mats.treeTrunk, trees.length);
    trunkMesh.name = "midtown_tree_trunks";
    const canopyMesh = new THREE.InstancedMesh(canopyGeo, mats.treeCanopy, trees.length * 2);
    canopyMesh.name = "midtown_tree_canopies";

    const canopyColors = [
      new THREE.Color(0x2f7d3a),
      new THREE.Color(0x3a8b42),
      new THREE.Color(0x276a32),
      new THREE.Color(0x4a8238),
    ];

    for (let i = 0; i < trees.length; i++) {
      const t = trees[i];
      const sc = 0.92 + ((i * 37) % 10) * 0.025;
      const trunkH = 2.75 * sc;
      setPropMatrix(m, t.s, t.y, 0, t.heading, 0, 0, trunkH * 0.5, sc, sc, trunkH);
      trunkMesh.setMatrixAt(i, m);

      // Lower crown
      setPropMatrix(m, t.s, t.y, 0, t.heading, 0, 0, trunkH + 0.9 * sc, 2.7 * sc, 2.7 * sc, 2.35 * sc);
      canopyMesh.setMatrixAt(i * 2, m);
      canopyMesh.setColorAt(i * 2, canopyColors[i % canopyColors.length]);

      // Upper offset crown
      setPropMatrix(m, t.s, t.y, 0, t.heading, 0.15, -0.1, trunkH + 2.0 * sc, 1.9 * sc, 1.9 * sc, 1.75 * sc);
      canopyMesh.setMatrixAt(i * 2 + 1, m);
      canopyMesh.setColorAt(i * 2 + 1, canopyColors[(i + 1) % canopyColors.length]);

      obstacles.push({
        theta: t.s / RADIUS,
        y: t.y,
        width: 0.44,
        depth: 0.44,
        height: trunkH,
        base: 0,
      });
    }

    trunkMesh.instanceMatrix.needsUpdate = true;
    canopyMesh.instanceMatrix.needsUpdate = true;
    if (canopyMesh.instanceColor) canopyMesh.instanceColor.needsUpdate = true;
    trunkMesh.computeBoundingBox();
    trunkMesh.computeBoundingSphere();
    canopyMesh.computeBoundingBox();
    canopyMesh.computeBoundingSphere();
    noShadowGroup.add(trunkMesh, canopyMesh);
  }

  // 2. Instanced Street Lamps (poles solid, warm nightGlow heads)
  if (lamps.length > 0) {
    const poleGeo = new THREE.CylinderGeometry(0.08, 0.12, 1, 6).rotateX(Math.PI / 2);
    const headGeo = new THREE.BoxGeometry(0.38, 0.38, 0.42);

    const poleMesh = new THREE.InstancedMesh(poleGeo, mats.lampPole, lamps.length);
    poleMesh.name = "midtown_lamp_poles";
    const headMesh = new THREE.InstancedMesh(headGeo, mats.lampHead, lamps.length);
    headMesh.name = "midtown_lamp_heads";

    for (let i = 0; i < lamps.length; i++) {
      const l = lamps[i];
      const poleH = 4.6;
      setPropMatrix(m, l.s, l.y, 0, l.heading, 0, 0, poleH * 0.5, 1, 1, poleH);
      poleMesh.setMatrixAt(i, m);

      setPropMatrix(m, l.s, l.y, 0, l.heading, 0, 0, poleH + 0.18, 1, 1, 1);
      headMesh.setMatrixAt(i, m);

      obstacles.push({
        theta: l.s / RADIUS,
        y: l.y,
        width: 0.26,
        depth: 0.26,
        height: poleH,
        base: 0,
      });
    }

    poleMesh.instanceMatrix.needsUpdate = true;
    headMesh.instanceMatrix.needsUpdate = true;
    poleMesh.computeBoundingBox();
    poleMesh.computeBoundingSphere();
    headMesh.computeBoundingBox();
    headMesh.computeBoundingSphere();
    noShadowGroup.add(poleMesh, headMesh);
  }

  // 3. Instanced Street & Foundry Square Benches (frame + cedar seat/backrest, solid)
  if (benches.length > 0) {
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const frameMesh = new THREE.InstancedMesh(boxGeo, mats.benchFrame, benches.length);
    frameMesh.name = "midtown_bench_frames";
    const seatMesh = new THREE.InstancedMesh(boxGeo, mats.benchSeat, benches.length * 2);
    seatMesh.name = "midtown_bench_seats";

    for (let i = 0; i < benches.length; i++) {
      const b = benches[i];
      // Metal base frame
      setPropMatrix(m, b.s, b.y, 0, b.heading, 0, 0, 0.22, 2.0, 0.65, 0.44);
      frameMesh.setMatrixAt(i, m);

      // Cedar seat slat
      setPropMatrix(m, b.s, b.y, 0, b.heading, 0, 0, 0.48, 2.06, 0.62, 0.08);
      seatMesh.setMatrixAt(i * 2, m);

      // Cedar backrest slat
      setPropMatrix(m, b.s, b.y, 0, b.heading, 0, -0.28, 0.72, 2.06, 0.1, 0.34);
      seatMesh.setMatrixAt(i * 2 + 1, m);

      const rotated90 = Math.abs(Math.sin(b.heading)) > 0.7;
      obstacles.push({
        theta: b.s / RADIUS,
        y: b.y,
        width: rotated90 ? 0.7 : 2.06,
        depth: rotated90 ? 2.06 : 0.7,
        height: 0.85,
        base: 0,
      });
    }

    frameMesh.instanceMatrix.needsUpdate = true;
    seatMesh.instanceMatrix.needsUpdate = true;
    frameMesh.computeBoundingBox();
    frameMesh.computeBoundingSphere();
    seatMesh.computeBoundingBox();
    seatMesh.computeBoundingSphere();
    noShadowGroup.add(frameMesh, seatMesh);
  }
}

/**
 * Reusable data-driven city-block kit.
 * Generates curved hull-conforming paving, kerbs, crosswalk markings, six batched building styles
 * (split west/east of the central avenue so bounds never bridge the tram corridor), Foundry Square
 * focal sculpture, instanced street props, and matching solid collision obstacles.
 *
 * @param {THREE.Object3D} parent
 * @param {typeof import("./midtown-layout.js").MIDTOWN_LAYOUT} layout
 * @returns {{ group: THREE.Group, obstacles: Array<{ theta: number, y: number, width: number, depth: number, height: number, base: number }> }}
 */
export function buildCityBlocks(parent, layout) {
  const group = new THREE.Group();
  group.name = "midtown_city_blocks";
  parent.add(group);

  // Opaque building bodies cast and receive baked static shadows.
  const castShadowGroup = new THREE.Group();
  castShadowGroup.name = "midtown_buildings";
  group.add(castShadowGroup);

  // Paving, kerbs, markings, glazing, water accent, and instanced props receive shadows but do not cast.
  // Tagging userData.atmosphereDynamic = true preserves this exclusion during applyAtmosphere traversal.
  const noShadowGroup = new THREE.Group();
  noShadowGroup.name = "midtown_surfaces_and_props";
  noShadowGroup.userData.atmosphereDynamic = true;
  group.add(noShadowGroup);

  const mats = createKitMaterials();
  const obstacles = [];

  const groundBatches = {
    roads: createFaceBatch({ withColor: false, withUv: true }),
    sidewalks: createFaceBatch({ withColor: true, withUv: true }),
    kerbs: createFaceBatch({ withColor: false, withUv: true }),
    markings: createFaceBatch({ withColor: false, withUv: true }),
  };

  const makeSide = () => ({
    podium: createFaceBatch({ withColor: true, withUv: true }),
    roof: createFaceBatch({ withColor: true, withUv: true }),
    residential: createFaceBatch({ withColor: false, withUv: true }),
    office: createFaceBatch({ withColor: false, withUv: true }),
    workshop: createFaceBatch({ withColor: false, withUv: true }),
    library: createFaceBatch({ withColor: false, withUv: true }),
    shopGlazing: createFaceBatch({ withColor: false, withUv: true }),
  });

  const sideBatches = {
    west: makeSide(),
    east: makeSide(),
    foundryAccent: createFaceBatch({ withColor: false, withUv: true }),
  };

  buildPavingAndCrossings(layout, groundBatches);
  buildBuildingsAndFoundryLandmark(layout, sideBatches, obstacles);
  buildInstancedProps(noShadowGroup, layout, mats, obstacles);

  const addIfNonEmpty = (targetGroup, mesh, castShadow) => {
    if (!mesh) return;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    targetGroup.add(mesh);
  };

  // Ground & markings (non-casting)
  addIfNonEmpty(noShadowGroup, groundBatches.roads.toMesh(mats.roadAsphalt, "midtown_roads"), false);
  addIfNonEmpty(noShadowGroup, groundBatches.sidewalks.toMesh(mats.sidewalkStone, "midtown_sidewalks"), false);
  addIfNonEmpty(noShadowGroup, groundBatches.kerbs.toMesh(mats.kerbStone, "midtown_kerbs"), false);
  addIfNonEmpty(noShadowGroup, groundBatches.markings.toMesh(mats.crossingPaint, "midtown_markings"), false);
  addIfNonEmpty(noShadowGroup, sideBatches.foundryAccent.toMesh(mats.foundryAccent, "midtown_foundry_accent"), false);

  // Building batches separated by avenue side (west s < 0, east s >= 0)
  for (const sideKey of ["west", "east"]) {
    const sb = sideBatches[sideKey];
    addIfNonEmpty(castShadowGroup, sb.podium.toMesh(mats.podiumStone, `midtown_podium_${sideKey}`), true);
    addIfNonEmpty(castShadowGroup, sb.roof.toMesh(mats.roofMetal, `midtown_roof_${sideKey}`), true);
    addIfNonEmpty(castShadowGroup, sb.residential.toMesh(mats.facadeResidential, `midtown_facade_residential_${sideKey}`), true);
    addIfNonEmpty(castShadowGroup, sb.office.toMesh(mats.facadeOffice, `midtown_facade_office_${sideKey}`), true);
    addIfNonEmpty(castShadowGroup, sb.workshop.toMesh(mats.facadeWorkshop, `midtown_facade_workshop_${sideKey}`), true);
    addIfNonEmpty(castShadowGroup, sb.library.toMesh(mats.facadeLibrary, `midtown_facade_library_${sideKey}`), true);
    addIfNonEmpty(noShadowGroup, sb.shopGlazing.toMesh(mats.shopGlazing, `midtown_shop_glazing_${sideKey}`), false);
  }

  return { group, obstacles };
}
