// All shot times are seconds in the simulation. The replay changes only the
// mapping from playback progress to this time, never the shape of the path.
export const impactAt = 0.71;

// Ease in and out of tracking, preserving velocity at launch and contact.
export function flightFraction(progress) {
  const u = Math.max(0, Math.min(1, progress / impactAt));
  return u * (0.16 + 0.84 * u * (3 - 2 * u));
}

export function reactionAge(progress) {
  return Math.max(0, (progress - impactAt) * (0.59 / (1 - impactAt)));
}

export function sampleFlight(shot, time, gravity, point, tangent) {
  const t = Math.min(shot.duration, Math.max(0, time));
  const [x, y, z] = shot.origin;
  const [vx, vy, vz] = shot.velocity;
  point.set(x + vx * t, y + (vy - 0.5 * gravity * t) * t, z + vz * t);
  if (tangent) tangent.set(vx, vy - gravity * t, vz).normalize();
  return point;
}

// The guard's hit has already been resolved by the mission. Reconstruct a
// flight to that exact position without tracking a moving player afterwards.
export function returnFlight(origin, x, y, z, { speed, gravity }) {
  const dx = x - origin[0],
    dy = y - origin[1],
    dz = z - origin[2];
  const duration = Math.max(0.001, Math.hypot(dx, dy, dz) / speed);
  return {
    origin,
    duration,
    surface: -3,
    velocity: [dx / duration, dy / duration + 0.5 * gravity * duration, dz / duration],
  };
}

export function recoilAt(seconds) {
  if (seconds <= 0 || seconds >= 0.32) return 0;
  const t = seconds / 0.037;
  return t * Math.exp(1 - t);
}

// A short shoulder return after the initial impulse, in simulation seconds.
// Keep the recovery local to the held weapon so it cannot tug the aim off target.
export function shoulderImpulse(age, compact) {
  if (age <= 0 || age >= 0.32) return 0;
  const t = age * (compact ? 1.66 : 1);
  const settle = t < 0.076 ? 0 : recoilAt((t - 0.076) * 0.73);
  return (compact ? 0.61 : 1) * (recoilAt(t * 1.22) - 0.19 * settle);
}
