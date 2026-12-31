import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coverSet } from '../prototype/wwwroot/ordnance.js';
import { impactMotion, shockRoll } from '../prototype/wwwroot/impact.js';
import { clearance } from '../prototype/wwwroot/chase.js';
import { lurePoint } from '../prototype/wwwroot/tactics.js';

const camera = { 8: 0, 9: 0, 10: 1, 12: 0, 13: 0.8, 14: 4 };
test('cylindrical drums leave their bounding box corners open', () => {
  const blocks = [[0, 0, 1, 1, 1.28, 8]];
  assert.equal(clearance(blocks, 0.44, 2, 0.44, 0, -2, 0, 0), 1);
  assert.equal(clearance(blocks, 0, 2, 0, 0, -2, 0, 0), 0.36);
  assert.equal(clearance(blocks, 0, 1, 2, 0, 0, -2, 0), 0.75);
  assert.equal(clearance(blocks, 0, 1, 0.88, 0.88, 0, -0.88, 0), 1);
});
test('breakable cover keeps stable slots after two simultaneous removals', () => {
  const blocks = [
    [0, 1, 1, 1, 1.5, 3],
    [2, 1, 1, 1, 1.2, 8],
    [0, -8, 1, 1, 1.5, 3],
  ];
  const cover = coverSet(blocks);
  const f = { x: 0, z: 4, yaw: 0, pitch: 0 };
  const before = lurePoint(f, blocks).z;
  assert.equal(cover.underSight(camera, {}), 0);
  assert.equal(cover.removeBroken([1, 1, 3]), 0);
  assert.equal(cover.removeBroken([0, 0, 3]), 1);
  assert.equal(cover.removeBroken([0, 0, 3]), 0);
  assert.equal(cover.underSight(camera, {}), 2);
  assert.equal(blocks.length, 1);
  assert.ok(lurePoint(f, blocks).z < before - 5);
  assert.equal(clearance(blocks, 0, 0, 4, 0, 0, -6), 1);
});
test('sight hints stay hidden behind solid objects and across a smoke screen', () => {
  const blocks = [
    [0, -4, 1, 1, 1.2, 8],
    [0, 1, 4, 1, 2, 1],
  ];
  const cover = coverSet(blocks);
  assert.equal(cover.underSight(camera, {}), -1);
  blocks.pop();
  const cloud = { smokeX: 0, smokeZ: 0, smokeRadius: 2 };
  assert.equal(cover.underSight(camera, cloud), -1);
  assert.equal(cover.underSight(camera, { ...cloud, smokeZ: -9 }), 0);
  assert.equal(cover.underSight(camera, { ...cloud, smokeX: 4 }), 0);
  assert.equal(cover.underSight(camera, { ...cloud, smokeZ: 4 }), -1);
});
test('an explosion knocks guards apart, loses force at range and respects solid cover', () => {
  const thrown = (x, blocks = []) => impactMotion({}, { x, z: 0, yaw: 0 }, blocks, 9.81, [0, 0]);
  const out = {
    set(x, y, z) {
      return { x, y, z };
    },
  };
  const east = thrown(1);
  const west = thrown(-1);
  assert.equal(east(0, out).x, 0);
  assert.ok(east(0.3, out).y > thrown(4)(0.3, out).y);
  assert.ok(west(1, out).x < 0);
  assert.equal(west(1, out).x, -east(1, out).x);
  assert.equal(east(1, out).y, 0);
  assert.ok(thrown(1, [[3, 0, 1, 1, 1, 1]])(1, out).x <= 0.97);
  assert.ok(thrown(1)(1, out).x > thrown(5)(1, out).x);
});
test('camera impulse decays to zero and falls off with blast distance', () => {
  assert.equal(shockRoll(0, 2), 0);
  assert.ok(shockRoll(0.022, 2) > shockRoll(0.022, 12));
  assert.equal(shockRoll(0.022, 35), 0);
  assert.equal(shockRoll(0.52, 1), 0);
});

test('only a lethal blast with clearance past the shoulders can roll a guard onto the road', () => {
  const p = { x: 1, z: 0, yaw: 0, alive: false };
  const reaction = (g, walls) => impactMotion({}, g, walls, 9.81, [0, 0]);
  assert.ok(reaction(p, []).tumble);
  assert.equal(reaction(p, []).heading, Math.PI / 2);
  assert.ok(!reaction({ ...p, alive: true }, []).tumble);
  assert.ok(!reaction(p, [[3, 0, 1, 2, 2, 0]]).tumble);
  assert.ok(!impactMotion({ velocity: [0, 0, -220] }, p, [], 9.81).tumble);
});
