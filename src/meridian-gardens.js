import * as THREE from "three";
import { RADIUS } from "./habitat.js";
import { setSurfaceMatrix } from "./surface.js";
import { relief } from "./meridian-finishes.js";

// Broad shade trees, upright silver birches and flowering orchard trees.
// Dimensions are local metres, with the lowest fork above pedestrian heads.
const species = [
  { spread: 1.55, rise: 1.25, bark: 0x614432, leaves: [0x215c49, 0x38805a, 0x76a950] },
  { spread: 0.92, rise: 2.12, bark: 0xc5b89b, leaves: [0x477445, 0x85a84a, 0xbbc968] },
  { spread: 1.32, rise: 1.05, bark: 0x664137, leaves: [0x335f46, 0x76934d, 0xe69782] },
];

function fronds(performanceMode) {
  const vertices = [];
  for (let i = 0; i < (performanceMode ? 3 : 8); i++) {
    const a = i * 2.4;
    const x = Math.cos(a), y = Math.sin(a);
    const reach = 0.28 + (i % 3) * 0.12;
    const z = 1.2 - reach;
    const left = [x * 0.18 - y * 0.09, y * 0.18 + x * 0.09, z * 0.67];
    const right = [x * 0.18 + y * 0.09, y * 0.18 - x * 0.09, z * 0.67];
    if (performanceMode) vertices.push(0, 0, 0, ...right, x * reach, y * reach, z);
    else vertices.push(0, 0, 0, ...right, ...left, ...left, ...right, x * reach, y * reach, z);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  return geo;
}

// The static branch and crown mass casts cached shadows. Only the outer
// leaf tips move, in local space, with no per-frame instance buffer uploads.
function windMaterial(time, side) {
  const material = new THREE.MeshStandardMaterial({ roughness: 0.91, side });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.gardenTime = time;
    shader.vertexShader = "uniform float gardenTime;\n" + shader.vertexShader.replace(
      "#include <begin_vertex>", `#include <begin_vertex>
      float phase = dot(instanceMatrix[3].xy, vec2(0.63, 0.37));
      transformed.y += 0.035 * max(position.z, 0.0) * sin(phase + gardenTime * 1.7);`,
    );
  };
  return material;
}

