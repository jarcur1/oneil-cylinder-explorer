// New Dawn Stadium: hull-conforming bowl, terraced stands, pitch, floodlights,
// signage, and the repeatable spin-drift kicking demo at the south touchline.
import * as THREE from "three";
import { RADIUS } from "./habitat.js";
import { horizontalDistance } from "./cylinder-math.js";
import { addSurfaceBox, addOrientedPanel, surfacePos } from "./surface.js";
import { createFaceBatch, obstacleFromPrism, setPropMatrix } from "./kit-primitives.js";
import {
  STADIUM,
  STADIUM_APPROACH,
  STADIUM_GATE_PLAZA,
  STADIUM_PITCH,
  STADIUM_TEE,
} from "./stadium-layout.js";
import {
  BALL_RADIUS,
  BALL_FLIGHT_TIME,
  createStadiumBall,
  sampleBallFlight,
} from "./stadium-ball.js";

const RISE = 0.2;
const TREAD = 1.3;
const WALL_H = 5;
const WALL_T = 0.6;
const WALL_SILL = 0.5;
const WALL_CAP = 0.55;
const TURF_H = STADIUM_TEE.height - BALL_RADIUS;
const TEE_THETA = STADIUM_TEE.s / RADIUS;
const { minS: WEST, maxS: EAST, minY: SOUTH, maxY: NORTH } = STADIUM.bounds;
const SEAT_HALF_WIDTH = 0.31;
const SEAT_PAD_DEPTH = 0.5;
const SEAT_BACK_DEPTH = 0.12;
const SEAT_PAD_HEIGHT = 0.42;
const SEAT_BACK_HEIGHT = 0.5;

const TIER_RGB = [
  [0.62, 0.6, 0.54],
  [0.56, 0.55, 0.5],
  [0.66, 0.63, 0.57],
];
const WALK_RGB = [0.45, 0.47, 0.45];
const PLINTH_RGB = [0.15, 0.18, 0.19];
const CAP_RGB = [0.82, 0.62, 0.24];
const WALL_RGB = [
  [0.17, 0.27, 0.3],
  [0.22, 0.34, 0.36],
  [0.28, 0.38, 0.39],
];
const BOARD_RGB = [
  [0.12, 0.31, 0.37],
  [0.76, 0.56, 0.2],
  [0.2, 0.42, 0.4],
];
const SEAT_HEX = [0x2d6470, 0xd8b25f, 0x93ad9c];

// Four terraced stands: south/north run along s, the main west terrace and the
// east end run along y. Aisles are clear seat-free strips over the same tiers.
const STANDS = Object.freeze([
  { depthAxis: "y", inner: 703, dir: -1, rows: 7, longMin: 120, longMax: 206, walkMin: SOUTH + WALL_T, walkMax: 693.9, walkHeight: 1.4, aisleMin: 161.8, aisleMax: 164.2 },
  { depthAxis: "y", inner: 758, dir: 1, rows: 7, longMin: 108, longMax: 206, walkMin: 767.1, walkMax: NORTH - WALL_T, walkHeight: 1.4, aisleMin: 161.8, aisleMax: 164.2 },
  { depthAxis: "s", inner: 102, dir: -1, rows: 12, longMin: 704, longMax: NORTH - WALL_T, walkMin: WEST + WALL_T, walkMax: 86.4, walkHeight: 2.4, aisleMin: 735.8, aisleMax: 738.2 },
  { depthAxis: "s", inner: 206, dir: 1, rows: 7, longMin: SOUTH + WALL_T, longMax: NORTH - WALL_T, walkMin: 215.1, walkMax: EAST - WALL_T, walkHeight: 1.4, aisleMin: 735.8, aisleMax: 738.2 },
]);

const _matrix = new THREE.Matrix4();
const _pos = new THREE.Vector3();
const _quat = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();
const _sample = { theta: 0, y: 0, height: 0 };

function makeTexture(canvas) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// ---------------------------------------------------------------------------
// Textures

