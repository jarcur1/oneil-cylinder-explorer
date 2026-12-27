import * as THREE from "three";
import { LENGTH, RADIUS } from "./habitat.js";
import { ENDCAP_HUBS } from "./sunline-layout.js";
import { buildPort } from "./endcap-port.js";
import { buildObservatory } from "./endcap-observatory.js";

// End elevation coordinates: XY on the pressure wall, +Z into the habitat.
// Batch by lighting, not by finish. Independent bounds cull the opposite cap.
function construction(group, simple) {
  const solid = [], lights = [], signs = [];
  const color = new THREE.Color();
  const segments = simple ? 16 : 32;
  const unitBox = new THREE.BoxGeometry();
  const drumShape = new THREE.CylinderGeometry(1, 1, 1, segments).rotateX(Math.PI / 2);
  const metal = new THREE.MeshLambertMaterial({ emissive: 0x080e14 });
  const lamp = new THREE.MeshBasicMaterial({ toneMapped: false });
  lamp.userData.nightGlow = { baseColor: 0xd6dce0, nightColor: 0xffffff };
  const circles = [[], []];
  const cylinders = [[], []];

  function box(x, y, z, w, h, d, hex, rotation = 0, lit = false) {
    (lit ? lights : solid).push([x, y, z, w, h, d, hex, rotation]);
  }
  function drum(x, y, z, radius, depth, hex, lit = false) {
    cylinders[+lit].push([x, y, z, radius, radius, depth, hex, 0]);
  }
  function ring(x, y, z, inner, outer, hex, lit = false) {
    circles[+lit].push([x, y, z, inner, outer, hex]);
  }
  function label(x, y, z, w, h, text, hex, angle = 0) {
    signs.push({ x, y, z, w, h, text, hex, angle });
  }
  function instances(parts, geometry, material) {
    if (!parts.length) return;
    const mesh = new THREE.InstancedMesh(geometry, material, parts.length);
    const matrix = new THREE.Matrix4();
    const scale = new THREE.Vector3();
    parts.forEach(([x, y, z, w, h, d, hex, rotation], i) => {
      matrix.makeRotationZ(rotation).scale(scale.set(w, h, d)).setPosition(x, y, z);
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color.setHex(hex));
    });
    group.add(mesh);
  }
  function bands(parts, lit) {
    if (!parts.length) return;
    const points = [], colors = [], indices = [];
    for (const [x, y, z, inner, outer, hex] of parts) {
      const steps = outer > 300 ? 192 : outer > 40 ? 64 : segments;
      color.setHex(hex);
      const base = points.length / 3;
      for (let i = 0; i < steps; i++) {
        const angle = i * 2 * Math.PI / steps;
        const c = Math.cos(angle), s = Math.sin(angle);
        points.push(x + inner*c, y + inner*s, z, x + outer*c, y + outer*s, z);
        colors.push(color.r, color.g, color.b, color.r, color.g, color.b);
        const a = base + 2*i, b = base + 2*((i + 1) % steps);
        indices.push(a, a + 1, b, b, a + 1, b + 1);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(points, 3));
    geometry.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    const material = (lit ? lamp : metal).clone();
    material.vertexColors = true;
    if (!lit) geometry.computeVertexNormals();
    group.add(new THREE.Mesh(geometry, material));
  }
  function finish() {
    instances(solid, unitBox, metal);
    instances(lights, unitBox, lamp);
    instances(cylinders[0], drumShape, metal);
    instances(cylinders[1], drumShape, lamp);
    bands(circles[0], false);
    bands(circles[1], true);
    group.add(signAtlas(signs));
  }
  return { simple, box, drum, ring, label, finish };
}

