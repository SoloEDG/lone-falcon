// Small synthesized cues. All audio is generated offline after user input.
let context;
export function cue(id, enabled) {
  if (!enabled || !window.AudioContext || document.hidden) return;
  try {
    context ??= new AudioContext();
    if (context.state === 'suspended') context.resume().catch(() => {});
    const notes = {
      step: [96],
      clear: [493, 659],
      wrong: [196, 130],
      knock: [147, 147, 147],
      win: [330, 415, 493, 659],
      scope: [520],
      vault: [117, 194],
    }[id];
    notes.forEach((n, i) => {
      const osc = context.createOscillator(),
        g = context.createGain(),
        t = context.currentTime + i * 0.14;
      osc.type = id === 'wrong' ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(n, t);
      if (id === 'step' || id === 'knock') osc.frequency.exponentialRampToValueAtTime(42, t + 0.085);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(id === 'step' ? 0.038 : 0.115, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t + (id === 'win' ? 0.43 : 0.16));
      osc.connect(g);
      g.connect(context.destination);
      osc.start(t);
      osc.stop(t + 0.46);
    });
  } catch {
    /* All cues have a visible counterpart. */
  }
}
