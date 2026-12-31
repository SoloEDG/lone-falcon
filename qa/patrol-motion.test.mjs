import assert from 'node:assert/strict';
import { test } from 'node:test';
import { patrolHabit, runWeight, strideLength } from '../prototype/wwwroot/gait.js';

test('walking and running have continuous cadence with shorter lateral steps', () => {
  const cadence = (speed) => (2 * speed) / strideLength(speed, 0);
  assert.ok(cadence(2.1) > 2 && cadence(2.1) < 2.7);
  assert.ok(cadence(5.25) > 3 && cadence(5.25) < 3.8);
  assert.equal(runWeight(2.1), 0);
  assert.equal(runWeight(5.25), 1);
  assert.ok(runWeight(3) > 0 && runWeight(3) < 1);
  for (let v = 0.25; v < 6.5; v += 0.01) {
    assert.ok(Math.abs(cadence(v + 0.01) - cadence(v)) < 0.025);
    assert.equal(strideLength(v, 0, -1), strideLength(v, 0, 1));
    assert.ok(strideLength(v, 0, 1) <= strideLength(v, 0));
  }
  assert.equal(strideLength(3, 1), 1.52);
  assert.equal(strideLength(1.95, 2), 1.07);
});

test('patrol gestures differ per guard, fade on contact and do not advance during a replay', () => {
  const first = patrolHabit(0),
    second = patrolHabit(1),
    guard = { alive: true };
  const peak = { look: 0, lift: 0, check: 0, shift: 0 };
  let varied = false;
  for (let i = 0; i < 3600; i++) {
    first.update(1 / 30, guard, 0);
    second.update(1 / 30, guard, 0);
    for (const key of Object.keys(peak)) {
      varied ||= Math.abs(first[key] - second[key]) > 0.25;
      peak[key] = Math.max(peak[key], Math.abs(first[key]));
      const before = first[key];
      first.update(0, guard, 0);
      assert.equal(first[key], before);
    }
  }
  assert.ok(varied);
  for (const value of Object.values(peak)) assert.ok(value > 0.35 && value <= 1);
  guard.sees = true;
  for (let i = 0; i < 10; i++) first.update(1 / 30, guard, 0);
  for (const key of Object.keys(peak)) assert.ok(Math.abs(first[key]) < 0.001);
});

test('turning into a run banks the shoulders, settles gently on stop and holds during replay', async () => {
  const { bodyBalance } = await import('../prototype/wwwroot/gait.js');
  const replay = (hz, side) => {
    const b = bodyBalance();
    for (let i = 0; i < hz / 2; i++) b.update(1 / hz, 5.2, side * 2);
    const tilt = b.bank;
    b.update(0, 0, 0);
    assert.equal(b.bank, tilt);
    b.update(1 / 30, 0, 0);
    assert.ok(Math.abs(b.bank) > 0.02 && b.compress > 0.001);
    for (let i = 0; i < hz; i++) b.update(1 / hz, 0, 0);
    assert.ok(Math.abs(b.bank) < 0.001 && b.compress < 0.001);
    return tilt;
  };
  const tilt = replay(30, 1);
  assert.ok(Math.abs(tilt) > 0.06 && Math.abs(tilt) < 0.2);
  assert.ok(Math.abs(tilt + replay(90, -1)) < 0.002);
});
