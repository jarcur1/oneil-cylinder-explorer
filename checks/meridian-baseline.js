// Opt-in evidence capture, not a timing assertion in the browser suite.
import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import config from "../playwright.config.js";
import { RADIUS } from "../src/habitat.js";

const viewport = { width: 1280, height: 800 };
const hours = { noon: 12, dusk: 19.75, night: 23 };
const showcase = process.argv.includes("--showcase");
// Fixed [arc metres, world Y, height] coordinates, independent of future layout changes.
const views = [
  ["meridian-south", [13.8, 337.3, 2.3], [21, 359, 1.4]],
  ["market", [16, 366, 2.7], [29, 383, 1.5]],
  ["lantern-court", [26, 403, 1.7], [37, 406, 3.2]],
  ["compass-court", [1, 440, 1.7], [10, 450, 3.5]],
  ["library", [-12, 431, 1.7], [-23, 435, 2.3]],
  ["skywalk", [-12, 518.3, 10.7], [12, 450, 7]],
  ["skyroom", [44, 479.1, 43.7], [9, 395, 26]],
  ["stillwater", [Math.PI * RADIUS - 100, 362, 2.3], [48, 490, 65]],
  ["lens"],
  ["sunline", [0, 450, 95], [0, -300, 235]],
  ["greenway-control", [0, -475, 1.7], [0, -450, 2.5]],
  ["midtown-control", [0, -25, 1.7], [0, 10, 5]],
];
if (showcase) views.push(["across-away", [-12, 518.3, 10.7], [Math.PI * RADIUS - 100, 362, 2.3]]);
if (process.argv.includes("--architecture") || process.argv.includes("--gardens")) {
  views.push(
    ["dial", [-11, 440, 22], [0, 450, 0]],
    ["harvest", [22, 371, 1.7], [28, 373, 1.8]],
    ["axle", [22, 383, 1.7], [28, 385, 1.8]],
    ["roastery", [22, 395, 1.7], [28, 397, 1.8]],
    ["exchange", [67, 444, 2], [83, 448, 8]],
    ["tower-portal", [47, 466, 1.7], [48, 477, 4]],
    ["gate", [12, 438, 31], [48, 490, 51]],
    ["skywalk-rail", [-8, 520, 10.7], [18, 520, 10]],
  );
}
if (process.argv.includes("--gardens")) {
  views.push(
    ["arrival-garden", [20, 359, 1.7], [16, 377, 3]],
    ["market-verge", [21, 379, 1.6], [15, 385, 2.4]],
    ["balcony-gardens", [26, 395, 7], [37, 407, 10]],
    ["promenade", [1.5, 418, 1.7], [0, 445, 2.6]],
    ["market-walkers", [19.7, 380.6, 1.35], [21, 382.65, 0.94]],
    ["court-walkers", [-8, 445.7, 1.45], [-6.7, 443, 1.1]],
  );
}
const nightStress = process.argv.includes("--night-stress");
const route = { s: 21, y: 365, yaw: 0, hour: nightStress ? 23 : 12, dt: 1 / 30, warmup: 30, samples: 120 };
const meridian = process.env.MERIDIAN_LIGHTING || "high";
assert(["off", "performance", "high", "cinematic"].includes(meridian));
const query = meridian === "off" ? "?meridian=off" : `?graphics=${meridian}`;
const output = process.argv.slice(2).find((arg) => !arg.startsWith("--")) || `test-results/meridian-${Date.now()}`;
const file = (name) => path.join(output, name);
// Never overwrite a previous run, including the original reference set.
await mkdir(path.dirname(output), { recursive: true });
await mkdir(output);

async function frame([name, from, toward]) {
  const f = window.__worldFixture;
  const { camera, renderer, layouts } = f;
  if (name === "lens") {
    const { aimOptics } = await import("/src/stillwater-optics.js");
    aimOptics(camera, 0);
  } else {
    const { surfacePos, surfaceUp } = await import("/src/surface.js");
    const point = ([s, y, h]) => surfacePos(s / layouts.RADIUS, y, h);
    camera.position.copy(point(from));
    camera.up.copy(surfaceUp(from[0] / layouts.RADIUS));
    camera.lookAt(point(toward));
    camera.fov = 75;
    camera.updateProjectionMatrix();
  }
  f.render();
  const { render, memory } = renderer.info;
  return {
    jpeg: renderer.domElement.toDataURL("image/jpeg", 0.96).split(",")[1],
    camera: { position: camera.position.toArray(), quaternion: camera.quaternion.toArray(),
      fov: camera.fov, near: camera.near, far: camera.far },
    calls: render.calls, triangles: render.triangles, textures: memory.textures,
  };
}

