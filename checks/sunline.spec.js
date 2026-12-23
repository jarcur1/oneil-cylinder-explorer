import { test, expect } from "@playwright/test";
import { writeFile } from "node:fs/promises";

const hours = { dawn: 6.25, noon: 12, dusk: 19.75, night: 23 };
const review = process.env.CAPTURE_SUNLINE === "1";

for (const tier of ["performance", "high", "cinematic"]) {
  test(`${tier}: SL-02 loses and recovers radiance independently of its neighbours`, async ({ page }, info) => {
    test.setTimeout(180_000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    page.on("console", m => {
      if (m.type() === "error" && /webgl|shader/i.test(m.text())) errors.push(m.text());
    });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/checks/world.html?graphics=${tier}`);
    await page.waitForFunction(() => Boolean(window.__worldFixture));
    const baseline = {};
    for (const phase of ["available", "isolated", "replaced", "complete"]) {
      const reached = await page.evaluate(async phase => {
        const f = window.__worldFixture;
        const { ENDCAP_HUBS, SUNLINE_PANEL, AXIAL_HEIGHT } = await import("/src/sunline-layout.js");
        const { sunline } = f.world;
        if (phase !== "available") {
          const panel = phase === "replaced";
          const target = panel ? SUNLINE_PANEL : ENDCAP_HUBS[phase === "isolated" ? 0 : 1].control;
          sunline.interact({ theta: target.theta, y: target.y, height: AXIAL_HEIGHT,
            traversalMode: panel ? "trolley" : "secured", grounded: true });
          for (let i = 0; i < 8; i++) f.step(0.25);
        }
        return sunline.getPhase();
      }, phase);
      expect(reached).toBe(phase);
      for (const [time, hour] of Object.entries(hours)) {
        const { power, images } = await page.evaluate(async ({ hour, review }) => {
          const f = window.__worldFixture;
          const { camera, renderer, layouts, world } = f;
          const { SERVICE_MODULE_Y: y, SUNLINE_MODULE_LENGTH: length } = await import("/src/sunline-layout.js");
          f.setHour(hour);
          // Same sightline and local offset on adjacent modules, away from collars.
          const power = [y, y + length].map(center =>
            f.sampleLuminanceAt(0, center + 60, 120, 0, center + 13, layouts.RADIUS));
          // The Greenway rail itself dims during isolation. Compare with and
          // without the camera-facing halo at the same hour and power state.
          if (world.sunline.getPhase() === "available") {
            const halo = f.scene.getObjectByName("sunline_glow_1");
            const rail = () => f.sampleLuminanceAt(0, -475, 1.7, 0, y, layouts.RADIUS);
            const lit = rail();
            halo.visible = false;
            const unlit = rail();
            halo.visible = true;
            if (Math.abs(lit - unlit) > 0.001) throw new Error(`Light leaked through the rail at ${hour}`);
          }
          const images = {};
          if (review) {
            const { surfacePos, surfaceUp } = await import("/src/surface.js");
            const { aimOptics } = await import("/src/stillwater-optics.js");
            function shot(name, eye, target) {
              if (eye) {
                camera.position.copy(surfacePos(...eye));
                camera.up.copy(surfaceUp(eye[0]));
                camera.lookAt(surfacePos(...target));
                camera.fov = 75;
                camera.updateProjectionMatrix();
              }
              f.render();
              images[name] = renderer.domElement.toDataURL("image/webp", 0.9).split(",")[1];
            }
            const r = layouts.RADIUS;
            shot("ground", [24/r, -475, 1.7], [0, y, r]);
            shot("greenway", [0, -475, 1.7], [0, -450, 2.5]);
            shot("skyroom", [44/r, 479.1, 43.7], [9/r, 395, 26]);
            aimOptics(camera, 0);
            shot("lens");
            shot("joint", [0, y + length/2 - 24, r - 16], [0, y + length/2, r]);
            world.sunline.update(0, 0, { traversalMode: "trolley", y, railDirection: 1 });
            shot("axial", [Math.PI, y, r - 8.3], [Math.PI, y + 18, r - 9.5]);
            shot("panel", [Math.PI, y, r - 8.3], [Math.PI + 0.18, y, r - 8.6]);
          }
          return { power, images };
        }, { hour, review });
        if (phase === "available") baseline[time] = power;
        const [section, adjacent] = baseline[time];
        expect(power[1]).toBeCloseTo(adjacent, 2);
        if (phase === "isolated" || phase === "replaced") expect(power[0]).toBeLessThan(section - 0.04);
        if (phase === "complete") expect(power[0]).toBeCloseTo(section, 2);
        for (const [name, data] of Object.entries(images)) {
          await writeFile(info.outputPath(`${tier}-${phase}-${time}-${name}.webp`), Buffer.from(data, "base64"));
        }
      }
    }
    expect(errors).toEqual([]);
  });
}
