import assert from 'node:assert/strict';

export async function expeditionSmoke(page, click, shot, escape = false) {
  const stats = () =>
    page.evaluate(() => JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardView', 0)));
  const action = async (text) => {
    await page.waitForFunction(
      (t) =>
        document.getElementById('actionText').innerText === t &&
        document.getElementById('action').offsetWidth > 0,
      text,
      { timeout: 57000 },
    );
    await click('action');
  };
  const wait = async (pattern) =>
    page.locator('#sector').filter({ hasText: pattern }).waitFor({ timeout: 48000 });
  const hold = async (id) => {
    const r = await page.locator('#' + id).boundingBox();
    await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
    await page.mouse.down();
  };
  const before = await stats();
  await click('highway');
  await shot('highway');
  for (const [width, height] of [
    [568, 320],
    [667, 375],
    [812, 375],
    [1024, 768],
    [934, 430],
  ]) {
    await page.setViewportSize({ width, height });
    const clear = await page.evaluate(() => {
      const left = document.querySelector('#locations').getBoundingClientRect();
      const right = document.querySelector('#choices').getBoundingClientRect();
      return left.right <= right.left;
    });
    assert.ok(clear, 'menu overflow ' + width + 'x' + height);
  }
  await page.getByText('驾车出发　→', { exact: true }).tap();
  await shot('camp');
  await action('驾驶');
  await click('pilot');
  await page.waitForSelector("#pilot[aria-pressed='false']");
  await click('pilot');
  await hold('throttle');
  await page.waitForFunction(() => +document.querySelector('#velocity').textContent > 15);
  await page.keyboard.press('Escape');
  await page.mouse.up();
  await page.getByText('画质 · 高清', { exact: true }).tap();
  await page.getByText('继续行动', { exact: true }).tap();
  await page.waitForFunction(() => +document.querySelector('#velocity').textContent === 0);
  await hold('throttle');
  await wait('峡谷');
  await shot('canyon');
  await wait('风电');
  await shot('relay');
  await page.waitForFunction(() => +document.querySelector('#velocity').textContent === 0);
  await page.mouse.up();
  await action('下车');
  await shot('intel');
  await action('取情报');
  await shot('dispatch');
  await page.getByText('轻型护甲 · 抵挡一次', { exact: true }).tap();
  await action('驾驶');
  await page.keyboard.down('w');
  await wait('大桥');
  await shot('bridge');
  await wait('检查站');
  await page.waitForFunction(() => +document.querySelector('#velocity').textContent === 0);
  await page.keyboard.up('w');
  await shot('gate');
  assert.deepEqual(await stats(), before, 'yard mission must remain frozen during the drive');
  await action('进货场');
  await page.waitForSelector('#fire');
  if (!escape) await click('fire');
  const after = await stats();
  assert.equal(after.shots, escape ? 0 : 1);
  assert.equal(after.plates, 1);
  assert.ok(await page.locator('#roadPanel').isHidden());
  await shot('arrival');
  console.log('Outbound drive, pause, relay, checkpoint and yard entry passed');
}
