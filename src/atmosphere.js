import * as THREE from "three";
import {
  RADIUS,
  LENGTH,
  GREENWAY_PLACEMENT,
  MERIDIAN_PLACEMENT,
} from "./habitat.js";
import { surfacePos } from "./surface.js";
import { inDistrict } from "./district-layout.js";
import { inCity } from "./city-layout.js";

const NIGHT_WINDOW_PALETTES = Object.freeze({
  residential: ["#ffd68a", "#ffbe5e", "#f7b579", "#ffebc0"],
  library: ["#ffe1a2", "#ffd07c", "#ffebc6", "#f4c274"],
  tower: ["#ffe4ae", "#ffd282", "#fff0cf", "#cde7ec"],
  transit: ["#ffe3a8", "#ffd078", "#d4eaee", "#ffefc8"],
  exchange: ["#ffdc9a", "#ffc76c", "#d0e6ea", "#ffe9be"],
  workshop: ["#ffbe58", "#ffd480", "#c8e2e6", "#f5a64a"],
});

/**
 * Generates a deterministic night-window emissive map aligned with
 * createFacadeMaterial's window atlas. Starts at emissiveIntensity = 0 so
 * noon rendering and static shadow-casting eligibility remain unchanged.
 */
export function attachFacadeNightGlow(
  material,
  columns,
  rows,
  style = "residential",
  seed = 1,
  nightIntensity = 1.35,
) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, 512, 512);

  const cellW = 512 / columns;
  const cellH = 512 / rows;
  const residential = style === "residential";
  const tower = style === "tower";
  const workshop = style === "workshop";
  const library = style === "library";
  const broadGlazing = tower || workshop || style === "transit";
  const palette =
    NIGHT_WINDOW_PALETTES[style] || NIGHT_WINDOW_PALETTES.residential;
  const litThreshold = tower
    ? 70
    : library
      ? 72
      : residential
        ? 62
        : style === "transit"
          ? 64
          : 54;

  for (let row = 0; row < rows; row++) {
    const y = row * cellH;
    for (let col = 0; col < columns; col++) {
      const x = col * cellW;
      const civicHash =
        ((row + 1) * 73 + (col + 1) * 137 + row * col * 19) % 101;
      const litHash =
        ((row + 3) * 59 + (col + 5) * 97 + seed * 31 + row * col * 13) % 100;
      const occupied = civicHash < (residential ? 23 : library ? 15 : 9);
      if (!occupied && litHash >= litThreshold) continue;

      const wx = x + cellW * (broadGlazing ? 0.12 : 0.19);
      const wy = y + cellH * (library ? 0.13 : 0.17);
      const ww = cellW * (broadGlazing ? 0.76 : 0.62);
      const wh = cellH * (library ? 0.67 : 0.59);

      const color = palette[(litHash + row + col + seed) % palette.length];
      const brightness = occupied
        ? 0.96
        : 0.48 + ((litHash * 17 + seed * 7) % 53) / 100;

      ctx.save();
      ctx.globalAlpha = Math.min(1, brightness);
      ctx.fillStyle = color;
      ctx.fillRect(wx + 1, wy + 1, ww - 2, wh - 2);

      // Soft warm interior falloff near the top head frame
      ctx.fillStyle = "rgba(0,0,0,0.22)";
      ctx.fillRect(wx + 1, wy + 1, ww - 2, Math.max(2, wh * 0.16));

      if (residential && civicHash % 3 === 0) {
        const blindHeight = wh * (0.24 + (civicHash % 5) * 0.1);
        ctx.fillStyle = "rgba(0,0,0,0.58)";
        ctx.fillRect(wx + 1, wy + 1, ww - 2, blindHeight);
      } else if (residential && civicHash % 3 === 1) {
        const curtainWidth = ww * (0.14 + (civicHash % 4) * 0.035);
        ctx.fillStyle = "rgba(0,0,0,0.52)";
        ctx.fillRect(wx + 1, wy + 1, curtainWidth, wh - 2);
        ctx.fillRect(wx + ww - curtainWidth - 1, wy + 1, curtainWidth, wh - 2);
      }
      ctx.restore();

      // Keep mullions dark and crisp over lit panes
      ctx.fillStyle = "#000000";
      ctx.fillRect(wx + ww * 0.49, wy, Math.max(1, ww * 0.045), wh);
      if (workshop || style === "transit") {
        ctx.fillRect(wx, wy + wh * 0.46, ww, Math.max(1, wh * 0.045));
      }
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;

  material.emissive.setHex(0xffffff);
  material.emissiveMap = texture;
  material.emissiveIntensity = 0;
  material.userData.nightGlow = {
    baseEmissiveIntensity: 0,
    nightEmissiveIntensity: nightIntensity,
  };
  return material;
}

/**
 * Tags an existing MeshBasicMaterial sign so it gains a subtle warm backlit
 * tint at night while remaining exact 0xffffff at noon.
 */
export function tagNightSign(mesh) {
  if (mesh?.material) {
    mesh.material.userData.nightGlow = {
      baseColor: 0xffffff,
      nightColor: 0xfff3d8,
    };
  }
  return mesh;
}

/**
 * Creates a procedural box-falloff alpha texture for building contact footprints.
 * Darker in the center (ambient occlusion), fading softly to zero at the outer padding edge.
 * Generated via DataTexture to work seamlessly across browsers and headless test runners.
 */
function createBuildingFootprintTexture(size) {
  const data = new Uint8Array(size * size * 4);
  const border = size * (14 / 64);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const dx = Math.min(x, size - 1 - x);
      const dy = Math.min(y, size - 1 - y);
      const d = Math.min(dx, dy);
      const t = Math.min(1, Math.max(0, d / border));
      const smooth = t * t * (3 - 2 * t);

      data[idx + 0] = 0;
      data[idx + 1] = 0;
      data[idx + 2] = 0;
      data[idx + 3] = Math.round(smooth * 155);
    }
  }

  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Creates a procedural radial-falloff alpha texture for human-scale resident footprints.
 * Soft circular contact shadow directly under the resident root.
 */
