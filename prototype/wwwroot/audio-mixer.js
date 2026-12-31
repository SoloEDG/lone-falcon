// Leave normal transients alone. A half-gain input gives the soft knee room
// for peaks up to +/-2 without a compressor's look-ahead delay.
function master(context) {
  const input = context.createGain();
  if (context.createWaveShaper) {
    const shaper = context.createWaveShaper();
    const curve = new Float32Array(2049);
    for (let i = 0; i < curve.length; i++) {
      const x = (i - 1024) / 512;
      const over = Math.abs(x) - 0.68;
      curve[i] = over <= 0 ? x : Math.sign(x) * (0.68 + 0.26 * Math.tanh(over / 0.26));
    }
    shaper.curve = curve;
    input.gain.value = 0.5;
    input.connect(shaper);
    shaper.connect(context.destination);
  } else {
    input.gain.value = 0.75;
    input.connect(context.destination);
  }
  return input;
}

export function createMixer(context) {
  const bus = master(context);
  const voices = new Map();

  // Scheduled echoes, oscillators and direct sounds share the same lifetime
  // rules. Disconnect each chain after its last frame, including on pause.
  function voice(source, start, { pan, cutoff }) {
    let output = source;
    if (cutoff) {
      const filter = context.createBiquadFilter();
      filter.frequency.value = cutoff;
      filter.Q.value = -0.5;
      output.connect(filter);
      output = filter;
    }
    if (pan && context.createStereoPanner) {
      const stereo = context.createStereoPanner();
      stereo.pan.value = pan;
      output.connect(stereo);
      output = stereo;
    }
    const level = context.createGain();
    output.connect(level);
    level.connect(bus);
    voices.set(source, { start, gain: level.gain });
    source.onended = () => {
      voices.delete(source);
      source.disconnect();
      level.disconnect();
    };
    return level.gain;
  }

  function stop(source) {
    const active = voices.get(source);
    if (!active) return;
    voices.delete(source);
    const now = context.currentTime;
    if (active.start >= now || context.state !== 'running') {
      source.stop();
      source.disconnect();
      return;
    }
    const { gain } = active;
    if (gain.cancelAndHoldAtTime) gain.cancelAndHoldAtTime(now);
    else {
      const value = gain.value;
      gain.cancelScheduledValues(now);
      gain.setValueAtTime(value, now);
    }
    gain.linearRampToValueAtTime(0, now + 0.005);
    source.stop(now + 0.005);
  }

  function sample(buffer, rate, path, offset = 0, duration = buffer.duration - offset) {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const start = (path.at ?? context.currentTime) + (path.delay || 0);
    const span = duration / rate;
    const level = voice(source, start, path);
    // Some reports start at full amplitude. The sub-millisecond attack
    // smooths their first samples without delaying the muzzle transient.
    level.setValueAtTime(0, start);
    level.linearRampToValueAtTime(path.gain, start + Math.min(span / 2, path.attack ?? 0.0006));
    level.setValueAtTime(path.gain, start + span - Math.min(span / 2, 0.005));
    level.linearRampToValueAtTime(0, start + span);
    source.start(start, offset, duration);
    return source;
  }

  function tone(type, hz, peak, attack, span, path = {}, bend) {
    const osc = context.createOscillator();
    osc.type = type;
    const start = (path.at ?? context.currentTime) + (path.delay || 0);
    const level = voice(osc, start, path);
    osc.frequency.setValueAtTime(hz, start);
    if (bend) osc.frequency.exponentialRampToValueAtTime(bend[0], start + bend[1]);
    level.setValueAtTime(0, start);
    level.linearRampToValueAtTime(peak, start + attack);
    level.exponentialRampToValueAtTime(0.0001, start + span);
    osc.start(start);
    osc.stop(start + span);
  }

  function stopAll() {
    for (const source of voices.keys()) stop(source);
  }

  return { sample, tone, stop, stopAll };
}
