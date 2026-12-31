import { acousticPath, roomEcho } from './acoustics.js';
import { createMixer } from './audio-mixer.js';

const bank = new Map();
let preload, context, mixer, resuming;
let rotor, loading, nativePlayer;
let variant = 0;
let nextCompact = 0;

// Decode before combat, without opening the output device. 48 kHz matches
// the mobile output path and avoids resampling the long rotor at playback.
export async function preloadReports() {
  if (!window.OfflineAudioContext || !window.AudioContext) return;
  if (preload) return preload;
  try {
    const decoder = new OfflineAudioContext(1, 1, 48000);
    const names = [
      'report0',
      'report1',
      'report2',
      'magazine',
      'rotor',
      'compact',
      'blast',
      'crack',
      'vent',
    ];
    preload = Promise.allSettled(
      names.map(async (name) => {
        const res = await fetch('./sfx/' + name + '.wav');
        if (res.ok) bank.set(name, await decoder.decodeAudioData(await res.arrayBuffer()));
      }),
    );
    await preload;
    // The first hit often coincides with a guard animation and a camera
    // cut. Generate its short noise buffer while we still have the decoder.
    noise('impact', decoder);
  } catch {
    /* Synthesized cues remain available on limited WebViews. */
  }
}

// The output path may change while the game is open. Query the current
// device only when the player asks for settings, never on the frame loop.
export function outputDelay() {
  if (context?.state !== 'running' || !Number.isFinite(context.outputLatency)) return 0;
  return Math.round(context.outputLatency * 1000);
}

export function prepareAudio(enabled) {
  if (!enabled || !window.AudioContext || document.hidden) return false;
  try {
    if (!context || context.state === 'closed') {
      mixer = rotor = loading = null;
      try {
        context = new AudioContext({ latencyHint: 0.005 });
      } catch {
        context = new AudioContext({ latencyHint: 'interactive' });
      }
      mixer = createMixer(context);
      nextCompact = 0;
      resuming = null;
    }
    if (context.state !== 'running' && !resuming) {
      const current = context;
      resuming = current
        .resume()
        .catch(() => {})
        .finally(() => {
          if (current === context) resuming = null;
        });
    }
    // Do not queue an entire burst while a backgrounded output is suspended.
    return !!mixer && context.state === 'running';
  } catch {
    return false;
  }
}

// Fly-in runs on the simulation clock. Resume at the matching audio offset.
export function stopRotor() {
  if (rotor) mixer.stop(rotor);
  rotor = null;
}
export function flyover(enabled, elapsed) {
  if (!enabled || elapsed < 0 || elapsed >= 12) return stopRotor();
  const buffer = bank.get('rotor');
  if (!buffer || !prepareAudio(enabled) || rotor) return;
  rotor = mixer.sample(buffer, 1, { gain: 0.69, attack: 0.09 }, elapsed);
}

export function stopReports() {
  mixer?.stopAll();
  rotor = loading = null;
  nextCompact = 0;
  if (nativePlayer) {
    try {
      nativePlayer.stop();
    } catch {
      /* The host can detach its audio bridge on backgrounding. */
    }
    nativePlayer = null;
  }
}

// The host must acknowledge the shot synchronously. Never layer delayed
// browser reflections on top of a low-latency native report.
function nativeReport(name, gain, rate) {
  try {
    const player = window.FalconAudio;
    if (player?.ready() === true && player.play(name, gain, rate) === true) {
      nativePlayer = player;
      return true;
    }
  } catch {
    /* An unavailable native player falls back to the browser mix. */
  }
  return false;
}

// Only confirmed shots arrive here. A slow-motion replay never fires again.
export function gunshot(enabled, listener, blocks, guard) {
  if (!enabled || document.hidden) return;
  const compact = !guard && listener.weapon === 1;
  const name = compact ? 'compact' : 'report' + (guard ? 2 : variant++ % 2);
  const rate = compact ? 0.945 + 0.11 * Math.random() : 0.965 + 0.07 * Math.random();
  const gain = compact ? 0.54 : 0.71;
  if (!guard && nativeReport(name, gain, rate)) return;
  if (!prepareAudio(enabled)) return;
  const buffer = bank.get(name);
  if (!buffer) return cue('shot', enabled);
  if (guard) {
    mixer.sample(
      buffer,
      rate * ([1, 1.08, 0.78, 0.88][guard.role] ?? 1),
      acousticPath(listener, guard, blocks),
    );
    return;
  }
  const now = context.currentTime;
  if (compact) {
    // Some mobile clocks advance in 20 ms blocks. Correct only an early
    // block within the 135 ms cadence. Never pre-fire or catch up late shots.
    const at = nextCompact > now && nextCompact - now <= 0.02 ? nextCompact : now;
    nextCompact = at + 0.135;
    mixer.sample(buffer, rate, { gain, pan: 0.04, at }, 0.012);
    return;
  }
  mixer.sample(buffer, rate, { gain, pan: 0.04, at: now });
  for (const path of roomEcho(listener, blocks)) mixer.sample(buffer, rate, { ...path, at: now });
}

