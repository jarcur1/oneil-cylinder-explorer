const HOURS_PER_DAY = 24;
const SUNRISE_START = 5.5;
const SUNRISE_END = 7.0;
const SUNSET_START = 19.0;
const SUNSET_END = 20.5;

export const DAY_LIGHTING = Object.freeze({
  sun: Object.freeze({ color: 0xffeed6, intensity: 2 }),
  hemisphere: Object.freeze({
    sky: 0xdbeaf2,
    ground: 0x819981,
    intensity: 0.65,
  }),
  ambient: Object.freeze({ color: 0xd4e1e4, intensity: 0.75 }),
  fog: 0x6d929b,
  background: 0x6d929b,
  sunline: Object.freeze({
    coreColor: 0xfffbee,
    haloColor: 0xffe899,
    haloOpacity: 0.28,
    lampColor: 0xfff6dc,
  }),
});

const NIGHT_LIGHTING = Object.freeze({
  sun: Object.freeze({ color: 0x7ca2d6, intensity: 0.24 }),
  hemisphere: Object.freeze({
    sky: 0x587eb4,
    ground: 0x2b3e54,
    intensity: 0.08,
  }),
  ambient: Object.freeze({ color: 0x5072a0, intensity: 0.09 }),
  fog: 0x111f32,
  background: 0x111f32,
  sunline: Object.freeze({
    coreColor: 0x365070,
    haloColor: 0x385e8c,
    haloOpacity: 0.06,
    lampColor: 0x9eb8cc,
  }),
});

const DAWN_AMBER = Object.freeze({
  sun: 0xffb268,
  hemiSky: 0xf0b484,
  hemiGround: 0x7a6856,
  ambient: 0xe0aa84,
  fog: 0xa4745c,
  sunlineCore: 0xffcfa0,
  sunlineHalo: 0xffa85a,
  sunlineLamp: 0xffe8c4,
});

const DUSK_AMBER = Object.freeze({
  sun: 0xff943e,
  hemiSky: 0xea9860,
  hemiGround: 0x745744,
  ambient: 0xdc9262,
  fog: 0xae6446,
  sunlineCore: 0xffb670,
  sunlineHalo: 0xff923c,
  sunlineLamp: 0xffdfb2,
});

