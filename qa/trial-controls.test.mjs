import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stickVector } from '../prototype/wwwroot/controls.js';

test('stick jitter, hysteresis and recentering preserve stealth', () => {
  assert.deepEqual(stickVector(2 / 45, 0, false), [0, 0]);
  assert.deepEqual(stickVector(0.08, 0.08, false), [0, 0]);
  assert.ok(stickVector(0.13, 0, false)[0] > 0);
  assert.ok(stickVector(0.1, 0, true)[0] > 0);
  assert.deepEqual(stickVector(0, 0.08, true), [0, 0]);
  assert.deepEqual(stickVector(0.1, 0, false), [0, 0]);
});
test('stick speed has no diagonal boost or bias', () => {
  assert.deepEqual(stickVector(0, -1, false), [0, -1]);
  const [x, y] = stickVector(-1, 1, true);
  assert.equal(x, -y);
  assert.ok(Math.abs(Math.hypot(x, y) - 1) < 1e-8);
});
