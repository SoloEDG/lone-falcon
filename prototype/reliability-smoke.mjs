import assert from 'node:assert/strict';

export async function reliabilitySmoke(page, click, shot) {
  const press = (name) => page.getByRole('button', { name }).tap();
  await page.setViewportSize({ width: 568, height: 320 });
  await page.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (this === sessionStorage || key === 'lf.apk.preferences')
        throw new DOMException('test quota', 'QuotaExceededError');
      write.call(this, key, value);
    };
  });
  await press('设置');
  await press(/画质/);
  await shot('prefs-failure');
  assert.ok(
    await page
      .getByText(/仅本次生效/)
      .first()
      .isVisible(),
    'visible preference warning',
  );
  await press('返回简报');
  await click('station');
  assert.equal(await page.innerText('#title'), '末班车');
  await click('highway');
  await press(/驾车出发/);
  await click('action');
  await click('map');
  await page.waitForSelector('#overview');
  await shot('map-road');
  await press('继续行动');
  await page.keyboard.down('w');
  await page.waitForFunction(() => +document.querySelector('#velocity').textContent > 30);
  const center = async (id) => {
    const r = await page.locator('#' + id).boundingBox();
    return [r.x + r.width / 2, r.y + r.height / 2];
  };
  await page.mouse.move(...(await center('roadShoot')));
  await page.mouse.down();
  await page.mouse.move(...(await center('brake')), { steps: 6 });
  await page.waitForSelector('#brake.pressed');
  assert.equal(await page.locator('#roadShoot.pressed').count(), 0);
  await page.waitForFunction(() => +document.querySelector('#velocity').textContent === 0);
  await page.mouse.up();
  await page.keyboard.up('w');
  await click('pause');
  assert.ok(
    await page
      .locator('#choices button')
      .evaluateAll((buttons) => buttons.every((b) => b.getBoundingClientRect().height >= 44)),
  );
  await press('放弃行动');
  await press('确定放弃');
  await page.waitForSelector('#locations');
  await page.addInitScript(() => {
    Object.defineProperty(window, 'sessionStorage', {
      get() {
        throw new DOMException('denied', 'SecurityError');
      },
    });
  });
  await page.reload();
  await page.getByRole('button', { name: /驾车出发/ }).waitFor();
  await click('freight');
  await press(/开始营救/);
  await page.waitForSelector('#fire');
  await page.reload();
  await press('返回简报');
  await click('station');
  await press(/开始行动/);
  await click('map');
  await page.waitForSelector('#overview');
  await shot('map-station');
  await press('继续行动');
  await page.waitForSelector('#hud');
  console.log('Storage denial, settings, two maps, slide brake, pause and interruption passed');
}
