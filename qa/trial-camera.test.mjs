import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clearance, chaseCamera } from '../prototype/wwwroot/chase.js';

test('continuous camera clipping catches a thin corner in both directions', () => {
  const blocks = [[1, 1, 0.02, 0.05, 4]];
  assert.ok(Math.abs(clearance(blocks, 0, 1, 0, 4, 0.3, 4, 0) - 0.2475) < 1e-9);
  assert.ok(Math.abs(clearance(blocks, 2, 1, 2, -4, 0.3, -4, 0) - 0.2475) < 1e-9);
  assert.equal(clearance(blocks, 0, 1, 0, 0, 0, 4), 1);
});
test('low cover respects lens height and pitch on both sides of the crossing', () => {
  const blocks = [[0, 0, 2, 0.5, 1.2]];
  assert.equal(clearance(blocks, 0, 1.5, 1, 0, 0, -2), 1);
  assert.equal(clearance(blocks, 0, 1, 1, 0, 0, -2, 0), 0.375);
  assert.equal(clearance(blocks, 0, 1, 1, 0, 1, -2, 0), 1);
  assert.equal(clearance(blocks, 0, 1.5, 1, 0, -1, -2, 0), 0.375);
});
test('camera retracts immediately, returns smoothly and reaches the optical axis', () => {
  const boom = chaseCamera([[0, 4, 6, 1, 6]]);
  const pt = {
    set(x, y, z) {
      Object.assign(this, { x, y, z });
    },
  };
  const sample = (z, focus = 0) => boom(pt, { set() {} }, 0, 1.48, z, 0, 0, focus, 0.033, false);
  assert.equal(sample(0), false);
  assert.equal(sample(3), true);
  assert.ok(pt.z <= 3.31);
  sample(0);
  assert.ok(pt.z < 1.4);
  for (let i = 0; i < 30; i++) sample(0);
  assert.ok(pt.z > 3);
  sample(1, 1);
  assert.deepEqual([pt.x, pt.y, pt.z], [0, 1.48, 1]);
});

test('prone body backs away from a wall and leaves room for boots after turning', async () => {
  const { bodyOffset } = await import('../prototype/wwwroot/chase.js');
  const wall = [[0, 0, 3, 0.5, 1.15]];
  assert.ok(bodyOffset(wall, 0, 0.62, 0, 2) < -0.5);
  assert.ok(bodyOffset(wall, 0, 0.62, Math.PI, 2) > 0.6);
  assert.equal(bodyOffset(wall, 0, 0.62, 0, 1), 0);
  assert.equal(bodyOffset(wall, 0, 3, 0, 2), 0);
});
