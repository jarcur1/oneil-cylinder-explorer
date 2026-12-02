import { RADIUS } from "./habitat.js";

// Authored in arc metres: s = theta * RADIUS, y is world longitudinal metres.
export const AURORA_FIELDS = Object.freeze({
  name: "Aurora Fields",
  bounds: Object.freeze({ minS: 12, maxS: 144, minY: -810, maxY: -616 }),
});

// The gateway approach spur that joins the north field path at s = 0, y = -630.
const AURORA_ENTRANCE = Object.freeze({
  minS: 0,
  maxS: 12,
  minY: -633,
  maxY: -627,
});

// Inclusive reservation for the field parcel plus the entrance spur.
export function inAuroraFields(s, y, margin = 0) {
  const b = AURORA_FIELDS.bounds;
  if (
    s >= b.minS - margin &&
    s <= b.maxS + margin &&
    y >= b.minY - margin &&
    y <= b.maxY + margin
  ) {
    return true;
  }
  const e = AURORA_ENTRANCE;
  return (
    s >= e.minS - margin &&
    s <= e.maxS + margin &&
    y >= e.minY - margin &&
    y <= e.maxY + margin
  );
}

// Public destination on the raised overlook deck above the south field path.
export const AURORA_OVERLOOK = Object.freeze({
  id: "aurora-fields-overlook",
  name: "Aurora Fields overlook",
  theta: 80 / RADIUS,
  y: -801,
  height: 1.8,
  layer: "surface",
  kind: "public",
  range: 3,
  hint: "From Greenway Gateway, head south along the central promenade and turn east at the marked Aurora Fields fork. Follow the loop path around the grain and pulse plots, then take the signed stair spur south from the south path up to the overlook deck.",
});
