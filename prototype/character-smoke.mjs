import assert from 'node:assert/strict';

// Exercise the APK's actual Three.js loader and skinning transforms. This
// tests the hand sockets, not just the distance to the elbow solver's tip.
export async function characterSmoke(page, click, shot) {
  const fit = await page.evaluate(async () => {
    const T = await import('./three.js');
    const { GLTFLoader } = await import('./addons/loaders/GLTFLoader.js');
    const { fieldMotion, rifleMotion } = await import('./field-motion.js');
    const { scene, animations } = await new GLTFLoader().loadAsync('./art/rescuer.glb');
    const find = (k) => scene.getObjectByName(k);
    const motion = fieldMotion(scene);
    const gun = find('Carry'),
      mag = find('Magazine');
    const wrists = [find('LWrist'), find('RWrist')];
    const local = new T.Matrix4(),
      p = new T.Vector3(),
      grip = new T.Vector3();
    const report = { samples: 0, maxGap: 0, minScope: Infinity, minFloor: Infinity, stockClips: 0 };
    // Use a capsule around the optic and a box around the receiver. This is a
    // screening check for vertex intrusions, not a physics simulation.
    function vertices(name, parts) {
      const mesh = find(name),
        index = mesh.geometry.attributes.skinIndex;
      const bones = mesh.skeleton.bones.map((b) => parts.test(b.name));
      const ids = [];
      for (let i = 0; i < index.count; i++) if (bones[index.getX(i)]) ids.push(i);
      return { mesh, ids };
    }
    const head = [vertices('Rescuer', /^Head$/), vertices('Skin', /^Head$/)];
    const weapon = vertices('Rifle', /./);
    const hand = vertices('Kit', /Wrist|Fingers|Thumb|Index/);
    const soles = vertices('Kit', /Foot/);
    const elbows = vertices('Jacket', /Elbow/);
    const floor = ({ mesh, ids }) => {
      let lowest = Infinity;
      for (const i of ids) {
        mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld);
        lowest = Math.min(lowest, p.y);
      }
      return lowest;
    };
    report.soleGap = 0;
    report.minElbow = Infinity;
    function update(holding) {
      scene.updateMatrixWorld(true);
      local.copy(gun.matrixWorld).invert();
      for (const wrist of wrists) {
        if (wrist === wrists[0] && !holding) continue;
        p.setFromMatrixPosition(wrist.matrixWorld).applyMatrix4(local);
        report.maxGap = Math.max(report.maxGap, p.distanceTo(grip.fromArray(wrist.userData.grip)));
      }
    }
    for (const stance of [0, 0.5, 1, 1.25, 1.5, 1.75, 2])
      for (const pitch of [-0.43, 0, 0.6])
        for (const wallFrames of [0, 1, 2, 3, 20])
          for (const reload of [0, 0.675, 1.08])
            for (const moving of [false, true]) {
              motion.reset();
              for (let i = 0; i < 35; i++)
                motion.pose(
                  1 / 30,
                  stance,
                  0.09,
                  0,
                  moving,
                  pitch,
                  0,
                  reload,
                  i >= 35 - wallFrames,
                );
              update(!reload);
              if (!moving) report.soleGap = Math.max(report.soleGap, Math.abs(floor(soles)));
              if (stance === 2) report.minElbow = Math.min(report.minElbow, floor(elbows));
              for (const { mesh, ids } of head)
                for (const i of ids) {
                  mesh.getVertexPosition(i, p).applyMatrix4(mesh.matrixWorld).applyMatrix4(local);
                  const dist = Math.hypot(
                    p.x,
                    p.y - 0.087,
                    p.z - T.MathUtils.clamp(p.z, -0.18, 0.069),
                  );
                  report.minScope = Math.min(report.minScope, dist - 0.029);
                  if (Math.abs(p.x) < 0.03 && Math.abs(p.y) < 0.035 && p.z > 0.08 && p.z < 0.34)
                    report.stockClips++;
                }
              for (const i of weapon.ids) {
                weapon.mesh.getVertexPosition(i, p).applyMatrix4(weapon.mesh.matrixWorld);
                report.minFloor = Math.min(report.minFloor, p.y);
              }
              report.samples++;
            }
    motion.reset();
    // A sprint, an abrupt stop and a moving-to-kneeling hit. Verify actual
    // skinned knee-pad vertices rather than just the centre of the bone.
    const load = find('Load'),
      rest = load.position.y;
    const pads = vertices('Patrol', /Shin/);
    let sway = 0,
      minPad = Infinity;
    for (let i = 0; i < 120; i++) {
      const run = i < 60;
      motion.pose(1 / 60, 0, 0, run ? -0.0875 : 0, run, 0, 0, 0, false);
      if (run) sway = Math.max(sway, Math.abs(load.position.y - rest));
    }
    report.loadMotion = sway;
    report.settled = Math.abs(load.position.y - rest);
    for (const moving of [false, true]) {
      motion.reset();
      for (let i = 0; i <= 90; i++) {
        const run = i < 30 && moving,
          fall = Math.max(0, (i - 30) / 60);
        motion.pose(1 / 60, 0, run ? 0.07 : 0, 0, run, -0.17, 0, 0, false, 0, 0, 0, fall);
        scene.updateMatrixWorld(true);
        minPad = Math.min(minPad, floor(pads));
      }
    }
    report.padFloor = minPad;
    motion.reset();
    let handTop = -Infinity,
      travel = 0;
    for (let i = 0; i <= 54; i++) {
      motion.pose(0.025, 0, 0, 0, false, 0, 0, 1.35 * (1 - i / 54), false);
      update(i === 0 || i === 54);
      travel = Math.max(travel, mag.position.length());
      for (const j of hand.ids) {
        hand.mesh.getVertexPosition(j, p).applyMatrix4(hand.mesh.matrixWorld).applyMatrix4(local);
        handTop = Math.max(handTop, p.y);
      }
    }
    const mixer = new T.AnimationMixer(scene),
      patrol = rifleMotion(scene);
    mixer.clipAction(animations.find((c) => c.name === 'Walk')).play();
    for (let i = 0; i < 40; i++) {
      mixer.update(0.025);
      patrol.hold(-0.16);
      update(true);
    }
    return { ...report, handTop, travel, magReset: mag.position.length() };
  });
  console.log('Character fit in metres', JSON.stringify(fit));
  assert.equal(fit.samples, 630);
  assert.ok(fit.loadMotion > 0.003 && fit.loadMotion < 0.022 && fit.settled < 0.0001);
  assert.ok(fit.padFloor >= 0, 'knee guard dipped through the floor');
  assert.ok(fit.soleGap < 0.01 && fit.minElbow >= 0, 'boot contact or prone elbow failed');
  assert.ok(fit.maxGap < 0.001, 'hand separated from grip');
  assert.ok(
    fit.minScope > 0 && fit.minFloor > 0 && fit.stockClips === 0,
    'headgear or ground intrusion',
  );
  assert.ok(
    fit.handTop < 0.058 && fit.travel > 0.12 && fit.magReset === 0,
    'hand above sight or magazine not reseated',
  );

  const saved = () => page.evaluate(() => JSON.stringify(localStorage));
  const initial = await saved();
  const button = (name) => page.getByRole('button', { name, exact: true }).tap();
  await page.locator('#choices button').nth(1).tap();
  await button('人物近览');
  await shot('rescuer');
  await click('turn');
  await shot('radio');
  await click('magnify');
  await shot('full');
  await click('magnify');
  await click('turn');
  await click('demo');
  await page.waitForTimeout(630);
  await shot('magazine');
  const cast = await page.locator('[data-actor]').count();
  const highway = !!(await page.locator('#highway').count());
  assert.equal(cast, highway ? 5 : 4);
  for (let i = 1; i < cast; i++) {
    await page.locator('[data-actor]').nth(i).tap();
    assert.equal(await page.locator('#demo').isVisible(), i === 1 || i === 4);
    await page.waitForTimeout(180);
    await shot(['', 'patrol', 'mechanic', 'fitter', 'chief'][i]);
    if (i === 4) {
      await click('demo');
      await page.waitForTimeout(520);
      await shot('chief-magazine');
    }
  }
  await page.locator('[data-actor]').first().tap();
  for (const [width, height] of [
    [1024, 768],
    [800, 360],
    [568, 320],
  ]) {
    await page.setViewportSize({ width, height });
    const controls = await page
      .locator('#roster button:visible')
      .evaluateAll((list) => list.map((b) => b.getBoundingClientRect().toJSON()));
    assert.equal(controls.length, cast + 4);
    for (const [i, a] of controls.entries()) {
      assert.ok(
        a.width >= 48 &&
          a.height >= 48 &&
          a.left >= 0 &&
          a.top >= 0 &&
          a.right <= width + 1 &&
          a.bottom <= height + 1,
      );
      for (const b of controls.slice(i + 1))
        assert.ok(
          Math.max(a.left - b.right, b.left - a.right, a.top - b.bottom, b.top - a.bottom) >= 7.9,
        );
    }
    await shot('viewer-' + width);
  }
  await page.mouse.move(348, 105);
  await page.mouse.down();
  await page.mouse.move(507, 105, { steps: 8 });
  await page.mouse.up();
  await shot('turntable');
  await click('demo');
  await click('returnKit');
  await button('返回简报');
  await page.waitForTimeout(1450);
  assert.equal(await saved(), initial);
  await button('开始营救　→');
  await page.waitForSelector('#fire');
  await shot('after-viewer');
  console.log(
    'Character viewer, controls, outfits, exit while reloading and save isolation passed',
  );
}
