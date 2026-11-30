import { test, expect } from "@playwright/test";

test("residential neighbourhoods draw calls, collisions, connector walks, and day/night/overview renders", async ({
  page,
}, testInfo) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1280, height: 760 });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));

  await page.goto("/checks/world.html");
  await page.waitForFunction(() => Boolean(window.__worldFixture));

  const inspection = await page.evaluate(async () => {
    const f = window.__worldFixture;
    const { RADIUS } = f.layouts;
    const { RESIDENTIAL_LAYOUTS } = await import("/src/residential-layouts.js");

    // 1. Draw-call budget per neighbourhood (<= 12)
    const drawCallsById = {};
    for (const layout of RESIDENTIAL_LAYOUTS) {
      const grp = f.scene.getObjectByName(`residential_${layout.id}`);
      if (!grp) throw new Error(`Missing group residential_${layout.id}`);
      let draws = 0;
      const names = [];
      grp.traverse((node) => {
        if (!node.isMesh || !node.visible) return;
        const mats = Array.isArray(node.material) ? node.material : [node.material];
        if (mats.some((m) => m && m.visible !== false)) {
          draws++;
          names.push(node.name);
        }
      });
      drawCallsById[layout.id] = { draws, names };
    }

    const hoardingGroup = f.scene.getObjectByName("stadium_hoarding");
    if (!hoardingGroup) throw new Error("Missing stadium_hoarding group");

    // Helper to walk straight in a direction until target condition or maxSteps
    const getPos = () => {
      const st = {};
      f.player.getState(st);
      const s = Math.atan2(Math.sin(st.theta), Math.cos(st.theta)) * RADIUS;
      return { s, y: st.y, height: st.height };
    };

    const walkStraight = (yaw, targetFn, maxSteps = 260) => {
      const cur = getPos();
      f.player.teleport({ theta: cur.s / RADIUS, y: cur.y, height: 0, yaw });
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyW" }));
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "ShiftLeft" }));
      for (let i = 0; i < maxSteps; i++) {
        f.step(0.05);
        if (targetFn(getPos())) break;
      }
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "ShiftLeft" }));
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "KeyW" }));
      return getPos();
    };

    // 2. House wall collision: Orchard Row row-w-0 east face at s = -140, y = -515
    f.player.teleport({ theta: -138 / RADIUS, y: -515, height: 0, yaw: -Math.PI / 2 });
    const wallHit = walkStraight(-Math.PI / 2, () => false, 40);

    // 3. Fence collision: Orchard Row cot-e-0 picket fence at s = -125, y = -516 (away from gate at y=-514)
    f.player.teleport({ theta: -127.5 / RADIUS, y: -517, height: 0, yaw: Math.PI / 2 });
    const fenceHit = walkStraight(Math.PI / 2, () => false, 40);

    // 4. Walk each connector from promenade/Greenway to each neighbourhood landmark
    // Orchard Row: start on village side (-40, -394), cross orchard rail opening at s=-80 -> (-112, -394) -> (-112, -368)
    f.player.teleport({ theta: -40 / RADIUS, y: -394, height: 0, yaw: -Math.PI / 2 });
    walkStraight(-Math.PI / 2, (p) => p.s <= -112, 260);
    const orEnd = walkStraight(0, (p) => p.y >= -368, 160);
    // Canal Terraces: (138, -466) -> (180, -466) -> (180, -430) -> (164, -430)
    f.player.teleport({ theta: 138 / RADIUS, y: -466, height: 0, yaw: Math.PI / 2 });
    walkStraight(Math.PI / 2, (p) => p.s >= 180, 200);
    walkStraight(0, (p) => p.y >= -430, 200);
    const ctEnd = walkStraight(-Math.PI / 2, (p) => p.s <= 164, 160);

    // Vesper Gardens: (-8, 650) -> (-50, 650) -> (-50, 678)
    f.player.teleport({ theta: -8 / RADIUS, y: 650, height: 0, yaw: -Math.PI / 2 });
    walkStraight(-Math.PI / 2, (p) => p.s <= -50, 200);
    const vgEnd = walkStraight(0, (p) => p.y >= 678, 160);

    // Vesper Mews: (8, 640) -> (80, 640)
    f.player.teleport({ theta: 8 / RADIUS, y: 640, height: 0, yaw: Math.PI / 2 });
    const vmEnd = walkStraight(Math.PI / 2, (p) => p.s >= 80, 260);

    return {
      drawCallsById,
      wallHit,
      fenceHit,
      walks: {
        "orchard-row": { end: orEnd, target: { s: -112, y: -368 } },
        "canal-terraces": { end: ctEnd, target: { s: 164, y: -430 } },
        "vesper-gardens": { end: vgEnd, target: { s: -50, y: 678 } },
        "vesper-mews": { end: vmEnd, target: { s: 80, y: 640 } },
      },
    };
  });

  console.log("Residential draw calls:", inspection.drawCallsById);
  for (const [id, info] of Object.entries(inspection.drawCallsById)) {
    expect(info.draws, `${id} draw calls`).toBeLessThanOrEqual(12);
    expect(info.draws, `${id} draw calls`).toBeGreaterThanOrEqual(5);
  }

  // Wall collision stopped outside s = -140
  expect(inspection.wallHit.s).toBeGreaterThan(-140);
  expect(inspection.wallHit.s).toBeLessThan(-139.0);

  // Fence collision stopped outside s = -125.25
  expect(inspection.fenceHit.s).toBeLessThan(-125.1);
  expect(inspection.fenceHit.s).toBeGreaterThan(-126.5);

  // Connector walks reached within landmark discovery radius (10m)
  for (const [id, w] of Object.entries(inspection.walks)) {
    const dist = Math.hypot(w.end.s - w.target.s, w.end.y - w.target.y);
    expect(dist, `${id} walk distance to landmark`).toBeLessThan(6.0);
  }

  // Day & Night screenshots for each neighbourhood
  const views = [
    { id: "orchard-row", cam: [-132, -455, 2.2], look: [-136, -400, 4.5] },
    { id: "canal-terraces", cam: [180, -475, 2.2], look: [176, -420, 4.5] },
    { id: "vesper-gardens", cam: [-50, 646, 2.4], look: [-50, 690, 6.0] },
    { id: "vesper-mews", cam: [80, 618, 2.2], look: [80, 668, 4.5] },
  ];

  for (const v of views) {
    // Day (12:00)
    await page.evaluate(async (view) => {
      const f = window.__worldFixture;
      const { RADIUS } = f.layouts;
      const { surfacePos, surfaceUp } = await import("/src/surface.js");
      f.world.clock.setHour(12);
      f.world.update(0, 0, null);
      f.camera.layers.set(0);
      f.camera.position.copy(surfacePos(view.cam[0] / RADIUS, view.cam[1], view.cam[2]));
      f.camera.up.copy(surfaceUp(view.cam[0] / RADIUS));
      f.camera.lookAt(surfacePos(view.look[0] / RADIUS, view.look[1], view.look[2]));
      f.camera.updateMatrixWorld();
      f.render();
    }, v);
    await page.screenshot({ path: testInfo.outputPath(`${v.id}-day.png`) });

    // Night (23:00) + verify nightGlow active
    const maxEmissive = await page.evaluate(async (view) => {
      const f = window.__worldFixture;
      const { RADIUS } = f.layouts;
      const { surfacePos, surfaceUp } = await import("/src/surface.js");
      f.world.clock.setHour(23);
      f.world.update(0, 0, null);
      f.camera.layers.set(0);
      f.camera.position.copy(surfacePos(view.cam[0] / RADIUS, view.cam[1], view.cam[2]));
      f.camera.up.copy(surfaceUp(view.cam[0] / RADIUS));
      f.camera.lookAt(surfacePos(view.look[0] / RADIUS, view.look[1], view.look[2]));
      f.camera.updateMatrixWorld();
      f.render();

      const grp = f.scene.getObjectByName(`residential_${view.id}`);
      let maxE = 0;
      grp.traverse((node) => {
        if (node.isMesh && node.material?.userData?.nightGlow) {
          maxE = Math.max(maxE, node.material.emissiveIntensity || 0);
        }
      });
      return maxE;
    }, v);
    expect(maxEmissive, `${v.id} nightGlow emissive`).toBeGreaterThan(0.8);
    await page.screenshot({ path: testInfo.outputPath(`${v.id}-night.png`) });
  }

  // Elevated overview showing Vesper Gardens, Vesper Mews, and the New Dawn Stadium hoarding
  await page.evaluate(async () => {
    const f = window.__worldFixture;
    const { RADIUS } = f.layouts;
    const { surfacePos, surfaceUp } = await import("/src/surface.js");
    f.world.clock.setHour(12);
    f.world.update(0, 0, null);
    f.camera.layers.set(0);
    f.camera.position.copy(surfacePos(35 / RADIUS, 545, 75));
    f.camera.up.copy(surfaceUp(35 / RADIUS));
    f.camera.lookAt(surfacePos(45 / RADIUS, 685, 4));
    f.camera.updateMatrixWorld();
    f.render();
  });
  await page.screenshot({ path: testInfo.outputPath("neighbourhoods-overview.png") });

  expect(errors).toEqual([]);
});
