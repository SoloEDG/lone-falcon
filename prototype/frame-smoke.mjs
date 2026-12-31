// Only sample renders to the back buffer. requestAnimationFrame can run more
// often than the game draws, and Three also clears offscreen shadow targets.
async function sample(page) {
  await page.evaluate(() => {
    const gl = document.querySelector('body > canvas').getContext('webgl2');
    const clear = gl.clear.bind(gl);
    window.times = [];
    gl.clear = (bits) => {
      if (!gl.getParameter(gl.FRAMEBUFFER_BINDING)) window.times.push(performance.now());
      clear(bits);
    };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    window.gpu = ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
  });
}

async function report(page, mode) {
  const stats = await page.evaluate(() => {
    const stamps = window.times;
    const frames = stamps
      .slice(1)
      .map((t, i) => t - stamps[i])
      .sort((a, b) => a - b);
    if (!frames.length) throw Error('No rendered frames');
    const canvas = document.querySelector('body > canvas');
    return {
      gpu: window.gpu,
      pixels: [canvas.width, canvas.height],
      frames: frames.length,
      fps: +((frames.length * 1000) / (stamps.at(-1) - stamps[0])).toFixed(1),
      p95: +frames[Math.ceil(frames.length * 0.95) - 1].toFixed(2),
      over100: frames.filter((t) => t > 100).length,
      longest: +frames.at(-1).toFixed(1),
      hitches: stamps
        .filter((t, i) => i && t - stamps[i - 1] > 100)
        .map((t) => Math.round(t - stamps[0])),
    };
  });
  console.log(mode, JSON.stringify(stats));
}

export async function cinemaSmoke(page, click) {
  await sample(page);
  await page.locator('nav button').first().tap();
  await page.waitForTimeout(410);
  await page.evaluate(() => (window.times.length = 0));
  await click('scope');
  await page.waitForTimeout(840);
  await page.mouse.move(470, 275);
  await page.mouse.down();
  await page.mouse.move(470, 258, { steps: 4 });
  await page.mouse.up();
  await page.waitForTimeout(215);
  await report(page, 'scope');
  await page.evaluate(() => (window.times.length = 0));
  await click('fire');
  await page.waitForSelector('#replay');
  await page.waitForSelector('#replay', { state: 'hidden' });
  await page.waitForSelector('#scopeview', { state: 'visible' });
  await page.waitForTimeout(100);
  await report(page, 'first shot, playback and return');
  const result = await page.evaluate(() =>
    JSON.parse(DotNet.invokeMethod('FalconTrial', 'YardView', 0)),
  );
  if (result.heads !== 1 || result.shots !== 1 || result.ammo !== 9)
    throw Error('Expected exactly one shot after natural playback');
}

export async function frameSmoke(page, click, shot) {
  await sample(page);
  await page.locator('nav button').first().tap();
  await page.waitForTimeout(1300);
  for (const mode of ['高清', '流畅']) {
    if (mode === '流畅') {
      await click('pause');
      await page.getByText('画质 · 高清').tap();
      await page.getByText('继续行动', { exact: true }).tap();
      await page.waitForTimeout(1300);
    }
    await shot('start-' + mode);
    await page.evaluate(() => (window.times.length = 0));
    for (const key of ['w', 'd', 'a', 's', 'z', 'c']) {
      await page.keyboard.down(key);
      await page.waitForTimeout(1000);
      await page.keyboard.up(key);
    }
    await report(page, mode);
  }
}
