import test from 'node:test';
import assert from 'node:assert/strict';
import { convoy, range, gate, terminal } from '../prototype/wwwroot/convoy.js';
import { roadHalf, roadX, constrain } from '../prototype/wwwroot/frontier-route.js';
import { locomotion } from '../prototype/wwwroot/controls.js';

function advance(j, seconds, steer, gas, brake = false, fps = 30) {
  for (let n = 0; n < seconds * fps; n++) j.advance(1 / fps, steer, gas, brake);
}
test('thumb travel blends walking into running, diagonals never increase speed', () => {
  const speed = (x, y, ...keys) => Math.hypot(...locomotion(x, y, new Set(keys))) * 5.25;
  assert.equal(speed(0, 0), 0);
  assert.equal(speed(0.58, 0), 2.1);
  assert.equal(speed(0, 1), 5.25);
  assert.equal(speed(0, 0, 'KeyW', 'ShiftLeft'), 2.1);
  assert.ok(Math.abs(speed(0, 0, 'KeyW', 'KeyD') - 5.25) < 0.001);
  for (let i = 1; i <= 100; i++) assert.ok(speed(0, i / 100) > speed(0, (i - 1) / 100));
});
test('a full relay and gate drive works through bends at phone and desktop rates', () => {
  for (const fps of [10, 15, 24, 30, 60, 90, 120]) {
    const j = convoy();
    assert.equal(j.use(), '驾驶');
    for (const stop of [terminal, gate]) {
      assert.equal(j.target, stop);
      for (let i = 0; i < fps * 19; i++) {
        j.advance(1 / fps, 0, 1);
        assert.ok(Math.abs(roadX(j.z) - j.x) < roadHalf(j.z) - 2.32);
        assert.ok(Math.abs(j.car.speed) <= 23);
      }
      assert.ok(Math.abs(j.z - stop.z) < 0.3);
      assert.ok(Math.abs(j.car.speed) < 0.01);
      if (stop === terminal) {
        assert.equal(j.use(), '下车');
        assert.ok(range(j, terminal) < 3.25);
        assert.equal(j.use(), '取情报');
        assert.equal(j.use(), '驾驶');
      }
    }
    assert.equal(j.use(), '进货场');
  }
});
test('steering overrides assisted driving, brake stops, reverse backs up and recovery stays local', () => {
  const j = convoy();
  j.use();
  advance(j, 1, 0, 1);
  assert.equal(j.action, '');
  advance(j, 0.35, 1, 1);
  assert.ok(j.x > 0.4);
  advance(j, 1, 0, 1, true);
  assert.equal(j.car.speed, 0);
  const z = j.z;
  advance(j, 0.6, 0, -1);
  assert.ok(j.z > z);
  const here = j.z;
  j.recover();
  assert.equal(j.z, here);
  assert.equal(j.x, roadX(here));
  assert.equal(j.car.speed, 0);
  assert.equal(j.use(), '下车');
  const parked = { ...j.car };
  advance(j, 1, 0, 1);
  assert.deepEqual(j.car, parked);
  assert.ok(range(j, j.car) > 4);
  assert.equal(j.action, '');
});
test('manual control has no lane lock, the bridge, camp and closed gate remain solid', () => {
  const j = convoy();
  j.assist = false;
  j.use();
  advance(j, 4.7, 0, 1);
  assert.equal(j.x, 0);
  assert.ok(roadX(j.z) > 1);
  const x = roadX(128);
  assert.ok(constrain(60, 128, x, 128, 2.32).x <= x + roadHalf(128) - 2.32 + 0.001);
  assert.ok(constrain(-27, 538, 0, 538, 0.4).x >= -13.61);
  assert.ok(constrain(0, -5, 0, 30, 2.32).z > 17.9);
  Object.assign(j, { x: 0, z: 22, riding: false });
  assert.notEqual(j.action, '进货场');
  j.intel = true;
  assert.equal(j.action, '进货场');
});
