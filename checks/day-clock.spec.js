import { test, expect } from "@playwright/test";

test("lighting is not reapplied within a day or night plateau", async ({ page }) => {
  await page.goto("/checks/world.html");
  await page.waitForFunction(() => Boolean(window.__worldFixture));
  const writes = await page.evaluate(() => {
    const f = window.__worldFixture;
    const lantern = f.scene.getObjectByName("libraryLantern").material;
    let intensity = lantern.emissiveIntensity;
    let count = 0;
    Object.defineProperty(lantern, "emissiveIntensity", {
      configurable: true,
      get: () => intensity,
      set: (value) => { intensity = value; count++; },
    });
    f.setHour(12);
    count = 0;
    f.setHour(13);
    const day = count;
    f.setHour(23);
    const transition = count;
    count = 0;
    f.setHour(1);
    return { day, transition, night: count };
  });
  expect(writes.day).toBe(0);
  expect(writes.transition).toBeGreaterThan(0);
  expect(writes.night).toBe(0);
});

test("day clock dims sky/ground, raises window glow at night, keeps shadows static, and composes with SL-02", async ({
  page,
}, testInfo) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1100, height: 700 });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await page.goto("/checks/world.html");
  await page.waitForFunction(() => Boolean(window.__worldFixture));

  const noonMetrics = await page.evaluate(async () => {
    const f = window.__worldFixture;
    const { RADIUS, MERIDIAN_PLACEMENT } = f.layouts;
    const { surfacePos, surfaceUp } = await import("/src/surface.js");

    const sampleFacadePatch = (sCam, yCam, hCam, sLook, yLook, hLook) => {
      f.camera.position.copy(surfacePos(sCam / RADIUS, yCam, hCam));
      f.camera.up.copy(surfaceUp(sCam / RADIUS));
      f.camera.lookAt(surfacePos(sLook / RADIUS, yLook, hLook));
      f.camera.layers.set(0);
      f.camera.updateMatrixWorld();
      f.render();

      const gl = f.renderer.getContext();
      const size = 240;
      const x = Math.max(0, Math.floor((gl.drawingBufferWidth - size) / 2));
      const y = Math.max(0, Math.floor((gl.drawingBufferHeight - size) / 2));
      const pixels = new Uint8Array(size * size * 4);
      gl.readPixels(x, y, size, size, gl.RGBA, gl.UNSIGNED_BYTE, pixels);

      const lums = [];
      let warmBrightCount = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        const r = pixels[i];
        const g = pixels[i + 1];
        const b = pixels[i + 2];
        const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        lums.push(lum);
        if (lum > 0.55 && r - b > 20) warmBrightCount++;
      }
      lums.sort((a, b) => a - b);
      const p50 = lums[Math.floor(lums.length * 0.5)];
      const p95 = lums[Math.floor(lums.length * 0.95)];
      const max = lums[lums.length - 1];
      return {
        p50,
        p95,
        max,
        contrast: p95 - p50,
        warmBrightFraction: warmBrightCount / lums.length,
      };
    };

    const getVisualState = () => {
      const sun = f.scene.getObjectByName("habitat_sunlight");
      const towerBody = f.scene.getObjectByName("civic_tower_body");
      let towerFacadeEmissive = null;
      towerBody?.traverse((node) => {
        if (node.isMesh && node.material?.emissiveMap && towerFacadeEmissive === null) {
          towerFacadeEmissive = node.material.emissiveIntensity;
        }
      });
      const sunlineCore = f.scene.getObjectByName("sunline_core_0");
      const sunlineGlow = f.scene.getObjectByName("sunline_glow_0");
      const spareEmitter = f.scene.getObjectByName("trolley_spare_emitter");
      const panelEmitter = f.scene.getObjectByName("sunline_panel_emitter");
      const libraryLantern = f.scene.getObjectByName("libraryLantern");
      const lights = f.getLightInventory();
      return {
        hour: f.world.clock.hour,
        daylight: f.world.clock.daylight,
        sunPos: sun.position.toArray(),
        sunTargetPos: sun.target.position.toArray(),
        sunIntensity: sun.intensity,
        sunColorHex: sun.color.getHex(),
        fogHex: f.scene.fog.color.getHex(),
        bgHex: f.scene.background.getHex(),
        shadowAutoUpdate: f.renderer.shadowMap.autoUpdate,
        shadowCasterCount: lights.filter((l) => l.castShadow).length,
        pointLightLayersIsolated: lights
          .filter((l) => l.isPointLight)
          .every((l) => l.layer0 !== l.layer1),
        towerFacadeEmissive,
        libraryLanternEmissive: libraryLantern?.material?.emissiveIntensity ?? null,
        sunlineCoreHex: sunlineCore?.material?.color?.getHex() ?? null,
        sunlineHaloOpacity: sunlineGlow?.material?.opacity ?? null,
        spareEmitterHex: spareEmitter?.material?.color?.getHex() ?? null,
        panelEmitterHex: panelEmitter?.material?.color?.getHex() ?? null,
        emittersDistinctFromCore:
          Boolean(
            spareEmitter?.material &&
              panelEmitter?.material &&
              sunlineCore?.material,
          ) &&
          spareEmitter.material !== sunlineCore.material &&
          panelEmitter.material !== sunlineCore.material,
      };
    };

    window.__dayClockHelpers = { sampleFacadePatch, getVisualState, surfacePos, surfaceUp };

    const state = getVisualState();
    const ground = f.sampleLuminanceAt(
      0,
      MERIDIAN_PLACEMENT.toWorldY(-22),
      4,
      0,
      MERIDIAN_PLACEMENT.toWorldY(-10),
      0,
    );
    const sky = f.sampleLuminanceAt(
      0,
      MERIDIAN_PLACEMENT.toWorldY(-40),
      10,
      0,
      MERIDIAN_PLACEMENT.toWorldY(250),
      180,
    );
    const windows = sampleFacadePatch(
      48,
      MERIDIAN_PLACEMENT.toWorldY(4),
      18,
      48,
      MERIDIAN_PLACEMENT.toWorldY(22),
      18,
    );

    // Frame Meridian plaza, armillary, lamps, Civic Tower, and upper sky for screenshot
    f.camera.position.copy(surfacePos(0, MERIDIAN_PLACEMENT.toWorldY(-42), 3.2));
    f.camera.up.copy(surfaceUp(0));
    f.camera.lookAt(surfacePos(22 / RADIUS, MERIDIAN_PLACEMENT.toWorldY(16), 15));
    f.camera.layers.set(0);
    f.camera.updateMatrixWorld();
    f.render();

    return { state, ground, sky, windows };
  });

  await page.screenshot({ path: testInfo.outputPath("meridian-noon.png") });

  const nightMetrics = await page.evaluate(() => {
    const f = window.__worldFixture;
    const { RADIUS, MERIDIAN_PLACEMENT } = f.layouts;
    const { sampleFacadePatch, getVisualState, surfacePos, surfaceUp } =
      window.__dayClockHelpers;

    f.setHour(23);
    const state = getVisualState();
    const ground = f.sampleLuminanceAt(
      0,
      MERIDIAN_PLACEMENT.toWorldY(-22),
      4,
      0,
      MERIDIAN_PLACEMENT.toWorldY(-10),
      0,
    );
    const sky = f.sampleLuminanceAt(
      0,
      MERIDIAN_PLACEMENT.toWorldY(-40),
      10,
      0,
      MERIDIAN_PLACEMENT.toWorldY(250),
      180,
    );
    const windows = sampleFacadePatch(
      48,
      MERIDIAN_PLACEMENT.toWorldY(4),
      18,
      48,
      MERIDIAN_PLACEMENT.toWorldY(22),
      18,
    );

    // Same Meridian scenic camera at night for side-by-side comparison
    f.camera.position.copy(surfacePos(0, MERIDIAN_PLACEMENT.toWorldY(-42), 3.2));
    f.camera.up.copy(surfaceUp(0));
    f.camera.lookAt(surfacePos(22 / RADIUS, MERIDIAN_PLACEMENT.toWorldY(16), 15));
    f.camera.layers.set(0);
    f.camera.updateMatrixWorld();
    f.render();

    return { state, ground, sky, windows };
  });

  await page.screenshot({ path: testInfo.outputPath("meridian-night.png") });

  // Verify multiplicative composition with Greenway SL-02 emergency lighting at night
  const emergencyMetrics = await page.evaluate(() => {
    const f = window.__worldFixture;
    const { GREENWAY_PLACEMENT, ENDCAP_HUBS, SUNLINE_PANEL, AXIAL_HEIGHT } =
      f.layouts;
    // Sample Greenway promenade well inside DISTRICT_BOUNDS and outside local point-light pools
    const sampleGreenway = () =>
      f.sampleLuminanceAt(
        0,
        GREENWAY_PLACEMENT.toWorldY(-165),
        4,
        0,
        GREENWAY_PLACEMENT.toWorldY(-150),
        0,
      );
    const pose = {
      theta: 0,
      y: GREENWAY_PLACEMENT.toWorldY(-230),
      height: 0,
      grounded: true,
      traversalMode: "walk",
    };

    f.setHour(12);
    const greenwayNoonOnline = sampleGreenway();

    f.setHour(23);
    const greenwayNightOnline = sampleGreenway();

    // Isolate SL-02 while at night
    f.world.sunline.interact({
      theta: ENDCAP_HUBS[0].control.theta,
      y: ENDCAP_HUBS[0].control.y,
      height: AXIAL_HEIGHT,
      grounded: true,
      traversalMode: "secured",
    });
    for (let i = 0; i < 8; i++) f.world.update(0.25, (i + 1) * 0.25, pose);
    const greenwayNightEmergency = sampleGreenway();

    // Replace and restore SL-02 while still at night (must restore to night, not noon)
    f.world.sunline.interact({
      theta: SUNLINE_PANEL.theta,
      y: SUNLINE_PANEL.y,
      height: AXIAL_HEIGHT,
      grounded: true,
      traversalMode: "trolley",
    });
    f.world.sunline.interact({
      theta: ENDCAP_HUBS[1].control.theta,
      y: ENDCAP_HUBS[1].control.y,
      height: AXIAL_HEIGHT,
      grounded: true,
      traversalMode: "secured",
    });
    for (let i = 0; i < 8; i++) f.world.update(0.25, 2 + (i + 1) * 0.25, pose);
    const greenwayNightRestored = sampleGreenway();

    return {
      greenwayNoonOnline,
      greenwayNightOnline,
      greenwayNightEmergency,
      greenwayNightRestored,
    };
  });

  // Frozen noon default & exact constants
  expect(noonMetrics.state.hour).toBe(12);
  expect(noonMetrics.state.daylight).toBe(1);
  expect(noonMetrics.state.sunColorHex).toBe(0xffeed6);
  expect(noonMetrics.state.sunIntensity).toBe(2);
  expect(noonMetrics.state.fogHex).toBe(0x6d929b);
  expect(noonMetrics.state.bgHex).toBe(0x6d929b);

  // Directional light stays fixed and shadows are never rebaked
  expect(nightMetrics.state.sunPos).toEqual(noonMetrics.state.sunPos);
  expect(nightMetrics.state.sunTargetPos).toEqual(noonMetrics.state.sunTargetPos);
  expect(nightMetrics.state.shadowAutoUpdate).toBe(false);
  expect(nightMetrics.state.shadowCasterCount).toBe(1);
  expect(nightMetrics.state.pointLightLayersIsolated).toBe(true);

  // Sky and ground luminance lower at night
  expect(nightMetrics.sky).toBeLessThan(noonMetrics.sky * 0.55);
  expect(nightMetrics.ground).toBeLessThan(noonMetrics.ground * 0.65);

  // Windows glow higher at night (both material emissive and rendered pixel contrast/peak)
  expect(noonMetrics.state.towerFacadeEmissive).toBe(0);
  expect(nightMetrics.state.towerFacadeEmissive).toBeGreaterThan(1.0);
  expect(nightMetrics.windows.p95).toBeGreaterThan(noonMetrics.windows.p95);
  expect(nightMetrics.windows.contrast).toBeGreaterThan(
    noonMetrics.windows.contrast + 0.15,
  );
  expect(nightMetrics.windows.warmBrightFraction).toBeGreaterThan(
    noonMetrics.windows.warmBrightFraction + 0.05,
  );

  // Sunline MeshBasic lamp dims and cools at night, while SL-02 spare/panel emitters keep job colors
  expect(noonMetrics.state.libraryLanternEmissive).toBe(0);
  expect(nightMetrics.state.libraryLanternEmissive).toBeGreaterThan(0.4);
  expect(noonMetrics.state.emittersDistinctFromCore).toBe(true);
  expect(nightMetrics.state.emittersDistinctFromCore).toBe(true);
  expect(noonMetrics.state.spareEmitterHex).toBe(0xfffbee);
  expect(nightMetrics.state.spareEmitterHex).toBe(0xfffbee);
  expect(noonMetrics.state.panelEmitterHex).toBe(0xfffbee);
  expect(nightMetrics.state.panelEmitterHex).toBe(0xfffbee);
  expect(nightMetrics.state.sunlineHaloOpacity).toBeLessThan(
    noonMetrics.state.sunlineHaloOpacity * 0.5,
  );
  expect(nightMetrics.state.sunlineCoreHex).not.toBe(
    noonMetrics.state.sunlineCoreHex,
  );

  // Multiplicative composition with SL-02 emergency lighting and restoration to current night time
  expect(emergencyMetrics.greenwayNightOnline).toBeLessThan(
    emergencyMetrics.greenwayNoonOnline * 0.65,
  );
  expect(emergencyMetrics.greenwayNightEmergency).toBeLessThan(
    emergencyMetrics.greenwayNightOnline * 0.85,
  );
  expect(
    Math.abs(
      emergencyMetrics.greenwayNightRestored -
        emergencyMetrics.greenwayNightOnline,
    ),
  ).toBeLessThan(0.03);
  expect(emergencyMetrics.greenwayNightRestored).toBeLessThan(
    emergencyMetrics.greenwayNoonOnline * 0.65,
  );

  expect(errors).toEqual([]);
});

