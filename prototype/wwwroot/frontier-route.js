// Metres in the same north (-Z), east (+X) frame as the freight yard.
// Keep steering, map, geometry, and collision on one continuous centre line.
const turns = [
  [10, 0],
  [63, 0],
  [112, 11],
  [189, 11],
  [238, -8],
  [278, 0],
  [303, 0],
  [354, -14],
  [429, 12],
  [496, 0],
  [558, 0],
];
const widths = [
  [10, 34],
  [85, 34],
  [103, 27],
  [116, 7],
  [118, 6.4],
  [183, 6.4],
  [185, 7],
  [197, 27],
  [239, 34],
  [318, 35],
  [351, 20],
  [380, 12],
  [410, 15],
  [449, 12],
  [481, 27],
  [511, 36],
  [558, 36],
];
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
function sample(knots, z) {
  if (z <= knots[0][0]) return knots[0][1];
  for (let i = 1; i < knots.length; i++) {
    const [b, right] = knots[i];
    if (z > b) continue;
    const [a, left] = knots[i - 1],
      f = (z - a) / (b - a);
    return left + (right - left) * f * f * (3 - 2 * f);
  }
  return knots[knots.length - 1][1];
}
export const roadX = (z) => sample(turns, z);
export const roadHalf = (z) => sample(widths, z);

// The east service lane forks before the relay, bypasses the console
// and rejoins the canyon road. Its centre also drives map and steering.
export function bypassX(z) {
  const t = clamp(Math.min((z - 230) / 41, (354 - z) / 39), 0, 1);
  return roadX(z) + 8.85 * t * t * (3 - 2 * t);
}
export const solids = [];
function add(type, offset, z, w, d, h) {
  solids.push({ type, x: roadX(z) + offset, z, w, d, h });
}
// The open centre at each stop is long enough to turn or park a truck.
add('hangar', -21, 538, 14, 18, 5);
add('bunk', 20, 543, 11, 8, 3.5);
add('fuel', 16, 526, 8, 11, 3.6);
add('tank', -15, 517, 5, 5, 7.2);
add('bunk', -24, 510, 10, 11, 3.8);
add('watch', 12, 507, 4, 4, 6);
add('freight', -10, 504, 3.3, 9, 2.8);
add('gate', -8.2, 493, 1, 1, 6.2);
add('gate', 8.2, 493, 1, 1, 6.2);
add('wind', -23, 329, 3.6, 3.6, 31);
add('wind', 29, 312, 3.6, 3.6, 25);
add('relay', 19, 291, 11, 15, 4.6);
add('dish', -17.5, 295, 5, 5, 5);
add('mast', -20, 281, 5, 5, 24);
add('freight', 14, 274, 3.3, 8, 2.8);
add('wind', -26, 257, 3.6, 3.6, 27);
add('wind', 21, 231, 3.6, 3.6, 28);
add('bunk', 15, 206, 8, 9, 3.2);
add('watch', -13, 92, 4, 4, 5);
add('freight', -16, 75, 7, 13, 5.6);
add('freight', 14, 83, 4, 13, 2.8);
add('hangar', 21, 58, 16, 20, 6);
add('freight', -15, 51, 6.4, 10, 5.6);
add('watch', -10, 38, 4, 4, 6);
add('bunk', 17, 26, 10, 11, 3.8);
add('gate', -9.1, 15, 1.7, 1.7, 7.3);
add('gate', 9.1, 15, 1.7, 1.7, 7.3);
add('barrier', 0, 15, 17, 1.2, 4.24);
for (const side of [-1, 1]) add('perimeter', side * 23, 15, 29, 1.2, 3.65);
for (const [x, z] of [
  [-13, 551],
  [13, 551],
  [-11, 526],
  [12, 510],
  [16, 479],
  [-18, 472],
  [-17, 345],
  [15, 322],
  [15, 308],
  [-14, 270],
  [-12, 244],
  [14, 213],
  [-13, 204],
  [-14, 99],
  [10, 95],
  [-12, 66],
  [11, 41],
  [-13, 26],
])
  add('palm', x, z, 0.6, 0.6, 6 + (z % 5));
for (const [x, z, side] of [
  [-8.6, 473, 1],
  [8.6, 439, -1],
  [8.6, 411, -1],
  [-8.6, 375, 1],
  [-8.6, 350, 1],
  [14.6, 262, -1],
  [-8.8, 214, 1],
  [9, 100, -1],
])
  add('guide', x, z, 0.32, 0.32, side);
for (const [offset, z] of [
  [-9, 463],
  [11, 453],
  [-9, 443],
  [9, 388],
  [-10, 373],
  [-14, 358],
  [13, 337],
  [-12, 230],
  [12, 252],
  [-10, 482],
  [14, 105],
])
  add('boulder', offset, z, 3, 3, 1.8 + (z % 3) * 0.45);

const inside = (x, z, r, s) =>
  Math.abs(x - s.x) < s.w * 0.5 + r - 1e-6 && Math.abs(z - s.z) < s.d * 0.5 + r - 1e-6;
function clear(x, z, r) {
  return (
    Math.abs(x - roadX(z)) + r <= roadHalf(z) + 1e-6 && !solids.some((s) => inside(x, z, r, s))
  );
}
// A dismount or a diagonally approached narrow gap may overlap two obstacles.
// Project into the nearest free interval. Never teleport a moving vehicle
// across an object just because the shoulder has become too narrow.
function nearest(x, z, r) {
  const mid = roadX(z),
    bound = roadHalf(z) - r;
  let best = mid;
  for (const s of solids) {
    if (Math.abs(s.z - z) >= s.d * 0.5 + r) continue;
    for (const edge of [s.x - s.w * 0.5 - r, s.x + s.w * 0.5 + r]) {
      if (Math.abs(edge - mid) > bound || Math.abs(edge - x) >= Math.abs(best - x)) continue;
      if (clear(edge, z, r)) best = edge;
    }
  }
  return best;
}
// Short swept steps avoid tunnelling through thin posts after a slow frame.
// Resolve axes separately to preserve movement along a wall.
export function constrain(x, z, oldX = x, oldZ = z, radius = 0.45) {
  const r = Math.max(0, radius);
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(x - oldX), Math.abs(z - oldZ)) / 0.38));
  const dx = (x - oldX) / steps,
    dz = (z - oldZ) / steps;
  x = oldX;
  z = oldZ;
  for (let k = 0; k < steps; k++) {
    const px = x,
      pz = z;
    x += dx;
    // The closed doors and both adjoining walls span the entire north end.
    z = clamp(z + dz, 15.6 + r, 558 - r);
    const mid = roadX(z),
      bound = roadHalf(z) - r;
    x = clamp(x, mid - bound, mid + bound);
    let contact = false;
    for (const s of solids) {
      const hz = s.d * 0.5 + r,
        hx = s.w * 0.5 + r;
      if (!inside(x, z, r, s)) continue;
      contact = true;
      if (
        Math.abs(px - s.x) >= hx ||
        (Math.abs(pz - s.z) < hz && hx - Math.abs(x - s.x) < hz - Math.abs(z - s.z))
      )
        x = s.x + (px < s.x ? -hx : hx);
      else z = s.z + (pz < s.z ? -hz : hz);
    }
    if (contact && !clear(x, z, r)) {
      if (clear(px, pz, r)) return { x: px, z: pz };
      x = nearest(x, z, r);
    }
  }
  return { x, z };
}
