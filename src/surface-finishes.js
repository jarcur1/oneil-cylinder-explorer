import * as THREE from "three";
import { RADIUS } from "./habitat.js";

function configureTexture(canvas) {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

function makeCanvas(size = 256) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  return [canvas, canvas.getContext("2d")];
}

// Local deterministic LCG so surface synthesis never touches the simulation RNG.
function makeRng(seed) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

// Repeat strokes that cross tile edges so textures wrap without seams.
function drawWrapped(size, x, y, w, h, draw) {
  for (let px = x - Math.floor((x + w) / size) * size; px < size; px += size) {
    for (let py = y - Math.floor((y + h) / size) * size; py < size; py += size) {
      draw(px, py);
    }
  }
}

// Exact limestone coursing preserved from meridian-finishes.js.
function limestone() {
  const tile = document.createElement("canvas");
  tile.width = tile.height = 512;
  const ctx = tile.getContext("2d");
  ctx.fillStyle = "#887e72";
  ctx.fillRect(0, 0, 512, 512);
  for (let row = 0; row < 8; row++) {
    for (let col = -1; col < 4; col++) {
      const x = col * 128 + (row % 2) * 64;
      const y = row * 64;
      const tint = 230 + (row * 17 + (col + 4) % 4 * 11) % 24;
      ctx.fillStyle = `rgb(${tint},${tint - 3},${tint - 8})`;
      ctx.fillRect(x + 1, y + 1, 126, 62);
      ctx.fillStyle = "#fffdf4";
      ctx.fillRect(x + 1, y + 1, 126, 1);
      ctx.fillStyle = "#c4bba9";
      ctx.fillRect(x + 1, y + 62, 126, 1);
    }
  }
  // Deterministic pores; do not consume the simulation's RNG.
  let seed = 338;
  ctx.fillStyle = "rgba(99,77,55,.24)";
  for (let i = 0; i < 9500; i++) {
    seed = Math.imul(1664525, seed) + 1013904223 | 0;
    ctx.fillRect(seed >>> 23, (seed >>> 9) & 511, 1 + (i % 3), 1);
  }
  return configureTexture(tile);
}

// Bright-neutral textures preserve caller colors and terrain vertexColors when multiplied.
function asphalt() {
  const size = 256;
  const [tile, ctx] = makeCanvas(size);
  const rand = makeRng(411);
  ctx.fillStyle = "#d8d8d4";
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 70; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const w = 18 + rand() * 38;
    const h = 14 + rand() * 34;
    ctx.fillStyle = i % 2 ? "rgba(255,255,252,0.12)" : "rgba(70,74,78,0.10)";
    drawWrapped(size, x, y, w, h, (px, py) => ctx.fillRect(px, py, w, h));
  }

  for (let i = 0; i < 1600; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const w = 1 + (i % 3 === 0 ? 1 : 0);
    const h = 1 + (i % 5 === 0 ? 1 : 0);
    ctx.fillStyle =
      i % 3 === 0
        ? "rgba(255,255,250,0.42)"
        : i % 2 === 0
          ? "rgba(42,44,48,0.32)"
          : "rgba(92,94,96,0.22)";
    ctx.fillRect(x, y, w, h);
  }

  ctx.strokeStyle = "rgba(48,50,54,0.2)";
  ctx.lineWidth = 1;
  for (let c = 0; c < 4; c++) {
    const startX = rand() * size;
    const startY = rand() * size;
    const points = [[0, 0]];
    let dx = 0;
    let dy = 0;
    let minX = 0;
    let maxX = 0;
    let minY = 0;
    let maxY = 0;
    for (let s = 0; s < 5; s++) {
      dx += (rand() - 0.5) * 24;
      dy += 6 + rand() * 14;
      points.push([dx, dy]);
      minX = Math.min(minX, dx);
      maxX = Math.max(maxX, dx);
      minY = Math.min(minY, dy);
      maxY = Math.max(maxY, dy);
    }
    drawWrapped(
      size,
      startX + minX,
      startY + minY,
      maxX - minX + 1,
      maxY - minY + 1,
      (px, py) => {
        const ox = px - minX;
        const oy = py - minY;
        ctx.beginPath();
        ctx.moveTo(ox, oy);
        for (let s = 1; s < points.length; s++) {
          ctx.lineTo(ox + points[s][0], oy + points[s][1]);
        }
        ctx.stroke();
      },
    );
  }
  return configureTexture(tile);
}

