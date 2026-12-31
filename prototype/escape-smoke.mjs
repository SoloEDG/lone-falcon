import assert from 'node:assert/strict';

const stats = (page) =>
  page.evaluate(() => JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardView', 0)));
const profile = (page) =>
  page.evaluate(
    () =>
      ['lf.apk.a', 'lf.apk.b']
        .map((key) => JSON.parse(localStorage.getItem(key)))
        .filter(Boolean)
        .map((slot) => JSON.parse(slot.text))
        .sort((a, b) => b.rev - a.rev)[0],
  );

// Use the same west-side waypoints as yard-smoke. Step the production
// collision, patrol, vision and escort logic together along each segment.
async function visit(page, points) {
  await page.evaluate((points) => {
    const step = (x, z) => JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardMove', x, z, -1));
    for (const [x, z] of points) {
      const [a, b] = step(0, 0);
      const count = Math.ceil(Math.hypot(x - a, z - b) / 0.24);
      for (let i = 0; i < count; i++) {
        step((x - a) / count, (z - b) / count);
        DotNet.invokeMethod('FalconTrial', 'YardFrame', 0.08);
      }
      const [px, pz] = step(0, 0);
      if (Math.hypot(px - x, pz - z) > 0.01) throw Error('Blocked at ' + [px, pz, x, z]);
    }
  }, points);
  // A short walk syncs the rendered player and the interaction prompt.
  await page.keyboard.down('w');
  await page.waitForTimeout(56);
  await page.keyboard.up('w');
}

export async function escapeSmoke(page, click, shot, retry = false) {
  const press = (name) => page.getByRole('button', { name, exact: true }).tap();
  const pending = await profile(page);
  assert.ok(pending.active && !pending.yard && !pending.balance);
  await click('pose');
  const start = await stats(page);
  assert.equal(start.pose, 1);
  const bay = start.crew[0].z - 0.45;
  await visit(page, [
    [0, 38.6],
    [-29.2, 38.6],
    [-29.2, -38.75],
    [-4.22, -38.75],
    [-4.22, bay],
    [-0.8, bay],
  ]);
  await page.locator('#actionText').filter({ hasText: '解救' }).waitFor();
  await click('action');
  await page.locator('#order').filter({ hasText: '护送两名人质' }).waitFor();
  await visit(page, [
    [-3.7, bay],
    [-3.7, -38.75],
    [-29.2, -38.75],
    [-29.2, 38.55],
    [-0.4, 38.55],
    [-0.4, 35.6],
  ]);
  await page.locator('#actionText').filter({ hasText: '上车撤离' }).waitFor();
  const escort = await stats(page);
  assert.equal(escort.arrived, 2);
  assert.equal(escort.detected, 0);
  assert.equal(escort.shots, 0);
  await click('action');
  await page.waitForSelector('#seating');
  let loading = await stats(page);
  assert.equal(loading.phase, 'Extracting');
  assert.equal(
    await page.evaluate(() => DotNet.invokeMethod('FalconTrial', 'YardResult', 0)),
    '0,,0',
  );
  let checkpoint = await profile(page);
  assert.equal(checkpoint.gate.view.arrived, 2);
  assert.equal(checkpoint.active, pending.active);
  assert.equal(checkpoint.balance, pending.balance);
  assert.equal(checkpoint.rev, pending.rev + 1);
  await page.waitForTimeout(1850);
  await shot('escape-boarding');
  if (retry) {
    await click('action');
    await page.waitForSelector('#throttle');
    // Half throttle and no covering fire leave enough time for the fourth
    // truck to destroy even a fresh vehicle. The checkpoint must stay unpaid.
    const pad = await page.locator('#stick').boundingBox();
    await page.mouse.move(pad.x + pad.width / 2, pad.y + 0.19 * pad.height);
    await page.mouse.down();
    try {
      await page.getByText('车辆损毁', { exact: true }).waitFor({ timeout: 86000 });
    } finally {
      await page.mouse.up();
    }
    await shot('escape-destroyed');
    const updated = await profile(page);
    assert.equal(updated.rev, checkpoint.rev + 1);
    assert.equal(updated.active, checkpoint.active);
    assert.equal(updated.balance, checkpoint.balance);
    assert.ok(updated.gate.time > checkpoint.gate.time);
    checkpoint = updated;
    assert.deepEqual(await stats(page), loading);
    await press('重试返程');
    await page.waitForSelector('#throttle');
    assert.equal(await page.locator('#velocity').innerText(), '00');
    assert.ok(await page.locator('#seating').isHidden());
    assert.deepEqual(await profile(page), checkpoint);
    await page.reload();
    await page.waitForSelector('nav button');
    await shot('resume-gate');
    await press('从南门继续');
    await page.waitForSelector('#throttle');
    loading = await stats(page);
    assert.equal(loading.phase, 'Extracting');
    assert.equal(loading.arrived, 2);
    assert.equal(
      await page.evaluate(() => DotNet.invokeMethod('FalconTrial', 'YardResult', 0)),
      '0,,0',
    );
    assert.deepEqual(await profile(page), checkpoint);
    console.log('Failed escape, no early award, retry at the gate passed');
  }
  await page.waitForSelector('#rear');
  await click('rear');
  await page.waitForSelector('#rear[aria-pressed="true"]');
  await page.keyboard.down('w');
  try {
    await page.locator('#roadAlert').filter({ hasText: '追兵逼近' }).waitFor();
    await page.keyboard.down('f');
    await shot('escape-chase');
    await page.waitForSelector('#branch');
    // Leave the second truck alive and check that taking the fork really
    // shakes it off, rather than merely toggling the selected route.
    await page.keyboard.up('f');
    await click('branch');
    await page.locator('#branch').filter({ hasText: '切回主路' }).waitFor();
    await page.locator('#roadAlert').filter({ hasText: '侧翼超车' }).waitFor();
    await shot('escape-flank');
    await page.locator('#roadAlert').filter({ hasText: '追兵已甩开' }).waitFor();
    await page.keyboard.down('f');
    await click('rear');
    await page.waitForSelector('#rear[aria-pressed="false"]');
    await page.locator('#leg').filter({ hasText: '风电便道' }).waitFor();
    await shot('escape-detour');
    assert.deepEqual(await stats(page), loading);
    assert.deepEqual(await profile(page), checkpoint);
    await page.getByText('营救成功', { exact: true }).waitFor({ timeout: 58000 });
  } finally {
    await page.keyboard.up('f');
    await page.keyboard.up('w');
  }
  assert.equal((await stats(page)).phase, 'Safe');
  await shot('escape-result');
  const final = await profile(page);
  assert.equal(final.rev, checkpoint.rev + 1);
  assert.equal(final.gate, undefined);
  assert.ok(final.yard.fastest > checkpoint.gate.time);
  assert.equal(final.active, '');
  assert.equal(final.yard.clears, 1);
  const [points, rank, reward] = await page.evaluate(
    (time) => DotNet.invokeMethod('FalconTrial', 'YardResult', time).split(','),
    final.yard.fastest,
  );
  assert.ok(+reward >= 1000 && +points >= 60);
  assert.equal(final.balance, pending.balance + +reward);
  assert.equal(final.yard.best, +points);
  assert.equal(await page.innerText('#points'), points);
  assert.equal(await page.innerText('#rank'), rank);
  assert.equal(Number((await page.innerText('#reward')).replaceAll(',', '')), +reward);
  assert.match(await page.innerText('#outcome'), /林澜和同伴已返回营地/);
  await press('查看明细');
  assert.match(await page.innerText('#sheet'), /公路开火 [1-9]\d* 次/);
  assert.match(await page.innerText('#sheet'), /摧毁敌车 [1-9].*甩开 1/);
  await shot('escape-details');
  await press('返回战报');
  assert.deepEqual(await profile(page), final);
  await press('回基地');
  await click('freight');
  await page.getByText(/已完成 1 次/).waitFor();
  assert.deepEqual(await profile(page), final);
  console.log('West lane, boarding, pursuit, bypass and one settlement passed', final.balance);
}