function createResidentFootprintTexture(size) {
  const data = new Uint8Array(size * size * 4);
  const center = (size - 1) / 2;
  const maxRadius = center - size / 32;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const dist = Math.hypot(x - center, y - center);
      const t = Math.min(1, Math.max(0, 1 - dist / maxRadius));
      const smooth = t * t * (3 - 2 * t);

      data[idx + 0] = 0;
      data[idx + 1] = 0;
      data[idx + 2] = 0;
      data[idx + 3] = Math.round(smooth * 150);
    }
  }

  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates a curved cylinder-conforming bent hull patch with UV coordinates.
 * Sits at height h = 0.10m to align cleanly above stone paving (0.04m - 0.065m).
 */
function appendFootprint({ positions, uvs, indices }, s, y, width, depth, h) {
  const segments = Math.max(2, Math.ceil(width / 2));
  const start = positions.length / 3;

  const r = RADIUS - h;
  const halfW = width / 2;
  const halfD = depth / 2;
  const y0 = y - halfD;
  const y1 = y + halfD;

  for (let i = 0; i <= segments; i++) {
    const u = i / segments;
    const curS = s - halfW + (width * i) / segments;
    const theta = curS / RADIUS;
    const sin = Math.sin(theta);
    const cos = Math.cos(theta);

    // longitudinal y0 (v = 0)
    positions.push(r * sin, y0, -r * cos);
    uvs.push(u, 0);

    // longitudinal y1 (v = 1)
    positions.push(r * sin, y1, -r * cos);
    uvs.push(u, 1);

    if (i < segments) {
      const a = start + i * 2;
      indices.push(a, a + 2, a + 3, a, a + 3, a + 1);
    }
  }
}

