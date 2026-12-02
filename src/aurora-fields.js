import * as THREE from "three";
import { RADIUS } from "./habitat.js";
import {
  surfacePos,
  setSurfaceMatrix,
  addSurfaceBox,
  addOrientedPanel,
} from "./surface.js";
import { createFaceBatch } from "./kit-primitives.js";
import { AURORA_OVERLOOK } from "./aurora-layout.js";

const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);

function mulberry32(seed) {
  let a = seed >>> 0;
  return function random() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createBoardMaterial(title, lines) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 320;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#153c39";
  ctx.fillRect(0, 0, 1024, 320);
  ctx.strokeStyle = "#d8c48c";
  ctx.lineWidth = 9;
  ctx.strokeRect(13, 13, 998, 294);
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#f2e8cf";
  ctx.font = "700 58px system-ui";
  ctx.fillText(title, 52, 84);
  ctx.fillStyle = "#d8c48c";
  ctx.font = "600 38px system-ui";
  lines.forEach((line, i) => ctx.fillText(line, 52, 166 + i * 50));
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return new THREE.MeshBasicMaterial({ map: texture });
}

function createWaterTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#225b59";
  ctx.fillRect(0, 0, 128, 128);
  const random = mulberry32(0x2f6a91);
  for (let i = 0; i < 22; i++) {
    const y = random() * 128;
    const amp = 1 + random() * 3.2;
    ctx.strokeStyle = `rgba(196, 240, 231, ${(0.1 + random() * 0.22).toFixed(3)})`;
    ctx.lineWidth = 1 + random() * 1.6;
    ctx.beginPath();
    for (let x = 0; x <= 128; x += 8) {
      const yy = y + Math.sin((x / 128) * Math.PI * 2 + i) * amp;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  return texture;
}

// Aurora Fields: a working grain and pulse parcel reached from Greenway Gateway.
// Route: (0,-630) -> (24,-630) -> (128,-630) -> (128,-782) -> (24,-782) -> (24,-630),
// with a 7 m spur south at s = 80, ten 0.8 m treads, and a raised overlook deck.
export function createAuroraFields(parent) {
  const obstacles = [];
  const group = new THREE.Group();
  group.name = "aurora_fields";
  parent.add(group);

  const random = mulberry32(0xa17f32);

  // ---------------------------------------------------------------- materials
  const groundMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.92,
    metalness: 0.02,
    side: THREE.DoubleSide,
  });
  const waterTex = createWaterTexture();
  const waterMat = new THREE.MeshStandardMaterial({
    color: 0x3f8a83,
    map: waterTex,
    roughness: 0.16,
    metalness: 0.32,
    side: THREE.DoubleSide,
  });
  const cropMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.82,
    metalness: 0.02,
    flatShading: true,
  });
  const postMat = new THREE.MeshStandardMaterial({
    color: 0x5d4835,
    roughness: 0.88,
    metalness: 0.06,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x5f6b67,
    roughness: 0.46,
    metalness: 0.55,
  });
  const siloMat = new THREE.MeshStandardMaterial({
    color: 0xb7beb4,
    roughness: 0.5,
    metalness: 0.45,
  });
  const siloRoofMat = new THREE.MeshStandardMaterial({
    color: 0x7c4a33,
    roughness: 0.68,
    metalness: 0.24,
  });
  const shedMat = new THREE.MeshStandardMaterial({
    color: 0x6a553f,
    roughness: 0.86,
    metalness: 0.05,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: 0x3e4a45,
    roughness: 0.7,
    metalness: 0.2,
  });
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x9b9990,
    roughness: 0.9,
    metalness: 0.04,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xab8749,
    roughness: 0.36,
    metalness: 0.7,
  });
  const equipmentMat = new THREE.MeshStandardMaterial({
    color: 0x9a5c35,
    roughness: 0.74,
    metalness: 0.22,
  });
  const deckMat = new THREE.MeshStandardMaterial({
    color: 0x7b5d3f,
    roughness: 0.82,
    metalness: 0.04,
  });
  const stairMat = new THREE.MeshStandardMaterial({
    color: 0x938875,
    roughness: 0.9,
    metalness: 0.03,
  });
  const sprayMat = new THREE.MeshBasicMaterial({
    color: 0xbfeef2,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  // -------------------------------------------------------- curved ground work
  const ground = createFaceBatch({ withUv: false, withColor: true });
  const COL_PAVING = [0.54, 0.49, 0.41];
  const COL_SOIL = [0.21, 0.15, 0.1];
  const COL_EDGE = [0.37, 0.35, 0.3];
  const groundRect = (s0, s1, y0, y1, h, color) =>
    ground.addCurvedPatch(s0, s1, y0, y1, h, color, 4);

  // Access spur and the four-sided loop path, 4 m wide on the loop.
  // Slightly different heights keep the overlaps from z-fighting.
  groundRect(0, 128, -632, -628, 0.06, COL_PAVING);
  groundRect(0, 12, -633.2, -626.8, 0.062, COL_PAVING);
  groundRect(24, 128, -784, -780, 0.059, COL_PAVING);
  groundRect(22, 26, -784, -628, 0.058, COL_PAVING);
  groundRect(126, 130, -784, -628, 0.058, COL_PAVING);
  groundRect(78, 82, -789, -782, 0.061, COL_PAVING);

  // Two cultivated beds, split by irrigation channels and enclosed by fencing.
  groundRect(34, 118, -700, -642, 0.028, COL_SOIL);
  groundRect(34, 118, -770, -712, 0.028, COL_SOIL);

  // Canal stone lips.
  for (const canalY of [-672, -740]) {
    groundRect(34, 118, canalY - 0.86, canalY - 0.66, 0.07, COL_EDGE);
    groundRect(34, 118, canalY + 0.66, canalY + 0.86, 0.07, COL_EDGE);
  }

  const groundMesh = ground.toMesh(groundMat, "aurora_ground");
  if (groundMesh) {
    groundMesh.userData.atmosphereDynamic = true;
    group.add(groundMesh);
  }

  // Animated irrigation water, held inside the fenced plots.
  const water = createFaceBatch();
  water.addCurvedPatch(34, 118, -672.62, -671.38, 0.052, null, 6);
  water.addCurvedPatch(34, 118, -740.62, -739.38, 0.052, null, 6);
  const waterMesh = water.toMesh(waterMat, "aurora_irrigation_canals");
  if (waterMesh) {
    waterMesh.userData.atmosphereDynamic = true;
    group.add(waterMesh);
  }

  const bench = (matrices, s, y, base, width, depth, height) => {
    matrices.push(setSurfaceMatrix(new THREE.Matrix4(), s / RADIUS, y, base, width, depth, height));
  };
  const addInstanced = (material, matrices, name) => {
    if (matrices.length === 0) return null;
    const mesh = new THREE.InstancedMesh(UNIT_BOX, material, matrices.length);
    for (let i = 0; i < matrices.length; i++) mesh.setMatrixAt(i, matrices[i]);
    mesh.instanceMatrix.needsUpdate = true;
    mesh.name = name;
    group.add(mesh);
    return mesh;
  };

  // ------------------------------------------------------------------- fences
  const fencePosts = [];
  const fenceRails = [];
  const fenceLines = [
    { axis: "s", fixed: -638.5, from: 31.5, to: 120.5 },
    { axis: "s", fixed: -773.5, from: 31.5, to: 120.5 },
    { axis: "y", fixed: 31.5, from: -773.5, to: -638.5 },
    { axis: "y", fixed: 120.5, from: -773.5, to: -638.5 },
  ];
  for (const line of fenceLines) {
    const length = line.to - line.from;
    const posts = Math.max(1, Math.round(Math.abs(length) / 3.2));
    for (let i = 0; i <= posts; i++) {
      const t = i / posts;
      if (line.axis === "s") {
        bench(fencePosts, line.from + length * t, line.fixed, 0, 0.14, 0.14, 1.15);
      } else {
        bench(fencePosts, line.fixed, line.from + length * t, 0, 0.14, 0.14, 1.15);
      }
    }
    const segments = Math.max(1, Math.ceil(Math.abs(length) / 6));
    for (let i = 0; i < segments; i++) {
      const a = line.from + (length * i) / segments;
      const b = line.from + (length * (i + 1)) / segments;
      const mid = (a + b) / 2;
      const span = Math.abs(b - a) + 0.04;
      for (const railBase of [0.52, 0.98]) {
        if (line.axis === "s") {
          bench(fenceRails, mid, line.fixed, railBase, span, 0.07, 0.08);
        } else {
          bench(fenceRails, line.fixed, mid, railBase, 0.07, span, 0.08);
        }
      }
    }
    obstacles.push(
      line.axis === "s"
        ? {
            theta: ((line.from + line.to) / 2) / RADIUS,
            y: line.fixed,
            width: Math.abs(length),
            depth: 0.2,
            height: 1.1,
          }
        : {
            theta: line.fixed / RADIUS,
            y: (line.from + line.to) / 2,
            width: 0.2,
            depth: Math.abs(length),
            height: 1.1,
          },
    );
  }
  addInstanced(postMat, fencePosts, "aurora_fence_posts");
  addInstanced(postMat, fenceRails, "aurora_fence_rails");

  // -------------------------------------------------------------- crop rows
  // Props and sprinklers inside the beds keep a clear footprint for planting.
  const clearZones = [
    { s: 114, y: -676, r: 3.0 },
    { s: 46, y: -659, r: 1.6 },
    { s: 104, y: -687, r: 1.6 },
    { s: 62, y: -755, r: 1.6 },
    { s: 98, y: -757, r: 1.6 },
  ];
  const isClear = (s, y) => {
    for (const zone of clearZones) {
      if ((s - zone.s) ** 2 + (y - zone.y) ** 2 < zone.r ** 2) return true;
    }
    return false;
  };

  const matrix = new THREE.Matrix4();
  const color = new THREE.Color();
  const addCropRows = (geometry, name, {
    firstY, lastY, spacing, canalY, step, rowOffset, jitterS, jitterY,
    minWidth, widthVariation, minHeight, heightVariation, hue, hueVariation, saturation, lightness, lightVariation,
  }) => {
    const rows = 1 + Math.floor((firstY - lastY) / spacing);
    const maxColumns = 1 + Math.floor(80 / step);
    const mesh = new THREE.InstancedMesh(geometry, cropMat, rows * maxColumns);
    let index = 0;
    for (let row = 0; row < rows; row++) {
      const y = firstY - row * spacing;
      if (Math.abs(y - canalY) < 1.5) continue;
      for (let s = 36 + (row % 2) * rowOffset; s <= 116; s += step) {
        if (isClear(s, y)) continue;
        const arc = s + (random() - 0.5) * jitterS;
        const along = y + (random() - 0.5) * jitterY;
        const height = minHeight + random() * heightVariation;
        const width = minWidth + random() * widthVariation;
        setSurfaceMatrix(matrix, arc / RADIUS, along, 0.04, width, width, height);
        mesh.setMatrixAt(index, matrix);
        color.setHSL(hue + random() * hueVariation, saturation, lightness + random() * lightVariation);
        mesh.setColorAt(index++, color);
      }
    }
    mesh.count = index;
    mesh.name = name;
    group.add(mesh);
  };
  // Grain tips follow the local inward up axis.
  addCropRows(new THREE.ConeGeometry(0.5, 1, 5).rotateX(Math.PI / 2), "aurora_grain_rows", {
    firstY: -644, lastY: -698, spacing: 1.25, canalY: -672, step: 1.15,
    rowOffset: 0.5, jitterS: 0.16, jitterY: 0.2,
    minWidth: 0.3, widthVariation: 0.1, minHeight: 0.78, heightVariation: 0.26,
    hue: 0.115, hueVariation: 0.018, saturation: 0.58, lightness: 0.42, lightVariation: 0.08,
  });
  addCropRows(new THREE.SphereGeometry(0.5, 6, 4), "aurora_pulse_rows", {
    firstY: -714, lastY: -768, spacing: 1.1, canalY: -740, step: 1,
    rowOffset: 0.45, jitterS: 0.14, jitterY: 0.18,
    minWidth: 0.4, widthVariation: 0.12, minHeight: 0.36, heightVariation: 0.16,
    hue: 0.2, hueVariation: 0.03, saturation: 0.38, lightness: 0.33, lightVariation: 0.07,
  });

  // ------------------------------------------------------------ sprinklers
  const sprinklerSpins = [];
  for (const [s, y] of [
    [46, -659],
    [104, -687],
    [62, -755],
    [98, -757],
  ]) {
    const theta = s / RADIUS;
    addSurfaceBox(group, railMat, s, y, 0.11, 0.11, 2.2, 0);
    obstacles.push({ theta, y, width: 0.14, depth: 0.14, height: 2.2 });

    const spin = new THREE.Group();
    spin.name = "aurora_sprinkler";
    spin.position.copy(surfacePos(theta, y, 2.2));
    spin.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -theta);
    spin.userData.atmosphereDynamic = true;
    group.add(spin);
    const arms = new THREE.Group();
    spin.add(arms);
    for (let armIndex = 0; armIndex < 3; armIndex++) {
      const pivot = new THREE.Group();
      pivot.rotation.z = (armIndex * Math.PI * 2) / 3;
      arms.add(pivot);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.06, 0.06), railMat);
      arm.position.x = 1.0;
      pivot.add(arm);
      const nozzle = new THREE.Mesh(
        new THREE.ConeGeometry(0.34, 0.9, 8, 1, true),
        sprayMat,
      );
      nozzle.rotation.x = Math.PI / 2;
      nozzle.position.set(2.0, 0, -0.45);
      pivot.add(nozzle);
    }
    sprinklerSpins.push(arms);
  }

  // ------------------------------------------------------------ pump station
  const pumpS = 114;
  const pumpY = -676;
  addSurfaceBox(group, concreteMat, pumpS, pumpY, 2.6, 2.2, 0.14, 0);
  addSurfaceBox(group, equipmentMat, pumpS, pumpY, 1.25, 1.0, 0.95, 0.14);
  // Suction pipe running from the pump body into the grain-bed canal.
  addSurfaceBox(group, brassMat, pumpS, -674.1, 0.16, 3.4, 0.16, 0.72);
  addSurfaceBox(group, brassMat, pumpS, -672.4, 0.3, 0.3, 0.9, 0.34);
  obstacles.push({
    theta: pumpS / RADIUS,
    y: pumpY,
    width: 2.8,
    depth: 2.4,
    height: 1.6,
  });
  obstacles.push({
    theta: pumpS / RADIUS,
    y: -674.1,
    width: 0.3,
    depth: 3.4,
    height: 0.9,
  });

  const pumpFrame = new THREE.Group();
  pumpFrame.name = "aurora_pump_flywheel";
  pumpFrame.position.copy(surfacePos(pumpS / RADIUS, pumpY, 1.1));
  pumpFrame.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -pumpS / RADIUS);
  pumpFrame.userData.atmosphereDynamic = true;
  group.add(pumpFrame);
  const wheelSpin = new THREE.Group();
  pumpFrame.add(wheelSpin);
  const flywheel = new THREE.Mesh(
    new THREE.TorusGeometry(0.4, 0.055, 6, 20).rotateY(Math.PI / 2),
    brassMat,
  );
  wheelSpin.add(flywheel);
  for (let spoke = 0; spoke < 4; spoke++) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.81, 0.05), equipmentMat);
    bar.rotation.x = (spoke * Math.PI) / 4;
    wheelSpin.add(bar);
  }

  // ------------------------------------------------------------------- silo
  const siloTheta = 137.5 / RADIUS;
  const silo = new THREE.Group();
  silo.name = "aurora_grain_silo";
  silo.position.copy(surfacePos(siloTheta, -700, 0));
  silo.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -siloTheta);
  group.add(silo);

  const siloBody = new THREE.Mesh(
    new THREE.CylinderGeometry(3.1, 3.1, 12, 24).rotateX(Math.PI / 2),
    siloMat,
  );
  siloBody.position.z = 6;
  silo.add(siloBody);
  const siloRoof = new THREE.Mesh(
    new THREE.ConeGeometry(3.3, 2.2, 24).rotateX(Math.PI / 2),
    siloRoofMat,
  );
  siloRoof.position.z = 13.1;
  silo.add(siloRoof);
  const siloPlinth = new THREE.Mesh(
    new THREE.CylinderGeometry(3.42, 3.42, 0.6, 24).rotateX(Math.PI / 2),
    concreteMat,
  );
  siloPlinth.position.z = 0.3;
  silo.add(siloPlinth);
  for (const bandZ of [3.4, 8.6]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(3.16, 0.055, 6, 32), siloMat);
    band.position.z = bandZ;
    silo.add(band);
  }
  const vent = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 1.1, 10), railMat);
  vent.position.set(0, 0, 14.5);
  silo.add(vent);
  // Strip approximation leaves the curved plinth corners open to foot traffic.
  for (const [radius, base, height] of [[3.42, 0, 0.6], [3.1, 0.6, 11.4]]) {
    const depth = (2 * radius) / 7;
    for (let i = 0; i < 7; i++) {
      const offset = (i - 3) * depth;
      obstacles.push({
        theta: siloTheta,
        y: -700 + offset,
        width: 2 * Math.sqrt(radius ** 2 - offset ** 2),
        depth,
        base,
        height,
      });
    }
  }

  // --------------------------------------------------------- equipment shed
  const shedS = 136.5;
  const shedY = -763;
  const shedTheta = shedS / RADIUS;
  const shed = new THREE.Group();
  shed.name = "aurora_equipment_shed";
  shed.position.copy(surfacePos(shedTheta, shedY, 0));
  shed.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -shedTheta);
  group.add(shed);

  const shedFloor = new THREE.Mesh(new THREE.BoxGeometry(7.4, 12, 0.12), concreteMat);
  shedFloor.position.z = 0.06;
  shed.add(shedFloor);
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, 12, 3.6), shedMat);
  backWall.position.set(3.55, 0, 1.8);
  shed.add(backWall);
  for (const side of [-1, 1]) {
    const sideWall = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.25, 3.6), shedMat);
    sideWall.position.set(0, side * 5.88, 1.8);
    shed.add(sideWall);
    const frontPost = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 3.6), postMat);
    frontPost.position.set(-3.5, side * 5.88, 1.8);
    shed.add(frontPost);
  }
  const slope = Math.atan2(0.8, 3.7);
  for (const side of [-1, 1]) {
    const roof = new THREE.Mesh(new THREE.BoxGeometry(3.9, 12.6, 0.14), roofMat);
    roof.position.set(side * 1.85, 0, 4.0);
    roof.rotation.y = side * slope;
    shed.add(roof);
  }
  const crate = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.2, 0.8), postMat);
  crate.position.set(3.0, -4.2, 0.52);
  shed.add(crate);
  const crate2 = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.5, 0.9), equipmentMat);
  crate2.position.set(3.1, -2.6, 0.57);
  shed.add(crate2);

  obstacles.push(
    { theta: (shedS + 3.55) / RADIUS, y: shedY, width: 0.3, depth: 12, height: 3.6 },
    { theta: shedTheta, y: shedY - 5.88, width: 7.4, depth: 0.3, height: 3.6 },
    { theta: shedTheta, y: shedY + 5.88, width: 7.4, depth: 0.3, height: 3.6 },
    { theta: shedTheta, y: shedY, width: 7.4, depth: 12, height: 0.12 },
    { theta: (shedS + 3.0) / RADIUS, y: shedY - 4.2, width: 1.7, depth: 1.3, height: 0.92 },
    { theta: (shedS + 3.1) / RADIUS, y: shedY - 2.6, width: 1.4, depth: 1.6, height: 1.02 },
  );

  // Field roller parked on the open ground between shed and south path.
  const rollerS = 136.5;
  const rollerY = -776;
  const rollerTheta = rollerS / RADIUS;
  const roller = new THREE.Group();
  roller.name = "aurora_field_roller";
  roller.position.copy(surfacePos(rollerTheta, rollerY, 0));
  roller.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), -rollerTheta);
  group.add(roller);
  const drum = new THREE.Mesh(
    new THREE.CylinderGeometry(0.62, 0.62, 2.8, 16).rotateZ(Math.PI / 2),
    equipmentMat,
  );
  drum.position.z = 0.62;
  roller.add(drum);
  const drawbar = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 0.12), railMat);
  drawbar.position.set(0, 1.7, 0.52);
  roller.add(drawbar);
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.9, 1.0), railMat);
    cheek.position.set(side * 1.15, 0.35, 0.62);
    roller.add(cheek);
  }
  obstacles.push({
    theta: rollerTheta,
    y: rollerY,
    width: 3.0,
    depth: 1.6,
    height: 1.3,
  });
  obstacles.push({
    theta: rollerTheta,
    y: rollerY + 1.7,
    width: 2.6,
    depth: 0.4,
    height: 1.0,
  });

  // ------------------------------------------------------------- overlook
  const stair = createFaceBatch();
  const STAIR_S = AURORA_OVERLOOK.theta * RADIUS;
  const STAIR_WIDTH = 4.2;
  for (let i = 0; i < 10; i++) {
    const top = 0.18 * (i + 1);
    const yMax = -789 - 0.8 * i;
    const yMin = yMax - 0.8;
    stair.addCurvedPrism({
      sMin: STAIR_S - STAIR_WIDTH / 2,
      sMax: STAIR_S + STAIR_WIDTH / 2,
      yMin,
      yMax,
      base: 0,
      height: top,
    });
    obstacles.push({
      theta: STAIR_S / RADIUS,
      y: (yMin + yMax) / 2,
      width: STAIR_WIDTH,
      depth: 0.8,
      height: top,
    });
  }
  const stairMesh = stair.toMesh(stairMat, "aurora_overlook_stairs");
  if (stairMesh) group.add(stairMesh);

  // Stepped side cheeks keep the open stair safe and match their colliders.
  const stairRails = [];
  for (let i = 0; i < 10; i++) {
    const top = 0.18 * (i + 1);
    const yCenter = -789.4 - 0.8 * i;
    for (const side of [-1, 1]) {
      const sEdge = STAIR_S + side * (STAIR_WIDTH / 2 + 0.11);
      bench(stairRails, sEdge, yCenter, top, 0.22, 0.8, 0.95);
      obstacles.push({
        theta: sEdge / RADIUS,
        y: yCenter,
        width: 0.22,
        depth: 0.8,
        base: top,
        height: 0.95,
      });
    }
  }

  // Deck and perimeter rails, with the 4 m stair opening left open.
  const deckS = STAIR_S;
  const deckY = AURORA_OVERLOOK.y;
  const deckW = 12;
  const deckD = 8;
  const deckTop = AURORA_OVERLOOK.height;
  addSurfaceBox(group, deckMat, deckS, deckY, deckW, deckD, deckTop, 0);
  obstacles.push({
    theta: deckS / RADIUS,
    y: deckY,
    width: deckW,
    depth: deckD,
    height: deckTop,
  });

  const deckRails = [];
  const addDeckRail = (s, y, width, depth) => {
    bench(deckRails, s, y, deckTop, width, depth, 1.05);
    obstacles.push({
      theta: s / RADIUS,
      y,
      width,
      depth,
      base: deckTop,
      height: 1.05,
    });
  };
  addDeckRail(deckS - deckW / 2, deckY, 0.22, deckD);
  addDeckRail(deckS + deckW / 2, deckY, 0.22, deckD);
  addDeckRail(deckS, deckY - deckD / 2, deckW, 0.22);
  addDeckRail(deckS - 4.15, deckY + deckD / 2, 3.7, 0.22);
  addDeckRail(deckS + 4.15, deckY + deckD / 2, 3.7, 0.22);
  addInstanced(postMat, deckRails, "aurora_overlook_rails");
  addInstanced(railMat, stairRails, "aurora_overlook_stair_rails");

  // ---------------------------------------------------------------- signboards
  const addBoard = ({ s, y, base, width, height, facing, title, lines, postBase = 0, reverse = false }) => {
    const theta = s / RADIUS;
    const alongS = facing === "north" || facing === "south";
    const postHeight = base + height + 0.15 - postBase;
    const half = width / 2 - 0.3;
    for (const side of [-1, 1]) {
      const postS = alongS ? s + side * half : s;
      const postY = alongS ? y : y + side * half;
      addSurfaceBox(group, postMat, postS, postY, 0.16, 0.16, postHeight, postBase);
      obstacles.push({
        theta: postS / RADIUS,
        y: postY,
        width: 0.16,
        depth: 0.16,
        base: postBase,
        height: postHeight,
      });
    }
    const material = createBoardMaterial(title, lines);
    const addFace = (face) => {
      const offset = face === "north" || face === "east" ? 0.09 : -0.09;
      const theta = (s + (alongS ? 0 : offset)) / RADIUS;
      const panel = addOrientedPanel(
        group, material,
        surfacePos(theta, y + (alongS ? offset : 0), base + height / 2),
        face, width, height,
      );
      panel.userData.atmosphereDynamic = true;
    };
    addFace(facing);
    if (reverse) addFace(facing === "west" ? "east" : "west");
    obstacles.push({
      theta,
      y,
      width: alongS ? width : 0.18,
      depth: alongS ? 0.18 : width,
      base,
      height,
    });
  };

  addBoard({
    s: 14,
    y: -635.4,
    base: 1.1,
    width: 4.4,
    height: 1.15,
    facing: "west",
    title: "AURORA FIELDS",
    lines: ["GRAIN & PULSE PLOTS", "LOOP EAST, OVERLOOK SOUTH"],
  });
  addBoard({
    s: 83.5,
    y: -777.5,
    base: 1.2,
    width: 3.6,
    height: 1.0,
    facing: "west",
    reverse: true,
    title: "OVERLOOK",
    lines: ["STAIR SPUR  ·  10 STEPS", "AURORA FIELDS DECK"],
  });
  addBoard({
    s: 84.2,
    y: -803.3,
    base: deckTop,
    postBase: deckTop,
    width: 2.9,
    height: 1.2,
    facing: "north",
    title: "AURORA FIELDS",
    lines: ["GOLDEN GRAIN  ·  PULSE ROWS", "RECIRCULATING IRRIGATION"],
  });

  // ------------------------------------------------------------------ update
  function update(dt, elapsed) {
    const delta = Math.max(0, dt || 0);
    waterTex.offset.x -= delta * 0.32;
    for (let i = 0; i < sprinklerSpins.length; i++) {
      sprinklerSpins[i].rotation.z += delta * (1.25 + i * 0.08);
    }
    wheelSpin.rotation.x += delta * 2.3;
    sprayMat.opacity = 0.24 + 0.07 * Math.sin((elapsed || 0) * 3.1);
  }

  return { obstacles, update };
}