test("main app HUD clock chip, pause slider, clock toggle, pause/map freeze, and zero save fields", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const context = await browser.newContext({
    viewport: { width: 1000, height: 680 },
  });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/");
    await expect(page.locator("#start-city")).toBeEnabled();
    await expect(page.locator("#clock-chip")).toBeVisible();
    await expect(page.locator("#clock-time")).toHaveText("10:00");
    await expect(page.locator("#clock-phase")).toHaveText("DAY");

    // Enter Meridian, pause, scrub time slider to 24 (00:00) and 23:00 (night), toggle clock frozen
    await page.locator("#start-city").click();
    await expect(page.locator("#pause")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#pause-panel")).toBeVisible();

    const slider = page.locator("#clock-slider");
    await expect(slider).toBeVisible();
    await expect(slider).toHaveAttribute("min", "0");
    await expect(slider).toHaveAttribute("max", "24");
    await expect(slider).toHaveAttribute("step", "0.25");
    await expect(slider).toHaveAttribute("aria-valuetext", /^\d{2}:\d{2}, Day$/);

    await slider.fill("24");
    await slider.dispatchEvent("input");
    await expect(page.locator("#clock-time")).toHaveText("00:00");
    await expect(slider).toHaveAttribute("aria-valuetext", "00:00, Night");

    await slider.fill("23");
    await slider.dispatchEvent("input");
    await expect(page.locator("#clock-time")).toHaveText("23:00");
    await expect(page.locator("#clock-phase")).toHaveText("NIGHT");
    await expect(page.locator("#clock-slider-value")).toHaveText(
      "23:00 · NIGHT",
    );
    await expect(slider).toHaveAttribute("aria-valuetext", "23:00, Night");

    const toggle = page.locator("#clock-running");
    const toggleLabel = await toggle.getAttribute("aria-label");
    expect(toggleLabel).toBeTruthy();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await expect(toggle).toHaveAttribute("aria-label", toggleLabel);
    await expect(toggle).toHaveText("CLOCK PAUSED");
    await expect(page.locator("#clock-chip")).toHaveAttribute(
      "data-running",
      "false",
    );

    // Resume briefly while clock is frozen: time stays at 23:00
    await page.locator("#resume").click();
    await expect(page.locator("#pause-panel")).toBeHidden();
    await page.waitForTimeout(300);
    await expect(page.locator("#clock-time")).toHaveText("23:00");

    // Opening map freezes without writing any clock fields to localStorage
    await page.keyboard.press("KeyG");
    await expect(page.locator("#habitat-map")).toBeVisible();
    const savedRaw = await page.evaluate(() =>
      localStorage.getItem("new-dawn.save.v1"),
    );
    if (savedRaw) {
      const parsed = JSON.parse(savedRaw);
      expect(parsed).not.toHaveProperty("hour");
      expect(parsed).not.toHaveProperty("clock");
      expect(parsed).not.toHaveProperty("clockHour");
      expect(parsed).not.toHaveProperty("clockRunning");
    }

    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});

