import { roadX, roadHalf, solids } from './frontier-route.js';

const red = 0xb1482f,
  dark = 0x293a40,
  metal = 0x65777a,
  amber = 0xe79927,
  ivory = 0xdbd5b8;
const sides = [-1, 1];
export function crossing(kit, { shade, shadowLine }) {
  const { box, beam, cable, post, sign, rnd, leaf, grass, rock, pipe } = kit;
  const cx = roadX(150);
  // The visible span has a girder deck, bearings, expansion joints, tapered
  // piers, and triangulated cable stays. Ground meets both abutments exactly.
  box(0x6f7068, cx, -0.45, 150.5, 14.7, 0.83, 68.5);
  for (const z of [118, 131, 170, 183]) {
    for (const i of sides) {
      const x = cx + i * 5.8;
      box(0x7a736c, x, -2.9, z, 1.75, 5.13, 2.02);
      box(0xa1987e, x, -1.37, z, 2.3, 1.51, 2.4);
    }
    box(dark, cx, -1.1, z, 13.61, 0.82, 1.71);
  }
  for (const i of sides) {
    const x = cx + i * 6.72;
    box(dark, x, -0.64, 150.5, 0.94, 0.92, 65);
    box(0xa9a18a, x, 0.21, 150.5, 0.53, 0.44, 65);
    for (const y of [0.67, 1.04]) box(metal, x, y, 150.5, 0.18, 0.11, 65);
    for (let z = 118; z <= 183; z += 2.5) {
      box(dark, x, 0.69, z, 0.126, 0.92, 0.143);
      box(amber, x - 0.068 * i, 0.924, z, 0.087, 0.16, 0.29);
    }
    shadowLine(x, 118, 0.92, x, 183, 0.92, 0.46, 0.41);
    for (const a of [131, 170]) {
      const side = a < 150 ? -1 : 1;
      const u = x + i * 0.32;
      box(red, u, 9.4, a, 0.96, 19.3, 1.54);
      box(0x843f28, u - i * 0.2, 9.42, a, 0.39, 18, 1.67);
      box(ivory, u, 14.9, a, 1.01, 1.26, 1.58);
      box(metal, u, 19.21, a, 1.19, 0.28, 1.8);
      post(amber, u, 19.58, a, 0.123, 0.5);
      shadowLine(u, a, 0, u, a, 19, 0.94);
      for (let k = 1; k <= 6; k++) {
        for (const t of sides) {
          const dist = t === side ? 1.94 : 3.05;
          const end = a + dist * k * t;
          beam(metal, [u, 10.7 + k * 1.3, a], [x, 0.82, end], 0.086);
          box(red, x, 0.63, end, 0.41, 1.02, 0.43);
          if (k % 2) shadowLine(u, a, 10.7 + k * 1.3, x, end, 0.8, 0.106, 0.33);
        }
      }
      beam(red, [u, 7.1, a], [cx + 4.78 * i, 10.02, a], 0.52);
    }
    for (const [a, b] of [
      [104, 118],
      [183, 197],
    ]) {
      for (const y of [0.41, 0.82]) {
        for (let j = 0; j < 7; j++) {
          const z = a + j * 2;
          const at = (v) => roadX(v) + i * (roadHalf(v) + 0.25);
          beam(metal, [at(z), y, z], [at(z + 2), y, z + 2], 0.21);
          if (y < 0.5) post(dark, at(z), 0.46, z, 0.091, 0.97);
        }
      }
    }
  }
  for (const a of [131, 170]) {
    for (const y of [10, 18.56]) box(red, cx, y, a, 14.2, 0.86, 1.36);
    for (let j = 0; j < 6; j++) {
      const xx = cx - 6.6 + j * 2.2;
      beam(red, [xx, j % 2 ? 16.64 : 18.3, a], [xx + 2.2, j % 2 ? 18.3 : 16.64, a], 0.31);
    }
    box(red, cx, 16.58, a, 14.2, 0.32, 0.6);
    shadowLine(cx - 7, a, 10, cx + 7, a, 10, 0.88);
    shadowLine(cx - 7, a, 18.5, cx + 7, a, 18.5, 0.76);
  }
  sign('河 湾 大 桥', 'BAY   04', cx, 9.82, 170.76, 11.1, 1.56, '#2b4350');
  // More than a gate is visible beyond the stopping bay. Continue the road
  // sightline with loading cranes, stacked freight and a perimeter fence.
  for (const s of sides) {
    box(0x80735e, s * 23, 1.82, 15, 29, 3.65, 1.2);
    for (let j = 1; j < 9; j++) post(dark, s * (j * 3.4 + 6), 3.91, 15, 0.067, 1.54);
    for (let j = 1; j < 4; j++) box(dark, s * 23, 3.5 + j * 0.28, 15, 29, 0.043, 0.043);
    for (let k = 0; k < 6; k++) {
      const x = s * (8 + k * 4),
        h = 4.3 + rnd() * 3;
      box(k % 2 ? 0x6c795e : 0xac6547, x, h / 2, 3, 3.94, h, 7);
      box(metal, x, h, 3, 4, 0.112, 7);
    }
    for (let j = 0; j < 2; j++) {
      const x = s * (30 + j * 13),
        z = j ? 58 : -1;
      for (const k of sides)
        for (const i of sides) {
          beam(amber, [x + i * 4.1, 0, z + k * 3], [x + i * 2.4, 11, z + k * 2.9], 0.85);
          beam(amber, [x - i * 3.8, 3, z + k * 3], [x + i * 2.3, 11, z + k * 2.9], 0.28);
        }
      box(dark, x, 11, z, 9, 1.4, 8);
      box(amber, x, 17, z, 2.49, 12, 2.3);
      box(amber, x, 16, z + 1.55, 4.1, 3.03, 3);
      box(0x354949, x, 16.48, z + 1.67, 4.2, 1.52, 3.15);
      for (const dz of sides) {
        const a = [x + s * 8, 16, z + dz],
          b = [x - s * 25, 27, z + dz];
        beam(amber, a, b, 0.62);
        beam(amber, [x, 23, z], b, 0.24);
        beam(amber, [x, 23, z], a, 0.24);
        beam(dark, b, [b[0], 14, b[2]], 0.063);
      }
      box(amber, x - s * 25, 14, z, 1.99, 0.82, 3.32);
    }
  }
  for (let i = 0; i < 12; i++) {
    box(0x476967, (i - 5.5) * 1.39, 2.12, 15, 1.43, 4.24, 0.33);
    box(0x2d4946, (i - 5.5) * 1.39, 2.12, 15.26, 0.11, 4.25, 0.23);
  }
  for (const t of sides) beam(amber, [t * 0.1, 0.3, 15.41], [t * 7.96, 3.93, 15.41], 0.14);
  // Floodlights and service lines on the outside of each bend.
  for (const side of sides) {
    let previous;
    for (const z of [
      82, 101, 199, 219, 242, 266, 299, 325, 350, 378, 403, 429, 458, 484, 513, 538,
    ]) {
      const x = roadX(z) + side * (roadHalf(z) + 0.55);
      if (z > 350 && z < 480 && side < 0) continue;
      post(dark, x, 4.8, z, 0.109, 9.6);
      shadowLine(x, z, 0, x, z, 9.6, 0.23, 0.44);
      box(0x4e4840, x, 9.04, z, 2.59, 0.15, 0.17);
      for (const t of sides) post(ivory, x + t * 0.9, 9.22, z, 0.083, 0.32);
      if (previous && z - previous[1] < 39)
        for (const dx of [-0.88, 0.88])
          cable(dark, [previous[0] + dx, 9.38, previous[1]], [x + dx, 9.38, z], 1.28, 0.042);
      previous = [x, z];
    }
  }
  for (const { type, x, z, h } of solids) {
    if (type === 'guide') {
      post(dark, x, 1.21, z, 0.093, 2.44);
      box(0x202724, x, 1.98, z, 1.76, 1.29, 0.13);
      box(amber, x, 1.98, z + 0.08, 1.59, 1.14, 0.05);
      for (const k of [-0.4, 0.37])
        for (const s of sides)
          beam(
            dark,
            [x + k - 0.22 * h, 1.98 + s * 0.46, z + 0.115],
            [x + k + 0.21 * h, 1.98, z + 0.115],
            0.18,
            0.072,
          );
      shadowLine(x, z, 0, x, z, 2.3, 0.2);
      shadowLine(x - 0.8, z, 2.3, x + 0.8, z, 2.3, 0.74, 0.58);
    }
    if (type === 'palm') {
      const lean = rnd() - 0.5;
      const top = x + lean;
      beam(0x664733, [x, 0, z], [top, h, z], 0.242, 0.242, pipe);
      shadowLine(x, z, 0, top, z, h, 0.29);
      for (let j = 0; j < 8; j++) {
        const u = j / 8;
        post(0x866447, x + u * lean, h * u + 0.21, z, 0.253, 0.15);
      }
      for (let k = 0; k < 10; k++) {
        const a = k * Math.PI * 0.76392;
        const len = 2.79 + rnd() * 1.72;
        box(
          k < 7 ? 0x51692c : 0x76833d,
          top,
          h,
          z,
          len,
          len * 0.91,
          len,
          a,
          0,
          0.17 + rnd() * 0.22,
          leaf,
        );
        shadowLine(top, z, h, top + Math.sin(a) * len, z + Math.cos(a) * len, h - 0.63, 0.49, 0.51);
      }
      shade(x, z, 0.74, 0.74, 0.1, 0.61);
    }
    if (type === 'boulder') {
      box(0xb96e4b, x, h * 0.29, z, 1.72, h * 0.75, 1.8, rnd() * 4, 0.12, 0.3, rock);
      box(0xd89561, x - 0.97, 0.39, z + 0.36, 0.87, 0.67, 0.85, 0.41, 0.32, 0.2, rock);
    }
  }
  // Short grasses and pebble fans hug the verge without adding invisible
  // obstacles to the walkable sectors.
  for (let i = 0; i < 448; i++) {
    const z = 11 + rnd() * 546;
    if ((z > 108 && z < 194) || z > 516 || Math.abs(z - 291) < 11 || z < 36) continue;
    const side = rnd() > 0.5 ? 1 : -1;
    const edge = roadHalf(z);
    const x = roadX(z) + side * (i % 3 ? edge * (0.78 + 0.21 * rnd()) : 5.5 + 1.66 * rnd());
    const size = 0.15 + rnd() * 0.43;
    for (let j = 0; j < 5; j++) {
      box(
        j % 2 ? 0x9a914e : 0xad9358,
        x + 0.28 * rnd(),
        0,
        z + 0.43 * rnd(),
        size * 0.44,
        size * (0.57 + rnd()),
        size * 0.39,
        rnd() * 6.28,
        rnd() - 0.5,
        0.1,
        grass,
      );
    }
    if (i % 3 === 0)
      box(0xb69876, x + 0.24, 0.023, z + 0.19, 0.28, 0.19, 0.31, rnd() * 6.28, 0.24, 0, rock);
    shade(x, z + 0.15, size * 0.77, size, 0.18, 0.29);
  }
}
