// node prototype/landscape-smoke.mjs [path/to/lone-falcon.apk] [--highway]
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { extname, join } from 'node:path';
import { chromium } from 'playwright-core';

const highway = process.argv.includes('--highway');
const apk =
  process.argv.slice(2).find((arg) => arg !== '--highway') || 'artifacts/lone-falcon-0.7.1.apk';
const temp = mkdtempSync(join(tmpdir(), 'falcon-landscape-'));
const assets = join(temp, 'assets');
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.wasm': 'application/wasm',
  '.json': 'application/json',
  '.wav': 'audio/wav',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.glb': 'model/gltf-binary',
};
const server = createServer((req, res) => {
  const { pathname } = new URL(req.url, 'http://127.0.0.1');
  const path = pathname === '/' ? 'index.html' : pathname.slice(1);
  try {
    const data = readFileSync(join(assets, path));
    res.writeHead(200, { 'Content-Type': types[extname(path)] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404).end();
  }
});

const controls = [
  'stick',
  'pose',
  'scope',
  'fire',
  'reload',
  'weapon',
  'map',
  'pause',
  'viewpoint',
  'direction',
  'lure',
  'smoke',
];

// Express the center in the physical, top-level viewport. Real touches must
// cross both the rotated iframe and the game's own hit-test tree.
function physical(node, [dx = 0, dy = 0] = []) {
  const box = node.getBoundingClientRect();
  const x = box.left + box.width / 2 + dx;
  const y = box.top + box.height / 2 + dy;
  const frame = window.frameElement;
  const r = frame.getBoundingClientRect();
  const portrait = parent.innerWidth < parent.innerHeight;
  const X = r.left + r.width * (portrait ? 1 - y / innerHeight : x / innerWidth);
  const Y = r.top + r.height * (portrait ? x / innerWidth : y / innerHeight);
  if (
    !box.width ||
    !box.height ||
    !node.contains(document.elementFromPoint(x, y)) ||
    parent.document.elementFromPoint(X, Y) !== frame
  )
    throw new Error(
      'Blocked control center ' + (node.id || node.textContent) + ' at ' + [x, y, X, Y],
    );
  return { x: X, y: Y };
}

async function run(page, url) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(r.status() + ' ' + r.url());
  });
  page.setDefaultTimeout(12000);
  await page.goto(url);
  const shell = page.locator('#landscape');
  await shell.waitFor();
  const game = await (await shell.elementHandle()).contentFrame();
  const button = (name) => game.getByRole('button', { name, exact: true });
  const control = (id) => game.locator('#' + id);
  const point = (id, ...offset) => control(id).evaluate(physical, offset);
  const tap = async (locator) => {
    const { x, y } = await locator.evaluate(physical);
    await page.touchscreen.tap(x, y);
  };
  const press = (id) => tap(control(id));
  const settle = () =>
    game.evaluate(
      () =>
        new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
  const read = () =>
    game.evaluate(() => {
      const s = JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardView', 0));
      return [s.shots, s.ammo, s.otherAmmo, s.weapon];
    });
  const ammo = async (expected) => {
    await settle();
    assert.deepEqual(await read(), expected);
    assert.equal(Number(await control('ammo').textContent()), expected[1]);
  };
  const untilState = (key, value) =>
    game.waitForFunction(
      ([key, value]) =>
        JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardView', 0))[key] === value,
      [key, value],
    );
  // A zero translation and negative posture duration are a read-only position query.
  const position = () =>
    game.evaluate(() => JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardMove', 0, 0, -1)));
  const cdp = await page.context().newCDPSession(page);
  const input = (type, ...touchPoints) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints });

  await page.locator('#enterLandscape').tap();
  await page.locator('#sheet').waitFor({ state: 'hidden' });
  await button('开始营救　→').waitFor({ timeout: 30000 });
  const timeOrigin = await game.evaluate(() => performance.timeOrigin);
  async function layout(width, height, ids = controls) {
    await page.setViewportSize({ width, height });
    await game.waitForFunction(
      ([w, h]) => {
        const r = frameElement.getBoundingClientRect();
        return (
          parent.innerWidth === w &&
          parent.innerHeight === h &&
          innerWidth > innerHeight &&
          Math.abs(r.width - w) <= 1 &&
          Math.abs(r.height - h) <= 1
        );
      },
      [width, height],
    );
    await settle();
    assert.equal(
      await game.evaluate(() => performance.timeOrigin),
      timeOrigin,
      'the game document reloaded',
    );
    const hits = await Promise.all(ids.map((id) => point(id)));
    assert.equal(
      new Set(hits.map(({ x, y }) => [Math.round(x), Math.round(y)].join(','))).size,
      ids.length,
    );
    console.log(
      width + '×' + height,
      await game.evaluate(() => [innerWidth, innerHeight]),
      'center hits',
      hits.length,
    );
  }

  if (highway) {
    await roadTouches({ page, game, button, control, point, tap, press, input, settle, layout });
    assert.deepEqual(errors, []);
    return;
  }
  await tap(button('开始营救　→'));
  await control('fire').waitFor();

  // Aim up and away from the patrol to avoid triggering a headshot replay.
  const swipe = async () => {
    const h = await game.evaluate(() => innerHeight);
    await input('touchStart', { ...(await point('hud')), id: 1 });
    await input('touchMove', { ...(await point('hud', h * 0.57, -h * 0.19)), id: 1 });
    await input('touchEnd');
    await settle();
  };
  await layout(362, 804);
  await ammo([0, 10, 20, 0]);
  await swipe();
  await press('fire');
  const spent = [1, 9, 20, 0];
  await ammo(spent);
  const before = await control('route').textContent();
  assert.ok(!before.startsWith('↑'), before);
  await press('direction');
  await ammo(spent);
  assert.match(await control('route').textContent(), /^↑/);
  console.log('Fast aim change and route snap retained rifle ammo', spent[1]);

  await layout(804, 362);
  await ammo(spent);
  await swipe();
  await ammo(spent);
  await untilState('ready', 1);
  const [x, z] = await position();
  await input('touchStart', { ...(await point('stick')), id: 1 });
  const stick = { ...(await point('stick', 0, -20)), id: 1 };
  await input('touchMove', stick);
  const trigger = { ...(await point('fire')), id: 2 };
  await input('touchStart', stick, trigger);
  const twoShots = [2, 8, 20, 0];
  await ammo(twoShots);
  const [movedX, movedZ] = await position();
  assert.ok(
    Math.hypot(movedX - x, movedZ - z) > 0,
    'the movement stick did not respond while shooting',
  );
  await input('touchEnd');
  await ammo(twoShots);
  // Short browser viewport forces scale. Rotation must preserve the same
  // battle even if the next resize arrives before an animation frame.
  for (const [width, height] of [
    [362, 804],
    [804, 362],
    [280, 548],
    [548, 280],
  ])
    await page.setViewportSize({ width, height });
  await layout(280, 548);
  await ammo(twoShots);
  console.log(
    'Rapid rotations retained',
    twoShots[1],
    'rounds after two-finger movement and shooting',
  );
  await press('lure');
  await game.waitForSelector('#lure.primed');
  await press('smoke');
  await game.waitForSelector('#smoke.primed');
  assert.equal(await game.locator('#lure.primed').count(), 0);
  await press('scope');
  await control('scopeview').waitFor();
  assert.equal(await game.locator('#smoke.primed').count(), 0);
  await press('scope');
  await control('pose').waitFor();
  await press('pose');
  await untilState('pose', 1);
  await press('pose');
  await untilState('pose', 0);
  const view = await control('viewLabel').textContent();
  await press('viewpoint');
  await game.waitForFunction((v) => document.querySelector('#viewLabel').textContent !== v, view);
  await press('map');
  await control('overview').waitFor();
  await tap(button('继续行动'));
  await control('fire').waitFor();
  await ammo(twoShots);

  await layout(548, 280);
  await press('weapon');
  await game.waitForFunction(() => document.querySelector('#gunName').textContent.includes('夜枭'));
  await ammo([2, 20, 8, 1]);
  await press('pause');
  await button('继续行动').waitFor();
  await tap(button('继续行动'));
  await control('fire').waitFor();
  await layout(362, 804);
  await ammo([2, 20, 8, 1]);
  await press('weapon');
  await game.waitForFunction(() => document.querySelector('#gunName').textContent.includes('孤隼'));
  await ammo(twoShots);
  await press('reload');
  await game.waitForFunction(
    () => JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardView', 0)).reload > 0,
  );
  await game.waitForFunction(() => document.querySelector('#ammo').textContent === '10');
  await ammo([2, 10, 20, 0]);
  assert.deepEqual(errors, []);
  console.log(
    'Touch, rapid rotation, scope, lure, smoke, pose, viewpoint, map, pause, weapons and reload passed',
  );
}

