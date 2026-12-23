import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import {
  SPINE_THETA,
  AXIAL_HEIGHT,
  SERVICE_MODULE_Y,
} from "./sunline-layout.js";
import { surfacePos, surfaceUp } from "./surface.js";

// Rider eye position on the axial trolley stopped at SL-02:
// surfacePos(SPINE_THETA, SERVICE_MODULE_Y, AXIAL_HEIGHT + EYE_HEIGHT) = (0, SERVICE_MODULE_Y, 8.3).
const RIDER_EYE = new THREE.Vector3(0, SERVICE_MODULE_Y, 8.3);

// Mounted on the corridor's west side well inside the sloped radial glass (SPINE_THETA + 0.21)
// and clear of both the trolley body (x in [-1.1, +1.1]) and twin guide rails (x = ±0.6).
const PANEL_THETA = SPINE_THETA + 0.168;
const PANEL_HEIGHT = AXIAL_HEIGHT + 1.48;

const PANEL_WIDTH = 1.36;
const PANEL_FACE_WIDTH = 1.12;
const PANEL_FACE_HEIGHT = 0.45;
const PANEL_FACE_Y = 0.265;
const FACE_CANVAS_W = 1024;
const FACE_CANVAS_H = 384;

const BAY_CENTER_Y = -0.23;
const LAMP_X = 0.444;
const LAMP_Y = 0.378;

const PHASE_META = {
  available: { lamp: 0xffb432, status: "Online", hint: "Isolate at either endcap", step: 0 },
  isolated: { lamp: 0xff6651, status: "Isolated", hint: "[E] Install spare emitter", step: 1 },
  replaced: { lamp: 0x59cfff, status: "Installed", hint: "Restore at either endcap", step: 2 },
  complete: { lamp: 0x65efac, status: "Restored", hint: "Greenway feed online", step: 3 },
};

function makeBox(w, h, d, x, y, z, rotation = 0) {
  const geo = new THREE.BoxGeometry(w, h, d);
  if (rotation) geo.rotateZ(rotation);
  return geo.translate(x, y, z);
}

function makeCylinder(rt, rb, len, segs, axis, x = 0, y = 0, z = 0) {
  const geo = new THREE.CylinderGeometry(rt, rb, len, segs);
  if (axis === "x") geo.rotateZ(Math.PI / 2);
  else if (axis === "z") geo.rotateX(Math.PI / 2);
  if (x || y || z) geo.translate(x, y, z);
  return geo;
}

function paintFaceplate(ctx, meta) {
  const accent = `#${meta.lamp.toString(16).padStart(6, "0")}`;
  ctx.fillStyle = "#0b1925";
  ctx.fillRect(0, 0, FACE_CANVAS_W, FACE_CANVAS_H);
  ctx.fillStyle = "#dfc89e";
  ctx.font = "bold 90px system-ui";
  ctx.fillText("SL-02", 40, 108);
  ctx.font = "bold 34px system-ui";
  ctx.fillText("EMITTER BAY", 365, 78);
  ctx.fillStyle = accent;
  ctx.fillRect(40, 140, 944, 6);
  ctx.font = "bold 76px system-ui";
  ctx.fillText(meta.status.toUpperCase(), 40, 240);
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i < meta.step ? accent : "#385165";
    ctx.fillRect(760 + i * 78, 195, 62, 28);
  }
  ctx.fillStyle = "#fcf6e4";
  ctx.font = "600 56px system-ui";
  ctx.fillText(meta.hint, 40, 332, 944);
}

function buildChassisGeometry() {
  return mergeGeometries([
    // Main back plate spanning full cabinet behind faceplate and recessed bay
    makeBox(PANEL_WIDTH, 1.08, 0.045, 0, 0, -0.0775),
    // Outer top, bottom, left, right beveled frame walls creating the recessed cavity
    makeBox(PANEL_WIDTH, 0.05, 0.164, 0, 0.515, -0.018),
    makeBox(PANEL_WIDTH, 0.08, 0.164, 0, -0.5, -0.018),
    makeBox(0.12, 1.08, 0.164, -0.62, 0, -0.018),
    makeBox(0.12, 1.08, 0.164, 0.62, 0, -0.018),
    // Upper recessed faceplate backing shelf
    makeBox(PANEL_FACE_WIDTH, PANEL_FACE_HEIGHT, 0.115, 0, PANEL_FACE_Y, 0.0025),
    // Interior horizontal structural ribs inside the empty cartridge bay
    makeBox(1.08, 0.03, 0.016, 0, -0.11, -0.047),
    makeBox(1.08, 0.03, 0.016, 0, BAY_CENTER_Y, -0.047),
    makeBox(1.08, 0.03, 0.016, 0, -0.35, -0.047),
  ]);
}

