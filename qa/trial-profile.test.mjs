import { test } from 'node:test';
import assert from 'node:assert/strict';
import { openTrial, recoveryOption } from '../prototype/wwwroot/profile.js';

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
  assert.throws(() =>
    p.commit('finish', '1', { bounty: 2500, points: 100, time: 1000, people: 3 }),
  );
  assert.equal(p.data.balance, 0);
  assert.equal(p.data.active, '1');
});

test('yard scores share the wallet without changing the original photo or station record', () => {
  const disk = memory();
  let p = openTrial(disk);
  p.commit('begin', 'station');
  p.commit('finish', 'station', { bounty: 1800, points: 80, time: 80000, people: 3 });
  const old = p.data;
  p = openTrial(disk);
  p.commit('begin', 'failed');
  p.commit('quit', 'failed');
  assert.equal(p.data.yard, undefined);
  const award = { mission: 'yard', bounty: 2400, points: 100, time: 90000, people: 2 };
  p.commit('begin', 'first');
  p.commit('finish', 'first', award);
  assert.throws(() => p.commit('finish', 'first', award));
  p.commit('begin', 'second');
  p.commit('finish', 'second', { ...award, time: 70000, points: 70, bounty: 1350 });
  const saved = openTrial(disk).data;
  assert.deepEqual(saved.yard, { best: 100, fastest: 70000, clears: 2 });
  assert.equal(saved.balance, 5550);
  assert.equal(saved.best, old.best);
  assert.equal(saved.fastest, old.fastest);
  assert.deepEqual(saved.photo, old.photo);
});

test('a damaged trial slot needs confirmation and only the verified backup may be restored', () => {
  const disk = memory(),
    p = openTrial(disk);
  p.commit('begin', '1');
  p.commit('finish', '1', { mission: 'yard', points: 100, bounty: 2400, time: 60000, people: 2 });
  p.commit('begin', '2');
  disk.values.set('lf.apk.b', '{broken');
  assert.throws(() => openTrial(disk));
  const candidate = recoveryOption(disk);
  assert.equal(candidate.balance, 2400);
  assert.equal(candidate.active, false);
  assert.equal(disk.values.get('lf.apk.b'), '{broken');
  candidate.restore();
  const recovered = openTrial(disk);
  assert.equal(recovered.data.yard.clears, 1);
  assert.equal(recovered.data.rev, 3);
  assert.equal(recovered.data.balance, 2400);
  assert.throws(() => candidate.restore());
  assert.throws(() => recovered.commit('finish', '1', {}));
  recovered.commit('begin', '3');
  assert.equal(openTrial(disk).data.active, '3');
});

test('a stale recovery, write failure, incompatible schema or two bad slots preserve existing data', () => {
  const disk = memory(),
    p = openTrial(disk);
  p.commit('begin', 'round');
  p.commit('quit', 'round');
  assert.equal(recoveryOption(disk), null);
  disk.values.set('lf.apk.a', 'truncated');
  const first = recoveryOption(disk);
  assert.equal(first.active, true);
  disk.values.set('lf.apk.a', 'newer');
  assert.throws(() => first.restore());
  assert.equal(disk.values.get('lf.apk.a'), 'newer');
  const retry = recoveryOption(disk);
  disk.setItem = () => {
    throw Error('quota');
  };
  assert.throws(() => retry.restore());
  assert.equal(disk.values.get('lf.apk.a'), 'newer');
  disk.values.set(
    'lf.apk.a',
    JSON.stringify({ text: JSON.stringify({ schema: 2, rev: 2 }), sum: 0 }),
  );
  assert.equal(recoveryOption(disk), null);
  disk.values.set('lf.apk.a', 'bad');
  disk.values.set('lf.apk.b', 'bad');
  assert.equal(recoveryOption(disk), null);
  assert.throws(() => openTrial(disk));
});

test('yard honours migrate from an older record and survive different successful runs', () => {
  const disk = memory();
  const p = openTrial(disk);
  const award = { mission: 'yard', points: 75, time: 111000, bounty: 1525, people: 2 };
  for (const [id, medals] of [
    ['old', undefined],
    ['first', ['silence']],
    ['next', ['silence', 'sprint']],
  ]) {
    p.commit('begin', id);
    p.commit('finish', id, { ...award, honours: medals });
  }
  const saved = openTrial(disk).data;
  assert.deepEqual(saved.yard.honours, ['silence', 'sprint']);
  assert.equal(saved.balance, 3 * 1525);
  p.commit('begin', 'bad');
  assert.throws(() => p.commit('finish', 'bad', { ...award, honours: ['unknown'] }));
  assert.equal(openTrial(disk).data.balance, saved.balance);
});
