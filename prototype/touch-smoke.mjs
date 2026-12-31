import assert from 'node:assert/strict';

// A real secondary finger does not necessarily generate a synthetic click.
export async function fingers(page) {
  const cdp = await page.context().newCDPSession(page);
  const point = async (id, finger, dx = 0, dy = 0) => {
    const b = await page.locator('#' + id).boundingBox();
    assert.ok(b, id + ' must be visible');
    return {
      id: finger,
      x: b.x + b.width / 2 + dx,
      y: b.y + b.height / 2 + dy,
      radiusX: 4,
      radiusY: 4,
      force: 1,
    };
  };
  const send = (type, ...touchPoints) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
  const wait = (ms) => page.waitForTimeout(ms);
  const tap = async (first, id, cancel = false) => {
    const second = await point(id, 2);
    await send('touchStart', first, second);
    await wait(74);
    if (cancel) await send('touchMove', first, { ...second, x: 400, y: 180 });
    await send('touchEnd', second);
    await wait(140);
  };
  const together = async (id, offset = -18) => {
    const first = await point('stick', 1, 0, offset);
    await send('touchStart', first);
    await wait(170);
    await tap(first, id);
    await send('touchEnd');
    await wait(130);
  };
  return { send, point, wait, tap, together };
}

export async function touchSmoke(page, click, shot) {
  const { send, point, wait, tap, together } = await fingers(page);
  const choose = (name) => page.getByRole('button', { name, exact: true }).tap();
  const read = () =>
    page.evaluate(() => {
      const s = JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardView', 0));
      const [x, z, pose] = JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardMove', 0, 0, -1));
      return { ...s, x, z, pose, scope: !document.querySelector('#scopeview').hidden };
    });
  for (const side of ['right', 'left']) {
    if (side === 'left') {
      await choose('放弃行动');
      await choose('确定放弃');
      await choose('设置');
      await choose('右手布局');
      await choose('按键 · 标准');
      await choose('转向 · 标准');
      await choose('辅助瞄准 · 开');
      await shot('control-settings');
      await choose('返回简报');
    }
    await choose('开始营救　→');
    await wait(460);
    const stick = await point('stick', 1, 0, -13);
    await send('touchStart', stick);
    await wait(120);
    for (let i = 1; i <= 3; i++) {
      await tap(stick, 'fire');
      await wait(262);
      const s = await read();
      assert.equal(s.shots, i, side + ' secondary finger must fire exactly once');
      assert.equal(s.ammo, 10 - i);
    }
    // A shot is committed at pointerdown. Dragging off still cancels
    // subsequent automatic fire but must not double a single shot.
    const trigger = await point('fire', 2);
    await send('touchStart', stick, trigger);
    await wait(50);
    assert.equal((await read()).shots, 4, 'rifle must fire before release');
    await send('touchMove', stick, { ...trigger, x: 400, y: 180 });
    await send('touchEnd', trigger);
    await wait(140);
    assert.equal((await read()).shots, 4);
    await tap(stick, 'reload');
    assert.ok((await read()).reload > 0);
    await tap(stick, 'scope');
    await wait(405);
    const a = await read();
    assert.ok(a.scope && a.z < 35);
    await wait(440);
    const b = await read();
    assert.ok(a.z - b.z > 0.04 && a.z - b.z < 0.95, 'slow movement at full zoom');
    await tap(stick, 'scope');
    await wait(310);
    assert.equal((await read()).scope, false);
    assert.ok((await read()).z < b.z);
    await tap(stick, 'pose');
    await send('touchEnd');
    assert.equal((await read()).pose, 1);
    await wait(1300);
    const still = await read();
    assert.ok(still.hidden);
    await send('touchStart', await point('stick', 1, 2));
    await wait(850);
    const n = await read();
    assert.deepEqual([n.x, n.z, n.hidden], [still.x, still.z, 1]);
    await send('touchEnd');
    const pose = await point('pose', 1);
    await send('touchStart', pose);
    await wait(80);
    await send('touchMove', { ...pose, x: 400, y: 180 });
    await wait(540);
    await send('touchEnd');
    assert.equal((await read()).pose, 1, 'dragging off must cancel a held pose');
    await send('touchStart', pose);
    await wait(620);
    await send('touchEnd');
    assert.equal((await read()).pose, 2);
    await click('scope');
    await wait(450);
    assert.equal((await read()).pose, 2);
    await click('scope');
    await wait(350);
    await shot(side + '-prone');
    if (await page.locator('#optic').count()) {
      const conflict = await page.evaluate(
        () =>
          !document.getElementById('warning').hidden &&
          document.getElementById('status').textContent.includes('隐蔽'),
      );
      assert.ok(!conflict, 'threat and concealment messages must never contradict each other');
    }
    await send('touchStart', stick);
    await send('touchStart', stick, await point('fire', 2));
    await send('touchCancel');
    await wait(170);
    const cancelled = await read();
    await wait(310);
    assert.equal((await read()).z, cancelled.z);
    assert.equal(cancelled.shots, 5);
    assert.equal((await read()).shots, 5, 'cancel must not fire again');
    await together('pause');
    await page.getByText('行动暂停', { exact: true }).waitFor();
    await choose('操作设置');
    if (side === 'left') {
      await page.getByText('辅助瞄准 · 关', { exact: true }).waitFor();
      await page.getByText('按键 · 加大', { exact: true }).waitFor();
      await page.getByText('转向 · 灵敏', { exact: true }).waitFor();
    }
    await choose('返回暂停页');
    await choose('继续行动');
    for (const [width, height] of [
      [568, 320],
      [640, 360],
      [800, 360],
      [934, 430],
      [1024, 768],
    ]) {
      await page.setViewportSize({ width, height });
      await wait(120);
      const boxes = await page.evaluate(() =>
        [
          'pose',
          'fire',
          'scope',
          'stick',
          'pause',
          'map',
          'reload',
          'direction',
          'viewpoint',
          'lure',
          'smoke',
          'weapon',
        ]
          .filter((id) => document.getElementById(id))
          .map((id) => {
            const r = document.getElementById(id).getBoundingClientRect();
            return { id, t: r.top, b: r.bottom, l: r.left, r: r.right };
          }),
      );
      for (const [i, h] of boxes.entries()) {
        assert.ok(h.l >= 0 && h.r <= width && h.t >= 0 && h.b <= height, JSON.stringify(h));
        for (const g of boxes.slice(i + 1))
          assert.ok(
            Math.max(g.t - h.b, h.t - g.b, g.l - h.r, h.l - g.r) >= 7.9,
            [side, width, height, g.id, h.id].join(' '),
          );
      }
      if (width === 568) await shot(side + '-small');
    }
    await page.setViewportSize({ width: 800, height: 360 });
    await click('pause');
    await wait(160);
    console.log(
      side,
      'movement, shot, drag cancel, reload, scope, posture, dead zone, pause, layout passed',
    );
  }
}

