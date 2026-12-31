import assert from 'node:assert/strict';
import { fingers } from './touch-smoke.mjs';

const read = (page) =>
  page.evaluate(() => JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardView', 0)));
const after = (page, key, value) =>
  page.waitForFunction(
    ([key, n]) => JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardView', 0))[key] >= n,
    [key, value],
  );
const press = (page, name) => page.getByRole('button', { name, exact: true }).tap();
async function checkBridge(page) {
  const pair = await page.evaluate(async () => {
    const { decodeFrame } = await import('./combat-frame.js');
    const raw = DotNet.invokeMethod('FalconTrial', 'YardView', 0);
    const fast = DotNet.invokeMethod('FalconTrial', 'YardFrame', 0);
    return [JSON.parse(raw), decodeFrame(fast), raw.length, fast.length];
  });
  assert.deepEqual(pair[0], pair[1]);
  assert.ok(pair[3] < pair[2] * 0.65);
  console.log('Actor snapshot', pair[0].guards.length, pair[2], '->', pair[3]);
}
export async function weaponSmoke(page, click, shot) {
  const { send, point, wait } = await fingers(page);
  await page.evaluate(() => {
    window.effects = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.effects.push(this.buffer.duration);
      return start.apply(this, args);
    };
  });
  await press(page, '开始营救　→');
  await page.waitForSelector('#weapon');
  await checkBridge(page);
  const fresh = await read(page);
  assert.deepEqual(
    fresh.guards.map((g) => g.role),
    [0, 1, 0, 0, 1, 3, 2],
  );
  await click('fire');
  await click('reload');
  assert.ok((await read(page)).reload > 0);
  await click('weapon');
  assert.ok((await read(page)).swap > 0);
  await click('pause');
  const frozen = await read(page);
  await wait(320);
  assert.deepEqual(await read(page), frozen);
  await press(page, '继续行动');
  await after(page, 'switches', 1);
  const owl = await read(page);
  assert.deepEqual([owl.ammo, owl.otherAmmo, owl.weapon], [20, 9, 1]);
  await shot('compact');
  await click('scope');
  await wait(350);
  assert.ok(await page.isVisible('#reflex'));
  assert.ok(!(await page.isVisible('#optic')));
  await shot('optic');
  await click('scope');
  await wait(300);
  // Clear the silhouettes so a random patrol crossing the burst cannot
  // start a headshot replay while we exercise the swap controls.
  await page.mouse.move(454,220);
  await page.mouse.down();
  await page.mouse.move(454,168,{steps:4});
  await page.mouse.up();
  // Fire a sustained burst with the second finger, drag off, release and
  // ensure the compatibility click does not duplicate the final round.
  const a = await point('stick', 1, 0, -17),
    b = await point('fire', 2);
  await send('touchStart', a);
  await send('touchStart', a, b);
  await wait(790);
  await send('touchMove', a, { ...b, x: 391, y: 174 });
  const stopped = await read(page);
  await wait(340);
  await send('touchEnd');
  assert.ok(stopped.shots >= 5 && stopped.shots <= 9);
  assert.equal((await read(page)).shots, stopped.shots);
  await shot('burst');
  const shots = await page.evaluate(
    () => window.effects.filter((d) => Math.abs(d - 0.46) < 0.001).length,
  );
  assert.equal(shots, stopped.shots - 1);
  await page.keyboard.press('q');
  await after(page, 'switches', 2);
  assert.equal((await read(page)).ammo, 9);
  await page.keyboard.press('2');
  await after(page, 'switches', 3);
  assert.equal((await read(page)).ammo, stopped.ammo);
  await page.keyboard.down('Space');
  await wait(395);
  await click('pause');
  await page.keyboard.up('Space');
  const count = (await read(page)).shots;
  await press(page, '继续行动');
  await wait(455);
  assert.equal((await read(page)).shots, count);
  await click('reload');
  await wait(1190);
  assert.equal((await read(page)).ammo, 20);
  await click('scope');
  await wait(325);
  await page.keyboard.press('1');
  await after(page, 'switches', 4);
  assert.ok(!(await page.isVisible('#scopeview')));
  await checkBridge(page);
  console.log('Switch, partial reload, secondary hold, drag-out, pause and separate ammo', shots);
}

export async function chaseSmoke(page, click, shot) {
  await press(page, '开始营救　→');
  await page.waitForSelector('#weapon');
  // Move along the main lane via level collision queries. The regular frame
  // loop still controls the alarm, landing, pursuit, UI and all timings.
  const move = async (x, z) => {
    await page.evaluate(
      ([x, z]) => {
        const step = (dx, dz) =>
          JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardMove', dx, dz, -1));
        const [px, pz] = step(0, 0);
        step(x - px, z - pz);
      },
      [x, z],
    );
    await page.keyboard.down('w');
    await page.waitForTimeout(48);
    await page.keyboard.up('w');
  };
  await move(0, 20);
  await click('fire');
  await after(page, 'dropTime', 0.2);
  const bay = (await read(page)).crew[0].z;
  await move(0, bay);
  await page.waitForSelector('#action');
  await click('action');
  // Stay behind the west door jamb for the full approach even when
  // the randomly selected rescue bay was in the north of the warehouse.
  await move(-5.65, -26.2);
  await page.keyboard.press('z');
  await click('weapon');
  await after(page, 'switches', 1);
  assert.equal((await read(page)).chaseTime, -1);
  await after(page, 'chaseTime', 0.1);
  await shot('chase-alert');
  assert.ok(await page.evaluate(() => {
    const layer = id => Number(getComputedStyle(document.getElementById(id)).zIndex);
    return ['air', 'map', 'warning', 'direction'].every(id => layer(id) > layer('enemyMarks'));
  }), 'Actor markers must stay below the rescue and threat indicators');
  await click('map');
  const paused = await read(page);
  await checkBridge(page);
  await page.waitForTimeout(285);
  assert.equal(paused.guards.length, 9);
  assert.deepEqual(await read(page), paused);
  await shot('chase-map');
  await press(page, '继续行动');
  await after(page, 'chaseTime', 3.15);
  await checkBridge(page);
  const team = await read(page);
  assert.equal(team.guards.length, 11);
  assert.equal(team.pursuers, 2);
  assert.deepEqual(
    team.guards.slice(9).map((p) => p.role),
    [1, 0],
  );
  await click('direction');
  await after(page, 'chaseTime', 5.25);
  const running = await read(page);
  assert.ok(running.guards.slice(9).every((g, i) => g.z > team.guards[9 + i].z + 1));
  await shot('pursuit');
  await click('map');
  await shot('pursuit-map');
  console.log(
    'Escort, drop and chase, paused before entries, pair advancing',
    team.hp,
    running.guards.length,
  );
}
