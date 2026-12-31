import { roadX, solids } from './frontier-route.js';

const dark = 0x2b3739,
  beamSteel = 0x546169,
  chalk = 0xe4dbc2,
  signal = 0xdc652e;
const brass = 0xefad35,
  white = 0xf2eedd,
  glass = 0x314d57,
  teal = 0x306765;
const half = Math.PI * 0.5;
const sides = [-1, 1];
export function landmarks(kit, ground, rotors) {
  const { box, post, beam, cable, sign, eye, dish, tower, pipe, rotor, rnd } = kit;
  const { shade, shadowLine } = ground;
  function ladder(x, z, h) {
    for (const i of sides) box(dark, x + 0.28 * i, h / 2, z, 0.052, h, 0.052);
    for (let y = 0.25; y <= h; y += 0.36) box(beamSteel, x, y, z, 0.58, 0.035, 0.055);
  }
  function window(x, y, z, w, h) {
    box(0x706e5e, x, y, z, w + 0.21, h + 0.22, 0.14);
    box(glass, x, y, z + 0.09, w, h, 0.1);
    box(dark, x, y, z + 0.159, 0.065, h, 0.06);
    box(0x7c928c, x, y + 0.29 * h, z + 0.15, w, 0.061, 0.043);
    box(chalk, x, y - 0.5 * h - 0.06, z + 0.08, w + 0.4, 0.12, 0.32);
  }
  function freight(x, z, w, d, h, paint) {
    box(paint, x, h / 2, z, w - 0.12, h - 0.12, d - 0.14);
    const tint = paint === teal ? 0x447e78 : paint === signal ? 0xcf5e37 : 0xb09060;
    for (const s of sides) {
      for (let i = 0; i < Math.floor(d * 1.5); i++)
        box(
          tint,
          x + s * (w * 0.5 - 0.052),
          h * 0.5,
          z - d * 0.5 + 0.31 + i * 0.643,
          0.09,
          h - 0.23,
          0.16,
        );
      for (const y of [0.085, h - 0.085]) box(dark, x + s * (w * 0.5 - 0.088), y, z, 0.17, 0.16, d);
      box(tint, x + s * w * 0.232, h / 2, z + d * 0.5, w * 0.43, h - 0.26, 0.11);
      for (const a of sides) {
        box(
          0xb8b09e,
          x + s * w * 0.23 + a * w * 0.14,
          h * 0.5,
          z + d * 0.5 + 0.078,
          0.045,
          h - 0.32,
          0.061,
        );
        box(
          beamSteel,
          x + s * w * 0.23 + a * w * 0.14,
          0.72,
          z + d * 0.5 + 0.131,
          0.23,
          0.06,
          0.08,
        );
        box(dark, x + s * (w * 0.5 - 0.065), h * 0.5, z + a * (d * 0.5 - 0.09), 0.16, h, 0.17);
      }
    }
    box(white, x + w * 0.24, h * 0.69, z + d * 0.5 + 0.07, w * 0.18, 0.34, 0.06);
    box(brass, x - w * 0.3, h * 0.84, z + d * 0.5 + 0.07, 0.32, 0.28, 0.06);
  }
  function shed(x, z, w, d, h, type) {
    const hangar = type === 'hangar',
      relay = type === 'relay';
    const front = z + d / 2;
    box(hangar ? 0xc7af88 : 0xe4cfac, x, h / 2, z, w, h, d);
    const trim = relay ? teal : hangar ? 0x844331 : 0x53736b;
    box(trim, x, 0.62, z, w + 0.08, 1.12, d + 0.08);
    box(0x655e50, x, 0.14, z, w + 0.13, 0.28, d + 0.14);
    for (const i of sides) {
      const xx = x + i * (w * 0.5 + 0.042);
      for (let k = 1; k <= 4; k++) {
        const zz = z - d / 2 + ((k - 0.5) * d) / 4;
        for (const trimZ of [-1, 1])
          box(0x82745e, xx, h * 0.45, zz + trimZ * d * 0.091, 0.069, h * 0.87, 0.047);
        box(0x827866, xx, h * 0.54, zz, 0.14, h * 0.26 + 0.18, d * 0.148);
        box(glass, xx + i * 0.082, h * 0.54, zz, 0.11, h * 0.26, d * 0.135);
        box(chalk, xx + i * 0.16, h * 0.54, zz, 0.08, h * 0.25, 0.059);
        box(0x967558, xx + i * 0.15, h * 0.68 + 0.1, zz, 0.5, 0.11, d * 0.17);
        box(trim, xx, h * 0.5, zz + d * 0.122, 0.16, h, 0.14);
      }
      for (const t of sides) box(trim, xx, h * 0.5, z + t * d * 0.5, 0.18, h + 0.03, 0.18);
    }
    if (hangar) {
      for (const i of sides) {
        box(0x9d5139, x + i * w * 0.25, h + 0.59, z, w * 0.52, 0.19, d + 0.91, 0, -i * 0.127);
        window(x + i * w * 0.374, h * 0.57, front, 1.64, 1.2);
      }
      box(trim, x, h + 0.26, z, w * 0.86, 0.7, d);
      box(0x393c37, x, 2, front, 6.16, 4.05, 0.2);
      for (let j = 1; j < 17; j++) box(0x7a8178, x, 0.228 * j, front + 0.11, 5.8, 0.19, 0.073);
    } else {
      box(trim, x, h, z, w + 0.54, 0.26, d + 0.48);
      box(0x877a65, x, h + 0.16, z, w - 0.44, 0.12, d - 0.3);
      for (const t of sides) window(x + t * w * 0.296, h * 0.55, front, 1.82, 1.12);
      box(dark, x, 1.31, front + 0.09, 1.65, 2.57, 0.13);
      box(trim, x, 1.26, front + 0.16, 1.42, 2.48, 0.09);
      box(glass, x, 1.82, front + 0.22, 1.04, 0.85, 0.06);
      box(trim, x, 2.73, front + 0.36, 2.57, 0.11, 0.93);
      for (let j = 0; j < 2; j++) {
        const xx = x + 1.6 * j;
        box(chalk, xx, h + 0.58, z, 1.35, 0.84, 1.1);
        for (let k = 0; k < 4; k++)
          box(dark, xx, h + 0.37 + k * 0.12, z + 0.562, 1.03, 0.061, 0.086);
      }
      if (relay) {
        const xx = x - 1;
        post(dark, xx, h + 2.21, z - 4, 0.107, 4.5);
        for (let i = 0; i < 3; i++)
          box(chalk, xx, h + 2.7 + 0.69 * i, z - 4, 2.7 - 0.5 * i, 0.065, 0.067);
        sign('风 电 中 继 站', 'RELAY  07', x, h + 0.92, front + 0.13, 10, 1.36);
      }
    }
    box(brass, x, h - 0.34, z, w + 0.13, 0.15, d + 0.15);
  }
  function watch(x, z, w, d, h) {
    for (const i of sides) {
      for (const k of sides) {
        box(dark, x + i * 1.44, h * 0.5, z + k * 1.44, 0.24, h, 0.24);
        beam(
          beamSteel,
          [x + i * 1.44, 0.32, z + k * 1.44],
          [x - i * 1.44, h - 1.12, z + k * 1.44],
          0.092,
        );
        beam(
          beamSteel,
          [x + i * 1.44, 0.32, z + k * 1.44],
          [x + i * 1.44, h - 1.12, z - k * 1.44],
          0.092,
        );
      }
    }
    box(beamSteel, x, h - 0.92, z, w, 0.28, d);
    box(0xc2b090, x, h - 0.29, z, w - 0.62, 1.12, d - 0.62);
    box(glass, x, h + 0.84, z, w - 0.83, 1.19, d - 0.83);
    for (const s of sides) {
      for (const t of [-1, 0, 1]) box(teal, x + s * 1.57, h + 0.84, z + t * 1.57, 0.14, 1.3, 0.135);
      box(teal, x, h + 0.84, z + s * 1.57, 0.14, 1.3, 0.135);
    }
    box(teal, x, h + 1.54, z, w + 0.4, 0.22, d + 0.4);
    post(dark, x - 0.85, h + 2.67, z, 0.051, 2.28);
    post(signal, x - 0.85, h + 3.8, z, 0.118, 0.23);
    ladder(x, z + 1.52, h - 0.7);
  }
  function tank(x, z, h) {
    post(0x788986, x, h / 2, z, 2.43, h);
    post(teal, x, h * 0.61, z, 2.46, 1.35);
    for (const y of [0.3, h * 0.25, h * 0.5, h * 0.75, h - 0.16]) post(dark, x, y, z, 2.475, 0.094);
    post(chalk, x, h + 0.08, z, 2.46, 0.17);
    for (let i = 0; i < 14; i++) {
      const a = (i * Math.PI) / 7,
        b = a + Math.PI / 7;
      post(dark, x + Math.cos(a) * 2.34, h + 0.57, z + Math.sin(a) * 2.34, 0.034, 0.93);
      beam(
        dark,
        [x + Math.cos(a) * 2.34, h + 1, z + Math.sin(a) * 2.34],
        [x + Math.cos(b) * 2.34, h + 1, z + Math.sin(b) * 2.34],
        0.051,
      );
    }
    ladder(x, z + 2.55, h + 0.86);
  }
  function turbine(x, z, h) {
    post(0xd6d3bf, x, h / 2, z, 1.35, h, 0, 0, tower);
    post(0x85867f, x, 0.21, z, 1.86, 0.43);
    post(0x226361, x, 1.28, z, 1.35, 1.32);
    for (const y of [h * 0.71, h * 0.77]) post(signal, x, y, z, 0.862, 0.82);
    box(white, x, h, z - 0.53, 1.98, 1.74, 4.47);
    box(teal, x, h, z - 2.32, 2, 1.36, 0.59);
    post(beamSteel, x, h, z + 1.86, 0.65, 1.05, half);
    const rotorMesh = rotor(() => {
      box(white, 0, 0, 0.02, 0.98, 0.98, 1.29, 0, 0, 0, eye);
      for (let j = 0; j < 3; j++) {
        const a = (j * 2 * Math.PI) / 3;
        const p = (distance, rake) => [
          distance * Math.cos(a) - rake * Math.sin(a),
          distance * Math.sin(a) + rake * Math.cos(a),
          distance * 0.026,
        ];
        beam(white, p(0.57, 0), p(3.6, 0.03), 0.77, 0.48);
        beam(white, p(3.51, 0.03), p(8, -0.16), 1.02, 0.23);
        beam(white, p(7.94, -0.16), p(11.86, -0.39), 0.67, 0.18);
        beam(signal, p(11.79, -0.39), p(13.2, -0.55), 0.52, 0.17);
        beam(white, p(13.16, -0.55), p(14.04, -0.67), 0.394, 0.16);
      }
    });
    rotorMesh.position.set(x, h, z + 2.53);
    rotorMesh.rotation.z = rnd() * Math.PI;
    rotorMesh.scale.setScalar(h / 30);
    rotors.push(rotorMesh);
    shadowLine(x, z, 0, x, z, h, 1.32);
  }
  function aerial(x, z, h) {
    const width = (k) => 2.18 - (k * 1.78) / 8;
    for (let j = 0; j < 8; j++) {
      const span = width(j),
        upper = width(j + 1),
        y = (j * h) / 8,
        top = ((j + 1) * h) / 8;
      const paint = j % 2 === 0 ? chalk : signal;
      for (const i of sides)
        for (const k of sides) {
          const start = [x + i * span, y, z + k * span];
          beam(paint, start, [x + i * upper, top, z + k * upper], 0.2);
          beam(paint, start, [x - i * upper, top, z + k * upper], 0.108);
          beam(paint, start, [x + i * upper, top, z - k * upper], 0.108);
        }
      box(dark, x, top, z, 2 * upper + 0.49, 0.14, 2 * upper + 0.49);
    }
    post(white, x, h + 1.74, z, 0.102, 3.4);
    post(signal, x, h + 3.65, z, 0.195, 0.41);
    for (const i of sides) {
      post(0xaaa79d, x + i * 1.14, h - 3.76, z, 0.95, 0.74, half);
      post(chalk, x + i * 1.14, h - 3.76, z + 0.39, 0.89, 0.1, half);
      box(white, x + i * 0.84, h - 0.65, z, 0.39, 2.41, 0.33);
    }
  }
  for (const { x, z, w, d, h, type } of solids) {
    if (!['palm', 'guide', 'wind', 'mast'].includes(type)) shade(x, z, w, d, h);
    switch (type) {
      case 'freight':
        for (let i = 0; i < h / 2.8; i++)
          for (let k = 0; k < (w > 5 ? 2 : 1); k++) {
            const xx = x + (w > 5 ? ((k - 0.5) * w) / 2 : 0);
            if (i === 0)
              freight(xx, z, w > 5 ? w / 2 : w, d, 2.8, k ? teal : x < 0 ? 0xb59b74 : signal);
            else {
              box(k ? 0xb36442 : teal, xx, 4.18, z, w / 2 - 0.13, 2.74, d);
              for (const j of sides) {
                box(dark, xx + j * (w / 4 - 0.09), 4.18, z + d / 2, 0.16, 2.76, 0.17);
                box(0x9aaca5, xx + j * 0.52, 4.18, z + d / 2, 0.064, 2.51, 0.092);
                box(dark, xx, 4.18 + j * 1.31, z + d / 2, w / 2, 0.12, 0.12);
              }
            }
          }
        break;
      case 'watch':
        watch(x, z, w, d, h);
        break;
      case 'hangar':
      case 'relay':
      case 'bunk':
        shed(x, z, w, d, h, type);
        break;
      case 'tank':
        tank(x, z, h);
        break;
      case 'fuel':
        for (const s of sides)
          for (const t of sides) box(teal, x + s * 3.12, h / 2, z + t * 4.44, 0.33, h, 0.34);
        box(teal, x, h, z, w, 0.52, d);
        box(brass, x, h + 0.01, z, w + 0.08, 0.16, d + 0.08);
        for (const j of [-3, 0, 3]) {
          box(0xb8aa8c, x, 0.2, z + j, 6.89, 0.4, 2.77);
          for (const t of sides) {
            const xx = x + t * 2.14;
            box(signal, xx, 1.08, z + j, 1.39, 1.64, 1.57);
            box(chalk, xx, 1.68, z + j, 1.45, 0.86, 1.64);
            box(dark, xx + t * 0.728, 1.74, z + j, 0.082, 0.42, 1.07);
            box(0x7cb9ad, xx + t * 0.771, 1.76, z + j, 0.028, 0.21, 0.81);
            box(teal, xx, 2.18, z + j, 1.51, 0.21, 1.69);
            for (let i = 0; i < 3; i++)
              box(dark, xx + t * 0.71, 0.75 + i * 0.12, z + j, 0.064, 0.042, 0.87);
            cable(dark, [xx - 0.51, 1.94, z + j + 0.9], [xx + 0.5, 1.67, z + j + 0.9], 1.27, 0.066);
            box(chalk, xx, 1.04, z + j + 0.805, 0.79, 0.14, 0.043);
          }
          box(beamSteel, x, 1.26, z + j, 2.95, 1.82, 1.47);
          box(chalk, x, 3.28, z + j, 4, 0.16, 0.34);
        }
        sign('补 给 营 地', 'FUEL   01', x, h + 0.64, z + 5.61, w, 1.14, '#984622');
        break;
      case 'gate':
        box(dark, x, h * 0.5, z, w, h, d);
        for (let y = 0.6; y < 2.7; y += 0.46) box(brass, x, y, z, w + 0.05, 0.22, d + 0.05);
        box(0x90836b, x, 0.35, z, w + 0.15, 0.7, d + 0.15);
        break;
      case 'wind':
        turbine(x, z, h);
        break;
      case 'mast':
        aerial(x, z, h);
        break;
      case 'dish':
        post(dark, x, 1.9, z, 0.69, 3.8);
        post(chalk, x, 0.4, z, 2.51, 0.8);
        box(beamSteel, x, 3.56, z, 2.4, 1.2, 1.82);
        box(white, x, 5.5, z, 4.9, 3.3, 4.9, 0, -0.42, 0.46, dish);
        for (const i of sides)
          beam(dark, [x + i * 2.6, 5.96, z + 0.31], [x + 2.17, 9.7, z + 1.98], 0.079);
        box(0xc98951, x + 2.17, 9.7, z + 1.98, 0.61, 0.4, 0.58);
        break;
    }
  }
  for (const [z, height, label, second, w] of [
    [493, 6.3, '赤 峡 公 路', 'R–06   ↑', 16.4],
    [15, 7.15, '货 场 入 口', 'PORT  03', 18.2],
  ]) {
    const x = roadX(z);
    box(dark, x, height, z, w + 1.52, 0.55, 0.81);
    box(brass, x, height - 0.08, z, w + 1.56, 0.13, 0.84);
    for (const i of sides)
      beam(
        beamSteel,
        [x + i * w * 0.5, height - 1.89, z],
        [x + i * (w * 0.5 - 2.22), height, z],
        0.31,
      );
    sign(label, second, x, height + 0.16, z + 0.51, w * 0.71, 1.66);
    shadowLine(x - w * 0.5, z, height, x + w * 0.5, z, height, 0.89);
    for (const i of [-3.9, 0, 3.9]) {
      box(beamSteel, x + i, height + 1.19, z + 0.61, 0.104, 0.14, 1.37);
      box(dark, x + i, height + 1.19, z + 1.31, 0.94, 0.25, 0.38);
      box(white, x + i, height + 1.06, z + 1.31, 0.78, 0.02, 0.33);
    }
  }
}
