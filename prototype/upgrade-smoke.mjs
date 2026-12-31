// Compare local builds without touching the user's profile or installing an app.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const [oldApk, newApk] = process.argv.slice(2);
assert.ok(oldApk && newApk, 'Supply the previous and current local APK paths');
const temp = mkdtempSync(join(tmpdir(), 'falcon-upgrade-'));
try {
  function unpack(file, label) {
    const target = join(temp, label);
    execFileSync('unzip', ['-qo', file, 'assets/*.js', '-d', target]);
    return (name) => import(pathToFileURL(join(target, 'assets', name + '.js')).href);
  }
  const older = unpack(oldApk, 'previous');
  const current = unpack(newApk, 'current');
  const old = await older('profile');
  const next = await current('profile');
  const { convoy } = await current('convoy');
  const { roadCombat } = await current('road-combat');
  function storage() {
    const data = new Map();
    return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), data };
  }
  let fixtures = 0;
  for (const stop of ['blank', 'started', 'clear', 'upgraded', 'equipped', 'interrupted']) {
    const disk = storage();
    const p = old.openTrial(disk);
    if (stop !== 'blank') p.commit('begin', 'legacy');
    if (!['blank', 'started'].includes(stop))
      p.commit('finish', 'legacy', {
        bounty: 2300,
        points: 95,
        time: 83000,
        mission: 'yard',
        people: 2,
        honours: ['sprint'],
      });
    if (['upgraded', 'equipped', 'interrupted'].includes(stop)) p.commit('buy', 'lv2');
    if (['equipped', 'interrupted'].includes(stop)) {
      p.commit('buy', 'blue');
      p.commit('wear', 'blue');
    }
    if (stop === 'interrupted') p.commit('begin', 'old-run');
    const backup = Array.from(disk.data);
    const restored = next.openTrial(disk);
    assert.deepEqual(restored.data, p.data);
    assert.deepEqual(Array.from(disk.data), backup);
    if (restored.data.active) restored.commit('quit', restored.data.active);
    restored.commit('begin', 'new-run');
    restored.commit('finish', 'new-run', {
      bounty: 2200,
      points: 90,
      time: 165000,
      mission: 'yard',
      people: 2,
    });
    const actual = next.openTrial(disk).data;
    assert.equal(actual.balance, p.data.balance + 2200);
    assert.equal(actual.yard.clears, (p.data.yard?.clears ?? 0) + 1);
    assert.equal(actual.level, p.data.level);
    assert.equal(actual.blue, p.data.blue);
    fixtures++;
  }
  console.log('old APK to new APK profile, exact read and further write', fixtures);
  for (const rate of [30, 60, 90]) {
    const h = 1 / rate;
    let j,
      complete = 0,
      peak = 0;
    for (let frame = 0; frame < 900 * rate; frame++) {
      if (!j || j.arrived) {
        j = convoy(true);
        j.battle = roadCombat(j, { seed: complete, chiefAlive: true });
        j.use();
      }
      if (j.canBranch) j.bypass = complete % 2 === 0;
      j.advance(h, 0, 1, false, true);
      assert.ok(!j.battle.failed && Number.isFinite(j.car.speed));
      peak = Math.max(peak, j.battle.events.length);
      if (j.arrived) complete++;
    }
    assert.ok(complete >= 30);
    console.log('15 simulated minutes, Hz', rate, 'returns', complete, 'max events', peak);
  }
} finally {
  rmSync(temp, { recursive: true, force: true });
}
