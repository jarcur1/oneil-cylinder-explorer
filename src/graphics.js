import * as THREE from "three";

// Choose once, before WebGL context creation. No quality changes on camera
// switches: the drone and Lens can magnify otherwise distant geometry.
export const graphicsPresets = Object.freeze({
  performance: Object.freeze({
    id: "performance", maxDpr: 1, antialias: false, shadowSize: 1024, contactSize: 32,
    occlusionSize: 512, bloom: false, reflections: false, simplePlants: true,
  }),
  high: Object.freeze({
    id: "high", maxDpr: 1.75, antialias: true, shadowSize: 2048, contactSize: 64,
    occlusionSize: 1024, bloom: true, reflections: true, simplePlants: false,
  }),
  cinematic: Object.freeze({
    id: "cinematic", maxDpr: 2, antialias: true, shadowSize: 2048, contactSize: 64,
    occlusionSize: 2048, bloom: true, reflections: true, simplePlants: false,
  }),
});

export function graphicsSettings(search) {
  const params = new URLSearchParams(search);
  // Published review URLs can isolate the pre-pilot lighting.
  const requested = params.get("graphics") ?? params.get("meridian");
  const graphics = Object.hasOwn(graphicsPresets, requested) ? graphicsPresets[requested] : graphicsPresets.high;
  return { graphics, pilotLighting: params.get("meridian") !== "off" };
}

export function sizeRenderer(renderer, graphics, width, height, dpr) {
  renderer.setDrawingBufferSize(width, height, Math.min(dpr, graphics.maxDpr));
  renderer.domElement.style.width = `${width}px`;
  renderer.domElement.style.height = `${height}px`;
}

export function createRenderer(graphics, width, height, dpr) {
  const renderer = new THREE.WebGLRenderer({ antialias: graphics.antialias, powerPreference: "high-performance" });
  sizeRenderer(renderer, graphics, width, height, dpr);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;
  return renderer;
}
