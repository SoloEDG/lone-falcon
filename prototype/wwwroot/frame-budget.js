// YardMission caps each tick at 100 ms. Recover short stalls in at most three
// collision-safe steps, without simulating a long interruption on resume.
export function advanceYard(elapsed, step) {
  if (elapsed <= 0) return 0;
  const duration = Math.min(elapsed, 0.25);
  const count = Math.ceil(duration / 0.1);
  const dt = duration / count;
  for (let i = 0; i < count; i++) {
    if (!step(dt)) return (i + 1) * dt;
  }
  return duration;
}

// Adapt the 3D buffer only. Never resize the HUD, change a saved preference
// or lower resolution for a single loading hitch. Use slower recovery so
// devices close to the budget do not oscillate between buffer sizes.
export function frameBudget() {
  let tier = 0,
    elapsed = 0,
    frames = 0,
    missed = 0,
    smooth = 0;
  function reset() {
    tier = elapsed = frames = missed = smooth = 0;
  }
  function sample(dt) {
    if (dt <= 0 || dt > 0.25) return false;
    elapsed += dt;
    frames++;
    // At 35 FPS every frame misses the 60 Hz target, even though none
    // exceed 40 ms. Keep 50 Hz displays out of the slow-frame counter.
    if (dt > 0.024) missed++;
    const severe = frames >= 6 && elapsed / frames > 0.075;
    if (elapsed < 2 && !severe) return false;
    const previous = tier;
    // React sooner when even six consecutive frames average over 75 ms.
    // Keep this emergency tier until sustained headroom permits recovery.
    if (severe) tier = Math.min(3, tier + 1);
    else if (
      (missed > frames * 0.42 || (missed > frames * 0.24 && elapsed / frames > 0.024)) &&
      tier < 2
    )
      tier++;
    smooth = missed < frames * 0.03 && elapsed / frames < 0.019 ? smooth + 1 : 0;
    if (smooth >= 4) {
      tier = Math.max(0, tier - 1);
      smooth = 0;
    }
    elapsed = frames = missed = 0;
    return previous !== tier;
  }
  return {
    sample,
    reset,
    get cacheShadows() {
      return tier >= 2;
    },
    get scale() {
      return tier === 3 ? 0.56 : 1 - tier * 0.12;
    },
  };
}