// Run once for timing, separately for video. No screenshots, encoding or Node
// round trips during sampling. Fixed simulation steps keep the route comparable.
async function walk({ route, record, elevated = false }) {
  const f = window.__worldFixture;
  const { renderer } = f;
  const tick = () => new Promise(requestAnimationFrame);
  const chunks = [];
  let recorder;
  if (record) {
    recorder = new MediaRecorder(renderer.domElement.captureStream(30), {
      mimeType: "video/webm;codecs=vp8", videoBitsPerSecond: 8_000_000,
    });
    recorder.ondataavailable = ({ data }) => chunks.push(data);
    recorder.start();
  }
  const samples = [];
  const surface = elevated ? await import("/src/surface.js") : null;
  let last = await tick();
  let state;
  for (let i = 0; i < route.warmup + route.samples; i++) {
    state = f.step(route.dt, { render: !elevated });
    if (elevated) {
      // A separate moving camera pass along the Skywalk, not a controller
      // traversal. The player remains still, with no keyboard input.
      const angle = (-12 + 24 * i / (route.warmup + route.samples - 1)) / f.layouts.RADIUS;
      f.camera.position.copy(surface.surfacePos(angle, 520, 10.7));
      f.camera.up.copy(surface.surfaceUp(angle));
      f.camera.lookAt(surface.surfacePos(12 / f.layouts.RADIUS, 450, 7));
      f.render();
    }
    const { render, memory } = renderer.info;
    let now = await tick();
    // Limit playback speed on fast displays; never throttle measured frames.
    while (record && now - last < route.dt * 1000 - 1) now = await tick();
    if (!record && i >= route.warmup) {
      samples.push({ ms: now - last, calls: render.calls, triangles: render.triangles, textures: memory.textures });
    }
    last = now;
  }
  if (!record) return { samples, endY: state.y };
  const stopped = new Promise((resolve, reject) => {
    recorder.onstop = resolve;
    recorder.onerror = (event) => reject(event.error);
  });
  recorder.stop();
  await stopped;
  recorder.stream.getTracks().forEach((track) => track.stop());
  const reader = new FileReader();
  const encoded = new Promise((resolve, reject) => {
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = () => reject(reader.error);
  });
  reader.readAsDataURL(new Blob(chunks));
  return { video: await encoded, endY: state.y };
}

