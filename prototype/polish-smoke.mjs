import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';

export async function polishSmoke(page, click, shot) {
  const report = await page.evaluate(async () => {
    const { makeWorld } = await import('./world.js');
    const read = (name, ...args) => JSON.parse(DotNet.invokeMethod('FalconTrial', name, ...args));
    const world = await makeWorld(read('Layout'), read('YardLayout'));
    world.quality(true);
    const actors = world.field(true);
    const hero = world.scene.children.find(
      (a) => a.getObjectByName('Carry') && !world.crew.some((c) => c.root === a),
    );
    const xyz = (name) => hero.getObjectByName(name).matrixWorld.elements.slice(12, 15);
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
    const frames = {};
    function take(key) {
      frames[key] = document.querySelector('canvas').toDataURL('image/png').split(',')[1];
    }
    function draw(n = 1) {
      for (let i = 0; i < n; i++) world.render(f);
      hero.updateMatrixWorld(true);
    }
    actors.sync(read('YardView', 0));
    draw(12);
    take('start');
    const feet = {};
    for (const [name, dx, dz] of [
      ['right', 0.1, 0],
      ['left', -0.1, 0],
      ['reverse', 0, 0.1],
      ['forward', 0, -0.1],
    ]) {
      f.x = -1.7;
      f.z = 34;
      f.walking = false;
      draw(9);
      let prev,
        planted = 0;
      f.walking = true;
      for (let i = 0; i < 37; i++) {
        f.x += dx;
        f.z += dz;
        draw();
        const feetNow = [xyz('LFoot'), xyz('RFoot')];
        if (
          i >= 9 &&
          feetNow.some(([x, y, z], leg) => {
            const [a, b, c] = prev[leg];
            return y < 0.15 && b < 0.15 && Math.hypot(x - a, z - c) < 0.026;
          })
        )
          planted++;
        if (i === 21) take(name);
        prev = feetNow;
      }
      feet[name] = planted;
    }
    Object.assign(f, { x: -18, z: 28.42, yaw: Math.PI, walking: false });
    draw(16);
    take('wall');
    const wall = { visible: hero.visible, z: world.camera.position.z };
    f.z = 31;
    draw();
    const firstZ = world.camera.position.z;
    draw(15);
    const lastZ = world.camera.position.z;
    Object.assign(f, { x: -6, z: 28.04, yaw: 0, pose: 1 });
    draw(18);
    take('cover');
    const obscured = world.camera.userData.obstructed;
    Object.assign(f, { x: 0, z: 36, yaw: 0, pose: 0 });
    draw(12);
    read('YardMove', 0, 0, 510);
    const heights = [];
    for (let i = 0; i < 18; i++) {
      const v = read('YardView', f.dt);
      Object.assign(f, { pose: v.pose, stance: v.stance, eye: v.eye });
      draw();
      heights.push([world.camera.position.y, xyz('Head')[1]]);
      if ([2, 6, 9, 17].includes(i)) take('drop-' + i);
    }
    // Sample the actual skinned surface, including the rifle, on each side
    // of the prone turn. Judging only the hip or head pivot misses clipping.
    const gaps = {};
    const vertex = hero.position.clone();
    for (const [id, yaw] of [
      ['front', 0],
      ['rear', Math.PI],
    ]) {
      Object.assign(f, { x: -6, z: 27.86, yaw });
      draw(24);
      take('prone-' + id);
      let closest = Infinity;
      hero.traverse((node) => {
        if (!node.isSkinnedMesh) return;
        for (let i = 0; i < node.geometry.attributes.position.count; i++) {
          node.getVertexPosition(i, vertex).applyMatrix4(node.matrixWorld);
          if (vertex.y < 1.18) closest = Math.min(closest, vertex.z - 27.5);
        }
      });
      gaps[id] = closest;
    }
    Object.assign(f, { stance: 0, eye: 1.48, pose: 0, walking: false });
    for (const [id, x, z, yaw] of [
      ['west', -29.5, 25, 0],
      ['turn', -29.5, -34, 0],
      ['service', -4, -40, Math.PI],
      ['warehouse', 0, -26, 0],
      ['bay', 2, 14, 1.34],
      ['pickup', 0, 29, Math.PI],
    ]) {
      Object.assign(f, { x, z, yaw });
      draw(18);
      take(id);
    }
    return { frames, feet, wall, gaps, firstZ, lastZ, obscured, heights };
  });
  for (const [id, data] of Object.entries(report.frames))
    writeFileSync('artifacts/polish-' + id + '.png', Buffer.from(data, 'base64'));
  delete report.frames;
  console.log('grounded frames, rear wall and transition', JSON.stringify(report));
  for (const [name, held] of Object.entries(report.feet))
    assert.ok(held >= 10, name + ' should have a planted foot during the support phase');
  assert.ok(!report.wall.visible && report.wall.z > 28);
  for (const gap of Object.values(report.gaps))
    assert.ok(Number.isFinite(gap) && gap >= 0, 'prone mesh intersects the wall');
  assert.ok(report.firstZ > report.lastZ + 0.3 && report.lastZ > 28);
  assert.equal(report.obscured, true);
  assert.ok(report.heights[0][0] > 1.88 && report.heights.at(-1)[0] < 1.02);
  for (let i = 1; i < report.heights.length; i++) {
    const [a, b] = report.heights[i],
      [x, y] = report.heights[i - 1];
    assert.ok(Math.abs(a - x) < 0.23 && Math.abs(b - y) < 0.35);
  }

  // Use a separate, disposable browser profile supplied by smoke.mjs.
  await page.evaluate(async () => {
    const { openTrial } = await import('./profile.js');
    const p = openTrial(localStorage);
    p.commit('begin', 'one');
    p.commit('finish', 'one', {
      mission: 'yard',
      bounty: 2400,
      points: 100,
      time: 100000,
      people: 2,
    });
    p.commit('begin', 'two');
    localStorage.setItem('lf.apk.b', 'damaged');
  });
  const choose = (name) => page.getByRole('button', { name, exact: true }).tap();
  const save = () =>
    page.evaluate(async () => {
      const { openTrial } = await import('./profile.js');
      return openTrial(localStorage).data;
    });
  await page.reload();
  await page.getByText('一份记录损坏', { exact: true }).waitFor();
  await shot('recover');
  await choose('恢复这份备份');
  await choose('整备　/　2400');
  await choose('试穿雾蓝服 · 1500');
  await shot('blue');
  await choose('看背面');
  await choose('返回整备');
  assert.equal((await save()).balance, 2400);
  await choose('试穿雾蓝服 · 1500');
  await choose('确认购买 · 1500');
  await choose('穿戴雾蓝服');
  await choose('试穿夜航 · 2000');
  await shot('pack');
  assert.equal(await page.getByText(/确认购买/).count(), 0);
  await choose('返回整备');
  await choose('返回简报');
  const p = await save();
  assert.ok(p.blue && p.balance === 900 && !p.night && p.yard.clears === 1);
  await choose('开始营救　→');
  const ammo = () =>
    page.evaluate(() => JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardView', 0)).ammo);
  for (const [key, index, target] of [
    ['a', 0, -5.8],
    ['w', 1, 28.12],
  ]) {
    await page.keyboard.down(key);
    try {
      await page.waitForFunction(
        ([i, t]) => JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardMove', 0, 0, -1))[i] <= t,
        [index, target],
      );
    } finally {
      await page.keyboard.up(key);
    }
  }
  await click('pose');
  await page.waitForSelector('#blocked');
  await click('fire');
  await page.getByText(/前方有遮挡/).waitFor();
  await shot('blocked');
  assert.equal(await ammo(), 10);
  await click('pose');
  await page.waitForSelector('#blocked', { state: 'hidden' });
  await click('fire');
  assert.equal(await ammo(), 9);
  console.log(
    'backup restored, preview cancelled, outfit purchased and equipped, blocked shot 10 → 10, standing 10 → 9',
  );
}
