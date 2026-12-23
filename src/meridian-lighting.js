import * as THREE from "three";
import { LENGTH, MERIDIAN_PLACEMENT, RADIUS } from "./habitat.js";
import { surfacePos } from "./surface.js";

// A square of unrolled deck in Meridian's authored coordinates. Each channel
// is linear data: contact occlusion, street lights, shop spill, overhead shade.
const LEFT = -120;
const SOUTH = -120;
const SPAN = 256;

function bakeDeck(size, streets, tower, market, lamps) {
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
  for (const district of [streets, tower, market]) {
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
  // Soft shade beneath crowns supplements the fixed directional shadow.
  for (const { s, y } of streets.treeLocations) stamp(3, s, y, 0.9, 0.9, 3.6, 0.9);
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
        // Fade by projected size, so zooming the Lens restores distant detail.
        float distanceAt75 = -center.z * 1.3032254 / projectionMatrix[1][1];
        visibility = smoothstep(0.4, 2.0, -center.z) * (1.0 - smoothstep(80.0, 185.0, distanceAt75));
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

// Low-frequency reflection probe: unwrap the actual obstacle footprints onto
// the inner hull. No outdoor sky, per-pane cameras or extra scene renders.
function bakeHull(obstacles) {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 768;
  const ctx = canvas.getContext("2d");
  const circumference = Math.PI * 2 * RADIUS;
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.scale(canvas.width / circumference, -canvas.height / LENGTH);
  ctx.fillStyle = "#77ac90";
  ctx.fillRect(-circumference / 2, -LENGTH / 2, circumference, LENGTH);
  for (const { theta, y, width, depth, base, height } of obstacles) {
    if (height < 3 || base < 0 || width < 3 || depth < 3) continue;
    const s = (theta - Math.round(theta / (2 * Math.PI)) * 2 * Math.PI) * RADIUS;
    const h = Math.min(height, 80);
    const left = s - width / 2;
    function stamp(x) {
      ctx.fillStyle = "#305061";
      ctx.fillRect(x, y - depth / 2 - h * 0.35, width, depth + h * 0.35);
      ctx.fillStyle = h > 12 ? "#e3d4b6" : "#a5b5ad";
      ctx.fillRect(x, y - depth / 2, width, depth);
    }
    stamp(left);
    if (left < -circumference / 2) stamp(left + circumference);
    if (left + width > circumference / 2) stamp(left - circumference);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
}

// Reflect the view ray to its next intersection with the pressure hull.
// Axial rays see a dark endcap; grazing rays can pick up the central sunline.
const glassField = /* glsl */ `
  vec3 ray = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
  float aa = max(dot(ray.xz, ray.xz), 0.00001);
  float bb = dot(ray.xz, vDistrictWorldPos.xz);
  float cc = dot(vDistrictWorldPos.xz, vDistrictWorldPos.xz) - ${RADIUS * RADIUS}.0;
  float t = (sqrt(max(0.0, bb * bb - aa * cc)) - bb) / aa;
  vec3 hit = vDistrictWorldPos + ray * t;
  vec2 hullUV = vec2(atan(hit.x, -hit.z) / (2.0 * PI), hit.y / ${LENGTH}.0) + 0.5;
  vec2 dxHull = dFdx(hullUV);
  vec2 dyHull = dFdy(hullUV);
  dxHull.x -= round(dxHull.x);
  dyHull.x -= round(dyHull.x);
  vec3 hull = textureGrad(meridianHull, hullUV, dxHull, dyHull).rgb;
  hull = mix(hull, vec3(0.035, 0.07, 0.11), smoothstep(0.46, 0.5, abs(hullUV.y - 0.5)));
  vec3 closest = vDistrictWorldPos + ray * clamp(-bb / aa, 0.0, t);
  hull += vec3(1.6, 1.35, 0.88) * (1.0 - smoothstep(1.0, 6.0, length(closest.xz)))
    * (1.0 - smoothstep(0.44, 0.5, abs(closest.y) / ${LENGTH}.0));
  float grazing = 1.0 - saturate(dot(geometryNormal, geometryViewDir));
  float pane = 1.0;
  #ifdef MERIDIAN_PANES
    vec2 cell = fract(vec2(vMapUv.x, 1.0 - vMapUv.y) * paneGrid.xy);
    vec2 d = abs(cell - vec2(0.5, 0.465));
    pane = (1.0 - smoothstep(paneGrid.z - 0.025, paneGrid.z, d.x))
      * (1.0 - smoothstep(paneGrid.w - 0.025, paneGrid.w, d.y))
      * smoothstep(0.02, 0.05, d.x) * (1.0 - abs(vAxial));
  #endif
  reflectedLight.indirectSpecular += hull * (0.23 + 0.52 * grazing * grazing)
    * mix(vec3(1.0), vec3(0.065, 0.1, 0.17), meridianNight) * pane;
`;

export function createMeridianLighting(parent, graphics, streets, tower, market, obstacles) {
  const preset = graphics.id;
  const lamps = streets.lampLocations.map(({ s, y }) => [s, y, 4.275]);
  for (const [s, y, base, , , height] of market.globes) lamps.push([s, y, base + height / 2]);
  const deck = bakeDeck(graphics.occlusionSize, streets, tower, market, lamps);
  const hull = graphics.reflections ? bakeHull(obstacles) : null;
  const night = { value: 0 };
  const bloom = graphics.bloom ? addLampBloom(parent, lamps, night) : null;
  return {
    preset,
    reflections: graphics.reflections,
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
    patch(shader, glazing) {
      if (hull && glazing) {
        shader.uniforms.meridianHull = { value: hull };
        let uniforms = "uniform sampler2D meridianHull;\n";
        if (Array.isArray(glazing)) {
          uniforms += "#define MERIDIAN_PANES\nuniform vec4 paneGrid;\n";
          shader.uniforms.paneGrid = { value: new THREE.Vector4(...glazing) };
        }
        shader.fragmentShader = uniforms + shader.fragmentShader.replace(
          "#include <lights_fragment_end>", `#include <lights_fragment_end>\n${glassField}`,
        );
      }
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
