import * as THREE from "three";
import { RADIUS } from "./habitat.js";
import { setSurfaceMatrix } from "./surface.js";

// Use one coursing grid across independent curved patches, including the tram ribbon.
let stone;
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
  const map = new THREE.CanvasTexture(tile);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  return map;
}

export function pave(group, materials) {
  stone ??= limestone();
  for (const mat of materials) mat.map = stone;
  for (const mesh of group.children) {
    if (!materials.includes(mesh.material)) continue;
    const pos = mesh.geometry.attributes.position;
    const uv = new THREE.BufferAttribute(new Float32Array(2 * pos.count), 2);
    for (let i = 0; i < pos.count; i++) {
      const s = RADIUS * Math.atan2(pos.getX(i), -pos.getZ(i));
      uv.setXY(i, s / 4, pos.getY(i) / 4);
    }
    mesh.geometry.setAttribute("uv", uv);
  }
}

// Decorative relief only. Batch by finish, bending long runs to the hull and
// compensating for reduced circumference at the upper floors.
const unit = new THREE.BoxGeometry();
export function relief(parent, material, parts) {
  const count = parts.reduce((n, part) => n + Math.ceil(part[2] / 3), 0);
  const mesh = new THREE.InstancedMesh(unit, material, count);
  const matrix = new THREE.Matrix4();
  let index = 0;
  for (const [s, y, width, depth, height, base] of parts) {
    const steps = Math.ceil(width / 3);
    const span = width / steps;
    const scale = 1 - (base + height / 2) / RADIUS;
    for (let i = 0; i < steps; i++) {
      const angle = (s - width / 2 + (i + 0.5) * span) / RADIUS;
      mesh.setMatrixAt(index++, setSurfaceMatrix(matrix, angle, y, base, span * scale, depth, height));
    }
  }
  parent.add(mesh);
}