async function capture(browser, baseURL) {
  const page = await browser.newPage({ baseURL, viewport, deviceScaleFactor: nightStress ? 2 : 1 });
  page.setDefaultTimeout(120_000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && /shader|webgl/i.test(message.text())) errors.push(message.text());
  });
  await page.goto(`/${query}`);
  await page.locator("#start-city:enabled").waitFor();
  const readyMs = await page.evaluate(() => performance.now());
  await page.locator("#start-city").click();
  await page.locator("#pause").waitFor();
  await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
  await page.screenshot({ path: file("hud.jpg"), quality: 96 });
  const fixture = async () => {
    await page.goto(`/checks/world.html${query}`);
    await page.waitForFunction(() => Boolean(window.__worldFixture));
  };
  await fixture();
  const graphics = await page.evaluate(() => {
    const { renderer } = window.__worldFixture;
    const gl = renderer.getContext();
    const debug = gl.getExtension("WEBGL_debug_renderer_info");
    return { backend: debug ? gl.getParameter(debug.UNMASKED_RENDERER_WEBGL) : "unreported",
      webgl: gl.getParameter(gl.VERSION), pixelRatio: renderer.getPixelRatio() };
  });
  const environment = {
    browser: `Chromium ${browser.version()}`, os: `${os.platform()} ${os.release()} ${os.arch()}`,
    cpu: os.cpus()[0].model, logicalCores: os.cpus().length, ramGiB: Math.round(os.totalmem() / 2 ** 30),
    viewport, ...graphics, readyMs, meridian,
  };
  console.log(environment);
  async function run(record) {
    await page.evaluate(({ hour, s, y, yaw }) => {
      const f = window.__worldFixture;
      f.setHour(hour);
      f.player.teleport({ theta: s / f.layouts.RADIUS, y, height: 0, yaw });
    }, route);
    await page.keyboard.down("w");
    const result = await page.evaluate(walk, { route, record });
    await page.keyboard.up("w");
    assert(result.endY > route.y + 30, `Market walk stopped at ${result.endY}`);
    return result;
  }
  const { samples, endY } = await run(false);
  const summary = {};
  for (const key of Object.keys(samples[0])) {
    const values = samples.map((sample) => sample[key]).sort((a, b) => a - b);
    const percentile = (p) => values[Math.ceil(p * values.length) - 1];
    summary[key] = { median: percentile(0.5), p95: percentile(0.95), peak: values.at(-1) };
  }
  console.table(summary);
  let elevated;
  if (showcase) {
    await fixture();
    await page.evaluate(() => window.__worldFixture.setHour(12));
    elevated = (await page.evaluate(walk, { route, record: false, elevated: true })).samples;
  }
  if (process.argv.includes("--timing-only")) {
    assert.deepEqual(errors, []);
    return { environment, route, endY, summary, samples, elevated };
  }
  await fixture();
  const frames = {};
  for (const [phase, hour] of Object.entries(hours)) {
    await page.evaluate((hour) => window.__worldFixture.setHour(hour), hour);
    for (const view of views) {
      const { jpeg, ...stats } = await page.evaluate(frame, view);
      const name = `${view[0]}-${phase}`;
      if (phase !== "noon") assert.deepEqual(stats.camera, frames[`${view[0]}-noon`].camera);
      frames[name] = stats;
      await writeFile(file(`${name}.jpg`), Buffer.from(jpeg, "base64"));
    }
    console.log(`${phase}: ${views.length} views`);
  }
  await fixture();
  const clip = await run(true);
  assert.equal(clip.endY, endY);
  await writeFile(file("walk.webm"), Buffer.from(clip.video, "base64"));
  assert.deepEqual(errors, []);
  const scene = {
    stills: "Fresh world fixture, empty save, elapsed 0 s, frozen clock, surface layer, Lens uses production aim.",
    hud: "Fresh app, start-city, running from 10:00.",
    walk: "Fresh world fixture per pass, hold W north. RAF intervals, fixed simulation steps. Separate VP8 recording.",
    readyMs: "Navigation start to enabled Meridian entry observed by Playwright on local Vite.",
  };
  return { environment, scene, hours, views, frames, route, endY, summary, samples, elevated };
}

function gallery({ summary, environment }) {
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Meridian · Reference views</title><style>
body{background:#102023;color:#f5f0df;font:16px/1.5 system-ui;margin:3vw}h1{margin-bottom:0}h2{font-size:1.15rem;text-transform:capitalize}a{color:#abe6c8}section{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));gap:1rem}img,video{width:100%;display:block}p{max-width:85ch}
</style><h1>Meridian · ${meridian} lighting</h1>
<p>1280 × 800 · ${environment.browser} · ${summary.ms.median.toFixed(1)} ms median / ${summary.ms.p95.toFixed(1)} ms p95 on the market walk · <a href="capture.json">Hardware, cameras and measurements</a></p>
<p>${environment.backend.replaceAll("&", "&amp;").replaceAll("<", "&lt;")} · ${(environment.readyMs / 1000).toFixed(2)} s to entry · ${summary.calls.p95} calls / ${summary.triangles.p95} triangles at p95 · ${summary.textures.peak} peak textures</p>
<p>Each row shows noon, 19:45 and 23:00. Open any still at full resolution. The HUD uses the real app’s starting clock. Video is a separate pass, not the timing sample.</p>
<section><a href="hud.jpg"><img alt="Meridian arrival with HUD" src="hud.jpg"></a><video controls muted src="walk.webm"></video></section>
${views.map(([id]) => `<h2>${id.replaceAll("-", " ")}</h2><section>${Object.keys(hours).map((phase) => {
    const url = `${id}-${phase}.jpg`;
    return `<a href="${url}"><img src="${url}" alt="${id} ${phase}">${phase}</a>`;
  }).join("")}</section>`).join("\n")}</html>`;
}

const server = await createServer({ server: { host: "127.0.0.1", port: 0, watch: null } });
const { channel, launchOptions } = config.projects[0].use;
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel, ...launchOptions });
  const report = await capture(browser, server.resolvedUrls.local[0]);
  await writeFile(file("capture.json"), JSON.stringify(report, null, 2) + "\n");
  if (report.frames) await writeFile(file("index.html"), gallery(report));
  console.log(path.resolve(file(report.frames ? "index.html" : "capture.json")));
} finally {
  await browser?.close();
  await server.close();
}
