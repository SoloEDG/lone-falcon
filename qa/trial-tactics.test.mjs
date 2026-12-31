import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lurePoint, earnedHonours } from '../prototype/wwwroot/tactics.js';
import { acousticPath, roomEcho } from '../prototype/wwwroot/acoustics.js';

const player = { x: 0, z: 0, eye: 1.48, pitch: 0, yaw: 0 };
test('the lure stays clear of the first obstacle and changing pitch controls range', () => {
  const a = lurePoint(player, []);
  assert.ok(Math.abs(a.z + 13.8) < 0.001);
  const b = lurePoint({ ...player, pitch: -0.35 }, []);
  assert.ok(b.z > a.z && b.z < 0);
  assert.ok(Math.abs(lurePoint(player, [[0, -6, 4, 2, 2]]).z + 4.63) < 0.01);
  assert.equal(lurePoint(player, [[0, -1, 2, 0.3, 2]]), null);
});
test('weapon and decoy cues rotate with the listener and lose treble behind cargo', () => {
  const guard = { x: 9, z: 0 };
  const near = acousticPath(player, guard, []);
  assert.ok(near.pan > 0 && Math.abs(near.delay - 9 / 343) < 1e-6);
  const turned = acousticPath({ ...player, yaw: Math.PI }, guard, []);
  assert.ok(turned.pan < 0);
  const far = acousticPath(player, { x: 23, z: 0 }, []);
  assert.ok(far.gain < near.gain && far.cutoff < near.cutoff);
  const hidden = acousticPath(player, guard, [[5, 0, 2, 1, 3]]);
  assert.ok(hidden.cutoff < near.cutoff && hidden.gain < near.gain);
  assert.deepEqual(roomEcho(player, []), []);
  const echo = roomEcho(player, [
    [4, 0, 1, 2, 3],
    [-7, 0, 1, 2, 3],
  ]);
  assert.equal(echo.length, 2);
  assert.ok(echo[0].pan < 0 && echo[1].pan > 0 && echo[0].delay > echo[1].delay);
});
test('honours reward different play styles only at safe extraction', () => {
  const v = { phase: 'Safe', arrived: 2, shots: 0, heads: 0 };
  for (const phase of ['Failed', 'Infiltrate', 'Escort'])
    assert.deepEqual(earnedHonours({ ...v, phase }, 10000), []);
  assert.deepEqual(earnedHonours({ ...v, arrived: 1 }, 20000), []);
  assert.deepEqual(earnedHonours(v, 90000), ['silence', 'sprint']);
  assert.deepEqual(earnedHonours({ ...v, shots: 5, heads: 3 }, 90001), ['marksman']);
});