test("main app running clock freezes during pause menu and habitat map and advances after resume", async ({
  browser,
}) => {
  test.setTimeout(90_000);
  const context = await browser.newContext({
    viewport: { width: 1000, height: 680 },
  });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/");
    await expect(page.locator("#start-city")).toBeEnabled();
    const clockChip = page.locator("#clock-chip");
    const clockTime = page.locator("#clock-time");
    await expect(clockChip).toHaveAttribute("data-running", "true");
    await expect(clockTime).toHaveText("10:00");

    // Enter Meridian with the clock running, then open the pause menu
    await page.locator("#start-city").click();
    await expect(page.locator("#pause")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("#pause-panel")).toBeVisible();
    await expect(page.locator("#clock-running")).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    const pausedMenuTime = await clockTime.textContent();
    await page.waitForTimeout(1500);
    await expect(clockTime).toHaveText(pausedMenuTime);

    // Resume from pause menu: HUD clock advances
    await page.locator("#resume").click();
    await expect(page.locator("#pause-panel")).toBeHidden();
    await expect(clockTime).not.toHaveText(pausedMenuTime, { timeout: 10_000 });

    // Open habitat map while running: HUD clock freezes
    await page.keyboard.press("KeyG");
    await expect(page.locator("#habitat-map")).toBeVisible();
    await expect(clockChip).toHaveAttribute("data-running", "true");

    const pausedMapTime = await clockTime.textContent();
    await page.waitForTimeout(1500);
    await expect(clockTime).toHaveText(pausedMapTime);

    // Close habitat map to resume: HUD clock advances again
    await page.keyboard.press("KeyG");
    await expect(page.locator("#habitat-map")).toBeHidden();
    await expect(page.locator("#pause")).toBeVisible();
    await expect(clockTime).not.toHaveText(pausedMapTime, { timeout: 10_000 });

    expect(errors).toEqual([]);
  } finally {
    await context.close();
  }
});
