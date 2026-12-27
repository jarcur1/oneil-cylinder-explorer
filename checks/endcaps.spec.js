import { test, expect } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import { RADIUS } from "../src/habitat.js";
import { ENDCAP_HUBS } from "../src/sunline-layout.js";

// Camera coordinates are [theta, longitudinal metres, height]. Fixed before
// remastering; the axis views are free cameras rather than playable stops.
const views = [
  ["aurora", [80 / RADIUS, -801, 3.5], [80 / RADIUS, -900, 108]],
  ["vesper", [-50 / RADIUS, 678, 1.7], [0, 900, 195]],
  ["stadium", [150 / RADIUS, 735, 1.7], [150 / RADIUS, 900, 158]],
];
for (const { side, rim, trolley } of ENDCAP_HUBS) {
  const id = side < 0 ? "a" : "b";
  views.push(
    [`axis-${id}`, [0, side * 410, 325], [0, side * 900, RADIUS]],
    [`rim-${id}`, [rim.theta + 0.016, side * 862, 1.7], [rim.theta, side * 877, 5]],
    [`lift-${id}`, [rim.theta, rim.y, 1.7], [rim.theta, side * 876, 2]],
    [`dock-${id}`, [trolley.theta, side * 855, 351.7], [trolley.theta, side * 865, 352], side],
  );
}
const capture = process.env.CAPTURE_ENDCAPS === "1";
for (const tier of ["high", "performance", "cinematic"]) {
  test(`${tier} endcap sightlines and rendering costs`, async ({ page }, info) => {
    test.setTimeout(120_000);
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.on("console", m => { if (m.type() === "error" && /webgl|shader/i.test(m.text())) errors.push(m.text()); });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`/checks/world.html?graphics=${tier}`);
    await page.waitForFunction(() => Boolean(window.__worldFixture));
    // Check transformed corners, not only mesh origins. No new art may
    // reach a walker outside the existing lift footprint or a trolley eye.
    const limits = await page.evaluate(async () => {
      const { scene } = window.__worldFixture;
      const url = performance.getEntriesByType("resource").find(r => /\/three\.js\?/.test(r.name)).name;
      const { Matrix4, Vector3 } = await import(url);
      const { ENDCAP_HUBS } = await import("/src/sunline-layout.js");
      const p = new Vector3(), matrix = new Matrix4();
      return ENDCAP_HUBS.map(({ side, rim }) => {
        const root = scene.getObjectByName(side < 0 ? "endcap_port" : "endcap_observatory");
        let deepest = 0, rimDepth = 0;
        root.traverse(mesh => {
          if (!mesh.isMesh) return;
          const pos = mesh.geometry.attributes.position;
          for (let i = 0; i < (mesh.count ?? 1); i++) {
            if (mesh.isInstancedMesh) mesh.getMatrixAt(i, matrix);
            else matrix.identity();
            for (let j = 0; j < pos.count; j++) {
              p.fromBufferAttribute(pos, j).applyMatrix4(matrix);
              deepest = Math.max(deepest, p.z);
              const across = p.x*Math.cos(rim.theta) + side*p.y*Math.sin(rim.theta);
              const radial = side*p.x*Math.sin(rim.theta) - p.y*Math.cos(rim.theta);
              const onLift = radial > 350 && Math.abs(across) <= 0.81 && Math.abs(p.z - 23.6) <= 0.9;
              if (Math.hypot(p.x, p.y) > 350 && !onLift) rimDepth = Math.max(rimDepth, p.z);
            }
          }
        });
        return { deepest, rimDepth };
      });
    });
    for (const { deepest, rimDepth } of limits) {
      expect(rimDepth).toBeLessThan(3.55);
      expect(deepest).toBeLessThan(39.5);
    }
    const stats = {};
    for (const [time, hour] of Object.entries({ noon: 12, dusk: 19.75, night: 23 })) {
      for (const [name, eye, target, side] of views) {
        const { image, cost } = await page.evaluate(async ({ eye, target, side, hour, save }) => {
          const { surfacePos, surfaceUp } = await import("/src/surface.js");
          const { setHour, world, camera, renderer, render } = window.__worldFixture;
          setHour(hour);
          if (side) world.sunline.update(0, 0, { traversalMode: "trolley", railDirection: side, y: eye[1] });
          camera.position.copy(surfacePos(...eye));
          camera.up.copy(surfaceUp(eye[0]));
          camera.lookAt(surfacePos(...target));
          render();
          const { calls, triangles } = renderer.info.render;
          return { image: save && renderer.domElement.toDataURL("image/webp", 0.92).split(",")[1],
            cost: [calls, triangles, renderer.info.memory.textures] };
        }, { eye, target, side, hour, save: capture && tier === "high" });
        stats[`${name}-${time}`] = cost;
        if (image) await writeFile(info.outputPath(`${name}-${time}.webp`), Buffer.from(image, "base64"));
      }
    }
    if (capture && tier === "high") {
      await page.setViewportSize({ width: 375, height: 600 });
      for (const side of [-1, 1]) {
        const image = await page.evaluate(side => {
          const { renderer, scene, camera } = window.__worldFixture;
          renderer.setSize(375, 600);
          camera.aspect = 375/600;
          camera.updateProjectionMatrix();
          camera.position.set(0, side * 860, 8.35);
          camera.up.set(0, 0, -1);
          camera.lookAt(0, side * 900, 8.35);
          renderer.render(scene, camera);
          return renderer.domElement.toDataURL("image/webp", 0.9).split(",")[1];
        }, side);
        await writeFile(info.outputPath(`stop-${side}.webp`), Buffer.from(image, "base64"));
      }
    }
    if (capture) await writeFile(info.outputPath(`${tier}.json`), JSON.stringify(stats));
    expect(errors).toEqual([]);
  });
}
