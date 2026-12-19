import { test, expect } from "@playwright/test";

test("Meridian spill reaches the night walk without relighting the opposite wall or Greenway", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 640, height: 400 });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() === "error" && /webgl|shader/i.test(msg.text())) errors.push(msg.text());
  });
  async function sample(preset) {
    await page.goto(`/checks/world.html?meridian=${preset}`);
    await page.waitForFunction(() => Boolean(window.__worldFixture));
    return page.evaluate(() => {
      const f = window.__worldFixture;
      const ground = (s, y) => f.sampleLuminanceAt(s, y - 0.25, 1.4, s, y, 0.05);
      const day = ground(5, 407);
      f.setHour(23);
      const lamp = ground(5, 407);
      const between = ground(5, 416);
      const shop = ground(25, 373);
      const greenway = ground(0, -468);
      const stillwater = ground(Math.PI * f.layouts.RADIUS, 355);
      f.setHour(12);
      return { day, lamp, between, shop, greenway, stillwater, back: ground(5, 407) };
    });
  }
  const before = await sample("off");
  for (const preset of ["performance", "high", "cinematic"]) {
    const lit = await sample(preset);
    expect(lit.lamp, preset).toBeGreaterThan(before.lamp + 0.08);
    expect(lit.lamp, preset).toBeGreaterThan(lit.between + 0.04);
    expect(lit.shop, preset).toBeGreaterThan(before.shop + 0.08);
    expect(lit.day, preset).toBeGreaterThan(lit.lamp);
    expect(lit.back).toBeCloseTo(lit.day, 3);
    expect(lit.greenway).toBeCloseTo(before.greenway, 3);
    expect(lit.stillwater).toBeCloseTo(before.stillwater, 3);
  }
  expect(errors).toEqual([]);
});
