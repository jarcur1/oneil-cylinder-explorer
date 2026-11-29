import test from "node:test";
import assert from "node:assert/strict";
import {
  DAY_LIGHTING,
  createDayClock,
  lightingAt,
  normalizeHour,
  formatHour,
  phaseLabel,
} from "../src/day-clock.js";

function rgb(hex) {
  return {
    r: (hex >> 16) & 0xff,
    g: (hex >> 8) & 0xff,
    b: hex & 0xff,
  };
}

test("lightingAt(12) and full daylight plateau return exact atmosphere constants", () => {
  for (const hour of [7, 10, 12, 15.5, 19]) {
    const state = lightingAt(hour);
    assert.equal(state.daylight, 1, `hour=${hour} daylight`);
    assert.equal(state.nightGlow, 0, `hour=${hour} nightGlow`);
    assert.equal(state.sun.color, 0xffeed6);
    assert.equal(state.sun.intensity, 2);
    assert.equal(state.hemisphere.sky, 0xdbeaf2);
    assert.equal(state.hemisphere.ground, 0x819981);
    assert.equal(state.hemisphere.intensity, 0.65);
    assert.equal(state.ambient.color, 0xd4e1e4);
    assert.equal(state.ambient.intensity, 0.75);
    assert.equal(state.fog, 0x6d929b);
    assert.equal(state.background, 0x6d929b);
    assert.equal(state.sunline.coreColor, 0xfffbee);
    assert.equal(state.sunline.haloColor, 0xffe899);
    assert.equal(state.sunline.haloOpacity, 0.28);
    assert.equal(state.sunline.lampColor, 0xfff6dc);
  }
});

test("sunrise 05:30-07:00 is strictly monotonic and smooth", () => {
  const steps = 30;
  let prev = lightingAt(5.5);
  assert.equal(prev.daylight, 0);
  assert.equal(prev.nightGlow, 1);

  for (let i = 1; i <= steps; i++) {
    const h = 5.5 + (1.5 * i) / steps;
    const cur = lightingAt(h);
    assert.ok(cur.daylight > prev.daylight, `daylight rises at ${h}`);
    assert.ok(cur.nightGlow < prev.nightGlow, `nightGlow falls at ${h}`);
    assert.ok(cur.sun.intensity > prev.sun.intensity, `sun rises at ${h}`);
    assert.ok(
      cur.hemisphere.intensity > prev.hemisphere.intensity,
      `hemi rises at ${h}`,
    );
    assert.ok(
      cur.ambient.intensity > prev.ambient.intensity,
      `ambient rises at ${h}`,
    );
    assert.ok(
      cur.sunline.haloOpacity > prev.sunline.haloOpacity,
      `sunline halo opacity rises at ${h}`,
    );
    prev = cur;
  }

  assert.equal(prev.daylight, 1);
  assert.equal(prev.nightGlow, 0);
});

test("sunset 19:00-20:30 is strictly monotonic and warm amber at dusk peak", () => {
  const steps = 30;
  let prev = lightingAt(19.0);
  assert.equal(prev.daylight, 1);
  assert.equal(prev.nightGlow, 0);

  for (let i = 1; i <= steps; i++) {
    const h = 19.0 + (1.5 * i) / steps;
    const cur = lightingAt(h);
    assert.ok(cur.daylight < prev.daylight, `daylight falls at ${h}`);
    assert.ok(cur.nightGlow > prev.nightGlow, `nightGlow rises at ${h}`);
    assert.ok(cur.sun.intensity < prev.sun.intensity, `sun falls at ${h}`);
    assert.ok(
      cur.hemisphere.intensity < prev.hemisphere.intensity,
      `hemi falls at ${h}`,
    );
    assert.ok(
      cur.ambient.intensity < prev.ambient.intensity,
      `ambient falls at ${h}`,
    );
    assert.ok(
      cur.sunline.haloOpacity < prev.sunline.haloOpacity,
      `sunline halo opacity falls at ${h}`,
    );
    prev = cur;
  }

  assert.equal(prev.daylight, 0);
  assert.equal(prev.nightGlow, 1);

  const dusk = lightingAt(19.75);
  const duskSun = rgb(dusk.sun.color);
  const duskFog = rgb(dusk.fog);
  assert.ok(duskSun.r > duskSun.g && duskSun.g > duskSun.b, "sunset sun is warm amber");
  assert.ok(duskFog.r > duskFog.b + 40, "sunset fog shifts warm amber");
  assert.equal(phaseLabel(19.75), "DUSK");
  assert.equal(phaseLabel(6.25), "DAWN");
});

