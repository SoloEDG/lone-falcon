import assert from 'node:assert/strict';

// Set up the same gate record as a completed escort. Use the real resume UI,
// locked target, touch controllers, damage bar, cancel and quit screens.
export async function roadTapsSmoke(page, click, shot) {
  const press = (name) => page.getByRole('button', { name, exact: true }).tap();
  await page.evaluate(async () => {
    const p = (await import('./profile.js')).openTrial(localStorage);
    p.commit('begin', 'tap-check');
    p.commit('gate', 'tap-check', {
      assignment: 4,
      sand: false,
      time: 182001,
      failedShots: 0,
      seed: 17,
      outbound: { shots: 2, kills: 0, destroyed: 0, hp: 100, tires: 100 },
      view: {
        arrived: 2,
        chiefDown: 1,
        detected: 1,
        wounded: 0,
        kills: 3,
        heads: 2,
        blastKills: 0,
        shots: 9,
        calls: 2,
        switches: 1,
        collected: 1,
        jammed: 0,
        dropTime: 10,
        chaseTime: -1,
      },
    });
  });
  await page.reload();
  await press('从南门继续');
  await click('rear');
  await page.keyboard.down('w');
  await page.waitForSelector('#roadShoot.ready');
  await page.waitForSelector('#roadAim');
  const life = () => page.locator('#roadAim i').evaluate((b) => parseFloat(b.style.width));
  assert.equal(await life(), 100);
  // Keep a real pointer ID for setPointerCapture. End this first gesture
  // immediately, before the browser can schedule another RAF.
  await page.locator('#roadShoot').evaluate((button) => {
    button.addEventListener(
      'pointerdown',
      (e) => {
        button.dispatchEvent(
          new PointerEvent('pointerup', {
            pointerId: e.pointerId,
            pointerType: e.pointerType,
            bubbles: true,
            clientX: e.clientX,
            clientY: e.clientY,
          }),
        );
      },
      { once: true },
    );
  });
  await click('roadShoot');
  await page.waitForTimeout(260);
  const first = await life();
  assert.ok(Math.abs(first - 88.889) < 0.01, 'one shot between frames');
  await click('roadShoot');
  await page.waitForTimeout(250);
  const second = await life();
  assert.ok(Math.abs(second - 77.778) < 0.01, 'single tap');
  await page.evaluate(() => {
    for (const ev of ['keydown', 'keyup'])
      window.dispatchEvent(new KeyboardEvent(ev, { code: 'KeyF' }));
  });
  await page.waitForTimeout(230);
  const third = await life();
  assert.ok(Math.abs(third - 66.667) < 0.01, 'single keyboard event');
  await shot('three-taps');
  const cdp = await page.context().newCDPSession(page);
  const touch = async (type, id) => {
    const r = id && (await page.locator('#' + id).boundingBox());
    await cdp.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: r ? [{ id: 1, x: r.x + r.width / 2, y: r.y + r.height / 2 }] : [],
    });
  };
  await touch('touchStart', 'roadShoot');
  await touch('touchMove', 'brake');
  await page.waitForSelector('#brake.pressed');
  await page.waitForFunction(() => Number(document.querySelector('#velocity').textContent) === 0);
  assert.equal(await page.locator('#roadShoot.pressed').count(), 0);
  await page.keyboard.up('w');
  await touch('touchCancel');
  await page.waitForSelector('#brake.pressed', { state: 'hidden' });
  await click('pause');
  await page.reload();
  await press('放弃本局');
  await press('确定放弃');
  await page.waitForSelector('#locations');
  const data = await page.evaluate(
    async () => (await import('./profile.js')).openTrial(localStorage).data,
  );
  assert.equal(data.gate, undefined);
  assert.equal(data.active, '');
  assert.equal(data.balance, 0);
  console.log(
    'Frame-edge release, tap and keyboard HP',
    first,
    second,
    third,
    'touch brake, cancel and unpaid quit passed',
  );
}
