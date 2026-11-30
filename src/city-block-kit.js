import * as THREE from "three";
import { RADIUS } from "./habitat.js";
import {
  cylPoint,
  cylNormalUp,
  createFaceBatch,
  createShopGlazingMaterial,
  makeRepeatingFacade,
  obstacleFromPrism,
  emitSolidPrism,
  setPropMatrix,
} from "./kit-primitives.js";
import { MIDTOWN_RESERVATIONS } from "./midtown-layout.js";

function createAwningMaterial() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 64;
  const ctx = canvas.getContext("2d");
  const stripes = 8;
  const sw = canvas.width / stripes;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#ffffff" : "#d8d4cc";
    ctx.fillRect(i * sw, 0, sw, canvas.height);
  }
  // Subtle lower hem shadow
  ctx.fillStyle = "rgba(0, 0, 0, 0.14)";
  ctx.fillRect(0, canvas.height - 6, canvas.width, 6);

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.anisotropy = 4;

  return new THREE.MeshStandardMaterial({
    map,
    color: 0xffffff,
    vertexColors: true,
    roughness: 0.78,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
}

function createPavingTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  // Warm neutral stone base with subtle grout lines & ashlar/sett variation
  ctx.fillStyle = "#b8b4ac";
  ctx.fillRect(0, 0, 256, 256);

  const rows = 8;
  const cols = 4;
  const rh = 256 / rows;
  const cw = 256 / cols;
  const tones = ["#dedad2", "#cfcbc2", "#e6e2da", "#c7c3b9", "#d6d2c9"];
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (cw * 0.5);
    for (let c = -1; c <= cols; c++) {
      const x = c * cw + offset;
      const y = r * rh;
      const idx = Math.abs(r * 7 + c * 13) % tones.length;
      ctx.fillStyle = tones[idx];
      ctx.fillRect(x + 2, y + 2, cw - 4, rh - 4);
    }
  }
  // Subtle mortar joints
  ctx.fillStyle = "rgba(45, 42, 38, 0.22)";
  for (let r = 0; r < rows; r++) {
    ctx.fillRect(0, r * rh, 256, 2);
  }

  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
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
      map: createPavingTexture(),
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.9,
      metalness: 0.04,
    }),
    kerbStone: new THREE.MeshStandardMaterial({
      color: 0x7c766a,
      roughness: 0.86,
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
    facadeResidential: Object.assign(makeRepeatingFacade("#dcd0bc", "#1f444c", 8, 8, "residential", 311, 1.38), { vertexColors: true }),
    facadeOffice: Object.assign(makeRepeatingFacade("#c7d0d2", "#183b47", 8, 8, "tower", 419, 1.42), { vertexColors: true }),
    facadeWorkshop: Object.assign(makeRepeatingFacade("#c9bfb0", "#224348", 6, 6, "workshop", 521, 1.25), { vertexColors: true }),
    facadeLibrary: Object.assign(makeRepeatingFacade("#e0d6c2", "#1a3c45", 8, 6, "library", 617, 1.48), { vertexColors: true }),
    awningFabric: createAwningMaterial(),
    streetFurniture: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      vertexColors: true,
      roughness: 0.74,
      metalness: 0.1,
    }),
    streetMetal: new THREE.MeshStandardMaterial({
      color: 0x263f43,
      roughness: 0.48,
      metalness: 0.45,
    }),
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

  const COL_SIDEWALK = [0.46, 0.42, 0.36];
  const COL_AVENUE_SETT_A = [0.35, 0.32, 0.28];
  const COL_AVENUE_SETT_B = [0.25, 0.23, 0.20];
  const COL_AVENUE_SETT_C = [0.42, 0.38, 0.33];
  const COL_AVENUE_WALK = [0.40, 0.37, 0.32];
  const COL_STATION_PLAZA = [0.48, 0.43, 0.36];
  const COL_FOUNDRY_SQUARE = [0.50, 0.43, 0.33];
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

      // Central pedestrian avenue strip (|s| < 8): banded stone-sett paving tones along y, no extra draw calls
      if (Math.abs(sMid) < 8) {
        const bandStep = 3.0;
        const yStartBand = Math.floor(y0 / bandStep) * bandStep;
        const settColors = [COL_AVENUE_SETT_A, COL_AVENUE_SETT_B, COL_AVENUE_SETT_C];
        for (let by = yStartBand; by < y1 - 0.01; by += bandStep) {
          const segY0 = Math.max(y0, by);
          const segY1 = Math.min(y1, by + bandStep);
          if (segY1 - segY0 < 0.05) continue;
          const bandIdx = Math.abs(Math.round(by / bandStep)) % settColors.length;
          batches.sidewalks.addCurvedPatch(s0, s1, segY0, segY1, 0.02, settColors[bandIdx], 2.0);
        }
        continue;
      }
      if (Math.abs(sMid) < 12) {
        // Extend 0.06 m under the s = +-12 step so terrain never peeks through the 3.5 cm riser
        const extS0 = sMid < 0 && Math.abs(s0 + 12) < 0.05 ? s0 - 0.06 : s0;
        const extS1 = sMid > 0 && Math.abs(s1 - 12) < 0.05 ? s1 + 0.06 : s1;
        batches.sidewalks.addCurvedPatch(extS0, extS1, y0, y1, 0.02, COL_AVENUE_WALK, 2.5);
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
          2.5,
        );
        // Close the 3.5 cm step between block sidewalk (h = 0.055) and avenue walk (h = 0.02) at s = +-12
        if (Math.abs(s0 - 12) < 0.05) {
          batches.kerbs.addCurvedPrism({ sMin: 11.96, sMax: 12.12, yMin: y0, yMax: y1, base: 0.02, height: 0.038, tileW: 2, tileH: 1 });
        } else if (Math.abs(s1 + 12) < 0.05) {
          batches.kerbs.addCurvedPrism({ sMin: -12.12, sMax: -11.96, yMin: y0, yMax: y1, base: 0.02, height: 0.038, tileW: 2, tileH: 1 });
        }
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


