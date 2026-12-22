import * as THREE from "three";
import { RADIUS } from "./habitat.js";
import { setSurfaceMatrix } from "./surface.js";
import { finishSurface } from "./surface-finishes.js";

// Use one coursing grid across independent curved patches, including the tram ribbon.
export function pave(group, materials) {
  finishSurface(group, materials, "stone");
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
