import { clearance } from './chase.js';

// A round carries its velocity. A ruptured drum instead pushes every
// affected actor away from the same centre, with a shorter hop at the rim.
export function impactMotion(shot, guard, blocks, gravity, blast, radius = 6) {
  const vx = blast ? guard.x - blast[0] : shot.velocity[0];
  const vz = blast ? guard.z - blast[1] : shot.velocity[2];
  const distance = Math.hypot(vx, vz);
  const length = distance || 1;
  const force = blast ? Math.max(0, 1 - distance / radius) : 0;
  const dx = vx / length,
    dz = vz / length;
  const lethal = !guard.alive;
  const reach = lethal ? (blast ? 1.36 + 2.52 * force : 2.04) : 0.165 + 0.4 * force;
  // A tumbling guard needs room beyond the hips for the head and shoulders.
  // Against a wall keep the shorter, folding reaction.
  const sweep = reach + (blast && lethal ? 0.74 : 0);
  const free = sweep * clearance(blocks, guard.x, 0.47, guard.z, dx * sweep, 0, dz * sweep, 0.54);
  const tumble = !!blast && lethal && free > 1.84;
  const room = tumble ? free - 0.74 : Math.min(free, reach);
  const height = blast ? 0.23 + 0.63 * force : 0.37;
  const launch = Math.sqrt(2 * gravity * height);
  const landing = (2 * launch) / gravity;
  const motion = (seconds, out) => {
    const t = Math.max(0, seconds);
    if (!lethal) {
      const u = Math.min(1, t / 0.34);
      const d = room * 16 * u * u * (1 - u) * (1 - u);
      return out.set(dx * d, 0, dz * d);
    }
    const air = Math.min(landing, t);
    const hop = Math.max(0, air * (launch - 0.5 * gravity * air));
    const u = Math.min(1, t / (landing + 0.19));
    const d = Math.min(room, reach * (1 - (1 - u) ** 1.58));
    return out.set(dx * d, hop, dz * d);
  };
  motion.landing = landing;
  motion.side = dx * Math.cos(guard.yaw) + dz * Math.sin(guard.yaw);
  motion.force = force;
  motion.tumble = tumble;
  if (tumble) motion.heading = Math.atan2(dx, dz);
  return motion;
}

// Finite impulse with a fast rise and damped recovery. Keep the crosshair
// centred by rolling the camera around the aiming ray.
export function shockRoll(t, meters) {
  if (t <= 0 || t >= 0.52 || meters >= 32) return 0;
  const strength = (1 - meters / 32) ** 2 * (1 - t / 0.52) ** 2;
  return strength * (0.044 * Math.sin(39 * t) + 0.014 * Math.sin(84 * t));
}
