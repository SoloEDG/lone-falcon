import { clearance } from './chase.js';

// Project the source onto the listener's horizontal axes. Distances are in
// yard metres. Only sample the map on a sound event, never on an audio tick.
export function acousticPath(listener, source, blocks) {
  const { x, z, yaw, eye = 1.48 } = listener;
  const dx = source.x - x,
    dz = source.z - z;
  const distance = Math.hypot(dx, dz);
  const d = Math.max(distance, 0.01);
  const pan = (dx * Math.cos(yaw) + dz * Math.sin(yaw)) / d;
  const front = (dx * Math.sin(yaw) - dz * Math.cos(yaw)) / d;
  const muffled = clearance(blocks, x, eye, z, dx, (source.height ?? 1.45) - eye, dz, 0) < 0.999;
  return {
    pan: pan * 0.84,
    gain: (0.9 / (1 + distance * 0.067)) * (muffled ? 0.43 : 1),
    cutoff: muffled ? 1080 : (front < 0 ? 6100 : 12600) / (1 + distance * 0.045),
    delay: distance / 343,
  };
}

export function roomEcho({ x, z, yaw, eye = 1.48 }, blocks) {
  const room = Math.abs(x) < 7 && z < -23.5 && z > -36.5;
  const s = Math.sin(yaw),
    c = Math.cos(yaw);
  const walls = [];
  for (const side of [-1, 1]) {
    const distance = 24 * clearance(blocks, x, eye, z, c * side * 24, 0, s * side * 24, 0);
    if (distance < 24)
      walls.push({
        delay: 0.016 + (2 * distance) / 343,
        gain: (room ? 0.26 : 0.16) / (1 + distance * 0.08),
        pan: side * 0.64,
        cutoff: room ? 4900 : 3100,
      });
  }
  return walls;
}