test("night floor stays dim blue around 10-14% of noon with full nightGlow", () => {
  const noon = lightingAt(12);
  for (const hour of [0, 2.5, 5.5, 20.5, 22, 23.75]) {
    const night = lightingAt(hour);
    assert.equal(night.daylight, 0, `hour=${hour} daylight`);
    assert.equal(night.nightGlow, 1, `hour=${hour} nightGlow`);

    const sunRatio = night.sun.intensity / noon.sun.intensity;
    const hemiRatio = night.hemisphere.intensity / noon.hemisphere.intensity;
    const ambientRatio = night.ambient.intensity / noon.ambient.intensity;

    for (const [label, ratio] of [
      ["sun", sunRatio],
      ["hemisphere", hemiRatio],
      ["ambient", ambientRatio],
    ]) {
      assert.ok(
        ratio >= 0.1 && ratio <= 0.14,
        `${label} night ratio ${ratio} within 10-14% at hour=${hour}`,
      );
    }

    for (const [label, hex] of [
      ["sun", night.sun.color],
      ["hemiSky", night.hemisphere.sky],
      ["ambient", night.ambient.color],
      ["fog", night.fog],
      ["sunlineCore", night.sunline.coreColor],
      ["sunlineHalo", night.sunline.haloColor],
    ]) {
      const c = rgb(hex);
      assert.ok(
        c.b > c.g && c.g > c.r,
        `${label} is cool blue at night (r=${c.r}, g=${c.g}, b=${c.b})`,
      );
    }

    assert.ok(night.sunline.haloOpacity < noon.sunline.haloOpacity * 0.5);
  }
});

test("lightingAt and normalizeHour preserve wrap continuity across 0/24 and phase edges", () => {
  assert.equal(normalizeHour(0), 0);
  assert.equal(normalizeHour(24), 0);
  assert.equal(normalizeHour(-24), 0);
  assert.equal(normalizeHour(25.5), 1.5);
  assert.equal(normalizeHour(-0.5), 23.5);

  const at0 = lightingAt(0);
  const at24 = lightingAt(24);
  const atNeg24 = lightingAt(-24);
  const nearEnd = lightingAt(23.9999);
  const nearStart = lightingAt(0.0001);

  assert.deepEqual(at0, at24);
  assert.deepEqual(at0, atNeg24);
  assert.equal(nearEnd.daylight, nearStart.daylight);
  assert.equal(nearEnd.sun.intensity, nearStart.sun.intensity);
  assert.equal(nearEnd.fog, nearStart.fog);

  for (const edge of [5.5, 7.0, 19.0, 20.5]) {
    const before = lightingAt(edge - 1e-4);
    const exact = lightingAt(edge);
    const after = lightingAt(edge + 1e-4);
    assert.ok(Math.abs(before.daylight - exact.daylight) < 1e-4);
    assert.ok(Math.abs(after.daylight - exact.daylight) < 1e-4);
    assert.ok(Math.abs(before.sun.intensity - exact.sun.intensity) < 1e-3);
    assert.ok(Math.abs(after.sun.intensity - exact.sun.intensity) < 1e-3);
  }
});

test("createDayClock handles default frozen noon, nonpositive/nonfinite dt, rate changes, and wrap setters", () => {
  const frozen = createDayClock();
  assert.equal(frozen.hour, 12);
  assert.equal(frozen.daylight, 1);
  frozen.update(100);
  assert.equal(frozen.hour, 12);

  const running = createDayClock({ hour: 10, hoursPerSecond: 1 / 60 });
  assert.equal(running.hour, 10);
  assert.equal(running.daylight, 1);
  assert.equal(formatHour(running.hour), "10:00");

  running.update(60);
  assert.ok(Math.abs(running.hour - 11) < 1e-12);

  // Nonpositive and nonfinite dt are ignored
  for (const badDt of [0, -1, -0.016, NaN, Infinity, -Infinity, undefined, null]) {
    running.update(badDt);
    assert.ok(Math.abs(running.hour - 11) < 1e-12, `dt=${badDt} ignored`);
  }

  // Wrap setters normalize to [0, 24) and ignore nonfinite values
  running.setHour(24);
  assert.equal(running.hour, 0);
  assert.equal(running.daylight, 0);

  running.setHour(25.25);
  assert.equal(running.hour, 1.25);
  assert.equal(formatHour(running.hour), "01:15");

  running.setHour(-1.5);
  assert.equal(running.hour, 22.5);
  assert.equal(formatHour(running.hour), "22:30");

  running.setHour(-24);
  assert.equal(running.hour, 0);

  running.setHour(NaN);
  running.setHour(Infinity);
  running.setHour(-Infinity);
  assert.equal(running.hour, 0);

  // Wrapping across midnight during update
  running.setHour(23.5);
  running.setRate(1);
  running.update(1);
  assert.ok(Math.abs(running.hour - 0.5) < 1e-12);

  // Freezing via setRate(0) and ignoring invalid rates
  running.setRate(0);
  running.update(500);
  assert.ok(Math.abs(running.hour - 0.5) < 1e-12);
  running.setRate(NaN);
  running.setRate(Infinity);
  assert.equal(running.rate, 0);
});

