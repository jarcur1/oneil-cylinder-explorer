import * as THREE from "three";
import { RADIUS } from "./habitat.js";
import { DISTRICT_BOUNDS } from "./district-layout.js";

const TRANSITION_DURATION = 1.2;
const CACHE_KEY = "district-lighting-v1";
const DIR_LIGHT_INFO_SNIPPET =
  "getDirectionalLightInfo( directionalLight, directLight );";

function isSupportedLitMaterial(mat) {
  return Boolean(
    mat &&
      (mat.isMeshStandardMaterial ||
        mat.isMeshPhysicalMaterial ||
        mat.isMeshLambertMaterial ||
        mat.isMeshPhongMaterial),
  );
}

function buildLightsBeginChunk() {
  const base = THREE.ShaderChunk.lights_fragment_begin;
  if (!base || !base.includes(DIR_LIGHT_INFO_SNIPPET)) {
    throw new Error(
      "Unsupported Three.js lights_fragment_begin chunk layout for district lighting.",
    );
  }
  const innerMaskStart = Math.max(20, RADIUS - 80);
  const innerMaskEnd = Math.max(innerMaskStart + 20, RADIUS - 60);
  const outerMaskStart = RADIUS + 0.1;
  const outerMaskEnd = RADIUS + 1.0;
  const expanded = base.replace(
    DIR_LIGHT_INFO_SNIPPET,
    `${DIR_LIGHT_INFO_SNIPPET}\n\t\tdirectLight.color *= districtDaylightFactor;`,
  );
  return /* glsl */ `
vec3 districtDaylightFactor = vec3(1.0);
if (uDistrictEmergency > 0.0) {
  float districtRadial = length(vDistrictWorldPos.xz);
  float districtS = districtRadial > 0.001 ? atan(vDistrictWorldPos.x, -vDistrictWorldPos.z) * ${RADIUS.toFixed(1)} : 0.0;
  vec2 districtOutside = max(
    vec2(${DISTRICT_BOUNDS.minS.toFixed(1)} - districtS, ${DISTRICT_BOUNDS.minY.toFixed(1)} - vDistrictWorldPos.y),
    vec2(districtS - ${DISTRICT_BOUNDS.maxS.toFixed(1)}, vDistrictWorldPos.y - ${DISTRICT_BOUNDS.maxY.toFixed(1)})
  );
  float districtBoxMask = 1.0 - smoothstep(0.0, 14.0, length(max(districtOutside, 0.0)));
  float districtShellMask = smoothstep(${innerMaskStart.toFixed(1)}, ${innerMaskEnd.toFixed(1)}, districtRadial)
    * (1.0 - smoothstep(${outerMaskStart.toFixed(1)}, ${outerMaskEnd.toFixed(1)}, districtRadial));
  districtDaylightFactor = mix(vec3(1.0), vec3(0.045, 0.075, 0.12), districtBoxMask * districtShellMask * uDistrictEmergency);
}
${expanded}
#if defined( RE_IndirectDiffuse )
	irradiance *= districtDaylightFactor;
#endif
`;
}

const LIGHTS_FRAGMENT_BEGIN_PATCHED = buildLightsBeginChunk();

const WORLD_POS_VERTEX_PATCH = /* glsl */ `
#include <worldpos_vertex>
vec4 districtWorldPos = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	districtWorldPos = batchingMatrix * districtWorldPos;
#endif
#ifdef USE_INSTANCING
	districtWorldPos = instanceMatrix * districtWorldPos;
#endif
districtWorldPos = modelMatrix * districtWorldPos;
vDistrictWorldPos = districtWorldPos.xyz;
`;

export function createDistrictLighting(worldRoot, initialOnline, meridian) {
  const emergencyUniform = { value: initialOnline ? 0 : 1 };
  // Shared materials may occur both inside and outside the pilot.
  const standardMaterials = new Map();
  const pilotMaterials = new Map();

  function patchMaterial(sourceMat, pilot) {
    if (!isSupportedLitMaterial(sourceMat)) return sourceMat;
    const clonedMaterials = pilot ? pilotMaterials : standardMaterials;
    let cloned = clonedMaterials.get(sourceMat);
    if (cloned) return cloned;
    const glazing = pilot && meridian.preset !== "performance" && sourceMat.userData.meridianGlass;
    const finish = Array.isArray(glazing) ? "panes" : glazing ? "glass" : "solid";
    const cacheKey = pilot ? `${CACHE_KEY}|meridian-${meridian.preset}-${finish}` : CACHE_KEY;

    cloned = sourceMat.clone();
    if (sourceMat.userData?.nightGlow) {
      cloned.userData = {
        ...cloned.userData,
        nightGlow: { ...sourceMat.userData.nightGlow },
      };
    }
    const prevOnBeforeCompile =
      sourceMat.onBeforeCompile !== THREE.Material.prototype.onBeforeCompile
        ? sourceMat.onBeforeCompile
        : null;
    const prevCustomCacheKey =
      sourceMat.customProgramCacheKey !==
      THREE.Material.prototype.customProgramCacheKey
        ? sourceMat.customProgramCacheKey
        : null;

    cloned.onBeforeCompile = function onBeforeCompile(shader, renderer) {
      if (prevOnBeforeCompile) {
        prevOnBeforeCompile.call(this, shader, renderer);
      }
      shader.uniforms.uDistrictEmergency = emergencyUniform;

      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          "#include <common>\nvarying vec3 vDistrictWorldPos;",
        )
        .replace("#include <worldpos_vertex>", WORLD_POS_VERTEX_PATCH);

      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          "#include <common>\nuniform float uDistrictEmergency;\nvarying vec3 vDistrictWorldPos;",
        )
        .replace(
          "#include <lights_fragment_begin>",
          LIGHTS_FRAGMENT_BEGIN_PATCHED,
        );
      if (pilot) meridian.patch(shader, glazing);
    };

    cloned.customProgramCacheKey = function customProgramCacheKey() {
      if (prevCustomCacheKey) {
        return `${prevCustomCacheKey.call(this)}|${cacheKey}`;
      }
      if (prevOnBeforeCompile) {
        return `${prevOnBeforeCompile.toString()}|${cacheKey}`;
      }
      return cacheKey;
    };

    clonedMaterials.set(sourceMat, cloned);
    return cloned;
  }

  worldRoot.traverse((node) => {
    if (!node.isMesh) return;
    if ((node.layers.mask & 1) === 0 && node.layers.isEnabled(1)) return;
    if (!node.material) return;
    const pilot = meridian?.affects(node);

    if (Array.isArray(node.material)) {
      let changed = false;
      const next = node.material.map((mat) => {
        const patched = patchMaterial(mat, pilot);
        if (patched !== mat) changed = true;
        return patched;
      });
      if (changed) node.material = next;
    } else {
      const patched = patchMaterial(node.material, pilot);
      if (patched !== node.material) node.material = patched;
    }
  });

  function update(dt, online) {
    const target = online ? 0 : 1;
    const current = emergencyUniform.value;
    if (current === target) return;
    if (!Number.isFinite(dt) || dt <= 0) return;

    const step = dt / TRANSITION_DURATION;
    emergencyUniform.value =
      current < target
        ? Math.min(target, current + step)
        : Math.max(target, current - step);
  }

  function getEmergencyFactor() {
    return emergencyUniform.value;
  }

  return { update, getEmergencyFactor };
}
