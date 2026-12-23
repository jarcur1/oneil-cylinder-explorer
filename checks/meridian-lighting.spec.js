import { test, expect } from "@playwright/test";
import { SAVE_KEY } from "../src/save-game.js";

test("Meridian spill reaches the night walk without relighting the opposite wall or Greenway", async ({ page }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 640, height: 400 });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() === "error" && /webgl|shader/i.test(msg.text())) errors.push(msg.text());
  });
  async function sample(preset, off = false) {
    await page.goto(`/checks/world.html?graphics=${preset}${off ? "&meridian=off" : ""}`);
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
  for (const preset of ["performance", "high", "cinematic"]) {
    // Isolate lighting from differences in multisampling and shadow resolution.
    const before = await sample(preset, true);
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

test("graphics choice survives reload and resize without changing the saved game", async ({ browser }, testInfo) => {
  test.setTimeout(180_000);
  const page = await browser.newPage({ viewport: { width: 375, height: 600 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/?graphics=unknown&route=review");
  const preset = page.getByLabel("Graphics", { exact: true });
  const canvas = page.locator("#viewport canvas");
  const saved = () => page.evaluate(key => localStorage.getItem(key), SAVE_KEY);
  await expect(page.locator("#start-city")).toBeEnabled();
  await expect(preset).toHaveValue("high");
  // Use an actual saved preference rather than comparing two empty slots.
  await page.keyboard.press("m");
  await expect.poll(saved).not.toBeNull();
  const before = await saved();
  await preset.scrollIntoViewIfNeeded();
  await page.screenshot({ path: testInfo.outputPath("compact.png") });
  for (const [quality, scale] of [["performance", 1], ["cinematic", 2], ["high", 1.75]]) {
    await Promise.all([
      page.waitForURL((url) => url.searchParams.get("graphics") === quality),
      preset.selectOption(quality),
    ]);
    await expect(page.locator("#start-city")).toBeEnabled();
    await expect(preset).toHaveValue(quality);
    expect(new URL(page.url()).searchParams.get("route")).toBe("review");
    expect(await saved()).toBe(before);
    for (const [width, height] of [[375, 600], [800, 640]]) {
      await page.setViewportSize({ width, height });
      await expect(canvas).toHaveAttribute("width", String(Math.floor(width * scale)));
      await expect(canvas).toHaveAttribute("height", String(Math.floor(height * scale)));
      expect(await page.locator("#intro").evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
  }
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.locator("#intro").evaluate(el => { el.scrollTop = 0; });
  await page.screenshot({ path: testInfo.outputPath("intro.png") });
  await page.locator("#start-city").click();
  await expect(page.locator("#pause")).toBeVisible();
  expect(errors).toEqual([]);
  await page.close();
});

test("surface repeats follow physical dimensions rather than stretching across larger props", async ({ page }) => {
  await page.goto("/checks/world.html");
  const scales = await page.evaluate(async () => {
    const { finishBox } = await import("/src/surface-finishes.js");
    const materials = ["stone", "asphalt", "plaster", "timber", "metal", "glazing", "soil", "planted"];
    return materials.map(kind => {
      const mesh = finishBox(8, 2, 4, kind);
      const { uv } = mesh.geometry.attributes;
      const map = mesh.material.map;
      const repeats = (face) => {
        const start = face * 4;
        return [(uv.getX(start + 1) - uv.getX(start)) * map.repeat.x,
          (uv.getY(start) - uv.getY(start + 2)) * map.repeat.y];
      };
      return [repeats(0), repeats(2), repeats(4)];
    });
  });
  expect(scales).toEqual([4, 4, 4, 2, 2, 3, 3, 6].map(m => [[4/m, 2/m], [8/m, 4/m], [8/m, 2/m]]));
});
