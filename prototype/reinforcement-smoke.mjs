import assert from 'node:assert/strict';
const view = () => JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardView', 0));
const read = (page) => page.evaluate(view);
// Traverse legal level geometry via the production collision bridge. Finish
// each leg with a short keyboard movement to synchronise the player camera.
async function visit(page, points) {
  await page.evaluate((points) => {
    for (const [x, z] of points) {
      const move = (dx, dz) =>
        JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardMove', dx, dz, -1));
      const [a, b] = move(0, 0);
      const [px, pz] = move(x - a, z - b);
      if (Math.hypot(px - x, pz - z) > 0.01) throw new Error('unreachable ' + [x, z, px, pz]);
    }
  }, points);
  await page.keyboard.down('w');
  await page.waitForTimeout(56);
  await page.keyboard.up('w');
}
export async function reinforcementSmoke(page, click, shot, drop) {
  const press = (name) => page.getByRole('button', { name, exact: true }).tap();
  const plan = await page.evaluate(() =>
    JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardLayout')),
  );
  await page.evaluate(() => {
    window.flights = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer.duration === 12) window.flights.push(args[1]);
      return start.apply(this, args);
    };
  });
  await press('开始营救　→');
  await page.waitForSelector('#fire');
  assert.equal((await read(page)).dropTime, -1);
  if (!drop) {
    for (const [width, height] of [
      [568, 320],
      [1024, 768],
      [934, 430],
    ]) {
      await page.setViewportSize({ width, height });
      await click('map');
      await shot('map-' + width);
      const boxes = await page
        .locator('#choices button, #overview')
        .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().toJSON()));
      for (const box of boxes)
        assert.ok(
          box.left >= 0 && box.bottom <= height + 1 && box.right <= width + 1 && box.height >= 44,
          JSON.stringify(box),
        );
      const map = await page.locator('#overview').boundingBox();
      assert.ok(
        boxes.slice(0, -1).every((box) => box.right <= map.x || box.top >= map.y + map.height),
      );
      if (width !== 934) await press('继续行动');
    }
    await press('追踪支线');
    await page.locator('#order').filter({ hasText: '◇' }).waitFor();
    const { x, z } = plan.site;
    await visit(page, [
      [0, 31],
      [x, 31],
      [x, z + 2.04],
    ]);
    await page.mouse.move(458, 220);
    await page.mouse.down();
    await page.mouse.move(458, 290, { steps: 5 });
    await page.mouse.up();
    await page.waitForSelector('#action');
    await shot('cache');
    assert.equal((await read(page)).atTask, 1);
    await click('action');
    const s = await read(page);
    assert.equal(s.collected, 1);
    assert.equal(s.atTask, 0);
    if (plan.task === 1) assert.equal(s.plates, 2);
    if (plan.task === 2) assert.equal(s.lures, 2);
    assert.equal(
      await page.evaluate(() => DotNet.invokeMethod('FalconTrial', 'YardCollect')),
      false,
    );
    await click('map');
    await shot('completed');
    assert.match(await page.textContent('#copy'), /支线完成/);
    await press('继续行动');
    console.log(
      'Optional task, marker, collection and single reward',
      plan.task,
      plan.site,
      plan.rescue,
    );
    return;
  }

  await visit(page, [[0, 20]]);
  await page.mouse.move(458, 220);
  await page.mouse.down();
  await page.mouse.move(458, 192, { steps: 4 });
  await page.mouse.up();
  await click('fire');
  const after = (secs) =>
    page.waitForFunction(
      (t) => JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardView', 0)).dropTime >= t,
      secs,
      { timeout: 12000 },
    );
  await after(0.9);
  await shot('alarm');
  // Step out of sight for the full flight. The southern edge of the
  // extraction circle can still be under fire from a nearby sentry.
  await visit(page, [[0, 39]]);
  await click('pose');
  await after(2.3);
  await click('map');
  const paused = await read(page);
  await page.waitForTimeout(320);
  assert.deepEqual(await read(page), paused);
  await shot('landing-zone');
  await press('继续行动');
  await after(5.8);
  assert.equal((await read(page)).guards.length, 7);
  await shot('hover');
  await after(7.25);
  await shot('rappel');
  assert.equal((await read(page)).guards.length, 7);
  await after(8.53);
  const deployed = await read(page);
  assert.equal(deployed.guards.length, 9);
  assert.ok(deployed.guards[7].flank);
  await shot('pair');
  await after(12.1);
  assert.ok(!(await page.isVisible('#air')));
  const plays = await page.evaluate(() => window.flights);
  assert.equal(plays.length, 2);
  assert.ok(plays[1] >= paused.dropTime && plays[1] < paused.dropTime + 0.4);
  console.log(
    'Contact, pause, rotor resume, descent and departure',
    plays,
    deployed.guards.length,
    deployed.hp,
  );
}
