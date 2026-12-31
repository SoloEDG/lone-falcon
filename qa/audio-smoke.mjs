// Run with node qa/audio-smoke.mjs after installing prototype's dev dependencies.
// Mix actual WAVs in Chromium. No audio output, microphone, server or APK required.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';

const { chromium } = createRequire(new URL('../prototype/package.json', import.meta.url))(
  'playwright-core',
);
const assets = new URL('../prototype/wwwroot/', import.meta.url);
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(String(error)));
  await page.route('**/*', (route) => {
    const { pathname } = new URL(route.request().url());
    if (pathname === '/')
      return route.fulfill({ contentType: 'text/html', body: '<title>Audio</title>' });
    if (!/^\/(?:[\w-]+\.js|sfx\/\w+\.wav)$/.test(pathname)) return route.abort();
    return route.fulfill({
      body: readFileSync(new URL(pathname.slice(1), assets)),
      contentType: pathname.endsWith('.js') ? 'text/javascript' : 'audio/wav',
    });
  });
  await page.goto('https://audio.test/');
  const result = await page.evaluate(async () => {
    const sound = await import('./sound.js');
    const player = { x: 0, z: 0, yaw: 0, weapon: 0 };
    const walls = [
      [4, 0, 1, 2, 3],
      [-7, 0, 1, 2, 3],
    ];
    const guard = { x: 3, z: -4, role: 1 };
    const sampleRate = 48000;
    const starts = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (when, offset, duration) {
      starts.push({ length: this.buffer.duration, when, offset, duration });
      return start.apply(this, arguments);
    };
    // Expose a running device to the game while advancing the real render
    // clock only at deterministic offline suspension points.
    let device;
    window.AudioContext = class extends OfflineAudioContext {
      constructor() {
        super(2, sampleRate, sampleRate);
        device = this;
      }
      get state() {
        return 'running';
      }
    };
    await sound.preloadReports();
    sound.prepareAudio(true);
    const first = device.suspend(0.12);
    const second = device.suspend(0.28);
    const pause = device.suspend(0.32);
    sound.gunshot(true, { ...player, weapon: 1 }, walls);
    const rendering = device.startRendering();
    await first;
    sound.gunshot(true, { ...player, weapon: 1 }, walls);
    await device.resume();
    await second;
    const shot = device.currentTime;
    sound.gunshot(true, player, walls);
    sound.gunshot(true, player, walls, guard);
    sound.fieldSound(true, player, [], guard, 'chip', 0.04);
    sound.fieldSound(true, player, [], guard, 'vent');
    sound.flyover(true, 4);
    sound.flyover(true, 4.01);
    sound.shoulder(true, true);
    sound.magazine(true);
    sound.cancelMagazine();
    sound.cue('impact', true);
    sound.cue('hatch', true);
    sound.cue('win', true);
    sound.signal(true, player, walls, guard, false);
    // Force coincident blast peaks and delayed tails beyond the pause.
    for (let i = 0; i < 12; i++) sound.fieldSound(true, player, [], player, 'blast');
    await device.resume();
    await pause;
    const stopped = device.currentTime;
    sound.stopReports();
    sound.stopReports();
    await device.resume();
    const output = await rendering;
    function peak(from, to) {
      let peak = 0;
      for (let c = 0; c < 2; c++) {
        const data = output.getChannelData(c);
        for (let i = Math.round(from * sampleRate); i < Math.round(to * sampleRate); i++)
          peak = Math.max(peak, Math.abs(data[i]));
      }
      return peak;
    }
    return {
      starts,
      shot,
      first: peak(0, 0.025),
      second: peak(0.135, 0.16),
      overlap: peak(shot, stopped),
      paused: peak(stopped + 0.006, 1),
    };
  });
  const { starts, shot, first, second, overlap, paused } = result;
  const clips = (seconds) => starts.filter((s) => Math.abs(s.length - seconds) < 1e-5);
  const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-5, String(a) + ' vs ' + String(b));
  assert.equal(clips(0.46).length, 2);
  close(clips(0.46)[0].when, 0);
  close(clips(0.46)[1].when, 0.135);
  assert.equal(clips(1.22).length, 4);
  close(clips(1.22)[0].when, shot);
  assert.ok(clips(1.22)[1].when > clips(1.22)[2].when && clips(1.22)[2].when > shot);
  close(clips(1.22)[3].when, shot + 5 / 343);
  close(clips(0.86)[0].duration, 0.12);
  close(clips(0.86)[0].when, shot + 0.04 + 5 / 343);
  close(clips(3.56)[0].when, shot + 5 / 343);
  assert.equal(clips(12).length, 1);
  close(clips(12)[0].offset, 4);
  assert.equal(clips(1.32).length, 2);
  close(clips(1.32)[0].duration, 0.18);
  assert.equal(clips(0.14).length, 1);
  assert.equal(clips(2.4).length, 12);
  assert.ok(first > 0.1 && second > 0.1);
  assert.ok(overlap > 0.9 && overlap <= 0.941);
  assert.equal(paused, 0);
  assert.deepEqual(errors, []);
  console.log('Chromium 48 kHz stereo mix passed', { first, second, overlap, paused });
} finally {
  await browser.close();
}