function contactBatch({ positions, uvs, indices }, material) {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = "contact_footprint";
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/**
 * Checks whether a material represents transparent glass, water, or emissive glow.
 * Excluded from shadow casting to prevent dark silhouettes from lanterns, canal water, or greenhouse glazing.
 */
function isMaterialExcludedFromCasting(mat) {
  if (!mat) return false;
  const mats = Array.isArray(mat) ? mat : [mat];
  for (const m of mats) {
    if (
      m.transparent === true ||
      (typeof m.opacity === "number" && m.opacity < 0.95)
    ) {
      return true;
    }
    if (m.emissive && m.emissive.getHex() > 0 && m.emissiveIntensity > 0.5) {
      return true;
    }
    // Canal water: standard material with slate-teal water color and smooth gloss
    if (
      m.roughness < 0.2 &&
      m.metalness > 0.5 &&
      m.color &&
      m.color.getHex() === 0x16525c
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Applies lighting, atmospheric haze, shadow camera configuration, and soft contact shading
 * across the district and terrain.
 *
 * @param {THREE.Scene} scene - The main habitat Three.js scene
 * @param {THREE.Group} district - The Greenway Commons district group
 * @param {THREE.Group} terrain - The inner cylinder terrain bands
 * @param {Array<Object>} obstacles - Collision obstacles registered in the district
 */
export function applyAtmosphere(scene, district, terrain, obstacles, graphics) {
  // 2. Atmospheric Distance Haze & Skybox
  const HAZE_COLOR = 0x6d929b;
  const HAZE_DENSITY = 0.0017 * (900 / LENGTH);
  scene.fog = new THREE.FogExp2(HAZE_COLOR, HAZE_DENSITY);
  scene.background = new THREE.Color(HAZE_COLOR);

  // One cached sunlight map covers Greenway and the civic district.
  const sunLight = new THREE.DirectionalLight(0xffeed6, 2.0);
  sunLight.name = "habitat_sunlight";

  const sunTarget = new THREE.Object3D();
  sunTarget.name = "habitat_sunlight_target";
  sunTarget.position.set(20, 40, -340);
  scene.add(sunTarget);
  sunLight.target = sunTarget;

  sunLight.position.set(0, 222, 210);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(graphics.shadowSize, graphics.shadowSize);

  // Covers both authored neighborhoods, including Meridian's Civic Tower.
  sunLight.shadow.camera.left = -165;
  sunLight.shadow.camera.right = 165;
  sunLight.shadow.camera.top = 700;
  sunLight.shadow.camera.bottom = -580;
  sunLight.shadow.camera.near = 250;
  sunLight.shadow.camera.far = 900;

  sunLight.shadow.bias = -0.0005;
  sunLight.shadow.normalBias = 0.04;
  sunLight.shadow.camera.updateProjectionMatrix();
  sunLight.shadow.needsUpdate = true;
  scene.add(sunLight);

  // 4. Cool Diffuse Fill (Keeps overhead farmland visible across the cylinder)
  const hemiLight = new THREE.HemisphereLight(0xdbeaf2, 0x819981, 0.65);
  hemiLight.name = "habitat_diffuse_fill";
  hemiLight.position.set(0, 1, 0);
  scene.add(hemiLight);

  const ambientLight = new THREE.AmbientLight(0xd4e1e4, 0.75);
  ambientLight.name = "habitat_ambient_fill";
  scene.add(ambientLight);

  // Four Greenway accent lights; the civic tower supplies two interior lights.

  // PointLight 1: Greenhouse South planter beds
  const lightGreenhouseSouth = new THREE.PointLight(0xffd294, 18, 15.0, 2);
  lightGreenhouseSouth.name = "point_greenhouse_south";
  lightGreenhouseSouth.position.copy(
    surfacePos(64 / RADIUS, GREENWAY_PLACEMENT.toWorldY(-223), 3.8),
  );
  lightGreenhouseSouth.castShadow = false;
  scene.add(lightGreenhouseSouth);

  // PointLight 2: Greenhouse North planter beds
  const lightGreenhouseNorth = new THREE.PointLight(0xffd294, 18, 15.0, 2);
  lightGreenhouseNorth.name = "point_greenhouse_north";
  lightGreenhouseNorth.position.copy(
    surfacePos(64 / RADIUS, GREENWAY_PLACEMENT.toWorldY(-205), 3.8),
  );
  lightGreenhouseNorth.castShadow = false;
  scene.add(lightGreenhouseNorth);

  // PointLight 3: Village Square center lantern
  const lightSquare = new THREE.PointLight(0xffdc9e, 12, 16.0, 2);
  lightSquare.name = "point_square_market";
  lightSquare.position.copy(
    surfacePos(0 / RADIUS, GREENWAY_PLACEMENT.toWorldY(-230), 3.2),
  );
  lightSquare.castShadow = false;
  scene.add(lightSquare);

  // PointLight 4: Promenade / Bakery & Cafe storefront
  const lightBakery = new THREE.PointLight(0xffdc9e, 12, 15.0, 2);
  lightBakery.name = "point_promenade_bakery";
  lightBakery.position.copy(
    surfacePos(-8.5 / RADIUS, GREENWAY_PLACEMENT.toWorldY(-268), 3.0),
  );
  lightBakery.castShadow = false;
  scene.add(lightBakery);

  // Two night-only Meridian plaza/promenade lights (intensity 0 at noon; no shadows).
  const lightMeridianPlaza = new THREE.PointLight(0xffd28e, 0, 22.0, 2);
  lightMeridianPlaza.name = "point_meridian_plaza";
  lightMeridianPlaza.position.copy(
    surfacePos(12 / RADIUS, MERIDIAN_PLACEMENT.toWorldY(-5), 4.5),
  );
  lightMeridianPlaza.castShadow = false;
  scene.add(lightMeridianPlaza);

  const lightMeridianPromenade = new THREE.PointLight(0xffd28e, 0, 20.0, 2);
  lightMeridianPromenade.name = "point_meridian_promenade";
  lightMeridianPromenade.position.copy(
    surfacePos(0 / RADIUS, MERIDIAN_PLACEMENT.toWorldY(-48), 4.2),
  );
  lightMeridianPromenade.castShadow = false;
  scene.add(lightMeridianPromenade);

  const greenwayAccentLights = [
    { light: lightGreenhouseSouth, baseIntensity: lightGreenhouseSouth.intensity },
    { light: lightGreenhouseNorth, baseIntensity: lightGreenhouseNorth.intensity },
    { light: lightSquare, baseIntensity: lightSquare.intensity },
    { light: lightBakery, baseIntensity: lightBakery.intensity },
  ];
  const stillwaterSpot = scene.getObjectByName("stillwater_sunline_light");
  const baseSpotIntensity = stillwaterSpot ? stillwaterSpot.intensity : 0;
  const baseSpotColor = stillwaterSpot ? stillwaterSpot.color.clone() : null;
  const scratchSpotColor = new THREE.Color();
  // 6. Contact Shading Footprint Textures & Materials
  const buildingFootprintTexture = createBuildingFootprintTexture(graphics.contactSize);
  const buildingFootprintMat = new THREE.MeshBasicMaterial({
    map: buildingFootprintTexture,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const residentFootprintTexture = createResidentFootprintTexture(graphics.contactSize);
  const residentFootprintMat = new THREE.MeshBasicMaterial({
    map: residentFootprintTexture,
    transparent: true,
    opacity: 0.6,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const residentFootprintGeo = new THREE.PlaneGeometry(0.55, 0.55);

  // Broad district structures only; background blocks do not add shadow draws.
  // Black alpha-only footprints can share a draw within each district.
  const contacts = new Map();
  for (const obs of obstacles) {
    const s = Math.atan2(Math.sin(obs.theta), Math.cos(obs.theta)) * RADIUS;
    if ((obs.base ?? 0) !== 0 || obs.height < 2 || obs.width < 3 || obs.depth < 3) continue;
    const area = inCity(s, obs.y) ? "meridian" : inDistrict(s, obs.y) ? "greenway" : null;
    if (!area) continue;
    if (!contacts.has(area)) contacts.set(area, { positions: [], uvs: [], indices: [] });
    appendFootprint(contacts.get(area), s, obs.y, obs.width + 1.2, obs.depth + 1.2, 0.1);
  }

  for (const batch of contacts.values()) district.add(contactBatch(batch, buildingFootprintMat));

  // 8. Add Soft Contact Footprint Under Each Resident Root
  // Attached directly to resident root: moves with root position, not body gait
  const residentsGroup = district.getObjectByName("residents");
  if (residentsGroup) {
    for (const root of residentsGroup.children) {
      const shadow = new THREE.Mesh(residentFootprintGeo, residentFootprintMat);
      shadow.name = "resident_footprint";
      shadow.position.set(0, 0, 0.035);
      root.add(shadow);
    }
  }

  // 9. Configure Static Shadow Casters & Receivers
  // Terrain receives static shadows but does not cast
  for (const band of terrain.children) band.receiveShadow = true;

  // Traverse district:
  // - Descendants of 'residents' and 'delivery_stations' excluded from casting
  // - Descendants with userData.atmosphereDynamic === true excluded from casting
  // - Transparent glass/water/glow excluded from casting
  // - Static opaque village/farm meshes cast and receive
  // - Residents receive static shadows but don't cast

  district.traverse((child) => {
    if (!child.isMesh) return;

    // Contact footprints do not participate in shadow map
    if (
      child.name === "resident_footprint" ||
      child.name === "contact_footprint"
    ) {
      child.castShadow = false;
      child.receiveShadow = false;
      return;
    }

    let isResident = false;
    let isDelivery = false;
    let isDynamic = Boolean(child.userData?.atmosphereDynamic);

    let curr = child.parent;
    while (curr && curr !== district) {
      if (curr.name === "residents") isResident = true;
      if (curr.name === "delivery_stations") isDelivery = true;
      if (curr.userData && curr.userData.atmosphereDynamic === true) {
        isDynamic = true;
      }
      curr = curr.parent;
    }

    if (isResident) {
      child.castShadow = false;
      child.receiveShadow = true;
      return;
    }

    if (isDelivery || isDynamic) {
      child.castShadow = false;
      child.receiveShadow = true;
      return;
    }

    if (isMaterialExcludedFromCasting(child.material)) {
      child.castShadow = false;
      child.receiveShadow = true;
      return;
    }

    // Static opaque village and farm meshes
    child.castShadow = true;
    child.receiveShadow = true;
  });

  // Updates scene lighting in place without moving directional sunlight or rebaking shadows.
  function applyLighting(lighting) {
    if (!lighting) return;
    scene.fog.color.setHex(lighting.fog);
    scene.background.setHex(lighting.background);

    sunLight.color.setHex(lighting.sun.color);
    sunLight.intensity = lighting.sun.intensity;

    hemiLight.color.setHex(lighting.hemisphere.sky);
    hemiLight.groundColor.setHex(lighting.hemisphere.ground);
    hemiLight.intensity = lighting.hemisphere.intensity;

    ambientLight.color.setHex(lighting.ambient.color);
    ambientLight.intensity = lighting.ambient.intensity;

    const nightGlow = lighting.nightGlow ?? 0;
    // The twilight band peaks halfway through dawn/dusk. At 100 m even
    // peak haze contributes ~1%; across the 720 m bore it reaches ~41%.
    const twilight = 4 * nightGlow * (1 - nightGlow);
    scene.fog.density = HAZE_DENSITY * (1 + 0.22 * twilight - 0.08 * nightGlow);
    lightMeridianPlaza.intensity = 16 * nightGlow;
    lightMeridianPromenade.intensity = 14 * nightGlow;

    for (let i = 0; i < greenwayAccentLights.length; i++) {
      const entry = greenwayAccentLights[i];
      entry.light.intensity = entry.baseIntensity * (1 + 0.35 * nightGlow);
    }

    if (stillwaterSpot && baseSpotColor) {
      if (lighting.daylight >= 1) {
        stillwaterSpot.intensity = baseSpotIntensity;
        stillwaterSpot.color.copy(baseSpotColor);
      } else {
        stillwaterSpot.intensity =
          baseSpotIntensity * (0.12 + 0.88 * lighting.daylight);
        scratchSpotColor.setHex(lighting.sun.color);
        stillwaterSpot.color.copy(baseSpotColor).lerp(scratchSpotColor, nightGlow);
      }
    }
  }

  return { applyLighting };
}
