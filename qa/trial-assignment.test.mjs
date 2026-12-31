import test from 'node:test';
import assert from 'node:assert/strict';
import { drawAssignment, assignmentInfo } from '../prototype/wwwroot/assignment.js';

test('All 27 briefings are reachable and a retry changes all three choices', () => {
  for (let n = 0; n < 27; n++) {
    const digits = [1, 3, 9].map((w) => ((Math.floor(n / w) % 3) + 0.5) / 3);
    assert.equal(
      drawAssignment(-1, () => digits.shift()),
      n,
    );
    for (const random of [0, 0.99999]) {
      const next = drawAssignment(n, () => random);
      assert.ok(next >= 0 && next < 27);
      for (const w of [1, 3, 9]) assert.notEqual(Math.floor(n / w) % 3, Math.floor(next / w) % 3);
    }
  }
});
test('Map, briefing and interaction use the same cache and bay', () => {
  const info = assignmentInfo({ task: 0, site: { x: -10.8, z: 14.55 }, rescue: -32.6 });
  assert.equal(info.zone, '西侧货道');
  assert.equal(info.verb, '断电');
  assert.equal(info.bay, '北区');
  for (const last of [null, undefined, NaN, 3.6, 27])
    assert.equal(
      drawAssignment(last, () => 0.5),
      13,
    );
});
