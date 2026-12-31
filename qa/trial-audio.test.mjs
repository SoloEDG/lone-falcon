import { test } from 'node:test';
import assert from 'node:assert/strict';

const player = { x: 0, z: 0, yaw: 0, weapon: 0 };
const compact = { ...player, weapon: 1 };
const walls = [
  [4, 0, 1, 2, 3],
  [-7, 0, 1, 2, 3],
];

async function environment(t, id) {
  globalThis.window = globalThis;
  globalThis.document = { hidden: false };
  t.after(() => {
    for (const key of ['window', 'document', 'FalconAudio', 'AudioContext', 'OfflineAudioContext'])
      delete globalThis[key];
  });
  return import('../prototype/wwwroot/sound.js?' + id);
}

test('only direct player reports use the native bridge, with one stop per pause', async (t) => {
  const sound = await environment(t, 'native');
  const plays = [];
  let stops = 0;
  globalThis.FalconAudio = {
    ready: () => true,
    play(...args) {
      plays.push(args);
      return true;
    },
    stop() {
      stops++;
    },
  };
  // A successful native start must never request Web Audio or its reflections.
  let attempts = 0;
  globalThis.AudioContext = class {
    constructor() {
      attempts++;
      throw Error('no web device');
    }
  };
  sound.gunshot(false, player, walls);
  document.hidden = true;
  sound.gunshot(true, player, walls);
  document.hidden = false;
  sound.gunshot(true, player, walls);
  sound.gunshot(true, player, walls);
  sound.gunshot(true, compact, walls);
  assert.equal(attempts, 0);
  sound.gunshot(true, player, walls, { x: 1, z: -2 });
  assert.ok(attempts > 0);
  assert.deepEqual(
    plays.map(([name]) => name),
    ['report0', 'report1', 'compact'],
  );
  for (const [, gain, rate] of plays) {
    assert.ok(gain > 0 && gain < 1);
    assert.ok(rate >= 0.945 && rate <= 1.055);
  }
  sound.stopReports();
  sound.stopReports();
  assert.equal(stops, 1);
});

test('a missing, unready, refusing or detached bridge falls back without double playback', async (t) => {
  const sound = await environment(t, 'fallback');
  const starts = [];
  const param = { setValueAtTime() {}, linearRampToValueAtTime() {} };
  const node = { connect() {}, gain: param, pan: {}, frequency: {}, Q: {} };
  class Context {
    state = 'running';
    currentTime = 3;
    createGain() {
      return node;
    }
    createStereoPanner() {
      return node;
    }
    createBiquadFilter() {
      return node;
    }
    createBufferSource() {
      return {
        ...node,
        playbackRate: {},
        start(at) {
          starts.push([this.buffer.name, at]);
        },
      };
    }
  }
  globalThis.AudioContext = Context;
  globalThis.OfflineAudioContext = class {
    decodeAudioData(name) {
      return { name, duration: name === 'compact' ? 0.46 : 1.22 };
    }
  };
  t.mock.method(globalThis, 'fetch', async (url) => ({
    ok: true,
    arrayBuffer: () => url.split('/').at(-1).split('.')[0],
  }));
  await sound.preloadReports();
  const ready = () => true;
  for (const bridge of [
    undefined,
    { ready: () => false },
    { ready, play: () => false },
    {
      ready,
      play() {
        throw Error('bridge detached');
      },
    },
    {
      ready() {
        throw Error('host gone');
      },
    },
  ]) {
    globalThis.FalconAudio = bridge;
    sound.gunshot(true, compact, walls);
    assert.deepEqual(starts.splice(0), [['compact', 3]]);
    sound.gunshot(true, player, walls);
    assert.equal(starts.length, 3);
    assert.equal(starts[0][1], 3);
    assert.ok(starts[1][1] > starts[2][1] && starts[2][1] > 3);
    starts.length = 0;
  }
});

test('suspended contexts coalesce resume requests and reject stale gunfire', async (t) => {
  const sound = await environment(t, 'interrupted');
  let attempts = 0,
    resumed = 0,
    fulfil,
    context;
  globalThis.AudioContext = class {
    constructor({ latencyHint }) {
      attempts++;
      if (typeof latencyHint === 'number') throw Error('numeric hints unavailable');
      this.state = 'suspended';
      context = this;
    }
    createGain() {
      return { gain: {}, connect() {} };
    }
    resume() {
      resumed++;
      return new Promise((resolve) => {
        fulfil = resolve;
      });
    }
  };
  for (let i = 0; i < 15; i++) sound.gunshot(true, compact, []);
  assert.equal(attempts, 2);
  assert.equal(resumed, 1);
  context.state = 'running';
  fulfil();
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(sound.prepareAudio(true), true);
  context.state = 'interrupted';
  assert.equal(sound.prepareAudio(true), false);
  assert.equal(resumed, 2);
  fulfil();
});