export function addMeridianGardens(parent, trees, balconies, planterMaterial, performanceMode = false) {
  const time = { value: 0 };
  const turn = new THREE.Matrix4();
  const wood = [], crowns = [], grasses = [], flowers = [], boxes = [];
  const frame = new THREE.Matrix4();
  const local = new THREE.Matrix4();
  const size = new THREE.Vector3();
  // A local sequence keeps planting independent of world and crowd RNGs.
  let seed = 29;
  function random() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  function plant(batch, color, x, y, z, w, d, h, angle = 0, tilt = 0) {
    local.makeRotationZ(angle);
    if (tilt) local.multiply(turn.makeRotationY(tilt));
    local.scale(size.set(w, d, h)).setPosition(x, y, z);
    batch.push({ matrix: new THREE.Matrix4().multiplyMatrices(frame, local), color });
  }
  function bed(x, y, z, width, bloom) {
    const height = width * (0.48 + 0.32 * random());
    plant(grasses, random() < 0.5 ? 0x588540 : 0x90ae52, x, y, z, width, width, height, random() * 6);
    if (bloom) {
      const stem = height * 0.78;
      plant(wood, 0x53743a, x, y, z + stem / 2, 0.026, 0.026, stem);
      plant(flowers, bloom, x, y, z + stem, 0.17, 0.16, 0.14);
    }
  }

  trees.forEach(({ s, y }, i) => {
    setSurfaceMatrix(frame, s / RADIUS, y, -0.5, 1, 1, 1);
    const { spread, rise, bark, leaves } = species[i % species.length];
    const top = 3.15 + random() * 0.45;
    plant(wood, bark, 0, 0, (top + 0.5) / 2, 0.36, 0.36, top - 0.5);
    const start = random() * 6;
    for (let j = 0; j < 6; j++) {
      const a = start + j * 2.4;
      const r = spread * (0.64 + random() * 0.34);
      const x = Math.cos(a) * r, dy = Math.sin(a) * r;
      const fork = 2.35 + j * 0.13;
      const dz = rise * (0.85 + random() * 0.35);
      plant(wood, bark, x / 2, dy / 2, fork + dz / 2, 0.15, 0.15, Math.hypot(r, dz), a, Math.atan2(r, dz));
      plant(crowns, leaves[j % 2], x, dy, fork + dz, spread * 1.35, spread, rise, a);
      plant(crowns, leaves[1 + j % 2], x * 1.14, dy * 1.14, fork + dz + rise * 0.34,
        spread * 0.98, spread * 0.83, rise * 0.84, a + 0.7);
    }
    plant(crowns, leaves[1], 0, 0, top + rise * 0.64, spread * 1.8, spread * 1.8, rise * 1.74, start);
    plant(crowns, leaves[2], 0.18, -0.15, top + rise * 1.19, spread * 1.25, spread * 1.2, rise, start);
    for (let k = 0; k < 8; k++) bed(0.56 * Math.cos(k * Math.PI / 4), 0.56 * Math.sin(k * Math.PI / 4), 0.55, 0.56, k % 2 ? 0xffc65a : 0);
  });

  // Loose borders alongside, not across, the tram link, market and promenade.
  for (const [s, y0, y1] of [[10, -104, -85], [-10, -104, -85], [17.8, -90, -54],
    [9.5, -76, -54], [-10, -54, -25], [10, -40, -23], [18, -40, -24]]) {
    for (let y = y0; y < y1; y += 0.58) {
      const x = s + 0.37 * Math.sin(y * 0.58) + random() * 0.38 - 0.19;
      setSurfaceMatrix(frame, x / RADIUS, y, -0.47, 1, 1, 1);
      bed(0, 0, 0, 0.9 + random() * 0.34, Math.sin(y * 1.4) > 0 ? 0xffb43a : 0xf4e8bd);
      plant(crowns, 0x396c45, -0.2, 0, 0.18, 1.1, 1.15, 0.59, y);
    }
  }

  // Use the actual slab dimensions so the boxes follow each setback.
  for (const [s, y, , length, , base] of balconies) {
    boxes.push([s - 0.2, y, 0.36, length * 0.76, 0.32, base + 0.16]);
    setSurfaceMatrix(frame, (s - 0.2) / RADIUS, y, base - 0.02, 1, 1, 1);
    for (let j = -2; j <= 2; j++) {
      const dy = j * length * 0.15;
      plant(crowns, j % 2 ? 0x457c44 : 0x8eae55, 0, dy, 0.23, 0.86, length * 0.24, 0.68 + random() * 0.5, 0);
      if (j % 2) plant(crowns, 0x5e963b, -0.33, dy, -0.14, 0.48, 0.57, 1.21);
    }
  }
  relief(parent, planterMaterial, boxes);
  function batch(name, geometry, material, items) {
    const mesh = new THREE.InstancedMesh(geometry, material, items.length);
    mesh.name = name;
    const tint = new THREE.Color();
    items.forEach(({ matrix, color }, i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, tint.setHex(color));
    });
    parent.add(mesh);
  }
  const matte = new THREE.MeshStandardMaterial({ roughness: 0.93 });
  batch("meridian_branches", new THREE.CylinderGeometry(0.25, 0.5, 1, performanceMode ? 3 : 6, 1, true).rotateX(Math.PI / 2), matte, wood);
  // The tetrahedron's vertices lie on cube diagonals. Match the original
  // crown's axial span rather than its circumradius to keep branches covered.
  batch("meridian_crowns", performanceMode
    ? new THREE.TetrahedronGeometry(0.74)
    : new THREE.IcosahedronGeometry(0.5), windMaterial(time, THREE.FrontSide), crowns);
  batch("meridian_understory", fronds(performanceMode), windMaterial(time, THREE.DoubleSide), grasses);
  batch("meridian_blossoms", performanceMode
    ? new THREE.TetrahedronGeometry(0.5)
    : new THREE.OctahedronGeometry(0.5), matte, flowers);
  return (dt) => { time.value += dt; };
}