function plaster() {
  const size = 256;
  const [tile, ctx] = makeCanvas(size);
  const rand = makeRng(521);
  ctx.fillStyle = "#f2eee6";
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 90; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 14 + rand() * 34;
    const ry = 8 + rand() * 18;
    ctx.fillStyle = i % 2 ? "rgba(255,253,248,0.28)" : "rgba(196,184,166,0.16)";
    drawWrapped(size, x - rx, y - ry, rx * 2, ry * 2, (px, py) => {
      ctx.beginPath();
      ctx.ellipse(px + rx, py + ry, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // Subtle horizontal float/screed lift lines.
  ctx.fillStyle = "rgba(164,152,134,0.12)";
  for (let i = 0; i < 24; i++) {
    const y = Math.floor(rand() * size);
    const w = 40 + rand() * 110;
    const x = rand() * size;
    drawWrapped(size, x, y, w, 1, (px, py) => ctx.fillRect(px, py, w, 1));
  }

  ctx.fillStyle = "rgba(110,98,82,0.15)";
  for (let i = 0; i < 650; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    ctx.fillRect(x, y, 1, 1);
  }
  return configureTexture(tile);
}

function timber() {
  const size = 256;
  const [tile, ctx] = makeCanvas(size);
  const rand = makeRng(631);
  const planks = 8;
  const ph = size / planks;

  ctx.fillStyle = "#8a7862";
  ctx.fillRect(0, 0, size, size);

  for (let row = 0; row < planks; row++) {
    const y = row * ph;
    const lum = 224 + Math.floor(rand() * 24);
    ctx.fillStyle = `rgb(${lum},${lum - 7},${lum - 18})`;
    ctx.fillRect(0, y + 1, size, ph - 2);

    // Light upper chamfer and subtle lower shadow inside each plank.
    ctx.fillStyle = "rgba(255,250,240,0.45)";
    ctx.fillRect(0, y + 1, size, 1);
    ctx.fillStyle = "rgba(92,74,52,0.28)";
    ctx.fillRect(0, y + ph - 2, size, 1);

    // Fine longitudinal grain streaks.
    for (let g = 0; g < 10; g++) {
      const gy = y + 3 + rand() * (ph - 6);
      const gw = 56 + rand() * 160;
      const gx = rand() * size;
      ctx.fillStyle = g % 2 ? "rgba(128,104,76,0.16)" : "rgba(255,248,232,0.16)";
      drawWrapped(size, gx, gy, gw, 1, (px, py) => ctx.fillRect(px, py, gw, 1));
    }

    // Staggered butt joint with subtle fastener marks.
    const joint = ((row * 97 + 44) % size);
    ctx.fillStyle = "rgba(86,68,48,0.65)";
    ctx.fillRect(joint, y + 1, 2, ph - 2);
    ctx.fillStyle = "rgba(92,76,58,0.42)";
    for (const dx of [-5, 6]) {
      const fx = (joint + dx + size) % size;
      ctx.fillRect(fx, y + 6, 2, 2);
      ctx.fillRect(fx, y + ph - 8, 2, 2);
    }
  }
  return configureTexture(tile);
}

function metal() {
  const size = 256;
  const [tile, ctx] = makeCanvas(size);
  const rand = makeRng(743);
  ctx.fillStyle = "#e2e6ea";
  ctx.fillRect(0, 0, size, size);

  const cols = 2;
  const rows = 2;
  const pw = size / cols;
  const ph = size / rows;

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * pw;
      const y = r * ph;
      const lum = 224 + ((r * 3 + c * 5) % 4) * 5;
      ctx.fillStyle = `rgb(${lum},${lum + 2},${lum + 5})`;
      ctx.fillRect(x + 1, y + 1, pw - 2, ph - 2);

      // Subtle bevel highlights and seams.
      ctx.fillStyle = "rgba(255,255,255,0.55)";
      ctx.fillRect(x + 1, y + 1, pw - 2, 1);
      ctx.fillRect(x + 1, y + 1, 1, ph - 2);
      ctx.fillStyle = "rgba(84,92,102,0.48)";
      ctx.fillRect(x, y + ph - 1, pw, 1);
      ctx.fillRect(x + pw - 1, y, 1, ph);

      // Corner fasteners.
      ctx.fillStyle = "rgba(104,112,122,0.42)";
      for (const fx of [x + 6, x + pw - 8]) {
        for (const fy of [y + 6, y + ph - 8]) {
          ctx.fillRect(fx, fy, 2, 2);
        }
      }
    }
  }

  // Linear brushed streaks across the panels.
  for (let i = 0; i < 360; i++) {
    const x = rand() * size;
    const y = Math.floor(rand() * size);
    const w = 24 + rand() * 84;
    ctx.fillStyle = i % 2 ? "rgba(255,255,255,0.16)" : "rgba(110,120,132,0.10)";
    drawWrapped(size, x, y, w, 1, (px, py) => ctx.fillRect(px, py, w, 1));
  }
  return configureTexture(tile);
}

function glazing() {
  const size = 256;
  const [tile, ctx] = makeCanvas(size);
  const cols = 2;
  const rows = 2;
  const pw = size / cols;
  const ph = size / rows;

  // Outer mullion frame.
  ctx.fillStyle = "#6c767d";
  ctx.fillRect(0, 0, size, size);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * pw + 4;
      const y = r * ph + 4;
      const w = pw - 8;
      const h = ph - 8;

      const grad = ctx.createLinearGradient(x, y, x + w, y + h);
      grad.addColorStop(0, "#eff6f9");
      grad.addColorStop(0.42, "#d8e6ec");
      grad.addColorStop(0.55, "#eaf3f7");
      grad.addColorStop(1, "#c4d7e0");
      ctx.fillStyle = grad;
      ctx.fillRect(x, y, w, h);

      // Soft angled sky sheen band.
      ctx.fillStyle = "rgba(255,255,255,0.3)";
      ctx.beginPath();
      ctx.moveTo(x + w * 0.14, y);
      ctx.lineTo(x + w * 0.42, y);
      ctx.lineTo(x + w * 0.12, y + h);
      ctx.lineTo(x, y + h);
      ctx.closePath();
      ctx.fill();

      // Inner gasket highlight.
      ctx.strokeStyle = "rgba(255,255,255,0.45)";
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
    }
  }

  // Crisp top mullion highlight.
  ctx.fillStyle = "rgba(218,226,232,0.45)";
  ctx.fillRect(0, 0, size, 1);
  ctx.fillRect(0, ph, size, 1);
  return configureTexture(tile);
}