function signAtlas(signs) {
  const tile = 512, row = 96;
  const canvas = document.createElement("canvas");
  canvas.width = tile;
  canvas.height = row * signs.length;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#0b1721";
  ctx.fillRect(0, 0, tile, canvas.height);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 66px system-ui";
  const positions = [], uvs = [], indices = [];
  signs.forEach(({ x, y, z, w, h, text, hex, angle }, i) => {
    ctx.fillStyle = `#${hex.toString(16).padStart(6, "0")}`;
    ctx.fillText(text, tile/2, row*(i + 0.48), tile - 24);
    const c = Math.cos(angle), s = Math.sin(angle);
    for (const [u, v] of [[0,0], [1,0], [1,1], [0,1]]) {
      const dx = (u - 0.5)*w, dy = (v - 0.5)*h;
      positions.push(x + c*dx - s*dy, y + s*dx + c*dy, z);
      uvs.push(u, 1 - (i + 0.96 - 0.92*v) / signs.length);
    }
    const a = i*4;
    indices.push(a, a+1, a+2, a, a+2, a+3);
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  return new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ map, toneMapped: false }));
}

function structure({ box, ring, simple }, port) {
  const light = port ? 0xffb347 : 0x80eaff;
  const hull = port ? 0x45515c : 0x49637a;
  const accent = port ? 0xd96927 : 0xbcd7db;
  const dark = 0x162533;
  ring(0, 0, 0, 0, RADIUS + 0.1, port ? 0x354350 : 0x243f5e);
  for (const r of [85, 162, 242, 320, 343]) {
    ring(0, 0, 0.25, r - 5, r + 4, dark);
    ring(0, 0, 0.35, r - 2, r + 2, hull);
  }
  ring(0, 0, 0.6, 345, 358, hull);
  ring(0, 0, 0.8, 342, 343.4, light, true);
  ring(0, 0, 0.9, 352, 353, dark);
  const spokes = port ? 12 : 8;
  for (let i = 0; i < spokes; i++) {
    const angle = (i + 0.5)*2*Math.PI/spokes;
    const radial = (r, z, length, width, depth, color, lit = false) =>
      box(r*Math.cos(angle), r*Math.sin(angle), z, length, width, depth, color, angle, lit);
    radial(188, 1, 290, 12, 1.6, dark);
    radial(188, 1.86, 290, 6.4, 1.4, hull);
    radial(188, 2.62, 285, 1.4, 0.2, accent);
    for (const r of [75, 160, 242, 325]) {
      radial(r, 2, 9, 17, 2, dark);
      radial(r, 3.1, 3, 13, 0.3, light, true);
    }
  }
  for (let i = 0; i < 96; i++) {
    const a = i*Math.PI/48;
    box(348*Math.cos(a), 348*Math.sin(a), 1.4, 6, i%4 ? 1 : 4, 1.4,
      i%4 ? dark : light, a, i%4 === 0);
  }
  // The central bore leaves the sunline terminal exposed. The projecting
  // hub finishes before the occupied maintenance deck begins 19.2 m in.
  ring(0, 0, 7.5, 4, 57, dark);
  ring(0, 0, 12, 4, 45, hull);
  ring(0, 0, 15.5, 4, 26, dark);
  ring(0, 0, 7.7, 51, 54, light, true);
  ring(0, 0, 12.2, 31, 42, accent);
  ring(0, 0, 15.7, 13, 17, light, true);
  for (let i = 0; i < 32; i++) {
    const a = i*Math.PI/16;
    box(37*Math.cos(a), 37*Math.sin(a), 13, 11, 3.3, 2, dark, a);
    if (!simple || !(i%2)) box(37*Math.cos(a), 37*Math.sin(a), 14.2, 7, 1.8, 0.5, light, a, true);
  }
}

