// Pure, deterministic layout data for New Dawn Stadium.
// No Three.js imports; shared by stadium.js, world/map integration, and tests.
//
// The parcel occupies the residential stadium site used by the former
// construction hoarding. District coordinates are arc metres s = theta * RADIUS.
import { RADIUS } from "./habitat.js";

export const STADIUM = Object.freeze({
  name: "New Dawn Stadium",
  bounds: Object.freeze({ minS: 80, maxS: 220, minY: 690, maxY: 770 }),
});

// The mews lane at s = 80 continues north from y = 676; the open SW gate and
// gate plaza replace the hoarding's southwest corner.
export const STADIUM_APPROACH = Object.freeze({
  minS: 77.5,
  maxS: 82.5,
  minY: 676,
  maxY: 690,
});
export const STADIUM_GATE_PLAZA = Object.freeze({
  minS: STADIUM_APPROACH.minS,
  maxS: 120,
  minY: 690,
  maxY: 704,
});
const STADIUM_CONNECTORS = Object.freeze([
  STADIUM_APPROACH,
  STADIUM_GATE_PLAZA,
]);

// True inside the parcel or on either approach connector.
export function inStadium(s, y, margin = 0) {
  const b = STADIUM.bounds;
  if (
    s >= b.minS - margin &&
    s <= b.maxS + margin &&
    y >= b.minY - margin &&
    y <= b.maxY + margin
  ) {
    return true;
  }
  for (const r of STADIUM_CONNECTORS) {
    if (
      s >= r.minS - margin &&
      s <= r.maxS + margin &&
      y >= r.minY - margin &&
      y <= r.maxY + margin
    ) {
      return true;
    }
  }
  return false;
}

export const STADIUM_PITCH = Object.freeze({
  sMin: 108,
  sMax: 200,
  yMin: 710,
  yMax: 752,
});

// Fixed kick tee near the south touchline; E is accepted within 2 m on foot.
export const STADIUM_TEE = Object.freeze({
  s: 150,
  y: 714,
  height: 0.18,
  range: 2,
});

// Public map target at the open SW gate, not a saved discovery or job.
export const STADIUM_ENTRANCE = Object.freeze({
  id: "new-dawn-stadium",
  name: "New Dawn Stadium",
  theta: 112 / RADIUS,
  y: 694,
  height: 0,
  layer: "surface",
  kind: "public",
  range: 6,
  hint: "Follow the Vesper Mews court lane north, then turn right through the open gate. The marked kick spot is on the near side of the pitch.",
});
