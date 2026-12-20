import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openTrial } from '../prototype/wwwroot/profile.js';

function memory() {
  const values = new Map();
  return { values, getItem: (k) => values.get(k) ?? null, setItem: (k, v) => values.set(k, v) };
}
test('three runs, upgrades, wardrobe and restart retain the independent photo', () => {
  const disk = memory();
  let p = openTrial(disk);
  const finish = (id, bounty, points, time, people) => {
    p.commit('begin', id);
    p.commit('finish', id, { bounty, points, time, people });
    assert.throws(() => p.commit('finish', id, { bounty, points, time, people }));
  };
  finish('1', 2500, 85, 325000, 3);
  p.commit('buy', 'lv2');
  assert.throws(() => p.commit('buy', 'lv2'));
  p.commit('buy', 'blue');
  assert.equal(p.data.blue, false);
  p.commit('wear', 'blue');
  assert.equal(p.data.balance, 200);
  finish('2', 1000, 50, 360001, 2);
  p = openTrial(disk);
  assert.equal(p.data.balance, 1200);
  assert.equal(p.data.photo.people, 3);
  assert.equal(p.data.photo.blue, false);
  assert.throws(() => p.commit('buy', 'night'));
  finish('3', 2500, 100, 240000, 3);
  p.commit('buy', 'lv3');
  p.commit('buy', 'night');
  p.commit('wear', 'night');
  p = openTrial(disk);
  assert.equal(p.data.balance, 100);
  assert.equal(p.data.photo.blue, true);
  assert.equal(p.data.photo.night, false);
  assert.equal(p.data.night, true);
  assert.equal(p.data.fastest, 240000);
});
test('interrupted run, damaged data and stale sessions cannot silently overwrite progress', () => {
  const disk = memory(),
    p = openTrial(disk),
    stale = openTrial(disk);
  p.commit('begin', '1');
  assert.throws(() => stale.commit('begin', '2'));
  const recovery = openTrial(disk);
  assert.equal(recovery.data.active, '1');
  assert.throws(() => recovery.commit('buy', 'lv2'));
  recovery.commit('quit', '1');
  const first = [...disk.values.keys()][0];
  disk.values.set(first, 'truncated');
  assert.throws(() => openTrial(disk));
  assert.equal(disk.values.get(first), 'truncated');
});
test('failed writes never credit the in-memory balance', () => {
  const disk = memory(),
    p = openTrial(disk);
  p.commit('begin', '1');
  disk.setItem = () => {
    throw Error('quota');
  };
  assert.throws(() => p.commit('finish', '1', { bounty: 2500, points: 100, time: 1000, people: 3 }));
  assert.equal(p.data.balance, 0);
  assert.equal(p.data.active, '1');
});
