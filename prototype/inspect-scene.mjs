// Fixed viewpoints for judging D01 assets without HUD or AI reference art.
import { chromium } from 'playwright-core';
import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 600 } });
  page.on('console', (m) => {
    if (m.type() === 'error') console.error(m.text());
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
  })) {
    const info = await page.evaluate((f) => {
      const w = window.world;
      w.weather(!!f.storm, false);
      const base = {
        x: 0,
        z: 16,
        yaw: 0,
        pitch: 0,
        pose: 0,
        dt: 0.09,
        focus: 0,
        vault: 0,
        walking: false,
        menu: false,
        ...f,
      };
      for (let i = 0; i < 6; i++)
        w.render({ ...base, z: base.z + (f.walking ? (5 - i) * 0.47 : 0) });
      return w.scene.children.filter((x) => x.isInstancedMesh).length;
    }, frame);
    assert.ok(info > 5);
    await page.screenshot({ path: 'artifacts/d01-' + name + '.png' });
  }
} finally {
  await browser.close();
}
