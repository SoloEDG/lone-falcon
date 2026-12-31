import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeFrame } from '../prototype/wwwroot/combat-frame.js';

test('Guard frame mask preserves each independent bit, role and signed position', () => {
  const fields = [
    'walk',
    'alive',
    'seen',
    'search',
    'sees',
    'support',
    'flank',
    'cover',
    'pursuit',
  ];
  for (let flags = 0; flags < 512; flags++) {
    const g = decodeFrame(JSON.stringify({ guards: [-2111, 3474, -3090, 355, 801, 2, flags] }))
      .guards[0];
    assert.deepEqual(
      [g.x, g.z, g.yaw, g.alert, g.aim, g.role],
      [-2.111, 3.474, -3.09, 0.355, 0.801, 2],
    );
    fields.forEach((field, i) => assert.equal(g[field], (flags >> i) & 1));
  }
});
test('Alternating views preserve the previous pose and can shrink after a retry', () => {
  const rows = (n) =>
    JSON.stringify({
      guards: Array.from({ length: n }, (_, i) => [i * 1000, n * 1000, 0, 0, 0, 1, 2]).flat(),
    });
  const a = [],
    b = [];
  const current = decodeFrame(rows(9), a);
  const next = decodeFrame(rows(11), b);
  assert.equal(next.guards.length, 11);
  assert.equal(current.guards[0].z, 9);
  const actor = current.guards[3];
  const fresh = decodeFrame(rows(7), a);
  assert.equal(fresh.guards.length, 7);
  assert.equal(fresh.guards[3], actor);
  assert.equal(next.guards[3].z, 11);
});