function soil() {
  const size = 256;
  const [tile, ctx] = makeCanvas(size);
  const rand = makeRng(853);
  ctx.fillStyle = "#dfd6c7";
  ctx.fillRect(0, 0, size, size);

  // Shallow tilled furrows.
  for (let i = 0; i < 8; i++) {
    const x = i * (size / 8);
    ctx.fillStyle = i % 2 ? "rgba(255,248,236,0.18)" : "rgba(116,96,72,0.14)";
    ctx.fillRect(x, 0, size / 8, size);
  }

  for (let i = 0; i < 110; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 5 + rand() * 14;
    const ry = 4 + rand() * 12;
    ctx.fillStyle = i % 2 ? "rgba(118,96,70,0.16)" : "rgba(252,244,230,0.22)";
    drawWrapped(size, x - rx, y - ry, rx * 2, ry * 2, (px, py) => {
      ctx.beginPath();
      ctx.ellipse(px + rx, py + ry, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  for (let i = 0; i < 950; i++) {
    const x = Math.floor(rand() * size);
    const y = Math.floor(rand() * size);
    const w = 1 + (i % 3 === 0 ? 1 : 0);
    const h = 1 + (i % 4 === 0 ? 1 : 0);
    ctx.fillStyle =
      i % 5 === 0
        ? "rgba(255,248,236,0.36)"
        : "rgba(92,74,52,0.28)";
    ctx.fillRect(x, y, w, h);
  }
  return configureTexture(tile);
}

// High-value neutral foliage grain so vertex-colored terrain keeps all biome hues intact.
function planted() {
  const size = 256;
  const [tile, ctx] = makeCanvas(size);
  const rand = makeRng(967);
  ctx.fillStyle = "#eceee8";
  ctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 130; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rx = 10 + rand() * 24;
    const ry = 8 + rand() * 20;
    ctx.fillStyle = i % 2 ? "rgba(255,255,248,0.24)" : "rgba(176,184,166,0.20)";
    drawWrapped(size, x - rx, y - ry, rx * 2, ry * 2, (px, py) => {
      ctx.beginPath();
      ctx.ellipse(px + rx, py + ry, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  ctx.lineWidth = 1;
  for (let i = 0; i < 1200; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const dx = (rand() - 0.5) * 4;
    const dy = (rand() - 0.5) * 5;
    ctx.strokeStyle =
      i % 3 === 0
        ? "rgba(255,255,246,0.28)"
        : i % 2 === 0
          ? "rgba(122,134,108,0.22)"
          : "rgba(154,166,138,0.18)";
    drawWrapped(
      size,
      Math.min(x, x + dx),
      Math.min(y, y + dy),
      Math.abs(dx) + 1,
      Math.abs(dy) + 1,
      (px, py) => {
        ctx.beginPath();
        ctx.moveTo(px + (dx < 0 ? -dx : 0), py + (dy < 0 ? -dy : 0));
        ctx.lineTo(px + (dx > 0 ? dx : 0), py + (dy > 0 ? dy : 0));
        ctx.stroke();
      },
    );
  }
  return configureTexture(tile);
}

const FINISHES = Object.freeze({
  stone: {
    repeat: 4,
    build: limestone,
    material: { color: 0xffffff, roughness: 0.9, metalness: 0.02 },
  },
  asphalt: {
    repeat: 4,
    build: asphalt,
    material: { color: 0x454d52, roughness: 0.92, metalness: 0.04 },
  },
  plaster: {
    repeat: 4,
    build: plaster,
    material: { color: 0xf1eadb, roughness: 0.88, metalness: 0.02 },
  },
  timber: {
    repeat: 2,
    build: timber,
    material: { color: 0x9b734e, roughness: 0.78, metalness: 0.03 },
  },
  metal: {
    repeat: 2,
    build: metal,
    material: { color: 0x9aa4ad, roughness: 0.36, metalness: 0.78 },
  },
  glazing: {
    repeat: 3,
    build: glazing,
    material: {
      color: 0x8fb0be,
      roughness: 0.14,
      metalness: 0.25,
      transparent: true,
      opacity: 0.72,
    },
  },
  soil: {
    repeat: 3,
    build: soil,
    material: { color: 0x6b5038, roughness: 0.96, metalness: 0.01 },
  },
  planted: {
    repeat: 6,
    build: planted,
    material: { color: 0x5f8545, roughness: 0.92, metalness: 0.01 },
  },
});

const textureCache = new Map();

function getSpec(kind) {
  if (!Object.hasOwn(FINISHES, kind)) {
    throw new Error(`Unknown surface finish "${kind}"`);
  }
  return FINISHES[kind];
}

function getTexture(kind) {
  let map = textureCache.get(kind);
  if (!map) {
    const spec = getSpec(kind);
    map = spec.build();
    map.repeat.setScalar(1 / spec.repeat);
    textureCache.set(kind, map);
  }
  return map;
}

// Only for untransformed hull patches. Preserve authored facade and sign UVs.
export function finishSurface(group, materials, kind) {
  const map = getTexture(kind);
  for (const mat of materials) mat.map = map;
  for (const mesh of group.children) {
    if (!materials.includes(mesh.material)) continue;
    const pos = mesh.geometry.attributes.position;
    const uv = mesh.geometry.attributes.uv ?? new THREE.BufferAttribute(new Float32Array(2 * pos.count), 2);
    const origin = Math.atan2(pos.getX(0), -pos.getZ(0));
    for (let i = 0; i < pos.count; i++) {
      const angle = Math.atan2(pos.getX(i), -pos.getZ(i));
      const turns = Math.round((origin - angle) / (2 * Math.PI));
      uv.setXY(i, RADIUS * (angle + turns * 2 * Math.PI), pos.getY(i));
    }
    mesh.geometry.setAttribute("uv", uv);
  }
}

// For geometry with metre UVs, not normalized [0,1] UVs. Bake dimensions
// into box vertices before projection; instance scaling also scales the finish.
export function finishBox(width, height, depth, kind, overrides) {
  const geometry = new THREE.BoxGeometry(width, height, depth);
  const uv = geometry.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    // Three's box faces are ordered ±X, ±Y, ±Z.
    uv.setXY(i, uv.getX(i) * (i < 8 ? depth : width),
      uv.getY(i) * (i >= 8 && i < 16 ? depth : height));
  }
  return new THREE.Mesh(geometry, createFinish(kind, overrides));
}

export function createFinish(kind, overrides = {}) {
  const spec = getSpec(kind);
  const map = overrides.map ?? getTexture(kind);
  return new THREE.MeshStandardMaterial({
    ...spec.material,
    map,
    ...overrides,
  });
}