test("lightingAt(hour, out) reuses out and nested objects while preserving exact noon constants", () => {
  const freshNoon = lightingAt(12);
  assert.equal(freshNoon.hour, 12);
  assert.equal(freshNoon.daylight, 1);
  assert.equal(freshNoon.nightGlow, 0);
  assert.deepEqual(freshNoon.sun, DAY_LIGHTING.sun);
  assert.deepEqual(freshNoon.hemisphere, DAY_LIGHTING.hemisphere);
  assert.deepEqual(freshNoon.ambient, DAY_LIGHTING.ambient);
  assert.equal(freshNoon.fog, DAY_LIGHTING.fog);
  assert.equal(freshNoon.background, DAY_LIGHTING.background);
  assert.deepEqual(freshNoon.sunline, DAY_LIGHTING.sunline);

  // Mutating an unbuffered result must not corrupt DAY_LIGHTING or subsequent calls
  freshNoon.sun.color = 0x000000;
  freshNoon.sun.intensity = 99;
  assert.equal(DAY_LIGHTING.sun.color, 0xffeed6);
  assert.equal(lightingAt(12).sun.color, 0xffeed6);
  assert.equal(lightingAt(12).sun.intensity, 2);

  // Reusing an empty out buffer initializes nested objects once and reuses them across all phases
  const out = {};
  const first = lightingAt(12, out);
  assert.equal(first, out);
  const { sun, hemisphere, ambient, sunline } = out;
  assert.ok(sun && hemisphere && ambient && sunline);

  for (const hour of [19.75, 23, 6.25, 24, 0, 12]) {
    const result = lightingAt(hour, out);
    assert.equal(result, out, `returns same out buffer at hour=${hour}`);
    assert.equal(out.sun, sun, `reuses sun object at hour=${hour}`);
    assert.equal(out.hemisphere, hemisphere, `reuses hemisphere object at hour=${hour}`);
    assert.equal(out.ambient, ambient, `reuses ambient object at hour=${hour}`);
    assert.equal(out.sunline, sunline, `reuses sunline object at hour=${hour}`);
    assert.deepEqual(out, lightingAt(hour), `values match unbuffered call at hour=${hour}`);
  }

  // Returning to noon in the reused buffer restores exact DAY_LIGHTING values with no drift
  assert.equal(out.hour, 12);
  assert.equal(out.daylight, 1);
  assert.equal(out.nightGlow, 0);
  assert.deepEqual(out.sun, DAY_LIGHTING.sun);
  assert.deepEqual(out.hemisphere, DAY_LIGHTING.hemisphere);
  assert.deepEqual(out.ambient, DAY_LIGHTING.ambient);
  assert.equal(out.fog, DAY_LIGHTING.fog);
  assert.equal(out.background, DAY_LIGHTING.background);
  assert.deepEqual(out.sunline, DAY_LIGHTING.sunline);

  // Pre-allocated nested objects on out are also reused in place
  const preSun = {};
  const preHemisphere = {};
  const preAmbient = {};
  const preSunline = {};
  const preOut = {
    sun: preSun,
    hemisphere: preHemisphere,
    ambient: preAmbient,
    sunline: preSunline,
  };
  assert.equal(lightingAt(12, preOut), preOut);
  assert.equal(preOut.sun, preSun);
  assert.equal(preOut.hemisphere, preHemisphere);
  assert.equal(preOut.ambient, preAmbient);
  assert.equal(preOut.sunline, preSunline);
  assert.deepEqual(preOut, lightingAt(12));
});