// Per-building upper-facade vertex color tints (multiplied with repeating facade texture).
const FACADE_TINTS = [
  [1.0, 0.97, 0.91],  // warm cream
  [1.0, 0.85, 0.77],  // terracotta
  [0.98, 0.91, 0.80], // sandstone
  [0.87, 0.94, 0.87], // sage
  [0.86, 0.90, 0.95], // slate
];

const AWNING_PALETTE = [
  [0.82, 0.36, 0.28], // terracotta
  [0.24, 0.50, 0.38], // forest sage
  [0.24, 0.36, 0.54], // maritime navy
  [0.84, 0.62, 0.26], // warm ochre
];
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
    const facadeTint = FACADE_TINTS[(h >>> 10) % FACADE_TINTS.length];
    const awningColor = AWNING_PALETTE[(h >>> 14) % AWNING_PALETTE.length];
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
        // Recessed upper architectural body with metre-based repeating facade UVs + per-building warmth tint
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
          colorRgb: facadeTint,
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

      // 4. Striped shopfront awnings on exposed podium street faces (h = 2.68..3.18 m > 2.4 m, no collider)
      if (
        sideBatches?.awnings &&
        (bldg.style === "row-shops" || bldg.style === "apartments" || bldg.style === "offices") &&
        podium.height >= 3.8
      ) {
        const awnBatch = sideBatches.awnings;
        const topH = Math.min(podium.height - 0.6, 3.18);
        const botH = topH - 0.44;
        const valH = botH - 0.16;
        const proj = 1.1;
        const margin = 0.85;
        for (const side of exposedSides) {
          if (side === "west" || side === "east") {
            const y0 = pr.yMin + margin;
            const y1 = pr.yMax - margin;
            if (y1 - y0 < 2.5) continue;
            const sWall = side === "west" ? pr.sMin - 0.04 : pr.sMax + 0.04;
            const sOut = side === "west" ? pr.sMin - proj : pr.sMax + proj;
            const uSpan = (y1 - y0) / 1.4;
            if (side === "west") {
              awnBatch.addQuad(cylPoint(sWall, y1, topH), cylPoint(sWall, y0, topH), cylPoint(sOut, y0, botH), cylPoint(sOut, y1, botH), [0, 0, uSpan, 0, uSpan, 1, 0, 1], awningColor);
              awnBatch.addQuad(cylPoint(sOut, y1, botH), cylPoint(sOut, y0, botH), cylPoint(sOut, y0, valH), cylPoint(sOut, y1, valH), [0, 0.8, uSpan, 0.8, uSpan, 1, 0, 1], awningColor);
            } else {
              awnBatch.addQuad(cylPoint(sWall, y0, topH), cylPoint(sWall, y1, topH), cylPoint(sOut, y1, botH), cylPoint(sOut, y0, botH), [0, 0, uSpan, 0, uSpan, 1, 0, 1], awningColor);
              awnBatch.addQuad(cylPoint(sOut, y0, botH), cylPoint(sOut, y1, botH), cylPoint(sOut, y1, valH), cylPoint(sOut, y0, valH), [0, 0.8, uSpan, 0.8, uSpan, 1, 0, 1], awningColor);
            }
          } else {
            const s0 = pr.sMin + margin;
            const s1 = pr.sMax - margin;
            if (s1 - s0 < 2.5) continue;
            const yWall = side === "south" ? pr.yMin - 0.04 : pr.yMax + 0.04;
            const yOut = side === "south" ? pr.yMin - proj : pr.yMax + proj;
            const uSpan = (s1 - s0) / 1.4;
            if (side === "south") {
              awnBatch.addQuad(cylPoint(s0, yWall, topH), cylPoint(s1, yWall, topH), cylPoint(s1, yOut, botH), cylPoint(s0, yOut, botH), [0, 0, uSpan, 0, uSpan, 1, 0, 1], awningColor);
              awnBatch.addQuad(cylPoint(s0, yOut, botH), cylPoint(s1, yOut, botH), cylPoint(s1, yOut, valH), cylPoint(s0, yOut, valH), [0, 0.8, uSpan, 0.8, uSpan, 1, 0, 1], awningColor);
            } else {
              awnBatch.addQuad(cylPoint(s1, yWall, topH), cylPoint(s0, yWall, topH), cylPoint(s0, yOut, botH), cylPoint(s1, yOut, botH), [0, 0, uSpan, 0, uSpan, 1, 0, 1], awningColor);
              awnBatch.addQuad(cylPoint(s1, yOut, botH), cylPoint(s0, yOut, botH), cylPoint(s0, yOut, valH), cylPoint(s1, yOut, valH), [0, 0.8, uSpan, 0.8, uSpan, 1, 0, 1], awningColor);
            }
          }
        }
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
  const planters = [];
  const cafeTables = [];
  const kiosks = [];
  const bikeRacks = [];
  for (const p of layout.props) {
    if (p.kind === "tree") trees.push(p);
    else if (p.kind === "lamp") lamps.push(p);
    else if (p.kind === "bench") benches.push(p);
    else if (p.kind === "planter") planters.push(p);
    else if (p.kind === "cafe-table") cafeTables.push(p);
    else if (p.kind === "kiosk") kiosks.push(p);
    else if (p.kind === "bike-rack") bikeRacks.push(p);
  }
  return { trees, lamps, benches, planters, cafeTables, kiosks, bikeRacks };
}
function pushCafeTableObstacles(obstacles, c) {
  // Table pedestal + parasol pole (0..2.48 m)
  obstacles.push({
    theta: c.s / RADIUS,
    y: c.y,
    width: 0.1,
    depth: 0.1,
    height: 2.48,
    base: 0,
  });
  // Table top (0.74..0.80 m)
  obstacles.push({
    theta: c.s / RADIUS,
    y: c.y,
    width: 0.84,
    depth: 0.84,
    height: 0.06,
    base: 0.74,
  });
  // Two café chairs north & south of table (0..0.83 m)
  for (const dy of [-0.62, 0.62]) {
    obstacles.push({
      theta: c.s / RADIUS,
      y: c.y + dy,
      width: 0.44,
      depth: 0.44,
      height: 0.83,
      base: 0,
    });
  }
  // Parasol canopy overhead (2.18..2.54 m)
  obstacles.push({
    theta: c.s / RADIUS,
    y: c.y,
    width: 1.76,
    depth: 1.76,
    height: 0.36,
    base: 2.18,
  });
}


