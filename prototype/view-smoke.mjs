import assert from 'node:assert/strict';
import { fingers } from './touch-smoke.mjs';

export async function viewSmoke(page, click, shot) {
  const press = (name) => page.getByRole('button', { name, exact: true }).tap();
  const verify = async (first) => {
    assert.equal(await page.textContent('#viewLabel'), first ? '第一人称' : '第三人称');
    assert.equal(await page.locator('#hud.first').count(), Number(first));
  };
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('lf.apk.preferences')));
  const { together } = await fingers(page);
  const sizes = [
    [568, 320],
    [800, 360],
    [934, 430],
    [1024, 768],
  ];
  await press('设置');
  await press('血花 · 开');
  assert.equal((await saved()).blood, false);
  for (const [width, height] of sizes) {
    await page.setViewportSize({ width, height });
    const boxes = await page
      .locator('#choices button:visible')
      .evaluateAll((nodes) => nodes.map((n) => n.getBoundingClientRect().toJSON()));
    assert.equal(boxes.length, 11);
    for (const r of boxes)
      assert.ok(
        r.top >= 0 && r.bottom <= height && r.left >= 0 && r.right <= width,
        'settings fit ' + width + ' ' + JSON.stringify(r),
      );
    if (width === 568) await shot('small-settings');
  }
  await press('返回简报');
  await press('开始营救　→');
  await page.waitForSelector('#fire');
  for (const layout of ['right', 'left']) {
    if (layout === 'left') {
      await click('pause');
      await press('操作设置');
      await press('右手布局');
      await press('按键 · 标准');
      await press('返回暂停页');
      await press('继续行动');
    }
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      await page.waitForTimeout(120);
      const hits = await page.evaluate(() =>
        ['viewpoint', 'pause', 'scope', 'pose', 'fire', 'reload'].map((id) => {
          const b = document.getElementById(id).getBoundingClientRect();
          const center = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
          return [id, center?.closest('button')?.id, b.width, b.height];
        }),
      );
      for (const [expected, hit, w, h] of hits) {
        assert.equal(hit, expected, layout + ' ' + width + ' ' + expected);
        assert.ok(w >= 48 && h >= 48, expected + ' touch area ' + w + 'x' + h);
      }
      await verify(true);
      if (width === 934 || width === 568) await shot(layout + '-first-' + width);
      await click('viewpoint');
      await verify(false);
      assert.equal((await saved()).first, false);
      if (width === 934) await shot(layout + '-third');
      await page.keyboard.press('v');
      await verify(true);
    }
    await together('viewpoint');
    await verify(false);
    await click('viewpoint');
    await verify(true);
  }
  await click('fire');
  assert.equal(
    await page.evaluate(() => JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardView', 0)).shots),
    1,
  );
  await click('pause');
  await press('操作设置');
  await press('视角 · 第一人称');
  await press('返回暂停页');
  await press('放弃行动');
  await press('确定放弃');
  await page.getByRole('button', { name: '设置', exact: true }).waitFor();
  await page.reload();
  await press('设置');
  await press('血花 · 关');
  assert.equal((await saved()).blood, true);
  await press('返回简报');
  await press('开始营救　→');
  await page.waitForSelector('#fire');
  await verify(false);
  console.log(
    'First/third person, touch, keyboard, handedness, blood settings and preference persistence passed',
    sizes,
  );
}
