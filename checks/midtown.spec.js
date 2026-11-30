import { test, expect } from "@playwright/test";

test("Midtown draw-call budget, building collision, avenue & Foundry Square walks, and day/night/overview renders", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 760 });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await page.goto("/checks/world.html");
  await page.waitForFunction(() => Boolean(window.__worldFixture));

  const inspection = await page.evaluate(() => {
    const f = window.__worldFixture;
    const midtownGroup = f.scene.getObjectByName("midtown_city_blocks");
    if (!midtownGroup) throw new Error("midtown_city_blocks group missing");

    let drawCalls = 0;
    const meshNames = [];
    const castNames = [];
    const noCastNames = [];
    midtownGroup.traverse((node) => {
      if (!node.isMesh) return;
      const mats = Array.isArray(node.material) ? node.material : [node.material];
      const hasVisibleMat = mats.some((m) => m && m.visible !== false);
      if (!node.visible || !hasVisibleMat) return;
      drawCalls++;
      meshNames.push(node.name);
      if (node.castShadow) castNames.push(node.name);
      else noCastNames.push(node.name);
    });

    // 1. Building collision check: pick a building with an exposed west face on s = 12 avenue
    const { RADIUS, MIDTOWN_LAYOUT, DISTRICT_BOUNDS, CITY_BOUNDS, MIDTOWN_STOPS } = f.layouts;
    const targetBldg = MIDTOWN_LAYOUT.buildings.find(
      (b) => b.door.side === "west" && b.tiers[0].rect.sMin >= 12 && b.tiers[0].rect.sMin <= 20,
    );
    if (!targetBldg) throw new Error("No avenue-facing west-door Midtown building found");
    const podium = targetBldg.tiers[0].rect;
    const startS = podium.sMin - 2.0;
    f.player.teleport({
      theta: startS / RADIUS,
      y: targetBldg.door.y,
      height: 0,
      yaw: Math.PI / 2, // +s (East, straight into building west wall)
    });
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW" }));
    for (let i = 0; i < 40; i++) f.step(0.05);
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyW" }));
    const blockedState = {};
    f.player.getState(blockedState);
    const blockedS = Math.atan2(Math.sin(blockedState.theta), Math.cos(blockedState.theta)) * RADIUS;

    // 2. Walk the entire Line 01 avenue (west promenade lane s = -3.2, clear of s = 0 median beds & s = -5.2 columns)
    const greenwayNorthY = DISTRICT_BOUNDS.maxY;
    const meridianSouthY = CITY_BOUNDS.minY;
    f.player.teleport({
      theta: -3.2 / RADIUS,
      y: greenwayNorthY,
      height: 0,
      yaw: 0, // +y (North)
    });
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW" }));
    window.dispatchEvent(new KeyboardEvent("keydown", { code: "ShiftLeft" }));
    let avenueSteps = 0;
    const avenueState = {};
    for (let i = 0; i < 2000; i++) {
      f.step(0.05);
      avenueSteps++;
      f.player.getState(avenueState);
      if (avenueState.y >= meridianSouthY) break;
    }
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "ShiftLeft" }));
    window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyW" }));
    const avenueS = Math.atan2(Math.sin(avenueState.theta), Math.cos(avenueState.theta)) * RADIUS;
    const avenueEndY = avenueState.y;

    // 3. Walk from Central Station plaza to Foundry Square (s=0,y=0 -> s=0,y=60 -> s=90,y=60 -> s=90,y=78)
    const walkLeg = (yaw, targetCheck) => {
      f.player.teleport({
        theta: f.player.getState(avenueState).theta,
        y: avenueState.y,
        height: 0,
        yaw,
      });
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW" }));
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "ShiftLeft" }));
      for (let i = 0; i < 400; i++) {
        f.step(0.05);
        f.player.getState(avenueState);
        if (targetCheck(avenueState)) break;
      }
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "ShiftLeft" }));
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyW" }));
    };

    f.player.teleport({ theta: -3.2 / RADIUS, y: 0, height: 0, yaw: 0 });
    f.player.getState(avenueState);
    walkLeg(0, (st) => st.y >= 60);
    walkLeg(Math.PI / 2, (st) => Math.atan2(Math.sin(st.theta), Math.cos(st.theta)) * RADIUS >= 87);
    walkLeg(0, (st) => st.y >= 78);

    const foundryEndS = Math.atan2(Math.sin(avenueState.theta), Math.cos(avenueState.theta)) * RADIUS;
    const foundryEndY = avenueState.y;
    const foundryStop = MIDTOWN_STOPS.find((s) => s.id === "midtown-foundry");
    const foundryDist = Math.hypot(foundryEndS - 90, foundryEndY - 90);

    return {
      drawCalls,
      meshNames,
      castNames,
      noCastNames,
      podiumSMin: podium.sMin,
      blockedS,
      avenueStartY: greenwayNorthY,
      avenueTargetY: meridianSouthY,
      avenueEndY,
      avenueS,
      avenueSteps,
      foundryEndS,
      foundryEndY,
      foundryDist,
      foundryRadius: foundryStop.radius,
    };
  });

  console.log("Midtown color-pass draw calls:", inspection.drawCalls, inspection.meshNames);
  expect(inspection.drawCalls).toBeLessThanOrEqual(30);
  expect(inspection.drawCalls).toBeGreaterThanOrEqual(15);
  expect(inspection.castNames.length).toBeGreaterThan(0);
  expect(inspection.castNames.every((n) => n.startsWith("midtown_podium_") || n.startsWith("midtown_roof_") || n.startsWith("midtown_facade_"))).toBe(true);
  expect(inspection.noCastNames).toContain("midtown_roads");
  expect(inspection.noCastNames).toContain("midtown_shop_glazing_east");

  // Building collision must stop player outside podium west wall
  expect(inspection.blockedS).toBeLessThan(inspection.podiumSMin);
  expect(inspection.blockedS).toBeGreaterThan(inspection.podiumSMin - 1.0);

  // Avenue walk from Greenway north edge (-330) to Meridian south edge (+375) along s=-3.2 promenade lane
  expect(inspection.avenueEndY).toBeGreaterThanOrEqual(inspection.avenueTargetY);
  expect(Math.abs(inspection.avenueS - -3.2)).toBeLessThan(0.5);
  // Foundry Square reachable within landmark discovery radius
  expect(inspection.foundryEndS).toBeGreaterThanOrEqual(67);
  expect(inspection.foundryEndS).toBeLessThanOrEqual(113);
  expect(inspection.foundryEndY).toBeGreaterThanOrEqual(67);
  expect(inspection.foundryEndY).toBeLessThanOrEqual(113);
  expect(inspection.foundryDist).toBeLessThan(inspection.foundryRadius);

  // Verify Central Station clear zone and every Midtown crowd edge stay clear of new props & median beds
  const clearance = await page.evaluate(async () => {
    const { MIDTOWN_LAYOUT } = await import("/src/midtown-layout.js");
    const { collectCityBlockObstacles } = await import("/src/city-block-kit.js");
    const { nodes, edges } = await import("/src/crowd-paths.js");
    const { RADIUS } = window.__worldFixture.layouts;
    const pad = MIDTOWN_LAYOUT.stationPad;
    const obstacles = collectCityBlockObstacles(MIDTOWN_LAYOUT);
    const padHits = [];
    for (const obs of obstacles) {
      const os = obs.theta * RADIUS;
      if (
        os + obs.width * 0.5 > pad.s - 1 &&
        os - obs.width * 0.5 < pad.s + 1 &&
        obs.y + obs.depth * 0.5 > pad.y - 1 &&
        obs.y - obs.depth * 0.5 < pad.y + 1
      ) {
        padHits.push({ os, y: obs.y });
      }
    }
    const nodeById = new Map(nodes.map((n) => [n.id, n]));
    const midtownEdges = edges.filter((e) => {
      const a = nodeById.get(e.fromId);
      const b = nodeById.get(e.toId);
      return a && b && a.district === "midtown" && b.district === "midtown";
    });
    const edgeHits = [];
    for (const edge of midtownEdges) {
      const a = nodeById.get(edge.fromId);
      const b = nodeById.get(edge.toId);
      const steps = Math.max(4, Math.ceil(Math.hypot(b.s - a.s, b.y - a.y) / 1.0));
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const ps = a.s + (b.s - a.s) * t;
        const py = a.y + (b.y - a.y) * t;
        for (const obs of obstacles) {
          if (obs.base > 1.8) continue;
          const os = obs.theta * RADIUS;
          if (
            Math.abs(ps - os) < obs.width * 0.5 + 0.15 &&
            Math.abs(py - obs.y) < obs.depth * 0.5 + 0.15
          ) {
            edgeHits.push({ edge: edge.id, ps, py, os, oy: obs.y });
            break;
          }
        }
        if (edgeHits.length >= 5) break;
      }
      if (edgeHits.length >= 5) break;
    }
    return { padHits, edgeHits };
  });
  expect(clearance.padHits).toEqual([]);
  expect(clearance.edgeHits).toEqual([]);

  // Day street screenshot (12:00)
  await page.evaluate(async () => {
    const f = window.__worldFixture;
    const { RADIUS } = f.layouts;
    const { surfacePos, surfaceUp } = await import("/src/surface.js");
    f.world.clock.setHour(12);
    f.world.update(0, 0, null);
    f.camera.layers.set(0);
    f.camera.position.copy(surfacePos(-10.5 / RADIUS, -26, 1.7));
    f.camera.up.copy(surfaceUp(-10.5 / RADIUS));
    f.camera.lookAt(surfacePos(20 / RADIUS, 24, 9));
    f.camera.updateMatrixWorld();
    f.render();
  });
  await page.screenshot({ path: testInfo.outputPath("midtown-day.png") });

  // Night street screenshot (23:00 via world.clock.setHour) + verify nightGlow active
  const nightGlowCheck = await page.evaluate(async () => {
    const f = window.__worldFixture;
    const { RADIUS } = f.layouts;
    const { surfacePos, surfaceUp } = await import("/src/surface.js");
    f.world.clock.setHour(23);
    f.world.update(0, 0, null);
    f.camera.layers.set(0);
    f.camera.position.copy(surfacePos(-10.5 / RADIUS, -26, 1.7));
    f.camera.up.copy(surfaceUp(-10.5 / RADIUS));
    f.camera.lookAt(surfacePos(20 / RADIUS, 24, 9));
    f.camera.updateMatrixWorld();
    f.render();

    const midtownGroup = f.scene.getObjectByName("midtown_city_blocks");
    const emissives = {};
    midtownGroup.traverse((node) => {
      if (!node.isMesh || !node.material?.userData?.nightGlow) return;
      emissives[node.name] = node.material.emissiveIntensity;
    });
    return emissives;
  });
  expect(nightGlowCheck.midtown_shop_glazing_east).toBeGreaterThan(0.8);
  expect(nightGlowCheck.midtown_facade_residential_east).toBeGreaterThan(0.8);
  expect(nightGlowCheck.midtown_lamp_heads).toBeGreaterThan(1.0);
  await page.screenshot({ path: testInfo.outputPath("midtown-night.png") });

  // Elevated overview screenshot (daylight)
  await page.evaluate(async () => {
    const f = window.__worldFixture;
    const { RADIUS } = f.layouts;
    const { surfacePos, surfaceUp } = await import("/src/surface.js");
    f.world.clock.setHour(12);
    f.world.update(0, 0, null);
    f.camera.layers.set(0);
    f.camera.position.copy(surfacePos(-105 / RADIUS, -230, 95));
    f.camera.up.copy(surfaceUp(-105 / RADIUS));
    f.camera.lookAt(surfacePos(14 / RADIUS, 35, 6));
    f.camera.updateMatrixWorld();
    f.render();
  });
  await page.screenshot({ path: testInfo.outputPath("midtown-overview.png") });

  // Street-level avenue day shot (showing banded stone setts, planted median beds + trees, awnings, facade warmth)
  await page.evaluate(async () => {
    const f = window.__worldFixture;
    const { RADIUS } = f.layouts;
    const { surfacePos, surfaceUp } = await import("/src/surface.js");
    f.world.clock.setHour(12);
    f.world.update(0, 0, null);
    f.camera.layers.set(0);
    f.camera.position.copy(surfacePos(-3.6 / RADIUS, 20, 1.7));
    f.camera.up.copy(surfaceUp(-3.6 / RADIUS));
    f.camera.lookAt(surfacePos(1.5 / RADIUS, 62, 3.2));
    f.camera.updateMatrixWorld();
    f.render();
  });
  await page.screenshot({ path: testInfo.outputPath("midtown-avenue-day.png") });

  // Street-level avenue night shot (23:00)
  await page.evaluate(async () => {
    const f = window.__worldFixture;
    const { RADIUS } = f.layouts;
    const { surfacePos, surfaceUp } = await import("/src/surface.js");
    f.world.clock.setHour(23);
    f.world.update(0, 0, null);
    f.camera.layers.set(0);
    f.camera.position.copy(surfacePos(-3.6 / RADIUS, 20, 1.7));
    f.camera.up.copy(surfaceUp(-3.6 / RADIUS));
    f.camera.lookAt(surfacePos(1.5 / RADIUS, 62, 3.2));
    f.camera.updateMatrixWorld();
    f.render();
  });
  await page.screenshot({ path: testInfo.outputPath("midtown-avenue-night.png") });

  // Café terrace close-up (daylight)
  await page.evaluate(async () => {
    const f = window.__worldFixture;
    const { RADIUS } = f.layouts;
    const { surfacePos, surfaceUp } = await import("/src/surface.js");
    const { MIDTOWN_LAYOUT } = await import("/src/midtown-layout.js");
    const cafe = MIDTOWN_LAYOUT.props.find((p) => p.kind === "cafe-table" && p.s > 0 && p.y > 0) || MIDTOWN_LAYOUT.props.find((p) => p.kind === "cafe-table");
    f.world.clock.setHour(12);
    f.world.update(0, 0, null);
    f.camera.layers.set(0);
    const camS = cafe.s > 0 ? cafe.s - 4.2 : cafe.s + 4.2;
    f.camera.position.copy(surfacePos(camS / RADIUS, cafe.y - 4.2, 1.7));
    f.camera.up.copy(surfaceUp(camS / RADIUS));
    f.camera.lookAt(surfacePos(cafe.s / RADIUS, cafe.y + 0.5, 1.5));
    f.camera.updateMatrixWorld();
    f.render();
  });
  await page.screenshot({ path: testInfo.outputPath("midtown-cafe-terrace.png") });

  expect(errors).toEqual([]);
});