function wayfinding({ box, label }, hub) {
  const port = hub.side < 0;
  const stripe = port ? 0xffa436 : 0x75defc;
  const paint = port ? 0xc56128 : 0x397b9f;
  const name = port ? "A  /  PORT" : "B  /  OBSERVATORY";
  const angle = hub.side * hub.rim.theta;
  const lift = (dx, height, z, w, h, depth, color, lit = false) => {
    const x = (RADIUS - height)*Math.sin(angle) + dx*Math.cos(angle);
    const y = -(RADIUS - height)*Math.cos(angle) + dx*Math.sin(angle);
    box(x, y, z, w, h, depth, color, angle, lit);
  };
  // Mount trim within the existing plinth footprint, behind its call sign.
  const front = LENGTH/2 - Math.abs(hub.rim.y) - 2.4 + 0.8;
  // Recessed service gallery behind the lift. Keep the lower wall within
  // three metres of the disc so the full playable rim remains unobstructed.
  for (const side of [-1, 1]) {
    lift(side*11, 6.4, 1.35, 16, 11.6, 2.2, 0x162432);
    lift(side*11, 11.4, 2.6, 16, 0.5, 0.45, paint);
    for (let i = 0; i < 7; i++) {
      const x = side*(5 + i*2);
      lift(x, 9.3, 2.5, 1.65, 1.55, 0.2, i%3 ? stripe : 0x344956, i%3 !== 0);
      lift(x, 4.6, 2.55, 1.86, 6.7, 0.24, i%2 ? 0x495965 : 0x3c4c58);
    }
    lift(side*11, 1.05, 2.8, 15, 0.12, 0.15, stripe, true);
    label(side*11*Math.cos(angle) + (RADIUS - 5)*Math.sin(angle),
      side*11*Math.sin(angle) - (RADIUS - 5)*Math.cos(angle), 2.8, 12, 2.4, name, stripe, angle);
  }
  for (const side of [-1, 1]) {
    lift(side*0.71, 2, front, 0.14, 3.9, 0.06, paint);
    lift(side*0.58, 1.03, front, 0.07, 1.5, 0.07, stripe, true);
    lift(side*0.58, 3.21, front, 0.07, 1.05, 0.07, stripe, true);
    lift(side*0.52, 168, front - 0.07, 0.14, 328, 0.12, paint);
  }
  for (let h = 5; h < 338; h += 12) lift(0, h, front, 1.5, 0.42, 0.15, stripe, true);
  lift(0, 3.86, front, 1.55, 0.15, 0.1, stripe, true);
  lift(0, 0.35, front, 1.22, 0.46, 0.05, paint);
  label((RADIUS - 3.19)*Math.sin(angle), -(RADIUS - 3.19)*Math.cos(angle),
    front + 0.05, 1.06, 0.52, port ? "A  01" : "B  02", stripe, angle);
  // Track-facing side of the sealed gate, opposite the hub boarding prompt.
  const gate = LENGTH/2 - Math.abs(hub.gateY) + 0.4;
  box(0, 8, gate, 4.6, 3.65, 0.09, 0x142534);
  box(0, 8, gate + 0.06, 4.2, 3.38, 0.09, paint);
  for (const s of [-1, 1]) {
    box(s*1.94, 8, gate + 0.12, 0.08, 3.1, 0.06, stripe, 0, true);
    box(s*0.91, 8.76, gate + 0.13, 1.77, 1.86, 0.08, 0x293a45);
    for (let j = 0; j < 6; j++) box(s*0.91, 8.16 + j*0.24, gate + 0.2, 1.48, 0.06, 0.06, 0x102432);
  }
  label(0, 7.36, gate + 0.17, 1.62, 0.38, name, stripe, Math.PI);
}

export function addEndcaps(parent, graphics) {
  for (const hub of ENDCAP_HUBS) {
    const group = new THREE.Group();
    group.name = hub.side < 0 ? "endcap_port" : "endcap_observatory";
    group.position.y = hub.side * LENGTH/2;
    group.rotation.x = Math.PI/2;
    if (hub.side < 0) group.rotateY(Math.PI);
    const kit = construction(group, graphics.id === "performance");
    structure(kit, hub.side < 0);
    if (hub.side < 0) buildPort(kit);
    else buildObservatory(kit);
    wayfinding(kit, hub);
    kit.finish();
    parent.add(group);
  }
}
