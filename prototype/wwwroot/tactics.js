import { clearance } from './chase.js';

// A downward swipe shortens the throw. Pull the reticle back from cargo
// corners with a little more room than the .35 m mission collision radius.
export function lurePoint(frame, blocks) {
  const { x, z, yaw, pitch } = frame;
  const range = Math.min(13.9, Math.max(2.2, 13.8 + pitch * 29));
  const dx = Math.sin(yaw) * range,
    dz = -Math.cos(yaw) * range;
  const free = clearance(blocks, x, 0.1, z, dx, 0, dz, 0.37);
  if (free * range < 1) return null;
  return { x: x + dx * free, z: z + dz * free, height: 0.1 };
}

export const honours = [
  { id: 'silence', name: '无声营救', goal: '全程不开火', earned: (v) => v.shots === 0 },
  { id: 'marksman', name: '精准射手', goal: '一局内头部命中 3 次', earned: (v) => v.heads >= 3 },
  { id: 'sprint', name: '闪电撤离', goal: '90 秒内完成撤离', earned: (_, ms) => ms <= 90000 },
];
export function earnedHonours(view, time) {
  if (view.phase !== 'Safe' || view.arrived !== 2) return [];
  return honours.filter((h) => h.earned(view, time)).map((h) => h.id);
}
