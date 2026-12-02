import { expect, test } from "@playwright/test";
import { RADIUS } from "../src/habitat.js";
import { STADIUM_TEE } from "../src/stadium-layout.js";

async function openWorld(page) {
  await page.setViewportSize({ width: 1120, height: 700 });
  await page.goto("/checks/world.html");
  await page.waitForFunction(() => Boolean(window.__worldFixture));
}

// Keep yaw fixed. Each leg uses the real player's input and collision controller;
// the only teleport is onto the public route's starting point.
function walkRoute({ start, legs, radius }) {
  const { player, step } = window.__worldFixture;
  player.teleport({ theta: start.s / radius, y: start.y, height: start.height ?? 0, yaw: 0 });
  const state = {};
  const read = () => {
    player.getState(state);
    return { s: state.theta * radius, y: state.y, height: state.height, grounded: state.grounded };
  };
  const send = (type, code) => window.dispatchEvent(new KeyboardEvent(type, { code }));
  return legs.map(([axis, target]) => {
    const before = read();
    const forwards = target > before[axis];
    const code = axis === "s" ? (forwards ? "KeyD" : "KeyA") : (forwards ? "KeyW" : "KeyS");
    const sprint = Math.abs(target - before[axis]) > 20;
    if (sprint) send("keydown", "ShiftLeft");
    send("keydown", code);
    let at = before;
    for (let i = 0; i < 1000 && (forwards ? at[axis] < target : at[axis] > target); i++) {
      step(1 / 30, { updateWorld: false });
      at = read();
    }
    send("keyup", code);
    if (sprint) send("keyup", "ShiftLeft");
    return at;
  });
}

function expectRoute(legs, samples) {
  for (const [i, [axis, target]] of legs.entries()) {
    expect(Math.abs(samples[i][axis] - target), `leg ${i + 1}: ${axis}=${target}`).toBeLessThan(0.65);
  }
}

async function captureView(page, file, from, towards, hour = 12) {
  await page.evaluate(async ({ from, towards, hour }) => {
    const { surfacePos, surfaceUp } = await import("/src/surface.js");
    const { camera, render, setHour, layouts: { RADIUS } } = window.__worldFixture;
    setHour(hour);
    camera.layers.set(0);
    camera.position.copy(surfacePos(from[0] / RADIUS, from[1], from[2]));
    camera.up.copy(surfaceUp(from[0] / RADIUS));
    camera.lookAt(surfacePos(towards[0] / RADIUS, towards[1], towards[2]));
    camera.updateMatrixWorld();
    render();
  }, { from, towards, hour });
  await page.screenshot({ path: file });
}

test("walk from Greenway, climb the Aurora overlook, and return around the fields", async ({ page }, testInfo) => {
  await openWorld(page);
  const legs = [
    ["y", -630], ["s", 24], ["y", -782], ["s", 80], ["y", -801],
    ["y", -782], ["s", 128], ["y", -630], ["s", 0], ["y", -528],
  ];
  const samples = await page.evaluate(walkRoute, { start: { s: 0, y: -528 }, legs, radius: RADIUS });
  expectRoute(legs, samples);
  expect(samples[4].grounded).toBe(true);
  expect(samples[4].height).toBeCloseTo(1.8, 3);
  expect(samples[9].grounded).toBe(true);
  expect(samples[9].height).toBe(0);
  const [silo] = await page.evaluate(walkRoute, {
    start: { s: 134.6, y: -706 }, legs: [["y", -700]], radius: RADIUS,
  });
  expect(silo.y).toBeGreaterThan(-703.5);
  expect(silo.y).toBeLessThan(-701);
  await captureView(page, testInfo.outputPath("aurora-entrance.png"), [1, -633, 1.7], [44, -630, 2.1]);
  await captureView(page, testInfo.outputPath("aurora-overlook.png"), [80, -801, 3.5], [82, -685, 1]);
});

test("walk through the stadium gate, climb the west stand, and return to the concourse", async ({ page }, testInfo) => {
  await openWorld(page);
  const legs = [
    ["y", 694], ["s", 112], ["y", 706], ["s", 150], ["y", 714],
    ["y", 737], ["s", 83], ["s", 79], ["s", 150], ["y", 706],
  ];
  const samples = await page.evaluate(walkRoute, { start: { s: 80, y: 676 }, legs, radius: RADIUS });
  expectRoute(legs.slice(0, 7), samples);
  expectRoute(legs.slice(8), samples.slice(8));
  expect(samples[4].height).toBe(0);
  expect(samples[6].grounded).toBe(true);
  expect(samples[6].height).toBeCloseTo(2.4, 3);
  expect(samples[7].s).toBeGreaterThan(80);
  expect(samples[7].s).toBeLessThan(81.5);
  expect(samples[9].grounded).toBe(true);
  expect(samples[9].height).toBe(0);
  const [seats] = await page.evaluate(walkRoute, {
    // Stand on this tread, beyond the higher tread's foot-support radius.
    start: { s: 97.33, y: 737, height: 0.8 }, legs: [["y", 741]], radius: RADIUS,
  });
  expect(seats.y).toBeGreaterThan(737.5);
  expect(seats.y).toBeLessThan(738.4);
  expect(seats.height).toBeCloseTo(0.8, 3);
  await captureView(page, testInfo.outputPath("stadium-concourse.png"), [84, 694, 1.7], [119, 697, 2.3]);
  await captureView(page, testInfo.outputPath("stadium-stands.png"), [83, 737, 4.1], [152, 738, 1.3]);
});