export function shoulder(enabled, raising) {
  if (!prepareAudio(enabled)) return;
  const mechanism = bank.get('magazine');
  if (mechanism)
    mixer.sample(
      mechanism,
      raising ? 1.05 : 0.8,
      { gain: 0.16, pan: 0.1, cutoff: 3000 },
      raising ? 0.13 : 0.91,
      0.18,
    );
}

// Delay until the projectile lands, plus the sound's return trip. A partial
// hit uses just the dry wood snap. Reserve the scattering planks for collapse.
export function fieldSound(enabled, listener, blocks, origin, kind, time = 0) {
  const chip = kind === 'chip';
  const buffer = bank.get(chip ? 'crack' : kind);
  if (!buffer || !prepareAudio(enabled)) return;
  const path = acousticPath(listener, origin, blocks);
  path.delay += time;
  path.gain *= chip ? 0.54 : kind === 'blast' ? 1.55 : 0.95;
  if (chip) mixer.sample(buffer, 1.16 + Math.random() * 0.2, path, 0, 0.12);
  else mixer.sample(buffer, 0.96 + Math.random() * 0.08, path);
}

export function cancelMagazine() {
  mixer?.stop(loading);
  loading = null;
}
export function magazine(enabled, compact = false) {
  if (!prepareAudio(enabled)) return;
  if (!bank.has('magazine')) return cue('scope', enabled);
  loading = mixer.sample(bank.get('magazine'), compact ? 1.2 : 1, { gain: 0.42, pan: 0.14 });
}

// High radio chirp for a call, lower three-part locator for the decoy.
export function signal(enabled, listener, blocks, origin, radio) {
  if (!prepareAudio(enabled)) return;
  const path = acousticPath(listener, origin, blocks);
  const at = context.currentTime;
  const tones = radio
    ? [
        [0, 1750],
        [0.082, 1280],
      ]
    : [
        [0, 880],
        [0.135, 880],
        [0.31, 1175],
      ];
  for (const [offset, hz] of tones)
    mixer.tone('triangle', hz, path.gain * 0.21, 0.006, 0.093, {
      ...path,
      at,
      delay: offset + path.delay,
    });
}

function noise(id, device = context) {
  if (bank.has(id)) return bank.get(id);
  const span = id === 'shot' ? 0.24 : 0.14;
  const buffer = device.createBuffer(1, Math.floor(device.sampleRate * span), device.sampleRate);
  const data = buffer.getChannelData(0);
  let low = 0;
  for (let i = 0; i < data.length; i++) {
    const t = i / device.sampleRate;
    low += 0.29 * (Math.random() * 2 - 1 - low);
    data[i] =
      (0.64 * low + 0.29 * Math.sin((2 * Math.PI * (id === 'shot' ? 146 : 92) * t) / (1 + 8 * t))) *
      Math.exp(-t * 21);
  }
  bank.set(id, buffer);
  return buffer;
}

const notes = {
  step: [96],
  clear: [493, 659],
  wrong: [196, 130],
  knock: [147, 147, 147],
  win: [330, 415, 493, 659],
  scope: [520],
  vault: [117, 194],
};
export function cue(id, enabled) {
  if (!prepareAudio(enabled)) return;
  const at = context.currentTime;
  if (id === 'hatch') {
    // A short latch and a damped panel impact.
    for (const [delay, hz, peak] of [
      [0, 78, 0.24],
      [0.064, 230, 0.065],
    ])
      mixer.tone('triangle', hz, peak, 0.001, 0.19, { at, delay }, [hz * 0.48, 0.105]);
    return;
  }
  if (id === 'shot' || id === 'impact') {
    mixer.sample(noise(id), 1, { gain: 1 });
    return;
  }
  const bend = id === 'step' || id === 'knock' ? [42, 0.085] : null;
  notes[id]?.forEach((hz, i) =>
    mixer.tone(
      id === 'wrong' ? 'triangle' : 'sine',
      hz,
      id === 'step' ? 0.038 : 0.115,
      0.008,
      id === 'win' ? 0.43 : 0.16,
      { at, delay: i * 0.14 },
      bend,
    ),
  );
}