async function roadTouches({
  page,
  game,
  button,
  control,
  point,
  tap,
  press,
  input,
  settle,
  layout,
}) {
  const out = 'artifacts/v071/native';
  mkdirSync(out, { recursive: true });
  const shot = (name) =>
    page.screenshot({ path: join(out, 'road-' + name + '.png'), scale: 'css' });
  const choose = async (name) => {
    await button(name).waitFor();
    await tap(button(name));
  };
  const finger = async (id, n, ...delta) => ({ ...(await point(id, ...delta)), id: n });
  const moving = async (min) =>
    game.waitForFunction((n) => Number(document.querySelector('#velocity').textContent) >= n, min);
  const stopped = async () =>
    game.waitForFunction(() => document.querySelector('#velocity').textContent === '00');
  const speed = async () => Number(await control('velocity').textContent());
  const controls = ['throttle', 'brake', 'roadShoot', 'rear', 'stick', 'pilot', 'pause', 'action'];
  const assisted = async (value) => {
    await game.locator('#pilot[aria-pressed="' + value + '"]').waitFor();
    assert.equal(await control('pilot').textContent(), value ? '辅助转向' : '手动转向');
  };
  const checkLayout = async (width, height, left) => {
    await layout(width, height, controls);
    const matches = await game.evaluate((left) => {
      const center = (id) => {
        const r = document.getElementById(id).getBoundingClientRect();
        return r.left + r.width / 2;
      };
      return (
        ['throttle', 'brake', 'roadShoot', 'rear', 'action', 'pause', 'pilot'].every(
          (id) => center(id) < innerWidth / 2 === left,
        ) && center('stick') > innerWidth / 2 === left
      );
    }, left);
    assert.ok(matches, 'road controls did not mirror with the selected hand');
  };
  await press('highway');
  await choose('驾车出发　→');
  await control('action').waitFor();
  assert.equal(await control('actionText').textContent(), '驾驶');
  await press('action');
  await control('throttle').waitFor();
  await assisted(true);
  for (const left of [false, true]) {
    const side = left ? 'left' : 'right';
    if (left) {
      await press('pause');
      await choose('操作设置');
      await choose('右手布局');
      await button('左手布局').waitFor();
      await choose('返回暂停页');
      await choose('继续行动');
      await game.waitForSelector('#hud.road.left');
    }
    await checkLayout(left ? 280 : 362, left ? 548 : 804, left);
    await press('pilot');
    await assisted(false);
    const throttle = await finger('throttle', 1);
    const stick = await finger('stick', 2);
    await input('touchStart', throttle);
    await input('touchStart', throttle, stick);
    await input('touchMove', throttle, await finger('stick', 2, left ? -27 : 27, 0));
    await moving(15);
    assert.ok(await control('throttle').evaluate((e) => e.classList.contains('pressed')));
    const offset = await control('stick').evaluate(
      (e) => new DOMMatrix(getComputedStyle(e.firstElementChild).transform).m41,
    );
    assert.ok((left ? -1 : 1) * offset > 2, 'second finger failed to steer');
    const top = await speed();
    await shot(side + '-steering');
    await input('touchCancel');
    await settle();
    assert.equal(await game.locator('#roadPanel .pressed').count(), 0);
    assert.equal(await control('stick').evaluate((e) => e.firstElementChild.style.transform), '');
    await stopped();
    await checkLayout(left ? 548 : 804, left ? 280 : 362, left);
    await assisted(false);
    await press('pilot');
    await assisted(true);
    await press('rear');
    await game.locator('#rear[aria-pressed="true"]').waitFor();
    await press('rear');
    await game.locator('#rear[aria-pressed="false"]').waitFor();
    const gas = await finger('throttle', 1);
    const brake = await finger('brake', 2);
    await input('touchStart', gas);
    await moving(13);
    const shotPress = await finger('roadShoot', 2);
    await input('touchStart', gas, shotPress);
    await settle();
    assert.equal(await game.locator('#roadPanel .pressed').count(), 2);
    await input('touchEnd', shotPress);
    await settle();
    assert.equal(
      await control('roadShoot').evaluate((e) => e.classList.contains('pressed')),
      false,
    );
    assert.ok(await control('throttle').evaluate((e) => e.classList.contains('pressed')));
    await input('touchStart', gas, brake);
    await stopped();
    assert.equal(
      await game.locator('#roadPanel .pressed').count(),
      2,
      'braking must override a held accelerator',
    );
    await input('touchEnd');
    await settle();
    assert.equal(await speed(), 0);
    await input('touchStart', gas);
    await moving(12);
    await input('touchStart', gas, await finger('pause', 2));
    await input('touchEnd', await finger('pause', 2));
    await button('继续行动').waitFor();
    assert.equal(await game.locator('#roadPanel .pressed').count(), 0);
    const frozen = await speed();
    await settle();
    assert.equal(await speed(), frozen);
    await input('touchEnd');
    await choose('继续行动');
    await stopped();
    await settle();
    assert.equal(await speed(), 0, 'pedal latched after pause');
    await assisted(true);
    await shot(side + '-resumed');

    // A rotation can preempt pointerup. Even while the original contact is
    // still on the glass the newly sized controls must start unpressed.
    await game.evaluate(() => {
      window.resizeBlurred = false;
      addEventListener(
        'blur',
        () => {
          window.resizeBlurred = true;
        },
        { once: true },
      );
    });
    await input('touchStart', await finger('throttle', 1));
    await moving(10);
    await layout(
      left ? 390 : 320,
      left ? 844 : 568,
      controls.filter((id) => id !== 'action'),
    );
    assert.equal(await game.locator('#roadPanel .pressed').count(), 0);
    await stopped();
    await input('touchEnd');
    await settle();
    // Chrome can move focus out of the iframe when the old contact now
    // falls outside the resized screen. Exercise the blur pause if it fires.
    if (await control('hud').isHidden()) {
      assert.equal(await game.evaluate(() => window.resizeBlurred), true);
      await game.getByText('行动暂停', { exact: true }).waitFor();
      await shot(side + '-released');
      await choose('继续行动');
      await control('throttle').waitFor();
      await settle();
      assert.equal(await speed(), 0);
      console.log(side, 'off-screen release invoked blur pause and resumed at rest');
    }
    await checkLayout(left ? 844 : 568, left ? 390 : 320, left);
    await assisted(true);
    console.log(
      side,
      'steering offset',
      offset,
      'speed',
      top,
      'km/h, dual pedals, steering assist, cancel, pause and held rotation passed',
    );
  }
}

let browser;
try {
  execFileSync('unzip', ['-qo', apk, 'assets/*', '-d', temp]);
  await new Promise((resolve, reject) =>
    server.once('error', reject).listen(0, '127.0.0.1', resolve),
  );
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({
    viewport: { width: 362, height: 804 },
    isMobile: true,
    hasTouch: true,
    deviceScaleFactor: 3,
  });
  await run(page, 'http://127.0.0.1:' + server.address().port + '/');
} finally {
  try {
    await browser?.close();
  } finally {
    server.closeAllConnections();
    server.close();
    rmSync(temp, { recursive: true, force: true });
  }
}
