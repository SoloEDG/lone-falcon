import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  flightFraction,
  impactAt,
  reactionAge,
  recoilAt,
  returnFlight,
  sampleFlight,
} from '../prototype/wwwroot/flight.js';
import { impactMotion } from '../prototype/wwwroot/impact.js';

const plan = { gravity: 9.81, speed: 220 };
function vector() {
  return {
    set(x, y, z) {
      Object.assign(this, { x, y, z });
      return this;
    },
    normalize() {
      const d = Math.hypot(this.x, this.y, this.z);
      return this.set(this.x / d, this.y / d, this.z / d);
    },
  };
}

test('tracer starts at the muzzle, follows a declining tangent and stops at the same hit at every refresh rate', () => {
  const path = returnFlight([0, 1.4, 16], 0, 1.4, -36, plan);
  const point = vector(),
    direction = vector();
  sampleFlight(path, -1, plan.gravity, point, direction);
  assert.equal(point.z, 16);
  assert.ok(direction.y > 0);
  const initialSlope = direction.y;
  sampleFlight(path, path.duration / 2, plan.gravity, point, direction);
  assert.ok(point.y > 1.4);
  assert.ok(Math.abs(direction.y) < 1e-8);
  for (const hz of [24, 30, 60, 90, 120]) {
    const n = Math.ceil(path.duration * hz);
    for (let i = 0; i <= n; i++) sampleFlight(path, i / hz, plan.gravity, point, direction);
    assert.equal(point.z, -36);
    assert.equal(point.y, 1.4);
    assert.equal(direction.y, -initialSlope);
  }
});

test('shot impulse recovers before the next shot without accumulating aim error', () => {
  assert.equal(recoilAt(0), 0);
  assert.equal(recoilAt(0.037), 1);
  assert.ok(recoilAt(0.1) > recoilAt(0.2));
  assert.ok(recoilAt(0.29) < 0.01);
  assert.equal(recoilAt(1), 0);
});

test('tracking time advances monotonically until the first frame of the impact', () => {
  assert.equal(flightFraction(-1), 0);
  let previous = 0;
  for (let i = 1; i <= 100; i++) {
    const t = impactAt * (i / 100);
    assert.ok(flightFraction(t) > previous);
    previous = flightFraction(t);
    assert.equal(reactionAge(t), 0);
  }
  assert.equal(previous, 1);
  assert.equal(flightFraction(1), 1);
  assert.ok(Math.abs(reactionAge(1) - 0.59) < 1e-8);
});

test('knockback follows the shot direction, lands and stops short of cover', () => {
  const shot = { velocity: [0, 1, -220] };
  const guard = { x: 0, z: 0, alive: false };
  const open = impactMotion(shot, guard, [], plan.gravity);
  const peak = Math.sqrt((2 * 0.37) / plan.gravity);
  assert.equal(open(-1, vector()).y, 0);
  assert.ok(Math.abs(open(peak, vector()).y - 0.37) < 1e-6);
  assert.equal(open(1, vector()).y, 0);
  assert.equal(open(1, vector()).z, -2.04);
  const blocked = impactMotion(shot, guard, [[0, -1.6, 2, 0.4, 2]], plan.gravity);
  assert.ok(Math.abs(blocked(1, vector()).z + 0.86) < 1e-6);
  const stagger = impactMotion(shot, { ...guard, alive: true }, [], plan.gravity);
  assert.ok(Math.abs(stagger(0.17, vector()).z + 0.165) < 1e-6);
  assert.equal(stagger(0.17, vector()).y, 0);
  assert.equal(Math.abs(stagger(0.34, vector()).z), 0);
});

test('first-person recoil returns past neutral once and settles before the next single shot', async () => {
  const { shoulderImpulse } = await import('../prototype/wwwroot/flight.js');
  for (const compact of [false, true]) {
    assert.equal(shoulderImpulse(-0.01, compact), 0);
    assert.ok(shoulderImpulse(0.02, compact) > 0.4);
    assert.ok(shoulderImpulse(compact ? 0.089 : 0.16, compact) < 0);
    assert.equal(shoulderImpulse(0.32, compact), 0);
  }
  assert.ok(shoulderImpulse(0.026, false) > shoulderImpulse(0.026, true));
});
