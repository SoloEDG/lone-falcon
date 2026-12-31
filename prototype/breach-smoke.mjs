import assert from 'node:assert/strict';
import { fingers } from './touch-smoke.mjs';

// Use only the live controls to change state. Read the bridge to verify that
// the objects under the reticle, the magazine and the HUD agree.
export async function breachSmoke(page, click, shot) {
  const { point, tap, wait, send } = await fingers(page);
  const state = () =>
    page.evaluate(() => JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardView', 0)));
  const advance = (key, goal) =>
    page.waitForFunction(
      ([key, goal]) => JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardView', 0))[key] >= goal,
      [key, goal],
    );
  const material = () => page.locator('#material').innerText();
  const press = (name) => page.getByRole('button', { name, exact: true }).tap();
  await page.evaluate(() => {
    window.sampleLengths = [];
    const play = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.sampleLengths.push(this.buffer.duration);
      return play.apply(this, args);
    };
  });
  await press('开始营救　→');
  await page.waitForSelector('#smoke');
  const solids = await page.evaluate(
    () => JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardLayout')).blocks,
  );
  const props = solids.filter((b) => b[5] === 3 || b[5] === 8);
  const index = (kind) => props.findIndex((b) => b[5] === kind && b[1] > 28);
  const crate = index(3),
    drum = index(8);
  const aim = async (x, h, z) => {
    await click('direction');
    const dy = (1.48 - h) / Math.hypot(x, 36 - z);
    const k = page.viewportSize().height / 2.1;
    await page.mouse.move(406, 210);
    await page.mouse.down();
    await page.mouse.move(406 + Math.atan2(x, 36 - z) * k, 210 + dy * k, { steps: 5 });
    await page.mouse.up();
    await wait(100);
  };
  assert.equal(props.length, 13);
  assert.ok(crate >= 0 && drum >= 0);
  const stick = await point('stick', 1);
  await send('touchStart', stick);
  await tap(stick, 'smoke');
  await send('touchEnd');
  await wait(210);
  assert.equal(await page.innerText('#smokeText'), '投出');
  await shot('prepare');
  await click('lure');
  assert.equal(await page.innerText('#smokeText'), '烟雾');
  await page.keyboard.press('h');
  assert.equal(await page.innerText('#lureText'), '诱饵');
  await click('pause');
  await press('继续行动');
  assert.equal((await state()).smoke, 1);
  assert.equal(await page.innerText('#smokeText'), '烟雾');
  await aim(props[crate][0] + 0.24, 1.05, props[crate][1]);
  await shot('wood');
  assert.match(await material(), /3\/3/);
  for (let i = 2; i >= 0; i--) {
    await advance('ready', 1);
    await click('fire');
    await wait(125);
    const s = await state();
    assert.equal(s.props[crate], i);
    assert.equal(s.props[drum], 1);
    if (i > 0) assert.match(await material(), new RegExp(i + '/3'));
    await shot('wood-' + i);
  }
  await aim(props[drum][0], 0.64, props[drum][1]);
  assert.match(await material(), /引爆/);
  await click('smoke');
  await wait(200);
  await click('smoke');
  await advance('smokeTime', 0.55);
  assert.equal(await page.isVisible('#smoke'), false);
  await click('fire');
  await wait(115);
  await shot('detonation');
  await advance('smokeTime', 1.75);
  await shot('screen');
  const s = await state();
  assert.equal(s.smokeRadius, 4.5);
  assert.equal(s.props[drum], 0);
  assert.equal(s.shots, 4);
  assert.equal(s.hp, 100);
  await click('map');
  const freeze = await state();
  await wait(310);
  assert.deepEqual(await state(), freeze);
  await shot('smoke-map');
  await press('继续行动');
  await page.keyboard.press('h');
  await advance('smokeTime', 11.72);
  const end = await state();
  assert.equal(end.smokeRadius, 0);
  assert.equal(end.smoke, 0);
  const sounds = await page.evaluate(() => window.sampleLengths);
  for (const [d, n] of [
    [0.86, 3],
    [2.4, 1],
    [3.56, 1],
  ])
    assert.equal(
      sounds.filter((t) => Math.abs(t - d) < 0.001).length,
      n,
      'Wrong sample count for ' + d,
    );
  console.log(
    'Touch preview/cancellation, three direct hits, blast, audio, pause, smoke expiry passed',
  );
}