test("kick with E, freeze the flight on the map, and watch the ball return for another shot", async ({ page }, testInfo) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 640, height: 400 });
  // The walk tests cover physical access. Substitute just the start pose so
  // this production-page interaction test doesn't drive a 400 m approach.
  const start = { theta: STADIUM_TEE.s / RADIUS, y: STADIUM_TEE.y - 1.2, height: 0 };
  await page.route(
    (url) => url.pathname === "/src/city-layout.js" && !url.searchParams.has("authored"),
    (route) => route.fulfill({
      contentType: "application/javascript",
      body: `export * from "/src/city-layout.js?authored"; export const CITY_ARRIVAL = ${JSON.stringify(start)};`,
    }),
  );
  await page.goto("/");
  await page.locator("#start-city").click();
  await page.evaluate(async (radius) => {
    const { name } = performance.getEntriesByType("resource").find(({ name }) => /\/three\.js\?/.test(name));
    const { Scene } = await import(name);
    const previous = Scene.prototype.onAfterRender;
    Scene.prototype.onAfterRender = function (renderer, scene, camera) {
      previous?.call(this, renderer, scene, camera);
      if (window.readStadiumBall) return;
      const ball = scene.getObjectByName("stadium_ball");
      if (!ball) return;
      window.readStadiumBall = () => {
        const { x, y, z } = ball.position;
        return { s: Math.atan2(x, -z) * radius, y, h: radius - Math.hypot(x, z) };
      };
    };
  }, RADIUS);
  await page.waitForFunction(() => Boolean(window.readStadiumBall));

  const prompt = page.locator("#interaction:visible #interaction-label");
  const save = () => page.evaluate(() => localStorage.getItem("new-dawn.save.v1"));
  const ballPosition = () => page.evaluate(() => window.readStadiumBall());

  await expect(prompt).toContainText(/kick/i);
  await page.screenshot({ path: testInfo.outputPath("stadium-kick-tee.png") });
  const before = await save();
  const tee = await ballPosition();
  await page.keyboard.press("KeyE");
  await expect(page.locator("#toast")).toContainText("Watch where the ball lands");
  await expect(prompt).toBeHidden();
  await page.waitForFunction((y) => window.readStadiumBall().y > y + 1.5, tee.y);
  await page.keyboard.press("KeyG");
  await expect(page.locator("#habitat-map")).toBeVisible();
  const pausedPose = await ballPosition();
  expect(pausedPose.h).toBeGreaterThan(tee.h + 0.5);
  await page.keyboard.press("KeyE");
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  expect(await ballPosition()).toEqual(pausedPose);
  await page.locator("#map-close").click();
  const landed = await page.waitForFunction(({ y, h }) => {
    const pose = window.readStadiumBall();
    return pose.y > y + 32 && Math.abs(pose.h - h) < 1e-6 && pose;
  }, tee);
  const landing = await landed.jsonValue();
  expect(landing.s - tee.s).toBeGreaterThan(3);
  expect(landing.s - tee.s).toBeLessThan(4);
  await expect(prompt).toContainText(/kick/i, { timeout: 25_000 });
  expect(await ballPosition()).toEqual(tee);
  await page.keyboard.press("KeyE");
  await page.waitForFunction((y) => window.readStadiumBall().y > y + 1.5, tee.y);
  expect(await save()).toBe(before);
});

test("the surface map tracks both new public destinations", async ({ page }) => {
  await page.goto("/");
  await page.locator("#map-toggle").click();
  const map = page.locator("#habitat-map");
  await expect(map).toBeVisible();
  for (const [id, title] of [
    ["aurora-fields-overlook", "Aurora Fields overlook"],
    ["new-dawn-stadium", "New Dawn Stadium"],
  ]) {
    const button = map.locator(`button[data-destination-id="${id}"]`);
    await expect(button).toContainText(title);
    await expect(button).toContainText("PUBLIC");
    await button.click();
    await expect(button).toHaveAttribute("aria-pressed", "true");
  }
});