function buildTrimGeometry() {
  const lampRing = new THREE.TorusGeometry(0.048, 0.01, 10, 24);
  lampRing.translate(LAMP_X, LAMP_Y, 0.078);

  return mergeGeometries([
    // Perimeter satin champagne bezel framing header and cartridge bay
    makeBox(1.24, 0.022, 0.024, 0, 0.501, 0.074),
    makeBox(1.24, 0.022, 0.024, 0, -0.471, 0.074),
    makeBox(0.022, 0.994, 0.024, -0.571, 0.015, 0.074),
    makeBox(0.022, 0.994, 0.024, 0.571, 0.015, 0.074),
    // Machined center horizontal ledge separating header faceplate from bay cavity
    makeBox(1.24, 0.04, 0.098, 0, 0.02, 0.039),
    // Twin vertical cartridge guide rails inside bay
    makeBox(0.024, 0.43, 0.072, -0.445, BAY_CENTER_Y, -0.008),
    makeBox(0.024, 0.43, 0.072, 0.445, BAY_CENTER_Y, -0.008),
    // Left & right contact sockets receiving emitter terminal caps (inner face x = ±0.425)
    makeBox(0.03, 0.14, 0.07, -0.44, BAY_CENTER_Y, 0.026),
    makeBox(0.03, 0.14, 0.07, 0.44, BAY_CENTER_Y, 0.026),
    // Twin cradle saddles supporting the cartridge barrel at y = -0.290
    makeBox(0.06, 0.06, 0.088, -0.27, -0.32, 0.018),
    makeBox(0.06, 0.06, 0.088, 0.27, -0.32, 0.018),
    // Center latch clamp bars (upper & lower lip) and lower pull yoke
    makeBox(0.18, 0.026, 0.032, 0, -0.018, 0.066),
    makeBox(0.18, 0.026, 0.032, 0, -0.442, 0.066),
    makeBox(0.24, 0.022, 0.03, 0, -0.502, 0.082),
    // 4 corner hex socket bosses
    makeCylinder(0.022, 0.022, 0.02, 6, "z", -0.625, 0.485, 0.072),
    makeCylinder(0.022, 0.022, 0.02, 6, "z", 0.625, 0.485, 0.072),
    makeCylinder(0.022, 0.022, 0.02, 6, "z", -0.625, -0.465, 0.072),
    makeCylinder(0.022, 0.022, 0.02, 6, "z", 0.625, -0.465, 0.072),
    // Status lamp bezel collar ring
    lampRing,
  ]);
}

function buildMarkersGeometry() {
  return mergeGeometries([
    // Left alignment chevron pointing inward toward cartridge axis
    makeBox(0.085, 0.022, 0.016, -0.505, BAY_CENTER_Y + 0.028, 0.068, -0.62),
    makeBox(0.085, 0.022, 0.016, -0.505, BAY_CENTER_Y - 0.028, 0.068, 0.62),
    // Right alignment chevron pointing inward toward cartridge axis
    makeBox(0.085, 0.022, 0.016, 0.505, BAY_CENTER_Y + 0.028, 0.068, 0.62),
    makeBox(0.085, 0.022, 0.016, 0.505, BAY_CENTER_Y - 0.028, 0.068, -0.62),
    // Bottom center keyway datum marker
    makeBox(0.044, 0.044, 0.018, 0, -0.442, 0.088, Math.PI / 4),
    // Top latch release indicator tab
    makeBox(0.072, 0.018, 0.018, 0, -0.018, 0.088),
    // Side interlock marker bars on outer bay cheeks
    makeBox(0.028, 0.16, 0.016, -0.625, BAY_CENTER_Y, 0.07),
    makeBox(0.028, 0.16, 0.016, 0.625, BAY_CENTER_Y, 0.07),
    // 4 corner amber bumper pips
    makeBox(0.036, 0.036, 0.016, -0.648, 0.508, 0.07),
    makeBox(0.036, 0.036, 0.016, 0.648, 0.508, 0.07),
    makeBox(0.036, 0.036, 0.016, -0.648, -0.508, 0.07),
    makeBox(0.036, 0.036, 0.016, 0.648, -0.508, 0.07),
  ]);
}

