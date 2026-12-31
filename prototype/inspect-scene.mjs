// Fixed viewpoints for judging D01 assets without HUD or AI reference art.
import { chromium } from 'playwright-core';
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import assert from 'node:assert/strict';
const apk = process.argv[2];
const folder = apk ? mkdtempSync(join(tmpdir(), 'falcon-inspect-')) : null;
const output = process.env.SCENE_OUTPUT || 'artifacts';
mkdirSync(output, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  if (apk) execFileSync('unzip', ['-qo', apk, 'assets/*', '-d', folder]);
  const page = await browser.newPage({ viewport: { width: 1200, height: 600 } });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.route('**/*', (route) => {
    const url = new URL(route.request().url());
    if (url.hostname !== 'appassets.androidplatform.net') return route.abort();
    const name = url.pathname.slice(1);
    if (!name)
      return route.fulfill({
        contentType: 'text/html',
        body: '<style>body{margin:0;overflow:hidden}</style><script type="importmap">{"imports":{"three":"./three.js"}}</script>',
      });
    if (folder) return route.fulfill({ path: join(folder, 'assets', name) });
    const path =
      name === 'three.js'
        ? 'node_modules/three/build/three.module.js'
        : name.startsWith('addons/')
          ? name.replace('addons/', 'node_modules/three/examples/jsm/')
          : 'wwwroot/' + name;
    return route.fulfill({ path: new URL(path, import.meta.url).pathname });
  });
  await page.goto('https://appassets.androidplatform.net/');
  const blocks = readFileSync('client/Assets/Falcon/Domain/TrialMotion.cs', 'utf8')
    .split('Blocks = ')[1]
    .split(';')[0];
  await page.evaluate(
    async (layout) => {
      const { makeWorld } = await import('./world.js');
      window.world = await makeWorld(layout);
      window.world.equip({});
      window.world.crew[0].root.visible = window.world.crew[1].root.visible = true;
      // r165 normally resets counters after drawing shadows. Count the whole frame.
      window.world.scene.onBeforeRender = (renderer) => {
        renderer.info.autoReset = false;
        renderer.info.reset();
        window.renderer = renderer;
      };
    },
    JSON.parse(blocks.replaceAll('{', '[').replaceAll('}', ']')),
  );
  for (const [name, frame] of Object.entries({
    street: {},
    stride: { walking: true, z: 14 },
    crouch: { pose: 1 },
    prone: { pose: 2 },
    platform: { z: -4 },
    window: { z: -15, focus: 1, pitch: 0.07 },
    repair: { x: 7, z: 1, yaw: 1.6 },
    sand: { storm: true },
    fast: { fast: true },
    restored: {},
  })) {
    const info = await page.evaluate((f) => {
      const w = window.world;
      w.weather(!!f.storm, false);
      w.quality(!!f.fast);
      // Simulate a steady 60 Hz walk so the adaptive renderer stays at
      // native quality across every fixed viewpoint in this comparison.
      const dt = 1 / 60;
      const base = {
        x: 0,
        z: 16,
        yaw: 0,
        pitch: 0,
        pose: 0,
        dt,
        focus: 0,
        vault: 0,
        walking: false,
        menu: false,
        ...f,
      };
      for (let i = 31; i >= 0; i--)
        w.render({ ...base, z: base.z + (f.walking ? i * dt * 5.25 : 0) });
      const renderer = window.renderer;
      const { calls, triangles } = renderer.info.render;
      const { width, height } = renderer.domElement;
      // Each selectable map owns a group below the scene root.
      let batches = 0;
      w.scene.traverseVisible((node) => {
        if (node.isInstancedMesh) batches++;
      });
      return {
        calls,
        triangles,
        width,
        height,
        batches,
        error: renderer.getContext().getError(),
      };
    }, frame);
    console.log(name, JSON.stringify(info));
    assert.deepEqual(errors, []);
    assert.equal(info.error, 0);
    assert.ok(info.batches > 5 && info.triangles > 0);
    assert.ok(frame.fast ? info.width * info.height <= 315000 : info.width === 1200);
    await page.screenshot({ path: join(output, 'd01-' + name + '.png') });
  }
} finally {
  await browser.close();
  if (folder) rmSync(folder, { recursive: true, force: true });
}
