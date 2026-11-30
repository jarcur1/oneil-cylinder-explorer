import { test, expect } from "@playwright/test";

const VIEWS = {
  meridian: { s: 14, y: 428, lookS: -2, lookY: 456 },
  greenway: { s: 14, y: -472, lookS: -4, lookY: -446 },
  midtown: { s: 14, y: -18, lookS: 4, lookY: 22 },
};

const RESIDENTIAL_LANE_VIEW = {
  name: "orchard-row-lane",
  s: -132,
  y: -475,
  lookS: -132,
  lookY: -425,
};

test("crowds follow the day clock and fill Meridian, Greenway, and Midtown streets", async ({ page }, testInfo) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 1100, height: 700 });
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto("/checks/world.html");
  await page.waitForFunction(() => Boolean(window.__worldFixture));

  const counts = {};
  const districtCounts = {};
  const residentialDistricts = await page.evaluate(async () => {
    const { RESIDENTIAL_DISTRICTS } = await import("/src/crowd-paths.js");
    return [...RESIDENTIAL_DISTRICTS];
  });

  for (const hour of [3, 12, 18, 19.75]) {
    const sample = await page.evaluate(
      ({ hour, residentialDistricts }) => {
        const f = window.__worldFixture;
        f.world.clock.setHour(hour);
        // Let arrivals and departures settle at this hour before sampling.
        for (let i = 0; i < 60 * 40; i++) f.world.update(1 / 30, i / 30, null);
        const byDistrict = { meridian: 0, greenway: 0, midtown: 0 };
        for (const d of residentialDistricts) byDistrict[d] = 0;
        for (const a of f.world.crowd.agents) {
          if (a.active && a.district in byDistrict) byDistrict[a.district]++;
        }
        return { total: f.world.crowd.getActiveCount(), byDistrict };
      },
      { hour, residentialDistricts },
    );
    counts[hour] = sample.total;
    districtCounts[hour] = sample.byDistrict;

    if (hour === 18) {
      await page.evaluate(async (v) => {
        const f = window.__worldFixture;
        const { RADIUS } = f.layouts;
        const { surfacePos, surfaceUp } = await import("/src/surface.js");
        f.camera.position.copy(surfacePos(v.s / RADIUS, v.y, 1.7));
        f.camera.up.copy(surfaceUp(v.s / RADIUS));
        f.camera.lookAt(surfacePos(v.lookS / RADIUS, v.lookY, 1.5));
        f.camera.updateMatrixWorld();
        f.render();
      }, RESIDENTIAL_LANE_VIEW);
      await page.screenshot({ path: testInfo.outputPath(`crowd-${RESIDENTIAL_LANE_VIEW.name}-${hour}.png`) });
    }
    if (hour === 12 || hour === 19.75) {
      for (const [name, v] of Object.entries(VIEWS)) {
        await page.evaluate(async (v) => {
          const f = window.__worldFixture;
          const { RADIUS } = f.layouts;
          const { surfacePos, surfaceUp } = await import("/src/surface.js");
          f.camera.position.copy(surfacePos(v.s / RADIUS, v.y, 1.7));
          f.camera.up.copy(surfaceUp(v.s / RADIUS));
          f.camera.lookAt(surfacePos(v.lookS / RADIUS, v.lookY, 1.5));
          f.camera.updateMatrixWorld();
          f.render();
        }, v);
        await page.screenshot({ path: testInfo.outputPath(`crowd-${name}-${hour}.png`) });
      }
    }
  }

  const drawCalls = await page.evaluate(() => {
    let meshes = 0;
    window.__worldFixture.world.crowd.group.traverse((node) => {
      if (node.isInstancedMesh) meshes++;
    });
    return meshes;
  });

  expect(counts[12]).toBeGreaterThan(counts[3] * 2);
  expect(counts[19.75]).toBeGreaterThan(counts[3] * 2);
  expect(counts[12]).toBeGreaterThanOrEqual(70);
  expect(districtCounts[12].midtown).toBeGreaterThanOrEqual(15);
  expect(districtCounts[12].meridian).toBeGreaterThanOrEqual(25);
  expect(districtCounts[12].greenway).toBeGreaterThanOrEqual(15);
  for (const d of residentialDistricts) {
    expect(districtCounts[18][d], `${d} should have active people at 18:00`).toBeGreaterThanOrEqual(2);
  }
  expect(drawCalls).toBeLessThanOrEqual(14);
  expect(errors).toEqual([]);
});
