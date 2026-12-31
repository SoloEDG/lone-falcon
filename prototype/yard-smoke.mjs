import assert from 'node:assert/strict';
import { fingers } from './touch-smoke.mjs';

async function checkTargets(page, selector, count) {
  const { width, height } = page.viewportSize();
  const controls = await page
    .locator(selector)
    .evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().toJSON()));
  assert.equal(controls.length, count);
  for (const [i, a] of controls.entries()) {
    assert.ok(a.width >= 48 && a.height >= 48, 'each button needs a usable touch target');
    assert.ok(a.top >= 0 && a.left >= 0 && a.bottom <= height && a.right <= width);
    for (const b of controls.slice(i + 1))
      assert.ok(
        Math.max(a.left - b.right, b.left - a.right, a.top - b.bottom, b.top - a.bottom) >= 8,
      );
  }
}

// Read status through the same bridges as the HUD, but play only via normal controls.
export async function yardSmoke(page, click, shot, route) {
  const updated = !(await page.textContent('#version')).includes('0.6.0');
  const two = updated ? await fingers(page) : null;
  const press = (name) => page.getByRole('button', { name, exact: true }).tap();
  const get = () =>
    page.evaluate(() => JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardView', 0)));
  const log = async (label) => {
    const s = await get();
    console.log(
      label,
      s.phase,
      'HP',
      s.hp,
      'shots',
      s.shots,
      'kills',
      s.kills,
      'headshots',
      s.heads,
      'rescued',
      s.arrived,
    );
  };
  const go = async (key, index, value, sign) => {
    await page.keyboard.down(key);
    try {
      await page.waitForFunction(
        ([i, n, dir]) =>
          JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardMove', 0, 0, -1))[i] * dir >= n * dir,
        [index, value, sign],
        { timeout: 47000 },
      );
    } finally {
      await page.keyboard.up(key);
    }
  };
  await shot('yard-select');
  await click('station');
  await page.getByText('末班车', { exact: true }).first().waitFor();
  await shot('station-select');
  await click('freight');
  await press('开始营救　→');
  await page.waitForSelector('#fire');
  await page.waitForTimeout(410);
  await shot('yard-start');
  if (route === '--fight') {
    await click('scope');
    await page.waitForTimeout(840);
    await shot('yard-scope');
    if (await page.locator('#optic').count()) {
      for (const id of ['hint', 'order', 'compass'])
        assert.equal(await page.isVisible('#' + id), false);
      const { width, height } = page.viewportSize();
      const box = await page.locator('#reload').boundingBox();
      const dx = Math.max(0, box.x - width / 2, width / 2 - box.x - box.width);
      const dy = Math.max(0, box.y - height / 2, height / 2 - box.y - box.height);
      assert.ok(Math.hypot(dx, dy) > height * 0.4, 'reload must stay outside the lens');
    }
    await page.mouse.move(470, 275);
    await page.mouse.down();
    await page.mouse.move(470, 258, { steps: 4 });
    await page.mouse.up();
    await page.waitForTimeout(215);
    await click('fire');
    await log('first shot');
    assert.equal((await get()).heads, 1);
    await page.waitForSelector('#replay');
    const frozen = await get();
    await page.waitForTimeout(950);
    await shot('yard-replay');
    assert.deepEqual(await get(), frozen);
    await click('skip');
    if (updated) await page.locator('#scopeview').waitFor({ state: 'visible' });
    await click('reload');
    await page.waitForFunction(
      () => JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardView', 0)).ammo === 10,
    );
    await click('pause');
    await press('放弃行动');
    await press('确定放弃');
    await press('开始营救　→');
    await go('w', 1, 20, -1);
    await click('fire');
    await page.getByText('行动失败', { exact: true }).waitFor({ timeout: 52000 });
    await shot('yard-failed');
    await press('重新行动');
    await page.waitForSelector('#fire');
    assert.equal((await get()).hp, 100);
    assert.equal((await get()).kills, 0);
    console.log('headshot, frozen replay, skip, reload, failure and retry passed');
    return;
  }
  await click('pose');
  await page.getByText(/伪装中|俯卧 · 隐蔽|蹲姿 · 隐蔽/).waitFor();
  await click('pause');
  await press('画质 · 高清');
  await press('画质 · 流畅');
  const paused = await get();
  await page.waitForTimeout(450);
  assert.deepEqual(await get(), paused);
  await press('继续行动');
  await click('pose');
  await click('map');
  await page.waitForSelector('#overview');
  await shot('yard-map');
  await press('继续行动');
  const assault = route === '--assault';
  const rescueZ = (await get()).crew[0].z;
  if (assault) {
    // The patrols can walk behind the centre containers. Check the lane
    // again after crossing them instead of running past an unseen guard.
    for (const stop of [36, 7, -8]) {
      await click('direction');
      if (stop !== 36) await go('w', 1, stop, -1);
      const [x, z] = await page.evaluate(() =>
        JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardMove', 0, 0, -1)),
      );
      const attempted = new Set();
      for (;;) {
        const state = await get();
        const target = state.guards
          .map((p, i) => ({ ...p, i, distance: Math.hypot(p.x - x, z - p.z) }))
          .filter((p) => p.alive && p.seen && !attempted.has(p.i) && p.distance < 47)
          .sort((a, b) => a.distance - b.distance)[0];
        if (!target) break;
        attempted.add(target.i);
        const attempts = target.role === 3 ? 3 : 2;
        if (state.ammo < attempts) {
          await click('reload');
          await page.waitForFunction(
            () => JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardView', 0)).ammo === 10,
          );
        }
        await click('direction');
        let turn = Math.atan2(target.x - x, z - target.z) - Math.atan2(-x, z + 30);
        do {
          const drag = Math.max(-1.6, Math.min(1.6, turn));
          await page.mouse.move(455, 237);
          await page.mouse.down();
          await page.mouse.move(455 + (drag * page.viewportSize().height) / 2.1, 237, { steps: 3 });
          await page.mouse.up();
          turn -= drag;
        } while (Math.abs(turn) > 0.001);
        await click('scope');
        await page.waitForTimeout(535);
        for (let i = 0; i < attempts; i++) {
          await click('fire');
          await page.waitForTimeout(390);
          if ((await page.isVisible('#skip')) || !(await get()).guards[target.i].alive) break;
        }
        if (await page.isVisible('#skip')) await click('skip');
        if (await page.isVisible('#scopeview')) await click('scope');
        await page.waitForTimeout(390);
        await log('main road ' + stop);
      }
    }
    assert.ok((await get()).kills >= 2);
    await click('direction');
    await go('w', 1, rescueZ + 0.8, -1);
  } else {
    // Follow the service lane on the west side to the rear warehouse door.
    await go('s', 1, 38.6, 1);
    await go('a', 0, -29.2, -1);
    await go('w', 1, -38.75, -1);
    await go('d', 0, -4.22, 1);
    await go('s', 1, rescueZ - 0.45, 1);
    await go('d', 0, -0.8, 1);
  }
  await log('at warehouse');
  await shot('yard-hostages');
  if (updated) await two.together('action', -8);
  else await click('action');
  await page.getByText(/护送两名人质/).waitFor();
  if (updated) {
    assert.ok(
      (await page.textContent('#direction')).includes('↓'),
      'keep the original view after rescue',
    );
    await page.waitForTimeout(620);
    await shot('yard-facing');
    await click('direction');
    await page.waitForTimeout(230);
  }
  await shot('yard-escort');
  if (assault) {
    await go('w', 1, 34.7, 1);
  } else {
    // The player chose to face south. Return through the same opening.
    await go('d', 0, -3.7, -1);
    await go('s', 1, -38.75, -1);
    await go('d', 0, -29.2, -1);
    await go('w', 1, 38.55, 1);
    await go('a', 0, -0.4, 1);
    await go('s', 1, 35.6, -1);
  }
  await page.getByText('撤离', { exact: true }).waitFor();
  await log('at truck');
  await shot('yard-exit');
  assert.equal((await get()).arrived, 2);
  if (!assault) assert.equal((await get()).shots, 0);
  if (updated) {
    const [a, b] = (await get()).crew;
    assert.ok(a.ready && b.ready && Math.hypot(a.x - b.x, a.z - b.z) > 1);
    await two.together('action', 0);
    await page.getByText(/维修员登车/).waitFor();
    const final = await get();
    assert.equal(final.phase, 'Safe');
    await page.waitForTimeout(assault ? 780 : 2050);
    await shot('yard-boarding');
    assert.deepEqual(await get(), final);
    if (assault) await click('skip');
  } else await click('action');
  await page.getByText('营救成功', { exact: true }).waitFor();
  await shot('yard-result');
  assert.equal((await get()).phase, 'Safe');
  if (await page.locator('#outcome').count()) {
    const summary = await page.innerText('#outcome');
    assert.match(summary, /维修员已安全撤离/);
    const records = () =>
      page.evaluate(() => ['lf.apk.a', 'lf.apk.b'].map((k) => localStorage.getItem(k)));
    const settled = await records();
    if (!assault) {
      const original = page.viewportSize();
      for (const [width, height] of [
        [568, 320],
        [640, 360],
        [720, 360],
        [800, 360],
        [844, 390],
        [934, 430],
        [1024, 768],
      ]) {
        await page.setViewportSize({ width, height });
        await checkTargets(page, '#choices button', 3);
        const scores = await page.locator('#outcome').boundingBox();
        const actions = await page.locator('#choices').boundingBox();
        assert.ok(scores.y + scores.height < actions.y, 'result buttons cannot obscure scores');
        if (width === 568) await shot('yard-result-small');
      }
      await page.setViewportSize(original);
    }
    await press('查看明细');
    await page.getByText(/头部命中.*\d/).waitFor();
    await shot('yard-details');
    await press('返回战报');
    assert.equal(await page.innerText('#outcome'), summary);
    assert.deepEqual(await records(), settled, 'reading the result must never award twice');
  }
  await press('回基地');
  await page.getByText(/已完成 1 次/).waitFor();
  await shot('yard-saved');
  if (!assault && (await page.locator('#honours').count())) {
    await click('honours');
    await page.getByText('无声营救', { exact: true }).waitFor();
    assert.ok((await page.locator('#medalList article.earned').count()) >= 1);
    assert.equal(
      await page.locator('#medalList article.earned').first().locator('strong').innerText(),
      '无声营救',
    );
    await shot('yard-honours');
    await press('返回简报');
  }
  if (!assault && (await page.locator('#outcome').count())) {
    await page.setViewportSize({ width: 568, height: 320 });
    await checkTargets(
      page,
      '#choices button, #locations button',
      6 + (await page.locator('#highway').count()),
    );
    await press('晴天');
    await shot('yard-sand-small');
    await press('风沙');
  }
  console.log(route, 'two-person rescue, patrols, return, extraction and reload passed');
}
