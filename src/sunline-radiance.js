import * as THREE from "three";
import { LENGTH } from "./habitat.js";
import { SERVICE_MODULE_INDEX, SUNLINE_MODULE_COUNT, SUNLINE_MODULE_LENGTH } from "./sunline-layout.js";

// One depth-tested ribbon per section. Face the active camera about the axis,
// not its gaze: looking along the line must not turn it into a luminous wall.
function makeCorona(wide) {
  const material = new THREE.MeshBasicMaterial({
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
    fog: false, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true,
  });
  material.onBeforeCompile = (shader) => {
    shader.vertexShader = `varying vec2 corona;\n` + shader.vertexShader.replace(
      "#include <begin_vertex>", `
        float radius = length(cameraPosition.xz);
        vec2 right = vec2(cameraPosition.z, -cameraPosition.x) / max(radius, 0.001);
        vec3 transformed = vec3(right.x * position.x, position.y, right.y * position.x);
        corona = vec2(position.x, uv.y);
      `);
    shader.fragmentShader = `varying vec2 corona;\n` + shader.fragmentShader.replace(
      "#include <color_fragment>", `
        float d = abs(corona.x);
        float skirt = max(0.0, 1.0 - d / ${wide ? "28.0" : "10.0"});
        float edge = smoothstep(0.0, 0.045, min(corona.y, 1.0 - corona.y));
        float air = smoothstep(10.0, 70.0, length(cameraPosition.xz));
        diffuseColor.a *= edge * air * (1.6 * exp(-0.32 * d) + 0.78 * skirt * skirt);
      `);
  };
  material.customProgramCacheKey = () => `axial-corona-${wide}`;
  return material;
}

export function addRadiance(parent, graphics) {
  const length = SUNLINE_MODULE_LENGTH;
  const body = new THREE.CylinderGeometry(1.6, 1.6, length, 24);
  const ribbon = new THREE.PlaneGeometry(graphics.bloom ? 56 : 20, length);
  const lit = new THREE.MeshBasicMaterial({ toneMapped: false });
  // Ceramic separators between emitter cells. Filter them out once they
  // become subpixel so they don't shimmer in a moving or magnified view.
  lit.onBeforeCompile = (shader) => {
    shader.vertexShader = `varying float cell;\n` + shader.vertexShader.replace(
      "#include <begin_vertex>", `#include <begin_vertex>
        cell = uv.y * 24.0;
      `);
    shader.fragmentShader = `varying float cell;\n` + shader.fragmentShader.replace(
      "#include <color_fragment>", `#include <color_fragment>
        float footprint = fwidth(cell);
        float seam = abs(fract(cell + 0.5) - 0.5);
        float collar = 1.0 - smoothstep(0.007, 0.014 + footprint, seam);
        diffuseColor.rgb *= 1.0 - 0.8 * collar * (1.0 - smoothstep(0.015, 0.06, footprint));
      `);
  };
  const dark = new THREE.MeshLambertMaterial({ color: 0x273540 });
  const halo = makeCorona(graphics.bloom);
  let serviceCore, serviceHalo;
  for (let i = 0; i < SUNLINE_MODULE_COUNT; i++) {
    const core = new THREE.Mesh(body, lit);
    const glow = new THREE.Mesh(ribbon, halo);
    // Light in the air is not a solid occluder. The unrotated ribbon is
    // only a shader carrier; aim and sightline rays should hit the hardware.
    glow.raycast = THREE.Object3D.prototype.raycast;
    core.name = `sunline_core_${i}`;
    glow.name = `sunline_glow_${i}`;
    core.position.y = glow.position.y = -(LENGTH - 8) / 2 + length * (i + 0.5);
    parent.add(core, glow);
    if (i === SERVICE_MODULE_INDEX) {
      serviceCore = core;
      serviceHalo = glow;
    }
  }
  return {
    setOnline(online) {
      serviceCore.material = online ? lit : dark;
      serviceHalo.visible = online;
    },
    setLighting(light) {
      lit.color.setHex(light.coreColor);
      halo.color.setHex(light.haloColor);
      halo.opacity = light.haloOpacity;
    },
  };
}