function collectPropObstacles(layout, obstacles) {
  const { trees, lamps, benches, planters, cafeTables, kiosks, bikeRacks } = propGroups(layout);
  for (const bed of layout.medianBeds || []) {
    obstacles.push(
      obstacleFromPrism({
        sMin: bed.sMin,
        sMax: bed.sMax,
        yMin: bed.yMin,
        yMax: bed.yMax,
        base: 0,
        height: bed.height,
      }),
    );
  }
  for (const p of planters) {
    obstacles.push({
      theta: p.s / RADIUS,
      y: p.y,
      width: 0.9,
      depth: 0.9,
      height: 0.56,
      base: 0,
    });
  }
  for (const c of cafeTables) {
    pushCafeTableObstacles(obstacles, c);
  }
  for (const k of kiosks) {
    const rotated90 = Math.abs(Math.sin(k.heading)) > 0.7;
    obstacles.push({
      theta: k.s / RADIUS,
      y: k.y,
      width: rotated90 ? 1.45 : 2.5,
      depth: rotated90 ? 2.5 : 1.45,
      height: 2.55,
      base: 0,
    });
  }
  for (const r of bikeRacks) {
    const rotated90 = Math.abs(Math.sin(r.heading)) > 0.7;
    obstacles.push({
      theta: r.s / RADIUS,
      y: r.y,
      width: rotated90 ? 0.65 : 1.85,
      depth: rotated90 ? 1.85 : 0.65,
      height: 0.78,
      base: 0,
    });
  }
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

function buildInstancedProps(noShadowGroup, layout, mats, groundBatches, furnitureBatch, metalBatch, obstacles) {
  const { trees, lamps, benches, planters, cafeTables, kiosks, bikeRacks } = propGroups(layout);
  const m = new THREE.Matrix4();

  // Collect shrub clusters for median beds and planters (reuses midtown_tree_canopies, 0 extra draw calls)
  const shrubSpots = [];
  const COL_SOIL = [0.27, 0.21, 0.16];
  const COL_PLANTER_STONE = [0.76, 0.72, 0.64];
  const COL_TABLE_WOOD = [0.74, 0.56, 0.38];
  const COL_CHAIR_SEAT = [0.66, 0.48, 0.32];
  const COL_KIOSK_BODY = [0.22, 0.38, 0.40];
  const COL_KIOSK_COUNTER = [0.80, 0.66, 0.46];
  const COL_KIOSK_ROOF = [0.78, 0.74, 0.65];
  const PARASOL_COLORS = [
    [0.92, 0.88, 0.78], // warm cream
    [0.82, 0.38, 0.28], // terracotta
    [0.34, 0.54, 0.42], // sage
    [0.26, 0.38, 0.56], // navy
  ];

  // 0. Planted median beds (kerbs in groundBatches.kerbs, soil in furnitureBatch, shrubs in tree canopies)
  for (const bed of layout.medianBeds || []) {
    emitSolidPrism(groundBatches.kerbs, obstacles, {
      sMin: bed.sMin,
      sMax: bed.sMax,
      yMin: bed.yMin,
      yMax: bed.yMax,
      base: 0,
      height: bed.height,
      tileW: 2,
      tileH: 1,
    });
    furnitureBatch.addCurvedPatch(
      bed.sMin + 0.16,
      bed.sMax - 0.16,
      bed.yMin + 0.16,
      bed.yMax - 0.16,
      bed.height + 0.008,
      COL_SOIL,
      2,
    );
    for (let sy = bed.yMin + 1.6; sy <= bed.yMax - 1.6; sy += 2.6) {
      shrubSpots.push({ s: -0.42, y: sy, base: bed.height, sx: 0.95, sy: 1.05, sz: 0.62 });
      shrubSpots.push({ s: 0.42, y: sy + 0.6, base: bed.height, sx: 0.9, sy: 0.95, sz: 0.56 });
    }
  }

  // 0b. Street planters
  for (const p of planters) {
    furnitureBatch.addCurvedPrism({
      sMin: p.s - 0.45,
      sMax: p.s + 0.45,
      yMin: p.y - 0.45,
      yMax: p.y + 0.45,
      base: 0,
      height: 0.56,
      colorRgb: COL_PLANTER_STONE,
      topColorRgb: COL_SOIL,
    });
    obstacles.push({
      theta: p.s / RADIUS,
      y: p.y,
      width: 0.9,
      depth: 0.9,
      height: 0.56,
      base: 0,
    });
    shrubSpots.push({ s: p.s, y: p.y, base: 0.54, sx: 0.95, sy: 0.95, sz: 0.68 });
  }

  // 0c. Café tables with chairs & parasols
  for (let i = 0; i < cafeTables.length; i++) {
    const c = cafeTables[i];
    const pCol = PARASOL_COLORS[i % PARASOL_COLORS.length];
    // Table pedestal + parasol pole
    metalBatch.addCurvedPrism({ sMin: c.s - 0.05, sMax: c.s + 0.05, yMin: c.y - 0.05, yMax: c.y + 0.05, base: 0, height: 2.48 });
    // Table top
    furnitureBatch.addCurvedPrism({
      sMin: c.s - 0.42,
      sMax: c.s + 0.42,
      yMin: c.y - 0.42,
      yMax: c.y + 0.42,
      base: 0.74,
      height: 0.06,
      colorRgb: COL_TABLE_WOOD,
    });
    // Two café chairs (north and south of table)
    for (const dy of [-0.62, 0.62]) {
      const cy = c.y + dy;
      metalBatch.addCurvedPrism({ sMin: c.s - 0.18, sMax: c.s + 0.18, yMin: cy - 0.18, yMax: cy + 0.18, base: 0, height: 0.42 });
      furnitureBatch.addCurvedPrism({
        sMin: c.s - 0.22,
        sMax: c.s + 0.22,
        yMin: cy - 0.22,
        yMax: cy + 0.22,
        base: 0.42,
        height: 0.05,
        colorRgb: COL_CHAIR_SEAT,
      });
      const by0 = dy < 0 ? cy - 0.22 : cy + 0.16;
      furnitureBatch.addCurvedPrism({
        sMin: c.s - 0.22,
        sMax: c.s + 0.22,
        yMin: by0,
        yMax: by0 + 0.06,
        base: 0.47,
        height: 0.36,
        colorRgb: COL_CHAIR_SEAT,
      });
    }
    // Parasol canopy (sloped hip)
    const pr = 0.88;
    const eaveH = 2.18;
    const apexH = 2.54;
    const apex = cylPoint(c.s, c.y, apexH);
    const nw = cylPoint(c.s - pr, c.y + pr, eaveH);
    const ne = cylPoint(c.s + pr, c.y + pr, eaveH);
    const se = cylPoint(c.s + pr, c.y - pr, eaveH);
    const sw = cylPoint(c.s - pr, c.y - pr, eaveH);
    furnitureBatch.addQuad(sw, se, apex, apex, null, pCol);
    furnitureBatch.addQuad(se, ne, apex, apex, null, pCol);
    furnitureBatch.addQuad(ne, nw, apex, apex, null, pCol);
    furnitureBatch.addQuad(nw, sw, apex, apex, null, pCol);

    pushCafeTableObstacles(obstacles, c);
  }

  // 0d. Two street kiosks
  for (const k of kiosks) {
    const rotated90 = Math.abs(Math.sin(k.heading)) > 0.7;
    const hw = (rotated90 ? 1.45 : 2.5) * 0.5;
    const hd = (rotated90 ? 2.5 : 1.45) * 0.5;
    // Lower kiosk body
    furnitureBatch.addCurvedPrism({
      sMin: k.s - hw,
      sMax: k.s + hw,
      yMin: k.y - hd,
      yMax: k.y + hd,
      base: 0,
      height: 1.05,
      colorRgb: COL_KIOSK_BODY,
      topColorRgb: COL_KIOSK_COUNTER,
    });
    // Service counter lip
    furnitureBatch.addCurvedPrism({
      sMin: k.s - hw - 0.12,
      sMax: k.s + hw + 0.12,
      yMin: k.y - hd - 0.12,
      yMax: k.y + hd + 0.12,
      base: 1.02,
      height: 0.08,
      colorRgb: COL_KIOSK_COUNTER,
    });
    // Corner metal posts
    for (const sx of [-1, 1]) {
      for (const sy of [-1, 1]) {
        const ps = k.s + sx * (hw - 0.08);
        const py = k.y + sy * (hd - 0.08);
        metalBatch.addCurvedPrism({ sMin: ps - 0.06, sMax: ps + 0.06, yMin: py - 0.06, yMax: py + 0.06, base: 1.05, height: 1.35 });
      }
    }
    // Overhanging kiosk roof
    furnitureBatch.addCurvedPrism({
      sMin: k.s - hw - 0.22,
      sMax: k.s + hw + 0.22,
      yMin: k.y - hd - 0.22,
      yMax: k.y + hd + 0.22,
      base: 2.38,
      height: 0.22,
      colorRgb: COL_KIOSK_ROOF,
    });
    obstacles.push({
      theta: k.s / RADIUS,
      y: k.y,
      width: hw * 2,
      depth: hd * 2,
      height: 2.55,
      base: 0,
    });
  }

  // 0e. Six bike racks (base rail + 4 inverted-U hoops)
  for (const r of bikeRacks) {
    const rotated90 = Math.abs(Math.sin(r.heading)) > 0.7;
    const hw = (rotated90 ? 0.65 : 1.85) * 0.5;
    const hd = (rotated90 ? 1.85 : 0.65) * 0.5;
    metalBatch.addCurvedPrism({
      sMin: r.s - hw,
      sMax: r.s + hw,
      yMin: r.y - hd,
      yMax: r.y + hd,
      base: 0,
      height: 0.06,
    });
    for (let hIdx = 0; hIdx < 4; hIdx++) {
      const t = -0.7 + (hIdx * 1.4) / 3;
      if (rotated90) {
        const hy = r.y + t;
        metalBatch.addCurvedPrism({ sMin: r.s - 0.26, sMax: r.s - 0.20, yMin: hy - 0.03, yMax: hy + 0.03, base: 0.06, height: 0.70 });
        metalBatch.addCurvedPrism({ sMin: r.s + 0.20, sMax: r.s + 0.26, yMin: hy - 0.03, yMax: hy + 0.03, base: 0.06, height: 0.70 });
        metalBatch.addCurvedPrism({ sMin: r.s - 0.26, sMax: r.s + 0.26, yMin: hy - 0.03, yMax: hy + 0.03, base: 0.72, height: 0.06 });
      } else {
        const hs = r.s + t;
        metalBatch.addCurvedPrism({ sMin: hs - 0.03, sMax: hs + 0.03, yMin: r.y - 0.26, yMax: r.y - 0.20, base: 0.06, height: 0.70 });
        metalBatch.addCurvedPrism({ sMin: hs - 0.03, sMax: hs + 0.03, yMin: r.y + 0.20, yMax: r.y + 0.26, base: 0.06, height: 0.70 });
        metalBatch.addCurvedPrism({ sMin: hs - 0.03, sMax: hs + 0.03, yMin: r.y - 0.26, yMax: r.y + 0.26, base: 0.72, height: 0.06 });
      }
    }
    obstacles.push({
      theta: r.s / RADIUS,
      y: r.y,
      width: hw * 2,
      depth: hd * 2,
      height: 0.78,
      base: 0,
    });
  }

  // 1. Instanced Street Trees & Median/Planter Shrubs (trunks solid, canopies/shrubs walk-through)
  if (trees.length > 0 || shrubSpots.length > 0) {
    const trunkGeo = new THREE.CylinderGeometry(0.16, 0.22, 1, 7).rotateX(Math.PI / 2);
    const canopyGeo = new THREE.IcosahedronGeometry(0.5, 1);

    const trunkMesh = trees.length > 0 ? new THREE.InstancedMesh(trunkGeo, mats.treeTrunk, trees.length) : null;
    if (trunkMesh) trunkMesh.name = "midtown_tree_trunks";
    const canopyMesh = new THREE.InstancedMesh(canopyGeo, mats.treeCanopy, trees.length * 2 + shrubSpots.length);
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

    const shrubBaseIdx = trees.length * 2;
    for (let i = 0; i < shrubSpots.length; i++) {
      const sh = shrubSpots[i];
      setPropMatrix(m, sh.s, sh.y, sh.base, 0, 0, 0, sh.sz * 0.35, sh.sx, sh.sy, sh.sz);
      canopyMesh.setMatrixAt(shrubBaseIdx + i, m);
      canopyMesh.setColorAt(shrubBaseIdx + i, canopyColors[(i + 2) % canopyColors.length]);
    }

    if (trunkMesh) {
      trunkMesh.instanceMatrix.needsUpdate = true;
      trunkMesh.computeBoundingBox();
      trunkMesh.computeBoundingSphere();
      noShadowGroup.add(trunkMesh);
    }
    canopyMesh.instanceMatrix.needsUpdate = true;
    if (canopyMesh.instanceColor) canopyMesh.instanceColor.needsUpdate = true;
    canopyMesh.computeBoundingBox();
    canopyMesh.computeBoundingSphere();
    noShadowGroup.add(canopyMesh);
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
    residential: createFaceBatch({ withColor: true, withUv: true }),
    office: createFaceBatch({ withColor: true, withUv: true }),
    workshop: createFaceBatch({ withColor: true, withUv: true }),
    library: createFaceBatch({ withColor: true, withUv: true }),
    shopGlazing: createFaceBatch({ withColor: false, withUv: true }),
  });

  const sideBatches = {
    west: makeSide(),
    east: makeSide(),
    foundryAccent: createFaceBatch({ withColor: false, withUv: true }),
    awnings: createFaceBatch({ withColor: true, withUv: true }),
  };

  const furnitureBatch = createFaceBatch({ withColor: true, withUv: false });
  const metalBatch = createFaceBatch({ withColor: false, withUv: false });

  buildPavingAndCrossings(layout, groundBatches);
  buildBuildingsAndFoundryLandmark(layout, sideBatches, obstacles);
  buildInstancedProps(noShadowGroup, layout, mats, groundBatches, furnitureBatch, metalBatch, obstacles);

  const addIfNonEmpty = (targetGroup, mesh, castShadow) => {
    if (!mesh) return;
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    targetGroup.add(mesh);
  };

  // Ground, markings, awnings & street furniture (non-casting)
  addIfNonEmpty(noShadowGroup, groundBatches.roads.toMesh(mats.roadAsphalt, "midtown_roads"), false);
  addIfNonEmpty(noShadowGroup, groundBatches.sidewalks.toMesh(mats.sidewalkStone, "midtown_sidewalks"), false);
  addIfNonEmpty(noShadowGroup, groundBatches.kerbs.toMesh(mats.kerbStone, "midtown_kerbs"), false);
  addIfNonEmpty(noShadowGroup, groundBatches.markings.toMesh(mats.crossingPaint, "midtown_markings"), false);
  addIfNonEmpty(noShadowGroup, sideBatches.foundryAccent.toMesh(mats.foundryAccent, "midtown_foundry_accent"), false);
  addIfNonEmpty(noShadowGroup, sideBatches.awnings.toMesh(mats.awningFabric, "midtown_awnings"), false);
  addIfNonEmpty(noShadowGroup, furnitureBatch.toMesh(mats.streetFurniture, "midtown_street_furniture"), false);
  addIfNonEmpty(noShadowGroup, metalBatch.toMesh(mats.streetMetal, "midtown_street_metal"), false);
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
