import assert from 'node:assert/strict';
import { fingers } from './touch-smoke.mjs';

export async function tacticsSmoke(page, click, shot) {
  const press = (name) => page.getByRole('button', { name, exact: true }).tap();
  const state = () =>
    page.evaluate(() => JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardView', 0)));
  const start = page.viewportSize();
  const fingers2 = await fingers(page);
  await shot('seven');
  assert.match(await page.textContent('#record'), /07 名守卫/);
  for (const [width, height] of [
    [568, 320],
    [800, 360],
    [1024, 768],
  ]) {
    await page.setViewportSize({ width, height });
    await click('honours');
    assert.equal(await page.locator('#medalList article:visible').count(), 3);
    for (const id of ['#title', '#medalList', '#choices button']) {
      const r = await page.locator(id).boundingBox();
      assert.ok(
        r.x >= 0 && r.y >= 0 && r.x + r.width <= width + 0.1 && r.y + r.height <= height + 0.1,
        id + JSON.stringify(r),
      );
    }
    await shot('medals-' + width);
    await press('返回简报');
  }
  await page.setViewportSize(start);
  // Observe game audio, including samples and panning, without replacing the graph.
  await page.evaluate(() => {
    window.plays = [];
    const base = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      window.plays.push([this.buffer.duration, this.playbackRate.value, this.context.state]);
      return base.apply(this, args);
    };
  });
  await press('开始营救　→');
  await page.waitForSelector('#lure');
  const fresh = await state();
  assert.equal(fresh.guards.length, 7);
  assert.equal(fresh.lure, 1);
  await click('lure');
  await page.waitForTimeout(110);
  await shot('throw');
  await click('scope');
  await page.waitForTimeout(320);
  assert.equal((await state()).lure, 1);
  assert.ok(!(await page.isVisible('#lure')));
  await click('scope');
  await page.waitForTimeout(285);
  await click('direction');
  await fingers2.together('lure', 0);
  assert.equal(await page.textContent('#lureText'), '投出');
  await click('lure');
  assert.equal((await state()).lure, 0);
  await page.waitForTimeout(840);
  await shot('search');
  const ringing = await state();
  assert.ok(
    ringing.guards.some((g) => g.search),
    'one nearby patrol must investigate',
  );
  assert.equal(ringing.shots, 0);
  await page.keyboard.press('g');
  assert.equal((await state()).lure, 0);
  await click('fire');
  await page.waitForTimeout(380);
  await click('reload');
  await page.waitForTimeout(1440);
  const events = await page.evaluate(() => window.plays);
  console.log(
    'Guards, decoy, listener',
    fresh.guards.length,
    ringing.guards.filter((p) => p.search).length,
    JSON.stringify(events),
  );
  assert.equal((await state()).shots, 1);
  for (const duration of [1.22, 1.32])
    assert.ok(events.some(([n, , s]) => Math.abs(n - duration) < 0.01 && s === 'running'));
  await click('pause');
  await press('操作设置');
  await press('音效 · 开');
  await press('返回暂停页');
  await press('继续行动');
  await click('fire');
  await page.waitForTimeout(230);
  assert.equal((await state()).shots, 2);
  assert.equal(
    await page.evaluate(() => window.plays.length),
    events.length,
    'muted shots must be silent',
  );
}
