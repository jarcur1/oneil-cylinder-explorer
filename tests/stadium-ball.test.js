import test from "node:test";
import assert from "node:assert/strict";
import { GRAVITY, RADIUS } from "../src/habitat.js";
import { STADIUM_PITCH, STADIUM_TEE } from "../src/stadium-layout.js";
import { BALL_FLIGHT_TIME, BALL_LANDED_HOLD, createStadiumBall, sampleBallFlight } from "../src/stadium-ball.js";

function close(actual, expected, epsilon = 1e-9) {
  assert.ok(Math.abs(actual - expected) < epsilon, `${actual} != ${expected}`);
}

test("the stadium kick follows an inertial line and lands spinward inside the pitch", () => {
  const spin = Math.sqrt(GRAVITY / RADIUS);
  const launchRadius = RADIUS - STADIUM_TEE.height;
  const startTheta = STADIUM_TEE.s / RADIUS;
  const ball = createStadiumBall();
  assert.equal(ball.kick(), true);
  for (const t of [0, 0.4, 0.9, 1.6, 2.2]) {
    // Transform the sampled point back to the launch meridian in inertial
    // space. Both components must be linear, not a scripted side impulse.
    const sample = sampleBallFlight({}, t);
    const radius = RADIUS - sample.height;
    const bearing = sample.theta - startTheta + spin * t;
    close(radius * Math.cos(bearing), launchRadius - 12 * t);
    close(radius * Math.sin(bearing), spin * launchRadius * t);
    close(sample.y, STADIUM_TEE.y + 14 * t);
    if (t > 0) assert.ok(sample.height > STADIUM_TEE.height);
  }
  ball.update(BALL_FLIGHT_TIME);
  const landing = ball.getSample({});
  const landedS = landing.theta * RADIUS;
  assert.equal(ball.getPhase(), "landed");
  close(landing.height, STADIUM_TEE.height);
  assert.ok(landedS > STADIUM_TEE.s + 3 && landedS < STADIUM_TEE.s + 4);
  assert.ok(landedS < STADIUM_PITCH.sMax && landing.y < STADIUM_PITCH.yMax);
  close(landing.y, 746.92, 0.02);
});

test("an update past impact clamps the pose and counts residual time against the hold", () => {
  const single = createStadiumBall();
  const split = createStadiumBall();
  single.kick();
  split.kick();
  const residual = 0.4;
  single.update(BALL_FLIGHT_TIME + residual);
  split.update(BALL_FLIGHT_TIME / 2);
  split.update(BALL_FLIGHT_TIME / 2);
  split.update(residual);
  assert.equal(single.getPhase(), "landed");
  assert.equal(split.getPhase(), "landed");
  assert.deepEqual(single.getSample({}), split.getSample({}));
  close(single.getSample({}).height, STADIUM_TEE.height);
  for (const ball of [single, split]) {
    ball.update(BALL_LANDED_HOLD - residual - 0.05);
    assert.equal(ball.getPhase(), "landed");
    ball.update(0.1);
    assert.equal(ball.getPhase(), "ready");
    close(ball.getSample({}).y, STADIUM_TEE.y);
  }
});

test("a single long frame can finish the entire cycle, and a second kick repeats the first", () => {
  const ball = createStadiumBall();
  const tee = ball.getSample({});
  ball.kick();
  ball.update(BALL_FLIGHT_TIME / 3);
  const first = ball.getSample({});
  assert.equal(ball.kick(), false);
  ball.update(BALL_FLIGHT_TIME + BALL_LANDED_HOLD);
  assert.equal(ball.getPhase(), "ready");
  assert.deepEqual(ball.getSample({}), tee);
  assert.equal(ball.kick(), true);
  ball.update(BALL_FLIGHT_TIME / 3);
  assert.deepEqual(ball.getSample({}), first);
  ball.update(BALL_FLIGHT_TIME);
  assert.equal(ball.getPhase(), "landed");
  assert.equal(ball.kick(), false);
});

test("zero or invalid elapsed time leaves a flying ball frozen", () => {
  const ball = createStadiumBall();
  ball.kick();
  ball.update(0.5);
  const pose = ball.getSample({});
  for (const dt of [0, -1, NaN, Infinity]) {
    assert.equal(ball.update(dt), false);
    assert.equal(ball.getPhase(), "flight");
    assert.deepEqual(ball.getSample({}), pose);
  }
});
