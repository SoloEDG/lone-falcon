import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';

// Run against the packaged files in the isolated browser context of smoke.mjs.
export async function matrixSmoke(page, click, shot) {
  const sizes = [
    [568, 320],
    [613, 362],
    [667, 375],
    [800, 360],
    [844, 390],
    [934, 430],
    [1024, 768],
    [1280, 720],
  ];
  const press = (name) => page.getByRole('button', { name }).tap();
  const matrix = [];
  async function check(state) {
    for (const [width, height] of sizes) {
      await page.setViewportSize({ width, height });
      const measurements = await page.evaluate(async () => {
        await new Promise(requestAnimationFrame);
        const elements = [...document.querySelectorAll('button,#stick,#map')].filter(
          (el) =>
            el.getClientRects().length &&
            getComputedStyle(el).visibility !== 'hidden' &&
            getComputedStyle(el).pointerEvents !== 'none',
        );
        return elements.map((el, i) => {
          const r = el.getBoundingClientRect();
          const x = r.x + r.width / 2,
            y = r.y + r.height / 2;
          const name = el.id || el.textContent.trim();
          const overlap = elements
            .slice(0, i)
            .filter((other) => {
              const b = other.getBoundingClientRect();
              return (
                Math.min(r.right, b.right) - Math.max(r.left, b.left) > 2 &&
                Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 2
              );
            })
            .map((b) => b.id || b.textContent);
          return {
            name,
            w: r.width,
            h: r.height,
            overlap,
            hit: el.contains(document.elementFromPoint(x, y)),
            inside:
              r.x >= -0.1 &&
              r.y >= -0.1 &&
              r.right <= innerWidth + 0.1 &&
              r.bottom <= innerHeight + 0.1,
          };
        });
      });
      assert.ok(measurements.length, state);
      const problems = measurements.filter((m) => !m.hit || !m.inside || m.overlap.length);
      if (problems.length) {
        console.log(state, width, problems);
        await shot(state + '-' + width);
      }
      matrix.push({ state, width, height, measurements });
    }
    writeFileSync('artifacts/matrix.json', JSON.stringify(matrix));
    console.log('Measured', state);
  }
  const load = () =>
    page.evaluate(async () => (await import('./profile.js')).openTrial(localStorage).data);
  await page.evaluate(async () => {
    const p = (await import('./profile.js')).openTrial(localStorage);
    for (let i = 0; i < 4; i++) {
      p.commit('begin', String(i));
      p.commit('finish', String(i), {
        points: 95,
        bounty: 2200,
        people: 2,
        time: 140000,
        mission: i ? 'yard' : 'station',
      });
    }
  });
  await page.reload();
  await page.waitForSelector('#honours');
  await check('通关简报');
  await click('honours');
  await check('勋章');
  await press('返回简报');
  await press('设置');
  await check('设置');
  await press(/右手布局/);
  await press(/按键/);
  await press('返回简报');
  await press(/整备/);
  await check('整备');
  await press('人物近览');
  await check('人物近览');
  await click('returnKit');
  await press(/车站录音升级/);
  await press(/车站录音升级/);
  for (const name of ['雾蓝服', '夜航']) {
    await press('试穿' + name);
    await check('试穿' + name);
    await press(/确认购买/);
    await press('穿戴' + name);
  }
  await press('荣誉墙');
  await check('荣誉墙');
  await press('返回基地');
  await page.waitForSelector('#locations');
  const before = await load();
  assert.equal(before.balance, 2900);
  assert.ok(before.blue && before.night && before.level === 3 && before.yard.clears === 3);
  await page.evaluate(
    (rev) => localStorage.removeItem(rev % 2 ? 'lf.apk.b' : 'lf.apk.a'),
    before.rev,
  );
  await page.reload();
  await page.getByText('缺少一份记录').waitFor();
  await check('备份确认');
  await shot('backup-confirm');
  await press('恢复这份备份');
  await page.waitForSelector('#locations');
  const recovered = await load();
  assert.ok(
    recovered.blue && !recovered.night && recovered.level === 3 && recovered.balance === 2900,
  );
  await click('highway');
  await check('公路简报');
  await press(/驾车出发/);
  await check('公路步行');
  await click('action');
  await check('驾驶');
  await click('map');
  await check('公路地图');
  await press('返回暂停页');
  await check('驾驶暂停');
  await press('放弃行动');
  await check('放弃确认');
  await press('确定放弃');
  await click('freight');
  await press(/开始营救/);
  await check('货场战斗');
  await click('map');
  await check('货场地图');
  await press('返回暂停页');
  await check('货场暂停');
  await press('继续行动');
  await click('scope');
  await page.waitForTimeout(380);
  await check('开镜');
  const samples = matrix.flatMap((row) => row.measurements);
  console.log(
    'Matrix',
    matrix.length,
    'samples',
    samples.length,
    'shorter than 40',
    samples.filter((m) => Math.min(m.w, m.h) < 40).length,
  );
  assert.equal(samples.filter((m) => !m.hit || !m.inside || m.overlap.length).length, 0);
}
