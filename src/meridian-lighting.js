import * as THREE from "three";
import { MERIDIAN_PLACEMENT, RADIUS } from "./habitat.js";
import { surfacePos } from "./surface.js";

// A square of unrolled deck in Meridian's authored coordinates. Each channel
// is linear data: contact occlusion, street lights, shop spill, overhead shade.
const LEFT = -120;
const SOUTH = -120;
const SPAN = 256;
const RESOLUTION = { performance: 512, high: 1024, cinematic: 2048 };

function bakeDeck(size, districts, lamps) {
  const pixels = new Uint8Array(size * size * 4);
  const scale = size / SPAN;
  // Stamp a soft rounded rectangle. Use max rather than additive blending for
  // overlapping pieces of one building or a row of closely spaced pendants.
  function stamp(channel, s, y, w, d, spread, strength) {
    const cx = (s - LEFT) * scale - 0.5;
    const cy = (y - SOUTH) * scale - 0.5;
    const rx = w * scale / 2, ry = d * scale / 2;
    const radius = spread * scale;
    const x0 = Math.max(0, Math.ceil(cx - rx - radius));
    const x1 = Math.min(size - 1, Math.floor(cx + rx + radius));
    const y0 = Math.max(0, Math.ceil(cy - ry - radius));
    const y1 = Math.min(size - 1, Math.floor(cy + ry + radius));
    for (let j = y0; j <= y1; j++) {
      const dy = Math.max(0, Math.abs(j - cy) - ry);
      for (let i = x0; i <= x1; i++) {
        const dx = Math.max(0, Math.abs(i - cx) - rx);
        const t = Math.max(0, 1 - (dx * dx + dy * dy) / (radius * radius));
        const k = (j * size + i) * 4 + channel;
        pixels[k] = Math.max(pixels[k], Math.round(255 * strength * t * t * t));
      }
    }
  }
  for (const district of districts) {
    for (const { theta, y, width, depth, base = 0, height } of district.obstacles) {
      const s = theta * RADIUS;
      if (base <= 0.15 && height >= 0.2) {
        stamp(0, s, y, width, depth, 0.45 + Math.min(1, height * 0.18), 0.9);
        if (height > 1) stamp(0, s, y, width, depth, 3, 0.28);
      } else if (base >= 2 && base <= 4.6 && height <= 0.65) {
        stamp(3, s, y, width, depth, 2.2, 0.85);
      }
    }
  }
  // The armillary plinth is visual geometry, not a tower-sized collider.
  stamp(0, 12, -5, 4.6, 4.6, 1.7, 1);
  for (const [s, y, h] of lamps) {
    stamp(1, s, y, 0, 0, h * 2.8, 0.85);
    stamp(1, s, y, 0, 0, h * 1.1, 1);
  }
  // Broad light escaping from counter recesses and public entrances, with a
  // brighter strip inside the awning. No point-light loop per fragment.
  for (const y of [-82, -70, -58]) {
    stamp(2, 26, y, 1, 4, 8, 0.62);
    stamp(2, 27.7, y, 1.6, 5, 2.8, 1);
  }
  stamp(2, 36, -49, 2, 4, 8, 0.8); // Lantern Court
  stamp(2, -22, -20, 2, 4, 8, 0.75); // Library
  stamp(2, 48, 21, 5, 2, 9, 0.9); // Civic Tower
  stamp(2, 12, -5, 2, 2, 7, 0.5);
  stamp(2, 16, -116, 3, 2, 8, 0.68); // Line 02

  const map = new THREE.DataTexture(pixels, size, size);
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

// A depth-tested bloom kernel only around the physical emitters. One batch,
// no full-screen compositing pass, no glow on text or the opposite wall.
function addLampBloom(parent, lamps, night) {
  const material = new THREE.ShaderMaterial({
    uniforms: { night },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 offset;
      varying float visibility;
      void main() {
        vec4 center = modelViewMatrix * instanceMatrix[3];
        visibility = smoothstep(0.4, 2.0, -center.z) * (1.0 - smoothstep(80.0, 185.0, -center.z));
        center.xy += position.xy * instanceMatrix[0].x;
        gl_Position = projectionMatrix * center;
        offset = position.xy * 2.0;
      }`,
    fragmentShader: /* glsl */ `
      uniform float night;
      varying vec2 offset;
      varying float visibility;
      void main() {
        float r2 = dot(offset, offset);
        float kernel = (0.45 * exp(-22.0 * r2) + 0.12 * exp(-5.0 * r2)) * max(0.0, 1.0 - r2);
        gl_FragColor = vec4(1.0, 0.46, 0.12, kernel * night * visibility);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(), material, lamps.length);
  mesh.name = "meridian_lamp_bloom";
  const matrix = new THREE.Matrix4();
  lamps.forEach(([s, y, h], i) => {
    const diameter = h > 4 ? 4.5 : 1.8;
    matrix.makeScale(diameter, diameter, diameter).setPosition(surfacePos(s / RADIUS, y, h));
    mesh.setMatrixAt(i, matrix);
  });
  parent.add(mesh);
  return mesh;
}

// Unroll at vertices, never per fragment. District prisms and paths already
// tessellate along the hull. No terrain triangles crossing the seam participate.
const deckVertex = /* glsl */ `
  // Opposite-wall actors can straddle the atan seam. Never interpolate their
  // wrapped coordinates across the entire light field.
  vDeck = vec3(-1.0);
  vAxial = 0.0;
  if (vDistrictWorldPos.z < 0.0) {
    float radial = length(vDistrictWorldPos.xz);
    vec2 deck = vec2(atan(vDistrictWorldPos.x, -vDistrictWorldPos.z) * ${RADIUS.toFixed(1)},
                     vDistrictWorldPos.y - ${MERIDIAN_PLACEMENT.offsetY.toFixed(1)});
    vDeck = vec3((deck - vec2(${LEFT.toFixed(1)}, ${SOUTH.toFixed(1)})) / ${SPAN.toFixed(1)},
                 ${RADIUS.toFixed(1)} - radial);
    vec3 up = vec3(-vDistrictWorldPos.x, 0.0, -vDistrictWorldPos.z) / radial;
    vAxial = dot(normalize(transformedNormal), mat3(viewMatrix) * up);
  }
`;

// Runs after Three's direct light evaluation and before its diffuse BRDF.
const lightField = /* glsl */ `
#if defined(RE_IndirectDiffuse)
  vec2 edge = min(vDeck.xy, 1.0 - vDeck.xy);
  float coverage = smoothstep(0.0, 0.035, min(edge.x, edge.y));
  vec4 field = texture2D(meridianDeck, vDeck.xy);
  if (coverage > 0.0) {
    float elevation = vDeck.z;
    float axial = gl_FrontFacing ? vAxial : -vAxial;
    float facing = max(axial, 0.0);
    float street = 1.0 - smoothstep(2.2, 7.0, elevation);
    float contact = field.r * (1.0 - smoothstep(0.08, 1.25, elevation));
    float shade = field.a * (1.0 - smoothstep(1.8, 3.0, elevation));
    float ao = 1.0 - coverage * (0.62 * contact + 0.32 * shade);
    float daylight = 1.0 - meridianNight;
    vec3 bounce = mix(vec3(0.55, 0.34, 0.20), vec3(0.22, 0.34, 0.48), 0.5 + 0.5 * axial);
    // Retain the directional shadow map. Shape diffuse fill relative to the
    // closest point of the axial light, not a conventional world-space sky.
    irradiance *= 1.0 - coverage * daylight * 0.24;
    irradiance += coverage * daylight * (bounce + facing * vec3(0.37, 0.29, 0.16));
    vec3 cool = vec3(0.16, 0.265, 0.47) * (0.68 + 0.32 * street);
    vec3 warm = field.g * vec3(1.65, 0.86, 0.34) + field.b * vec3(2.55, 1.24, 0.46);
    warm *= street * (0.83 + 0.17 * facing);
    irradiance += coverage * meridianNight * (cool + warm);
    irradiance *= ao;
    reflectedLight.directDiffuse *= 1.0 - coverage * (0.42 * contact + 0.38 * shade);
    #if defined(STANDARD) && defined(MERIDIAN_CINEMATIC)
      // A broad grazing reflection of the lit deck on smooth metal and glass.
      float rim = 1.0 - saturate(dot(geometryNormal, geometryViewDir));
      vec3 reflected = mix(bounce, cool + warm * 0.5, meridianNight);
      reflectedLight.indirectSpecular += coverage * ao * reflected * material.specularColor
        * (0.18 + rim * rim) * (1.0 - material.roughness);
    #endif
  }
#endif
`;

export function createMeridianLighting(parent, quality, streets, tower, market) {
  if (quality === "off") return null;
  const preset = Object.hasOwn(RESOLUTION, quality) ? quality : "high";
  const lamps = streets.lampLocations.map(({ s, y }) => [s, y, 4.275]);
  for (const [s, y, base, , , height] of market.globes) lamps.push([s, y, base + height / 2]);
  const deck = bakeDeck(RESOLUTION[preset], [streets, tower, market], lamps);
  const night = { value: 0 };
  const bloom = preset === "performance" ? null : addLampBloom(parent, lamps, night);
  return {
    preset,
    affects(node) {
      // Actors share instanced batches across districts; the deck UV mask
      // fades their contribution at the boundary. Leave global terrain alone.
      for (let p = node.parent; p; p = p.parent) {
        if (p === parent || p.name === "residents" || p.name === "pedestrian_crowd") return true;
      }
      return false;
    },
    applyLighting(lighting) {
      night.value = lighting.nightGlow;
      if (bloom) bloom.visible = night.value > 0;
    },
    patch(shader) {
      shader.uniforms.meridianDeck = { value: deck };
      shader.uniforms.meridianNight = night;
      const defines = preset === "cinematic" ? "#define MERIDIAN_CINEMATIC\n" : "";
      const varyings = "varying vec3 vDeck;\nvarying float vAxial;\n";
      shader.vertexShader = varyings + shader.vertexShader.replace(
        "#include <fog_vertex>", `${deckVertex}\n#include <fog_vertex>`,
      );
      shader.fragmentShader = defines + varyings + `uniform sampler2D meridianDeck;\nuniform float meridianNight;\n` +
        shader.fragmentShader.replace("#include <lights_fragment_maps>", `${lightField}\n#include <lights_fragment_maps>`);
    },
  };
}
