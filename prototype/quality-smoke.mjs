import assert from 'node:assert/strict';

// Profile switches run on the input thread. Count actual renderer work instead
// of imposing a device-specific millisecond budget on headless Chrome.
export async function qualitySmoke(page) {
  const report = await page.evaluate(async () => {
    const { makeWorld } = await import('./world.js');
    const read = (name, ...args) => JSON.parse(DotNet.invokeMethod('FalconTrial', name, ...args));
    const world = await makeWorld(read('Layout'), read('YardLayout'));
    const initial = read('YardView', 0);
    const f = {
      x: 0,
      z: 36,
      yaw: 0,
      pitch: 0,
      pose: 0,
      vault: 0,
      focus: 0,
      menu: false,
      walking: false,
      first: true,
      dt: 0,
      eye: initial.eye,
    };
    let renderer,
      draws = 0,
      hdr = 0;
    world.scene.onBeforeRender = (r) => {
      renderer = r;
      draws++;
      if (r.getRenderTarget()) hdr++;
    };
    // Start in the cheaper profile, where no HDR variants should exist yet.
    world.quality(true);
    const actors = world.field(true);
    actors.sync(initial, f);
    world.render(f);
    const gl = renderer.getContext();
    const supported = !!(
      gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float')
    );
    const fastWidth = gl.drawingBufferWidth;
    const samples = [];
    let links = 0;
    const link = gl.linkProgram;
    gl.linkProgram = function (program) {
      links++;
      return link.call(this, program);
    };
    function sample(change) {
      const before = draws,
        startLinks = links;
      const start = performance.now();
      change();
      const ms = Math.round((performance.now() - start) * 10) / 10;
      const prep = draws - before;
      world.render(f);
      samples.push({
        triangles: renderer.info.render.triangles,
        ms,
        prep,
        links: links - startLinks,
        width: gl.drawingBufferWidth,
      });
    }
    const switchTo = (fast) => sample(() => world.quality(fast));
    const frame = () => new Promise(requestAnimationFrame);
    try {
      // A cancelled selection must never render to an already disposed target.
      switchTo(false);
      switchTo(true);
      await frame();
      await frame();
      const cancelled = hdr;
      const sheet = document.getElementById('sheet');
      const oldHidden = sheet.hidden;
      let gameplayLinks;
      try {
        sheet.hidden = true;
        switchTo(false);
        const mark = links;
        for (let i = 0; i < 5; i++) await frame();
        gameplayLinks = links - mark;
      } finally {
        sheet.hidden = oldHidden;
      }
      const deadline = performance.now() + 9000;
      while (supported && !hdr && performance.now() < deadline) await frame();
      const warmed = hdr;
      const memory = renderer.info.memory.textures;
      switchTo(true);
      switchTo(false);
      sample(() => world.weather(false, true));
      sample(() => world.weather(false, false));
      sample(() => dispatchEvent(new Event('resize')));
      await frame();
      await frame();
      const extraWarmups = hdr - warmed;
      const textureDelta = renderer.info.memory.textures - memory;
      // A fixed 30 Hz simulation or a series of snapshots must not be
      // interpreted as dropped display frames. Only a slow display may adapt.
      f.dt = 1 / 30;
      const normalWidth = gl.drawingBufferWidth;
      for (let i = 0; i < 67; i++) world.render(f, 1 / 60);
      const stableWidth = gl.drawingBufferWidth;
      f.dt = 1 / 60;
      for (let i = 0; i < 110; i++) world.render(f, 1 / 35);
      const adaptiveWidth = gl.drawingBufferWidth;
      const target = initial.guards[0];
      Object.assign(f, {
        first: false,
        dt: 1 / 60,
        focus: 1,
        yaw: Math.atan2(target.x, 36 - target.z),
        pitch: 0.21 / Math.hypot(target.x, 36 - target.z),
      });
      for (let i = 0; i < 24; i++) world.render(f);
      const m = world.camera.matrixWorld.elements;
      const shot = read(
        'YardShot',
        m[12],
        m[13],
        m[14],
        -m[8],
        -m[9],
        -m[10],
        world.camera.userData.aimDistance,
        ...actors.muzzle.toArray(),
      );
      actors.sync(read('YardView', 0), f);
      actors.shot(shot, true);
      const before = hdr,
        programs = links;
      for (const t of [0, 0.25, 0.5]) {
        actors.replay(t);
        world.render(f);
      }
      actors.stop();
      return {
        supported,
        fastWidth,
        samples,
        cancelled,
        warmed,
        extraWarmups,
        textureDelta,
        normalWidth,
        stableWidth,
        adaptiveWidth,
        tracking: hdr - before,
        gameplayLinks,
        shotLinks: links - programs,
        error: gl.getError(),
      };
    } finally {
      gl.linkProgram = link;
    }
  });
  console.log('Quality profiles', report);
  for (const sample of report.samples) {
    assert.equal(sample.prep, 0, 'settings must not synchronously redraw the scene');
    assert.equal(sample.links, 0, 'switch and first direct frame share programs');
  }
  const [high, fast] = report.samples;
  assert.ok(
    fast.triangles > 0 && high.triangles - fast.triangles >= 9000,
    'economy mode should drop decorative geometry in the first-person yard',
  );
  assert.ok(report.samples[0].width >= report.fastWidth);
  assert.equal(report.samples[1].width, report.fastWidth);
  assert.equal(report.stableWidth, report.normalWidth);
  assert.ok(report.adaptiveWidth < report.stableWidth);
  assert.equal(report.cancelled, 0);
  assert.equal(report.warmed, Number(report.supported));
  assert.equal(report.extraWarmups, 0);
  assert.equal(report.textureDelta, 0);
  assert.equal(report.tracking, report.supported ? 3 : 0);
  assert.equal(report.gameplayLinks, 0, 'no background shader links during gameplay');
  assert.equal(report.shotLinks, 0);
  assert.equal(report.error, 0);
}
