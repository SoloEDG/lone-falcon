import { chromium } from 'playwright-core';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const touch = process.argv.includes('--touch');
const alley = process.argv.includes('--alley');
const temp = mkdtempSync(join(tmpdir(), 'falcon-'));
const apk = process.argv[2];
const yardBuild = /0\.[67]\.\d+(?:\.\d+)?\.apk$/.test(apk);
const qualitySettings = yardBuild || /0\.5\.\d+\.apk$/.test(apk);
const rescue = process.argv.find((arg) => ['--yard', '--fight', '--assault'].includes(arg));
const server = await chromium.launchServer({
  host: '127.0.0.1',
  channel: 'chrome',
  args: ['--enable-unsafe-swiftshader'],
});
// On macOS, Chrome helpers can retain inherited pipes after the browser exits.
// Release only this test browser's descriptors, after the actual process exit.
const child = server.process();
child.once('exit', () => {
  for (const pipe of child.stdio) pipe?.destroy();
});
const browser = await chromium.connect(server.wsEndpoint());
try {
  execFileSync('unzip', ['-qo', apk, 'assets/*', '-d', temp]);
  const page = await browser.newPage({
    viewport: touch ? { width: 800, height: 360 } : { width: 934, height: 430 },
    deviceScaleFactor: process.argv.includes('--hidpi') ? 2 : 1,
    hasTouch: true,
    isMobile: touch || process.argv.includes('--view'),
  });
  const errors = [];
  page.on('pageerror', (e) => {
    console.error(e);
    errors.push(e.message);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      console.error(msg.text());
      errors.push(msg.text());
    }
  });
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.hostname !== 'appassets.androidplatform.net') return route.abort();
    const path = url.pathname;
    const ext = path.split('.').pop();
    const type = {
      wav: 'audio/wav',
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
  page.setDefaultTimeout(20000);
  const click = async (id) => page.locator('#' + id).tap();
  await page.waitForSelector('nav button');
  if (qualitySettings)
    assert.ok(
      (await page.textContent('#version')).includes(apk.match(/0\.[567]\.\d+(?:\.\d+)?/)[0]),
    );
  const shot = async (name) =>
    page.screenshot({ path: 'artifacts/' + (alley ? 'alley-' : '') + name + '.png' });
  await page.waitForTimeout(320);
  const retry = process.argv.includes('--escape-retry');
  if (process.argv.includes('--road-taps')) {
    const { roadTapsSmoke } = await import('./road-taps-smoke.mjs');
    await roadTapsSmoke(page, click, shot);
  } else if (process.argv.includes('--matrix')) {
    const { matrixSmoke } = await import('./matrix-smoke.mjs');
    await matrixSmoke(page, click, shot);
  } else if (process.argv.includes('--reliability')) {
    const { reliabilitySmoke } = await import('./reliability-smoke.mjs');
    await reliabilitySmoke(page, click, shot);
  } else if (process.argv.includes('--expedition') || process.argv.includes('--escape') || retry) {
    const { expeditionSmoke } = await import('./expedition-smoke.mjs');
    const escape = retry || process.argv.includes('--escape');
    await expeditionSmoke(page, click, shot, escape);
    if (escape) {
      const { escapeSmoke } = await import('./escape-smoke.mjs');
      await escapeSmoke(page, click, shot, retry);
    }
  } else if (process.argv.includes('--quality')) {
    const { qualitySmoke } = await import('./quality-smoke.mjs');
    await qualitySmoke(page);
  } else if (process.argv.includes('--blast-fall')) {
    const { blastFallSmoke } = await import('./demolition-smoke.mjs');
    await blastFallSmoke(page);
  } else if (process.argv.includes('--demolition')) {
    const { demolitionSmoke } = await import('./demolition-smoke.mjs');
    await demolitionSmoke(page, click, shot);
  } else if (process.argv.includes('--breach')) {
    const { breachSmoke } = await import('./breach-smoke.mjs');
    await breachSmoke(page, click, shot);
  } else if (process.argv.includes('--arsenal')) {
    const { arsenalSmoke } = await import('./arsenal-smoke.mjs');
    await arsenalSmoke(page);
  } else if (process.argv.includes('--weapons') || process.argv.includes('--chase')) {
    const { weaponSmoke, chaseSmoke } = await import('./extraction-smoke.mjs');
    await (process.argv.includes('--weapons') ? weaponSmoke : chaseSmoke)(page, click, shot);
  } else if (process.argv.includes('--drop') || process.argv.includes('--assignment')) {
    const { reinforcementSmoke } = await import('./reinforcement-smoke.mjs');
    await reinforcementSmoke(page, click, shot, process.argv.includes('--drop'));
  } else if (process.argv.includes('--airlift')) {
    const { airliftSmoke } = await import('./airlift-smoke.mjs');
    await airliftSmoke(page);
  } else if (process.argv.includes('--crowd')) {
    const { crowdSmoke } = await import('./crowd-smoke.mjs');
    await crowdSmoke(page);
  } else if (process.argv.includes('--tactics')) {
    const { tacticsSmoke } = await import('./tactics-smoke.mjs');
    await tacticsSmoke(page, click, shot);
  } else if (process.argv.includes('--view')) {
    const { viewSmoke } = await import('./view-smoke.mjs');
    await viewSmoke(page, click, shot);
  } else if (process.argv.includes('--cinema')) {
    const { cinemaSmoke } = await import('./frame-smoke.mjs');
    await cinemaSmoke(page, click);
  } else if (process.argv.includes('--flight')) {
    const { flightSmoke } = await import('./flight-smoke.mjs');
    await flightSmoke(page);
  } else if (process.argv.includes('--frames')) {
    const { frameSmoke } = await import('./frame-smoke.mjs');
    await frameSmoke(page, click, shot);
  } else if (process.argv.includes('--characters')) {
    const { characterSmoke } = await import('./character-smoke.mjs');
    await characterSmoke(page, click, shot);
  } else if (process.argv.includes('--polish')) {
    const { polishSmoke } = await import('./polish-smoke.mjs');
    await polishSmoke(page, click, shot);
  } else if (process.argv.includes('--poses')) {
    const { poseSmoke } = await import('./touch-smoke.mjs');
    await poseSmoke(page);
  } else if (touch) {
    const { touchSmoke } = await import('./touch-smoke.mjs');
    await touchSmoke(page, click, shot);
  } else if (rescue) {
    const { yardSmoke } = await import('./yard-smoke.mjs');
    await yardSmoke(page, click, shot, rescue);
  } else {
    if (yardBuild) await click('station');
    await shot('menu');
    if ((yardBuild || apk.includes('0.5')) && alley) {
      await page.getByRole('button', { name: '设置' }).tap();
      if (qualitySettings) await page.getByText('画质 · 高清').tap();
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
    if (qualitySettings) {
      const current = alley ? '画质 · 流畅' : '画质 · 高清';
      const other = alley ? '画质 · 高清' : '画质 · 流畅';
      await page.getByText(current).tap();
      await page.getByText(other).tap();
      await page.getByText(current).waitFor();
    }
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
          if (yardBuild || apk.includes('0.5')) {
            await page.getByText('返回简报').tap();
            await page.getByText('晴天', { exact: true }).tap();
            await page.getByText('风沙', { exact: true }).waitFor();
            await page.waitForTimeout(400);
            if (qualitySettings) {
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
  }
  assert.deepEqual(errors, []);
  console.log('APK offline assets, C# interop, 3D, touch and pause passed');
} catch (error) {
  const current = browser.contexts()[0]?.pages()[0];
  if (current) {
    await current.screenshot({ path: 'artifacts/smoke-failure.png' });
    console.log(await current.locator('body').innerText());
  }
  throw error;
} finally {
  try {
    for (const context of browser.contexts()) await context.close();
    await browser.close();
    await server.close();
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
