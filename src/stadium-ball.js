import { GRAVITY, RADIUS } from "./habitat.js";
import { STADIUM_TEE } from "./stadium-layout.js";

export const BALL_RADIUS = 0.15;
export const BALL_LANDED_HOLD = 1.6;

const SPIN = Math.sqrt(GRAVITY / RADIUS);
const LOFT_SPEED = 12;
const AXIAL_SPEED = 14;
const R0 = RADIUS - STADIUM_TEE.height;
const INERTIAL_TANGENTIAL_SPEED = SPIN * R0;

// Second intersection of the inertial straight line with the launch radius.
export const BALL_FLIGHT_TIME =
  (2 * R0 * LOFT_SPEED) / (LOFT_SPEED ** 2 + INERTIAL_TANGENTIAL_SPEED ** 2);

// Spinward is increasing theta, i.e. physical spin about world -Y.
// The inward kick and the inherited tangential speed trace a straight line
// in inertial space. Subtract the habitat's rotation to render that line.
export function sampleBallFlight(out, t) {
  const radial = R0 - LOFT_SPEED * t;
  const tangent = INERTIAL_TANGENTIAL_SPEED * t;
  out.theta = STADIUM_TEE.s / RADIUS + Math.atan2(tangent, radial) - SPIN * t;
  out.y = STADIUM_TEE.y + AXIAL_SPEED * t;
  out.height = RADIUS - Math.hypot(radial, tangent);
  return out;
}

export function createStadiumBall() {
  let elapsed = 0;
  let phase = "ready";

  function kick() {
    if (phase !== "ready") return false;
    elapsed = 0;
    phase = "flight";
    return true;
  }

  // Preserve residual time across impact; clamping the sampled pose must
  // not also clamp the hold's clock.
  function update(dt) {
    if (phase === "ready" || !(dt > 0) || !Number.isFinite(dt)) return false;
    const wasFlying = phase === "flight";
    elapsed += dt;
    if (elapsed >= BALL_FLIGHT_TIME + BALL_LANDED_HOLD) {
      phase = "ready";
      return true;
    }
    if (elapsed >= BALL_FLIGHT_TIME) phase = "landed";
    return wasFlying;
  }

  return {
    getPhase: () => phase,
    getSample: (out) => sampleBallFlight(out, phase === "ready" ? 0 : Math.min(elapsed, BALL_FLIGHT_TIME)),
    kick,
    update,
  };
}
