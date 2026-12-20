import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const alley = process.argv.includes('--alley');
const temp = mkdtempSync(join(tmpdir(), 'falcon-'));
const apk = process.argv[2];
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  execFileSync('unzip', ['-qo', apk, 'assets/*', '-d', temp]);
  const page = await browser.newPage({ viewport: { width: 934, height: 430 }, hasTouch: true });
  const errors = [];
  page.on('pageerror', (e) => {
    console.error(e);
    errors.push(e.message);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') console.error(msg.text());
  });
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.hostname !== 'appassets.androidplatform.net') return route.abort();
    const path = url.pathname;
    const ext = path.split('.').pop();
    const type = {
      wasm: 'application/wasm',
      js: 'text/javascript',
      jpg: 'image/jpeg',
      glb: 'model/gltf-binary',
      json: 'application/json',
      css: 'text/css',
      html: 'text/html',
    }[ext];
    try {
      return route.fulfill({
        body: readFileSync(join(temp, 'assets', path)),
        contentType: type || 'application/octet-stream',
      });
    } catch {
      return route.fulfill({ status: 404 });
    }
  });
  await page.goto('https://appassets.androidplatform.net/index.html');
  page.setDefaultTimeout(11000);
  const click = async (id) => page.locator('#' + id).tap();
  await page.waitForSelector('nav button');
  const shot = async (name) =>
    page.screenshot({ path: 'artifacts/' + (alley ? 'alley-' : '') + name + '.png' });
  await page.waitForTimeout(320);
  await shot('menu');
  if (apk.includes('0.5') && alley) {
    await page.getByRole('button', { name: '设置' }).tap();
    if (apk.includes('0.5.1')) await page.getByText('画质 · 高清').tap();
    await page.getByText(/低动态 · 关/).tap();
    await page.getByText('右手布局').tap();
    await page.getByText(/音效 · 开/).tap();
    await page.getByText('返回简报').tap();
  }
  await page.locator('nav button').first().tap();
  await page.waitForTimeout(450);
  await shot('play');
  await click('pose');
  await page.waitForFunction(() => document.querySelector('#pose').textContent === '站立');
  await click('pause');
  if (apk.includes('0.5.1')) await page.getByText(alley ? '画质 · 流畅' : '画质 · 高清').waitFor();
  await page.getByText('继续行动', { exact: true }).tap();
  assert.ok(await page.isVisible('#hud'));
  const mission = !/0\.[12]\.apk$/.test(apk);
  const go = async (key, i, v, less) => {
    await page.keyboard.down(key);
    await page.waitForFunction(
      ([i, v, less]) => {
        const pos = JSON.parse(DotNet.invokeMethod('FalconTrial', 'Step', 0, 0, -1));
        return less ? pos[i] <= v : pos[i] >= v;
      },
      [i, v, less],
    );
    await page.keyboard.up(key);
  };
  await click('pose');
  if (mission) {
    if (alley) {
      await go('d', 0, 4.8, false);
      await page.keyboard.press('z');
      await go('w', 1, 4.95, true);
      await click('pose');
      await go('d', 0, 6.57, false);
      await go('w', 1, 1.3, true);
      await go('d', 0, 8.7, false);
      const r = await page.locator('#action').boundingBox();
      await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
      await page.mouse.down();
      await page.waitForTimeout(1450);
      await page.mouse.up();
      await page.getByText(/✓ 录音/).waitFor();
      await go('a', 0, 7.05, true);
      await go('w', 1, -6.3, true);
      await go('a', 0, 0.3, true);
    } else {
      await go('a', 0, -4.75, true);
      await go('w', 1, 8.1, true);
      await click('action');
      await page.waitForTimeout(850);
      await go('d', 0, -0.3, false);
    }
    await go('w', 1, -10.6, true);
    await click('action');
    await page.getByText('前往后窗', { exact: true }).tap();
    await go('w', 1, -14.8, true);
  }
  if (mission || apk.includes('0.2')) {
    await click('scope');
    await page.waitForSelector('.slot');
    for (const text of ['○', '∩']) {
      const node = page.locator('.slot').filter({ hasText: text });
      await node.waitFor();
      for (let i = 0; i < 6; i++) {
        const r = await node.boundingBox();
        if (await node.evaluate((n) => n.classList.contains('lit'))) break;
        const move = (r.x + r.width / 2 - 467) * 0.81;
        await page.mouse.move(407, 293);
        await page.mouse.down();
        await page.mouse.move(407 + move, 293, { steps: 5 });
        await page.mouse.up();
        await page.waitForTimeout(130);
      }
      await node.evaluate((n) => {
        if (!n.classList.contains('lit')) throw Error('cannot aim');
      });
      await shot(text === '○' ? 'aim' : 'aim2');
      await click('action');
    }
    if (!alley) await click('skip');
    else await page.waitForSelector('#hud');
    if (!mission) await page.getByText('信号恢复', { exact: true }).waitFor();
    else {
      // After the cutscene we face south, back towards the street.
      await go('w', 1, -7, false);
      if (alley) {
        await go('a', 0, 6.58, false);
        await go('w', 1, -2.4, false);
        await go('a', 0, 9.2, false);
        await click('action');
        await page.getByText('一起上车', { exact: true }).tap();
        await go('d', 0, 7.07, true);
        await go('s', 1, -6.4, true);
      }
      await go('d', 0, -7.7, true);
      await go('s', 1, -11, true);
      await click('action');
      await page.getByText('继续调查', { exact: true }).tap();
      await click('action');
      await page.getByRole('button', { name: '确认发车' }).tap();
      await page.getByText(alley ? /救回 3 人/ : /救回 2 人/).waitFor();
      await page.waitForTimeout(300);
      await shot('result');
      if (!apk.includes('0.3')) {
        await page.getByText('回基地', { exact: true }).tap();
        await page.getByText(/整备　/).tap();
        await page.getByText(/升级终端/).tap();
        await page.getByText(/调查终端 Lv.2/).waitFor();
        await shot('shop');
        await page.reload();
        await page.getByText(/整备　/).tap();
        await page.getByText(/调查终端 Lv.2/).waitFor();
        if (apk.includes('0.5')) {
          await page.getByText('返回简报').tap();
          await page.getByText('晴天', { exact: true }).tap();
          await page.getByText('风沙', { exact: true }).waitFor();
          await page.waitForTimeout(400);
          if (apk.includes('0.5.1')) {
            await page.locator('nav button').first().tap();
            await page.waitForSelector('#hud');
            await page.waitForTimeout(520);
          }
          await shot('sand');
        }
      }
      console.log(
        alley
          ? 'Alley, recording, matches, natural replay and third rescue passed'
          : 'Main street, vault, two matches, replay skip, cancel and depart passed',
      );
    }
  }
  assert.deepEqual(errors, []);
  console.log('APK offline assets, C# interop, 3D, touch and pause passed');
} finally {
  await browser.close();
  rmSync(temp, { recursive: true, force: true });
}