test("habitat map displays Midtown zone and Foundry Square / Central Station pins", async ({
  page,
}) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1100, height: 720 });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await page.goto("/");
  await expect(page.locator("#start-greenway")).toBeEnabled();
  await page.locator("#start-greenway").click();
  await page.keyboard.press("KeyG");
  await expect(page.locator("#habitat-map")).toBeVisible();

  const mapCheck = await page.locator("#habitat-map").evaluate(() => {
    const zones = document.querySelector("#habitat-map .map-zones-layer");
    const labels = [...zones.querySelectorAll("text")].map((el) => el.textContent);
    const cityRects = [...zones.querySelectorAll("rect.map-zone-city")].map((r) => ({
      x: Number(r.getAttribute("x")),
      y: Number(r.getAttribute("y")),
      width: Number(r.getAttribute("width")),
      height: Number(r.getAttribute("height")),
    }));
    const foundryPin = document.querySelector('#habitat-map [data-marker-id="midtown-foundry"] .map-pin-hit');
    const centralPin = document.querySelector('#habitat-map [data-marker-id="tram-central"] .map-pin-hit');
    const pinCoords = (el) =>
      el ? { x: Number(el.getAttribute("cx")), y: Number(el.getAttribute("cy")) } : null;
    const fPt = pinCoords(foundryPin);
    const cPt = pinCoords(centralPin);
    const midtownRect = cityRects.find(
      (r) =>
        fPt &&
        cPt &&
        fPt.x >= r.x &&
        fPt.x <= r.x + r.width &&
        fPt.y >= r.y &&
        fPt.y <= r.y + r.height &&
        cPt.x >= r.x &&
        cPt.x <= r.x + r.width &&
        cPt.y >= r.y &&
        cPt.y <= r.y + r.height,
    );
    return { labels, cityRectsCount: cityRects.length, fPt, cPt, hasMidtownRect: Boolean(midtownRect) };
  });

  expect(mapCheck.labels).toContain("Midtown");
  expect(mapCheck.cityRectsCount).toBe(2); // Meridian + Midtown
  expect(mapCheck.fPt).not.toBeNull();
  expect(mapCheck.cPt).not.toBeNull();
  expect(mapCheck.hasMidtownRect).toBe(true);

  await page.locator('#habitat-map button[data-destination-id="midtown-foundry"]').click();
  await expect(page.locator("#habitat-map-active-waypoint")).toContainText("Foundry Square");

  await page.locator('[data-map-layer="service"]').click();
  await expect(page.locator(".map-zones-layer")).not.toContainText("Midtown");
  expect(errors).toEqual([]);
});