function buildEmitterGeometry() {
  return mergeGeometries([
    // Primary quartz emitter barrel (aligned horizontally along local X)
    makeCylinder(0.06, 0.06, 0.66, 20, "x", 0, 0, 0),
    // Stepped endcap collars
    makeCylinder(0.08, 0.08, 0.058, 20, "x", -0.355, 0, 0),
    makeCylinder(0.08, 0.08, 0.058, 20, "x", 0.355, 0, 0),
    // Outer terminal contact pins seating into bay contact sockets (±0.425)
    makeCylinder(0.046, 0.046, 0.042, 16, "x", -0.404, 0, 0),
    makeCylinder(0.046, 0.046, 0.042, 16, "x", 0.404, 0, 0),
    // Precision cooling / restraint ribs along the barrel
    makeCylinder(0.072, 0.072, 0.02, 20, "x", -0.23, 0, 0),
    makeCylinder(0.072, 0.072, 0.02, 20, "x", -0.1, 0, 0),
    makeCylinder(0.072, 0.072, 0.02, 20, "x", 0.1, 0, 0),
    makeCylinder(0.072, 0.072, 0.02, 20, "x", 0.23, 0, 0),
    // Central retaining collar band
    makeCylinder(0.076, 0.076, 0.032, 20, "x", 0, 0, 0),
  ]);
}

export function createServicePanel(parent) {
  const panelGroup = new THREE.Group();
  panelGroup.name = "sunline_panel_sl02";
  panelGroup.position.copy(
    surfacePos(PANEL_THETA, SERVICE_MODULE_Y, PANEL_HEIGHT),
  );

  // Right-handed basis: local +Z faces exact rider eye (0, SERVICE_MODULE_Y, 8.3),
  // local +Y aligns with corridor local up (surfaceUp(SPINE_THETA) = (0, 0, -1)).
  const normal = new THREE.Vector3()
    .subVectors(RIDER_EYE, panelGroup.position)
    .normalize();
  const upHint = surfaceUp(SPINE_THETA);
  const right = new THREE.Vector3().crossVectors(upHint, normal).normalize();
  const up = new THREE.Vector3().crossVectors(normal, right).normalize();
  panelGroup.quaternion.setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(right, up, normal),
  );

  function addPart(name, geometry, material) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = `sunline_panel_${name}`;
    panelGroup.add(mesh);
    return mesh;
  }

  addPart("chassis", buildChassisGeometry(), new THREE.MeshStandardMaterial({
    color: 0x162436, metalness: 0.28, roughness: 0.38, emissive: 0x0a1320,
  }));
  addPart("trim", buildTrimGeometry(), new THREE.MeshStandardMaterial({
    color: 0xd6c096, metalness: 0.35, roughness: 0.34, emissive: 0x2a2318,
  }));
  addPart("markers", buildMarkersGeometry(), new THREE.MeshStandardMaterial({
    color: 0xf59e0b, metalness: 0.12, roughness: 0.36, emissive: 0x92400e,
  }));

  const canvas = document.createElement("canvas");
  canvas.width = FACE_CANVAS_W;
  canvas.height = FACE_CANVAS_H;
  const ctx = canvas.getContext("2d");
  const faceTexture = new THREE.CanvasTexture(canvas);
  faceTexture.colorSpace = THREE.SRGBColorSpace;
  const face = addPart("faceplate", new THREE.PlaneGeometry(PANEL_FACE_WIDTH, PANEL_FACE_HEIGHT),
    new THREE.MeshBasicMaterial({ map: faceTexture, toneMapped: false }));
  face.position.set(0, PANEL_FACE_Y, 0.068);
  const lamp = addPart("lamp", makeCylinder(0.041, 0.044, 0.03, 20, "z", LAMP_X, LAMP_Y, 0.082),
    new THREE.MeshBasicMaterial({ toneMapped: false }));
  const emitter = addPart("emitter", buildEmitterGeometry(), new THREE.MeshStandardMaterial({
    color: 0xfffbee, metalness: 0.1, roughness: 0.25,
  }));
  emitter.position.set(0, BAY_CENTER_Y, 0.028);
  parent.add(panelGroup);

  return {
    setPhase(phase) {
      const meta = PHASE_META[phase];
      paintFaceplate(ctx, meta);
      faceTexture.needsUpdate = true;
      lamp.material.color.setHex(meta.lamp);
      emitter.visible = phase === "replaced" || phase === "complete";
      emitter.material.emissive.setHex(phase === "complete" ? 0xfff2c6 : 0x38bdf8);
    },
  };
}