// Sample the live APK's animation mixer through both directions of the optical
// transition. Checking just the final pose misses a standing frame on release.
export async function poseSmoke(page) {
  const samples = await page.evaluate(async () => {
    const { makeWorld } = await import('./world.js');
    const read = (name, ...args) => JSON.parse(DotNet.invokeMethod('FalconTrial', name, ...args));
    const world = await makeWorld(read('Layout'), read('YardLayout'));
    world.quality(true);
    world.field(true).sync(read('YardView', 0));
    const player = world.scene.children.find(
      (node) => node.getObjectByName('Carry') && !world.crew.some((c) => c.root === node),
    );
    const head = player.getObjectByName('Head');
    const f = {
      x: 0,
      z: 36,
      yaw: 0,
      pitch: 0,
      pose: 0,
      walking: false,
      dt: 1 / 30,
      focus: 0,
      vault: 0,
      menu: false,
    };
    const results = [];
    for (const pose of [0, 1, 2]) {
      f.pose = pose;
      const render = () => {
        world.render(f);
        player.updateMatrixWorld(true);
        return head.matrixWorld.elements[13];
      };
      for (let i = 0; i < 10; i++) render();
      const y = [render()];
      for (let i = 1; i <= 9; i++) {
        f.focus = i / 9;
        y.push(render());
      }
      for (let i = 1; i <= 12; i++) {
        f.focus = Math.max(0, 1 - (i * f.dt) / 0.22);
        y.push(render());
      }
      results.push({ pose, min: Math.min(...y), max: Math.max(...y) });
    }
    return results;
  });
  for (const p of samples) {
    console.log('pose', p.pose, 'head metres', p.min.toFixed(3), p.max.toFixed(3));
    assert.ok(p.max - p.min < 0.12, 'zoom must not change body height');
  }
  assert.ok(
    samples[0].min > samples[1].max && samples[1].min > samples[2].max && samples[2].max < 0.5,
  );
}