function smoothstep(t) {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpHex(c0, c1, t) {
  if (t <= 0) return c0;
  if (t >= 1) return c1;
  const r0 = (c0 >> 16) & 0xff;
  const g0 = (c0 >> 8) & 0xff;
  const b0 = c0 & 0xff;
  const r1 = (c1 >> 16) & 0xff;
  const g1 = (c1 >> 8) & 0xff;
  const b1 = c1 & 0xff;
  const r = Math.round(r0 + (r1 - r0) * t);
  const g = Math.round(g0 + (g1 - g0) * t);
  const b = Math.round(b0 + (b1 - b0) * t);
  return (r << 16) | (g << 8) | b;
}

function blendTwilightColor(nightHex, dayHex, amberHex, daylight, amberWeight) {
  const base = lerpHex(nightHex, dayHex, daylight);
  return amberWeight > 0 ? lerpHex(base, amberHex, amberWeight) : base;
}

export function normalizeHour(hour) {
  if (!Number.isFinite(hour)) return 12;
  const wrapped = ((hour % HOURS_PER_DAY) + HOURS_PER_DAY) % HOURS_PER_DAY;
  return wrapped >= HOURS_PER_DAY || wrapped === 0 ? 0 : wrapped;
}

export function formatHour(hour) {
  const normalized = normalizeHour(hour);
  const totalMinutes =
    Math.floor(normalized * 60 + 1e-6) % (HOURS_PER_DAY * 60);
  const hh = Math.floor(totalMinutes / 60);
  const mm = totalMinutes % 60;
  return `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}`;
}

export function phaseLabel(hour) {
  const h = normalizeHour(hour);
  if (h >= SUNRISE_END && h <= SUNSET_START) return "DAY";
  if (h > SUNRISE_START && h < SUNRISE_END) return "DAWN";
  if (h > SUNSET_START && h < SUNSET_END) return "DUSK";
  return "NIGHT";
}

function daylightAt(h) {
  if (h >= SUNRISE_END && h <= SUNSET_START) return 1;
  if (h <= SUNRISE_START || h >= SUNSET_END) return 0;
  const isSunrise = h < SUNRISE_END;
  const u = isSunrise
    ? (h - SUNRISE_START) / (SUNRISE_END - SUNRISE_START)
    : (h - SUNSET_START) / (SUNSET_END - SUNSET_START);
  return isSunrise ? smoothstep(u) : 1 - smoothstep(u);
}

export function lightingAt(hour, out) {
  const h = normalizeHour(hour);
  const target = out && typeof out === "object" ? out : {};
  target.hour = h;
  target.daylight = 0;
  target.nightGlow = 0;
  const sun =
    target.sun && typeof target.sun === "object"
      ? target.sun
      : (target.sun = { color: 0, intensity: 0 });
  const hemisphere =
    target.hemisphere && typeof target.hemisphere === "object"
      ? target.hemisphere
      : (target.hemisphere = { sky: 0, ground: 0, intensity: 0 });
  const ambient =
    target.ambient && typeof target.ambient === "object"
      ? target.ambient
      : (target.ambient = { color: 0, intensity: 0 });
  target.fog = 0;
  target.background = 0;
  const sunline =
    target.sunline && typeof target.sunline === "object"
      ? target.sunline
      : (target.sunline = {
          coreColor: 0,
          haloColor: 0,
          haloOpacity: 0,
          lampColor: 0,
        });

  if (h >= SUNRISE_END && h <= SUNSET_START) {
    target.daylight = 1;
    target.nightGlow = 0;
    sun.color = DAY_LIGHTING.sun.color;
    sun.intensity = DAY_LIGHTING.sun.intensity;
    hemisphere.sky = DAY_LIGHTING.hemisphere.sky;
    hemisphere.ground = DAY_LIGHTING.hemisphere.ground;
    hemisphere.intensity = DAY_LIGHTING.hemisphere.intensity;
    ambient.color = DAY_LIGHTING.ambient.color;
    ambient.intensity = DAY_LIGHTING.ambient.intensity;
    target.fog = DAY_LIGHTING.fog;
    target.background = DAY_LIGHTING.background;
    sunline.coreColor = DAY_LIGHTING.sunline.coreColor;
    sunline.haloColor = DAY_LIGHTING.sunline.haloColor;
    sunline.haloOpacity = DAY_LIGHTING.sunline.haloOpacity;
    sunline.lampColor = DAY_LIGHTING.sunline.lampColor;
    return target;
  }

  if (h <= SUNRISE_START || h >= SUNSET_END) {
    target.daylight = 0;
    target.nightGlow = 1;
    sun.color = NIGHT_LIGHTING.sun.color;
    sun.intensity = NIGHT_LIGHTING.sun.intensity;
    hemisphere.sky = NIGHT_LIGHTING.hemisphere.sky;
    hemisphere.ground = NIGHT_LIGHTING.hemisphere.ground;
    hemisphere.intensity = NIGHT_LIGHTING.hemisphere.intensity;
    ambient.color = NIGHT_LIGHTING.ambient.color;
    ambient.intensity = NIGHT_LIGHTING.ambient.intensity;
    target.fog = NIGHT_LIGHTING.fog;
    target.background = NIGHT_LIGHTING.background;
    sunline.coreColor = NIGHT_LIGHTING.sunline.coreColor;
    sunline.haloColor = NIGHT_LIGHTING.sunline.haloColor;
    sunline.haloOpacity = NIGHT_LIGHTING.sunline.haloOpacity;
    sunline.lampColor = NIGHT_LIGHTING.sunline.lampColor;
    return target;
  }

  const isSunrise = h < SUNRISE_END;
  const daylight = daylightAt(h);
  const nightGlow = 1 - daylight;
  const amber = isSunrise ? DAWN_AMBER : DUSK_AMBER;
  const amberWeight = Math.sin(Math.PI * daylight) * (isSunrise ? 0.72 : 1.0);

  const fogColor = blendTwilightColor(
    NIGHT_LIGHTING.fog,
    DAY_LIGHTING.fog,
    amber.fog,
    daylight,
    amberWeight,
  );

  target.daylight = daylight;
  target.nightGlow = nightGlow;
  sun.color = blendTwilightColor(
    NIGHT_LIGHTING.sun.color,
    DAY_LIGHTING.sun.color,
    amber.sun,
    daylight,
    amberWeight,
  );
  sun.intensity = lerp(
    NIGHT_LIGHTING.sun.intensity,
    DAY_LIGHTING.sun.intensity,
    daylight,
  );
  hemisphere.sky = blendTwilightColor(
    NIGHT_LIGHTING.hemisphere.sky,
    DAY_LIGHTING.hemisphere.sky,
    amber.hemiSky,
    daylight,
    amberWeight,
  );
  hemisphere.ground = blendTwilightColor(
    NIGHT_LIGHTING.hemisphere.ground,
    DAY_LIGHTING.hemisphere.ground,
    amber.hemiGround,
    daylight,
    amberWeight,
  );
  hemisphere.intensity = lerp(
    NIGHT_LIGHTING.hemisphere.intensity,
    DAY_LIGHTING.hemisphere.intensity,
    daylight,
  );
  ambient.color = blendTwilightColor(
    NIGHT_LIGHTING.ambient.color,
    DAY_LIGHTING.ambient.color,
    amber.ambient,
    daylight,
    amberWeight,
  );
  ambient.intensity = lerp(
    NIGHT_LIGHTING.ambient.intensity,
    DAY_LIGHTING.ambient.intensity,
    daylight,
  );
  target.fog = fogColor;
  target.background = fogColor;
  sunline.coreColor = blendTwilightColor(
    NIGHT_LIGHTING.sunline.coreColor,
    DAY_LIGHTING.sunline.coreColor,
    amber.sunlineCore,
    daylight,
    amberWeight * 0.85,
  );
  sunline.haloColor = blendTwilightColor(
    NIGHT_LIGHTING.sunline.haloColor,
    DAY_LIGHTING.sunline.haloColor,
    amber.sunlineHalo,
    daylight,
    amberWeight * 0.9,
  );
  sunline.haloOpacity = lerp(
    NIGHT_LIGHTING.sunline.haloOpacity,
    DAY_LIGHTING.sunline.haloOpacity,
    daylight,
  );
  sunline.lampColor = blendTwilightColor(
    NIGHT_LIGHTING.sunline.lampColor,
    DAY_LIGHTING.sunline.lampColor,
    amber.sunlineLamp,
    daylight,
    amberWeight * 0.65,
  );
  return target;
}

export function createDayClock({ hour = 12, hoursPerSecond = 0 } = {}) {
  let currentHour = Number.isFinite(hour) ? normalizeHour(hour) : 12;
  let currentRate = Number.isFinite(hoursPerSecond)
    ? Math.max(0, hoursPerSecond)
    : 0;

  return {
    get hour() {
      return currentHour;
    },
    get daylight() {
      return daylightAt(currentHour);
    },
    get rate() {
      return currentRate;
    },
    setHour(nextHour) {
      if (!Number.isFinite(nextHour)) return currentHour;
      currentHour = normalizeHour(nextHour);
      return currentHour;
    },
    setRate(nextRate) {
      if (!Number.isFinite(nextRate)) return currentRate;
      currentRate = Math.max(0, nextRate);
      return currentRate;
    },
    update(dt) {
      if (!Number.isFinite(dt) || dt <= 0 || currentRate === 0) {
        return currentHour;
      }
      currentHour = normalizeHour(currentHour + dt * currentRate);
      return currentHour;
    },
  };
}
