import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { waypoint, heading, teammateTag, elapsedLabel } from '../prototype/wwwroot/wayfinding.js';

test('service lane points to the next corner, gate and south exit, while the direct route stays direct', () => {
  const map = { rescue: -30, exit: 35 };
  for (const [x, z, escort, tx, tz] of [
    [0, 36, false, 0, -30],
    [-29, 28, false, -29.5, -39],
    [-29, -39, false, -3.9, -39],
    [-4, -39, false, -3.9, -32],
    [0, -30, true, 0, 35],
    [-4, -39, true, -29.5, -39],
    [-29, -39, true, -29.5, 39],
    [-29, 39, true, 0, 39],
    [0, 38, true, 0, 35],
  ]) {
    const t = waypoint(map, x, z, escort);
    assert.deepEqual([t.x, t.z], [tx, tz]);
  }
});
test('compass wraps north for continuous rotation and negative headings', () => {
  for (const [deg, cardinal] of [
    [-90, '西'],
    [-45, '西北'],
    [90, '东'],
    [540, '南'],
    [359.8, '北'],
  ]) {
    const h = heading((deg * Math.PI) / 180);
    assert.equal(h.cardinal, cardinal);
    assert.equal(h.deg, ((Math.round(deg) % 360) + 360) % 360);
  }
});
test('rescue labels clear the reticle, including two targets on the same axis', () => {
  const tag = (x, y, i) => teammateTag(x, y, i, 800, 360, 12);
  assert.ok(tag(400, 180, 0)[0] < 367);
  assert.ok(tag(400, 180, 1)[0] > 433);
  assert.deepEqual(tag(560, 145, 0), [560, 145]);
});
test('report uses the same tenths as the recorded duration across minute boundaries', () => {
  assert.equal(elapsedLabel(69312), '01:09.3');
  assert.equal(elapsedLabel(59972), '01:00.0');
});
test('every literal UI lookup has a single matching target in the Android shell', () => {
  const html = readFileSync(new URL('../prototype/wwwroot/index.html', import.meta.url), 'utf8');
  const ids = Array.from(html.matchAll(/\bid="([^"]+)"/g), (match) => match[1]);
  assert.equal(ids.length, new Set(ids).size);
  for (const file of ['game', 'operation']) {
    const js = readFileSync(
      new URL('../prototype/wwwroot/' + file + '.js', import.meta.url),
      'utf8',
    );
    for (const [, id] of js.matchAll(/\bel\('([^']+)'\)/g))
      assert.ok(id === 'map' || ids.includes(id), file + ' references missing #' + id);
  }
});