function createPitchMaterial() {
  const canvas = makeCanvas(1024, 512);
  const ctx = canvas.getContext("2d");
  const px = (s) => ((s - STADIUM_PITCH.sMin) / (STADIUM_PITCH.sMax - STADIUM_PITCH.sMin)) * 1024;
  const pz = (y) => (1 - (y - STADIUM_PITCH.yMin) / (STADIUM_PITCH.yMax - STADIUM_PITCH.yMin)) * 512;

  const bands = 18;
  for (let i = 0; i < bands; i++) {
    ctx.fillStyle = i % 2 === 0 ? "#2f6a3a" : "#357441";
    ctx.fillRect((1024 * i) / bands, 0, 1024 / bands + 1, 512);
  }
  // Faint wear through the middle third.
  const wear = ctx.createLinearGradient(0, 0, 0, 512);
  wear.addColorStop(0, "rgba(30,56,32,0.16)");
  wear.addColorStop(0.5, "rgba(84,124,66,0.05)");
  wear.addColorStop(1, "rgba(30,56,32,0.16)");
  ctx.fillStyle = wear;
  ctx.fillRect(0, 0, 1024, 512);

  const line = (x1, y1, x2, y2, w = 3) => {
    ctx.strokeStyle = "rgba(245,248,240,0.94)";
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  const box = (s0, s1, y0, y1) => {
    ctx.strokeStyle = "rgba(245,248,240,0.94)";
    ctx.lineWidth = 3;
    ctx.strokeRect(px(s0), pz(y1), px(s1) - px(s0), pz(y0) - pz(y1));
  };

  box(STADIUM_PITCH.sMin + 0.3, STADIUM_PITCH.sMax - 0.3, STADIUM_PITCH.yMin + 0.3, STADIUM_PITCH.yMax - 0.3);
  line(px(154), pz(710.3), px(154), pz(751.7));
  ctx.strokeStyle = "rgba(245,248,240,0.94)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(px(154), pz(731), (9.15 / 92) * 1024, (9.15 / 42) * 512, 0, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "rgba(245,248,240,0.94)";
  ctx.beginPath();
  ctx.arc(px(154), pz(731), 3, 0, Math.PI * 2);
  ctx.fill();

  // Penalty and goal areas at both ends.
  for (const end of [-1, 1]) {
    const goal = end < 0 ? 108.3 : 199.7;
    const inward = end < 0 ? 1 : -1;
    box(goal, goal + inward * 16.5, 731 - 20.16, 731 + 20.16);
    box(goal, goal + inward * 5.5, 731 - 9.16, 731 + 9.16);
    ctx.fillStyle = "rgba(245,248,240,0.94)";
    ctx.beginPath();
    ctx.arc(px(goal + inward * 11), pz(731), 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Corner arcs.
  ctx.strokeStyle = "rgba(245,248,240,0.94)";
  ctx.lineWidth = 2;
  for (const [s, y, a0] of [
    [108.3, 710.3, 0],
    [199.7, 710.3, Math.PI / 2],
    [108.3, 751.7, -Math.PI / 2],
    [199.7, 751.7, Math.PI],
  ]) {
    ctx.beginPath();
    ctx.arc(px(s), pz(y), (1 / 42) * 512, a0, a0 + Math.PI / 2);
    ctx.stroke();
  }

  return new THREE.MeshLambertMaterial({ map: makeTexture(canvas) });
}

function createAimLineMaterial() {
  const canvas = makeCanvas(256, 2048);
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, 256, 2048);
  const metres = 36;
  const yFor = (m) => 2048 - (m / metres) * 2048;

  // Contrasting edge stripes and a dashed centre line.
  ctx.strokeStyle = "rgba(18,38,34,0.55)";
  ctx.lineWidth = 30;
  ctx.strokeRect(38, 0, 180, 2048);
  ctx.strokeStyle = "rgba(250,244,214,0.96)";
  ctx.lineWidth = 10;
  ctx.setLineDash([34, 26]);
  ctx.beginPath();
  ctx.moveTo(128, 0);
  ctx.lineTo(128, 2048);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = "rgba(250,244,214,0.96)";
  ctx.font = "bold 30px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (let m = 5; m <= 35; m += 5) {
    const y = yFor(m);
    ctx.fillRect(24, y - 3, 208, 6);
    ctx.fillStyle = "rgba(24,44,40,0.9)";
    ctx.fillRect(58, y - 20, 140, 40);
    ctx.fillStyle = "rgba(250,244,214,0.98)";
    ctx.fillText(`${m} m`, 128, y - 1);
  }

  return new THREE.MeshBasicMaterial({
    map: makeTexture(canvas),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
}

function createLabelMaterial(drift) {
  const canvas = makeCanvas(512, 160);
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, 512, 160);
  ctx.fillStyle = "rgba(20,42,40,0.88)";
  ctx.fillRect(6, 6, 500, 148);
  ctx.strokeStyle = "#e3b455";
  ctx.lineWidth = 6;
  ctx.strokeRect(10, 10, 492, 140);
  ctx.fillStyle = "#f7f0d8";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 46px system-ui, sans-serif";
  ctx.fillText("BALL LANDS HERE", 256, 58);
  ctx.font = "600 30px system-ui, sans-serif";
  ctx.fillStyle = "#e3b455";
  ctx.fillText(`${drift.toFixed(1)} m SPINWARD`, 256, 108);
  return new THREE.MeshBasicMaterial({
    map: makeTexture(canvas),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
}

function createStadiumSignMaterial() {
  const canvas = makeCanvas(1024, 256);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#142f33";
  ctx.fillRect(0, 0, 1024, 256);
  ctx.fillStyle = "#e3b455";
  ctx.fillRect(0, 0, 1024, 18);
  ctx.fillRect(0, 238, 1024, 18);
  ctx.strokeStyle = "rgba(247,240,216,0.35)";
  ctx.lineWidth = 2;
  ctx.strokeRect(20, 34, 984, 188);
  ctx.fillStyle = "#f7f0d8";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 86px system-ui, sans-serif";
  ctx.fillText("NEW DAWN STADIUM", 512, 112);
  ctx.fillStyle = "#e3b455";
  ctx.font = "600 30px system-ui, sans-serif";
  ctx.fillText("HOME OF THE DAWNS · MATCHDAY CONCOURSE", 512, 180);
  return new THREE.MeshBasicMaterial({ map: makeTexture(canvas), side: THREE.DoubleSide });
}

function createGateSignMaterial() {
  const canvas = makeCanvas(1024, 256);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#1a2f2c";
  ctx.fillRect(0, 0, 1024, 256);
  ctx.fillStyle = "#e3b455";
  ctx.fillRect(0, 0, 26, 256);
  ctx.fillRect(998, 0, 26, 256);
  ctx.fillStyle = "#f7f0d8";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "700 92px system-ui, sans-serif";
  ctx.fillText("WEST GATE", 512, 100);
  ctx.fillStyle = "#e3b455";
  ctx.font = "600 32px system-ui, sans-serif";
  ctx.fillText("NEW DAWN STADIUM · ALL WELCOME", 512, 176);
  return new THREE.MeshBasicMaterial({ map: makeTexture(canvas), side: THREE.DoubleSide });
}

function createScoreboardMaterial() {
  const canvas = makeCanvas(1024, 512);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#0c191b";
  ctx.fillRect(0, 0, 1024, 512);
  ctx.strokeStyle = "#31464a";
  ctx.lineWidth = 10;
  ctx.strokeRect(12, 12, 1000, 488);
  ctx.fillStyle = "#e3b455";
  ctx.font = "600 30px monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("NEW DAWN STADIUM · PITCH 01", 512, 66);
  ctx.fillStyle = "#f7f0d8";
  ctx.font = "700 76px system-ui, sans-serif";
  ctx.fillText("DAWNS   0 : 0   VISITORS", 512, 220);
  ctx.font = "700 58px system-ui, sans-serif";
  ctx.fillStyle = "#e3b455";
  ctx.fillText("MATCHDAY · ALL WELCOME", 512, 340);
  ctx.font = "500 30px monospace";
  ctx.fillStyle = "#8db0ac";
  ctx.fillText("SUNLINE CUP · ROUND ONE", 512, 412);
  return new THREE.MeshBasicMaterial({ map: makeTexture(canvas), side: THREE.DoubleSide });
}

function createDriftBoardMaterial() {
  const canvas = makeCanvas(1024, 512);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#14302f";
  ctx.fillRect(0, 0, 1024, 512);
  ctx.fillStyle = "#e3b455";
  ctx.fillRect(0, 0, 1024, 16);
  ctx.strokeStyle = "rgba(227,180,85,0.55)";
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 40, 976, 432);

  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#f7f0d8";
  ctx.font = "700 52px system-ui, sans-serif";
  ctx.fillText("WHY THE BALL DRIFTS", 60, 74);

  ctx.font = "500 27px system-ui, sans-serif";
  ctx.fillStyle = "#d7e5d4";
  const lines = [
    "The habitat spins to make gravity. A lofted ball keeps its own",
    "straight inertial path while the pitch turns beneath it, so the",
    "ball curves spinward of its starting direction.",
    "",
    "WHITE LINE = STRAIGHT AHEAD.",
    "Every kick uses the same fixed loft, so the orange ring is repeatable.",
  ];
  let y = 158;
  for (const text of lines) {
    ctx.fillStyle = text.startsWith("WHITE") ? "#e3b455" : "#d7e5d4";
    ctx.fillText(text, 60, y);
    y += text ? 42 : 24;
  }

  ctx.fillStyle = "#8db0ac";
  ctx.font = "500 24px monospace";
  ctx.fillText("NEW DAWN STADIUM · PUBLIC PHYSICS BOARD", 60, 448);
  return new THREE.MeshBasicMaterial({ map: makeTexture(canvas), side: THREE.DoubleSide });
}

function createBallTexture() {
  const canvas = makeCanvas(256, 128);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#f8f3e2";
  ctx.fillRect(0, 0, 256, 128);
  ctx.fillStyle = "#233335";
  const spots = [
    [32, 34], [96, 22], [160, 40], [224, 26],
    [64, 92], [128, 80], [192, 100], [8, 100], [248, 78], [128, 128],
  ];
  for (const [x, y] of spots) {
    ctx.beginPath();
    ctx.arc(x, y, 13, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.strokeStyle = "rgba(35,51,53,0.35)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, 64);
  ctx.lineTo(256, 64);
  ctx.stroke();
  return makeTexture(canvas);
}

// ---------------------------------------------------------------------------
// Hull-conforming helpers

function addTexturedHullPatch(
  parent,
  material,
  sMin,
  sMax,
  yMin,
  yMax,
  h,
  name,
  segments = null,
) {
  const segs = segments ?? Math.max(1, Math.ceil((sMax - sMin) / 1.5));
  const positions = [];
  const normals = [];
  const uvs = [];
  const indices = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const theta = (sMin + (sMax - sMin) * t) / RADIUS;
    const sin = Math.sin(theta);
    const cos = Math.cos(theta);
    const r = RADIUS - h;
    positions.push(
      r * sin, yMin, -r * cos,
      r * sin, yMax, -r * cos,
    );
    normals.push(-sin, 0, cos, -sin, 0, cos);
    uvs.push(t, 0, t, 1);
    if (i < segs) {
      const a = i * 2;
      indices.push(a, a + 2, a + 3, a, a + 3, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function addWall(batch, obstacles, sMin, sMax, yMin, yMax) {
  const alongS = sMax - sMin >= yMax - yMin;
  const length = alongS ? sMax - sMin : yMax - yMin;
  const segments = Math.max(1, Math.ceil(length / 12));
  for (let i = 0; i < segments; i++) {
    const t0 = i / segments;
    const t1 = (i + 1) / segments;
    const a0 = alongS ? sMin + (sMax - sMin) * t0 : yMin + (yMax - yMin) * t0;
    const a1 = alongS ? sMin + (sMax - sMin) * t1 : yMin + (yMax - yMin) * t1;
    const rect = alongS
      ? { sMin: a0, sMax: a1, yMin, yMax }
      : { sMin, sMax, yMin: a0, yMax: a1 };
    batch.addCurvedPrism({ ...rect, base: 0, height: WALL_SILL, colorRgb: PLINTH_RGB });
    batch.addCurvedPrism({
      ...rect,
      base: WALL_SILL,
      height: WALL_H - WALL_SILL - WALL_CAP,
      colorRgb: WALL_RGB[i % WALL_RGB.length],
    });
  }
  const rect = { sMin, sMax, yMin, yMax };
  batch.addCurvedPrism({
    ...rect,
    base: WALL_H - WALL_CAP,
    height: WALL_CAP,
    colorRgb: CAP_RGB,
  });
  obstacles.push(obstacleFromPrism({ ...rect, base: 0, height: WALL_H }));
}

function addGatePylon(batch, obstacles, sMin, sMax, yMin, yMax) {
  batch.addCurvedPrism({ sMin, sMax, yMin, yMax, base: 0, height: 0.6, colorRgb: PLINTH_RGB });
  batch.addCurvedPrism({ sMin, sMax, yMin, yMax, base: 0.6, height: 5.5, colorRgb: WALL_RGB[1] });
  batch.addCurvedPrism({ sMin, sMax, yMin, yMax, base: 6.1, height: 0.5, colorRgb: CAP_RGB });
  obstacles.push(obstacleFromPrism({ sMin, sMax, yMin, yMax, base: 0, height: 6.6 }));
}

// ---------------------------------------------------------------------------
// Stadium build

export function createStadium(parent) {
  const group = new THREE.Group();
  group.name = "new_dawn_stadium";
  const obstacles = [];
  const structures = createFaceBatch({ withColor: true, withUv: false });

  // Paved approach lane, SW gate plaza, and the pitch-side concourse ring.
  const paving = createFaceBatch();
  for (const { minS, maxS, minY, maxY } of [STADIUM_APPROACH, STADIUM_GATE_PLAZA]) {
    paving.addCurvedPatch(minS, maxS, minY, maxY, 0.025);
  }
  // Adjacent patches meet edge-to-edge so corners do not z-fight.
  paving.addCurvedPatch(120, 206, 703, 710, 0.025);
  paving.addCurvedPatch(102, 120, 704, 710, 0.025);
  paving.addCurvedPatch(102, 108, 710, 752, 0.025);
  paving.addCurvedPatch(200, 206, 710, 752, 0.025);
  paving.addCurvedPatch(102, 206, 752, 758, 0.025);
  group.add(paving.toMesh(new THREE.MeshLambertMaterial({ color: 0x8a857a }), "stadium_concourse"));

  // Solid boundary, with the southwest corner deliberately open.
  addWall(structures, obstacles, 121, EAST, SOUTH, SOUTH + WALL_T);
  addWall(structures, obstacles, WEST, EAST, NORTH - WALL_T, NORTH);
  addWall(structures, obstacles, EAST - WALL_T, EAST, SOUTH + WALL_T, NORTH - WALL_T);
  addWall(structures, obstacles, WEST, WEST + WALL_T, 704, NORTH - WALL_T);
  addGatePylon(structures, obstacles, 118, 121, 690, 693.5);
  addGatePylon(structures, obstacles, 80, 83, 701, 704);

  // Terraced stands and top walks, batched with the walls.
  const seatPads = [];
  const seatBacks = [];
  const pushSeatPair = (pad, back, base, hex) => {
    seatPads.push({ ...pad, base, lz: SEAT_PAD_HEIGHT / 2, sz: SEAT_PAD_HEIGHT, hex });
    seatBacks.push({ ...back, base: base + SEAT_PAD_HEIGHT, lz: SEAT_BACK_HEIGHT / 2, sz: SEAT_BACK_HEIGHT, hex });
  };
  const addSeatBank = (alongY, runStart, runEnd, pad, back, base) => {
    const lo = runStart - SEAT_HALF_WIDTH;
    const hi = runEnd + SEAT_HALF_WIDTH;
    const addBox = (center, depth, bottom, height) => {
      const d0 = center - depth / 2;
      const d1 = center + depth / 2;
      const rect = alongY
        ? { sMin: lo, sMax: hi, yMin: d0, yMax: d1 }
        : { sMin: d0, sMax: d1, yMin: lo, yMax: hi };
      obstacles.push(obstacleFromPrism({ ...rect, base: bottom, height }));
    };
    addBox(pad, SEAT_PAD_DEPTH, base, SEAT_PAD_HEIGHT);
    addBox(back, SEAT_BACK_DEPTH, base + SEAT_PAD_HEIGHT, SEAT_BACK_HEIGHT);
  };

  STANDS.forEach((stand, standIndex) => {
    const depthAxis = stand.depthAxis;
    for (let i = 0; i < stand.rows; i++) {
      const near = stand.inner + stand.dir * i * TREAD;
      const far = stand.inner + stand.dir * (i + 1) * TREAD;
      const d0 = Math.min(near, far);
      const d1 = Math.max(near, far);
      const height = (i + 1) * RISE;
      const rect = depthAxis === "y"
        ? { sMin: stand.longMin, sMax: stand.longMax, yMin: d0, yMax: d1 }
        : { sMin: d0, sMax: d1, yMin: stand.longMin, yMax: stand.longMax };
      structures.addCurvedPrism({
        ...rect,
        base: 0,
        height,
        colorRgb: TIER_RGB[i % TIER_RGB.length],
      });
      obstacles.push(obstacleFromPrism({ ...rect, base: 0, height }));

      // Seats sit toward the outer edge of each tread; the aisle stays clear.
      const longMin = stand.longMin + 0.6;
      const longMax = stand.longMax - 0.6;
      const depthCenter = far - stand.dir * 0.3;
      const backCenter = far - stand.dir * 0.06;
      let runStart;
      let runEnd;
      for (let p = longMin; p <= longMax; p += 1.0) {
        if (p > stand.aisleMin - SEAT_HALF_WIDTH && p < stand.aisleMax + SEAT_HALF_WIDTH) {
          if (runStart !== undefined) {
            addSeatBank(depthAxis === "y", runStart, runEnd, depthCenter, backCenter, height);
            runStart = undefined;
          }
          continue;
        }
        runStart ??= p;
        runEnd = p;
        const hex = SEAT_HEX[(i + standIndex) % SEAT_HEX.length];
        if (depthAxis === "y") {
          pushSeatPair(
            { s: p, y: depthCenter, sx: SEAT_HALF_WIDTH * 2, sy: SEAT_PAD_DEPTH },
            { s: p, y: backCenter, sx: SEAT_HALF_WIDTH * 2, sy: SEAT_BACK_DEPTH },
            height,
            hex,
          );
        } else {
          pushSeatPair(
            { s: depthCenter, y: p, sx: SEAT_PAD_DEPTH, sy: SEAT_HALF_WIDTH * 2 },
            { s: backCenter, y: p, sx: SEAT_BACK_DEPTH, sy: SEAT_HALF_WIDTH * 2 },
            height,
            hex,
          );
        }
      }
      // The gaps between adjacent seats are narrower than the player.
      if (runStart !== undefined) {
        addSeatBank(depthAxis === "y", runStart, runEnd, depthCenter, backCenter, height);
      }
    }

    const walkRect = depthAxis === "y"
      ? {
        sMin: stand.longMin,
        sMax: stand.longMax,
        yMin: Math.min(stand.walkMin, stand.walkMax),
        yMax: Math.max(stand.walkMin, stand.walkMax),
      }
      : {
        sMin: Math.min(stand.walkMin, stand.walkMax),
        sMax: Math.max(stand.walkMin, stand.walkMax),
        yMin: stand.longMin,
        yMax: stand.longMax,
      };
    structures.addCurvedPrism({
      ...walkRect,
      base: 0,
      height: stand.walkHeight,
      colorRgb: WALK_RGB,
    });
    obstacles.push(
      obstacleFromPrism({ ...walkRect, base: 0, height: stand.walkHeight }),
    );
  });

  // Low advertising boards along the south touchline, with a clear tee gate.
  for (const [s0, s1] of [[120, 144], [156, 200]]) {
    for (let s = s0; s < s1; s += 5) {
      const sEnd = Math.min(s1, s + 5);
      const color = BOARD_RGB[Math.floor(s / 5) % BOARD_RGB.length];
      structures.addCurvedPrism({
        sMin: s, sMax: sEnd, yMin: 709.55, yMax: 709.85,
        base: 0, height: 1.02, colorRgb: color,
      });
      structures.addCurvedPrism({
        sMin: s, sMax: sEnd, yMin: 709.5, yMax: 709.9,
        base: 1.02, height: 0.08, colorRgb: CAP_RGB,
      });
      obstacles.push(
        obstacleFromPrism({ sMin: s, sMax: sEnd, yMin: 709.5, yMax: 709.9, base: 0, height: 1.1 }),
      );
    }
  }

  const structureMesh = structures.toMesh(
    new THREE.MeshLambertMaterial({ vertexColors: true }),
    "stadium_structures",
  );
  if (structureMesh) {
    structureMesh.castShadow = true;
    structureMesh.receiveShadow = true;
    group.add(structureMesh);
  }

  // Pitch and markings.
  addTexturedHullPatch(
    group,
    createPitchMaterial(),
    STADIUM_PITCH.sMin,
    STADIUM_PITCH.sMax,
    STADIUM_PITCH.yMin,
    STADIUM_PITCH.yMax,
    TURF_H,
    "stadium_pitch",
    46,
  );

  // Batched seating: one instanced seat pad mesh, one instanced backrest mesh.
  const boxGeometry = new THREE.BoxGeometry(1, 1, 1);
  const seatMaterial = new THREE.MeshLambertMaterial({ color: 0xffffff });
  const buildInstances = (entries, geometry, material, name, shadow) => {
    if (entries.length === 0) return null;
    const mesh = new THREE.InstancedMesh(geometry, material, entries.length);
    for (let i = 0; i < entries.length; i++) {
      const e = entries[i];
      setPropMatrix(_matrix, e.s, e.y, e.base, 0, 0, 0, e.lz, e.sx, e.sy, e.sz);
      mesh.setMatrixAt(i, _matrix);
      mesh.setColorAt(i, _color.setHex(e.hex));
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.name = name;
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  buildInstances(seatPads, boxGeometry, seatMaterial, "stadium_seats", true);
  buildInstances(seatBacks, boxGeometry, seatMaterial, "stadium_seatbacks", true);

  // Goals.
  const goalMaterial = new THREE.MeshLambertMaterial({ color: 0xf4f6f0 });
  const buildGoal = (goalS) => {
    const side = goalS < 154 ? -1 : 1;
    const postY = 3.66;
    for (const y of [731 - postY, 731 + postY]) {
      addSurfaceBox(group, goalMaterial, goalS, y, 0.12, 0.12, 2.44, 0);
      obstacles.push(
        obstacleFromPrism({ sMin: goalS - 0.08, sMax: goalS + 0.08, yMin: y - 0.08, yMax: y + 0.08, base: 0, height: 2.44 }),
      );
    }
    addSurfaceBox(group, goalMaterial, goalS, 731, 0.12, postY * 2 + 0.12, 0.12, 2.44);
    obstacles.push(obstacleFromPrism({
      sMin: goalS - 0.06, sMax: goalS + 0.06,
      yMin: 731 - postY - 0.06, yMax: 731 + postY + 0.06,
      base: 2.44, height: 0.12,
    }));
    const backS = goalS + side * 1.8;
    addSurfaceBox(group, goalMaterial, backS, 731, 0.06, postY * 2 + 0.12, 0.06, 0);
    for (const y of [731 - postY, 731 + postY]) {
      addSurfaceBox(group, goalMaterial, goalS + side * 0.9, y, 1.8, 0.06, 0.06, 0);
    }
  };
  buildGoal(108.35);
  buildGoal(199.65);

  // Facade signs: main boards and the west-gate pair.
  const signMaterial = createStadiumSignMaterial();
  const signBatch = createFaceBatch({ withColor: false, withUv: true });
  signBatch.addWallPanel({
    side: "south",
    sMin: 150, sMax: 190, yMin: 690, yMax: 690 + WALL_T,
    base: 2.2, height: 2.0, offset: 0.08, tileH: 2.0, uMin: 0, uMax: 1,
  });
  signBatch.addWallPanel({
    side: "west",
    sMin: 80, sMax: 80 + WALL_T, yMin: 720, yMax: 752,
    base: 2.2, height: 2.0, offset: 0.08, tileH: 2.0, uMin: 0, uMax: 1,
  });
  const signMesh = signBatch.toMesh(signMaterial, "stadium_facade_signs");
  if (signMesh) group.add(signMesh);

  const gateMaterial = createGateSignMaterial();
  const gateBatch = createFaceBatch({ withColor: false, withUv: true });
  gateBatch.addWallPanel({
    side: "west",
    sMin: 80, sMax: 80 + WALL_T, yMin: 704, yMax: 716,
    base: 2.2, height: 1.8, offset: 0.08, tileH: 1.8, uMin: 0, uMax: 1,
  });
  gateBatch.addWallPanel({
    side: "south",
    sMin: 122, sMax: 142, yMin: 690, yMax: 690 + WALL_T,
    base: 2.2, height: 1.8, offset: 0.08, tileH: 1.8, uMin: 0, uMax: 1,
  });
  const gateMesh = gateBatch.toMesh(gateMaterial, "stadium_gate_signs");
  if (gateMesh) group.add(gateMesh);

  // Scoreboard above the north wall, facing the pitch.
  addOrientedPanel(
    group,
    createScoreboardMaterial(),
    surfacePos(163 / RADIUS, 768.9, 6.9),
    "south",
    16,
    4.2,
  ).name = "stadium_scoreboard";

  // Floodlight pylons.
  const pylonSpots = [
    { s: 217, y: 694, base: 1.4 },
    { s: 217, y: 766, base: 1.4 },
    { s: 83, y: 766, base: 2.4 },
    { s: 83, y: 699, base: 0 },
  ];
  const poleGeometry = new THREE.CylinderGeometry(0.24, 0.34, 1, 8);
  const poleMaterial = new THREE.MeshLambertMaterial({ color: 0x2b3338 });
  const poles = new THREE.InstancedMesh(poleGeometry, poleMaterial, pylonSpots.length);
  poles.name = "stadium_floodlight_poles";
  const armGeometry = new THREE.BoxGeometry(1, 1, 1);
  const arms = new THREE.InstancedMesh(armGeometry, poleMaterial, pylonSpots.length);
  arms.name = "stadium_floodlight_arms";
  const lampMaterial = new THREE.MeshBasicMaterial({ color: 0xfff1c0 });
  const lamps = new THREE.InstancedMesh(armGeometry, lampMaterial, pylonSpots.length * 3);
  lamps.name = "stadium_floodlights";
  const yAxis = new THREE.Vector3(0, 1, 0);
  let lampIndex = 0;
  pylonSpots.forEach((spot, i) => {
    const theta = spot.s / RADIUS;
    const up = new THREE.Vector3(-Math.sin(theta), 0, Math.cos(theta));
    _quat.setFromUnitVectors(yAxis, up);
    _pos.copy(surfacePos(theta, spot.y, spot.base + 6.5));
    _scale.set(1, 13, 1);
    _matrix.compose(_pos, _quat, _scale);
    poles.setMatrixAt(i, _matrix);

    setPropMatrixInTable(arms, i, spot.s, spot.y, spot.base + 12.7, 2.6, 0.18, 0.18);
    for (let k = -1; k <= 1; k++) {
      setPropMatrixInTable(
        lamps,
        lampIndex++,
        spot.s + k * 0.9,
        spot.y,
        spot.base + 12.15,
        0.45,
        0.32,
        0.3,
      );
    }
    obstacles.push(
      obstacleFromPrism({
        sMin: spot.s - 0.35,
        sMax: spot.s + 0.35,
        yMin: spot.y - 0.35,
        yMax: spot.y + 0.35,
        base: spot.base,
        height: 13,
      }),
    );
  });
  for (const mesh of [poles, arms, lamps]) {
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh !== lamps) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
    group.add(mesh);
  }

  // Straight painted aim line, tee ring, predicted trace, and landing mark.
  addTexturedHullPatch(
    group,
    createAimLineMaterial(),
    149.2,
    150.8,
    STADIUM_TEE.y,
    STADIUM_TEE.y + 36,
    0.045,
    "stadium_aim_line",
    12,
  );

  const teeRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.55, 0.06, 8, 24),
    new THREE.MeshBasicMaterial({ color: 0xffc247 }),
  );
  teeRing.name = "stadium_tee_ring";
  teeRing.position.copy(surfacePos(TEE_THETA, STADIUM_TEE.y, 0.05));
  teeRing.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(-Math.sin(TEE_THETA), 0, Math.cos(TEE_THETA)),
  );
  group.add(teeRing);

  const impact = sampleBallFlight({}, BALL_FLIGHT_TIME);
  const impactS = impact.theta * RADIUS;

  // Show the predicted arc so the ball's flight can be followed from the tee.
  const arcSegments = 36;
  const arcPositions = new Float32Array((arcSegments + 1) * 3);
  for (let i = 0; i <= arcSegments; i++) {
    sampleBallFlight(_sample, (BALL_FLIGHT_TIME * i) / arcSegments);
    const r = RADIUS - _sample.height;
    arcPositions[i * 3] = r * Math.sin(_sample.theta);
    arcPositions[i * 3 + 1] = _sample.y;
    arcPositions[i * 3 + 2] = -r * Math.cos(_sample.theta);
  }
  const arcGeometry = new THREE.BufferGeometry();
  arcGeometry.setAttribute("position", new THREE.BufferAttribute(arcPositions, 3));
  const arcLine = new THREE.Line(
    arcGeometry,
    new THREE.LineBasicMaterial({ color: 0xffce62, transparent: true, opacity: 0.8 }),
  );
  arcLine.name = "stadium_ball_trace";
  group.add(arcLine);

  const landingRing = new THREE.Mesh(
    new THREE.TorusGeometry(1.1, 0.09, 8, 32),
    new THREE.MeshBasicMaterial({ color: 0xffb23f }),
  );
  landingRing.name = "stadium_landing_ring";
  const landingTheta = impact.theta;
  const landingR = RADIUS - 0.06;
  landingRing.position.set(
    landingR * Math.sin(landingTheta),
    impact.y,
    -landingR * Math.cos(landingTheta),
  );
  landingRing.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(-Math.sin(landingTheta), 0, Math.cos(landingTheta)),
  );
  group.add(landingRing);

  addTexturedHullPatch(
    group,
    createLabelMaterial(impactS - STADIUM_TEE.s),
    impactS + 2.4,
    impactS + 9.4,
    impact.y - 1.2,
    impact.y + 0.4,
    0.05,
    "stadium_landing_label",
    6,
  );

  // Public physics board beside the tee, facing the kicker.
  const boardMaterial = createDriftBoardMaterial();
  const board = addOrientedPanel(
    group,
    boardMaterial,
    surfacePos(145 / RADIUS, 717, 1.55),
    "east",
    2.8,
    1.4,
  );
  board.name = "stadium_drift_board";
  const postMaterial = new THREE.MeshLambertMaterial({ color: 0x24302f });
  addSurfaceBox(group, postMaterial, 144.85, 716.1, 0.08, 0.08, 1.55, 0);
  addSurfaceBox(group, postMaterial, 144.85, 717.9, 0.08, 0.08, 1.55, 0);
  obstacles.push(
    obstacleFromPrism({
      sMin: 144.7,
      sMax: 145.1,
      yMin: 715.8,
      yMax: 718.2,
      base: 0,
      height: 2.1,
    }),
  );

  // Ball and dynamic group.
  const dynamic = new THREE.Group();
  dynamic.name = "stadium_ball_dynamic";
  dynamic.userData.atmosphereDynamic = true;
  const ballMesh = new THREE.Mesh(
    new THREE.SphereGeometry(BALL_RADIUS, 18, 12),
    new THREE.MeshLambertMaterial({ map: createBallTexture() }),
  );
  ballMesh.name = "stadium_ball";
  ballMesh.castShadow = false;
  dynamic.add(ballMesh);
  group.add(dynamic);

  const ball = createStadiumBall();

  const placeBall = (theta, y, height) => {
    const r = RADIUS - height;
    _pos.set(r * Math.sin(theta), y, -r * Math.cos(theta));
    ballMesh.position.copy(_pos);
  };
  placeBall(TEE_THETA, STADIUM_TEE.y, STADIUM_TEE.height);

  const isEligible = (state) =>
    !!state &&
    state.grounded === true &&
    state.traversalMode === "walk" &&
    Math.abs(state.height) <= 0.35 &&
    horizontalDistance(
      state.theta,
      state.y,
      TEE_THETA,
      STADIUM_TEE.y,
      0,
    ) <= STADIUM_TEE.range;

  function getPrompt(state) {
    if (ball.getPhase() !== "ready" || !isEligible(state)) return null;
    return "Kick the match ball";
  }

  function interact(state) {
    return isEligible(state) && ball.kick();
  }

  function update(dt) {
    if (!ball.update(dt)) return;
    ball.getSample(_sample);
    placeBall(_sample.theta, _sample.y, _sample.height);
  }

  parent.add(group);
  return { obstacles, getPrompt, interact, update };
}

// setPropMatrix uses an absolute local height (lz), which suits instanced props
// whose base is the hull surface.
function setPropMatrixInTable(mesh, index, s, y, base, sx, sy, sz) {
  setPropMatrix(_matrix, s, y, base, 0, 0, 0, sz * 0.5, sx, sy, sz);
  mesh.setMatrixAt(index, _matrix);
}
