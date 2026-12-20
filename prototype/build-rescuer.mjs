// Offline source for the D01 rig. See docs/首关写实美术方案.md for CC0 inputs.
import * as T from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
const unzip = (name) =>
  execFileSync('unzip', ['-p', 'artifacts/visual/makehuman.zip', '*/' + name], {
    encoding: 'utf8',
    maxBuffer: 8e6,
  }).split('\n');
let seed = 567;
function rand() {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const V = (...xyz) => new T.Vector3(...xyz),
  pi = Math.PI;
const root = new T.Group(),
  bones = [],
  bind = {},
  index = {};
function joint(name, parent, x, y, z) {
  const b = new T.Bone();
  b.name = name;
  bind[name] = V(x, y, z);
  b.position.copy(bind[name]);
  if (parent) b.position.sub(bind[parent]);
  (parent ? bones[index[parent]] : root).add(b);
  index[name] = bones.length;
  bones.push(b);
}
joint('Hips', null, 0, 0.936, 0);
joint('Chest', 'Hips', 0, 1.06, 0);
joint('Head', 'Chest', 0, 1.557, -0.032);
joint('Carry', 'Chest', -0.112, 1.32, 0.386);
for (const s of [-1, 1]) {
  const k = s < 0 ? 'L' : 'R';
  joint(k + 'Thigh', 'Hips', s * 0.101, 0.936, 0);
  joint(k + 'Shin', k + 'Thigh', s * 0.113, 0.525, -0.015);
  joint(k + 'Foot', k + 'Shin', s * 0.12, 0.108, 0);
  joint(k + 'Arm', 'Chest', s * 0.201, 1.445, 0);
  joint(k + 'Elbow', k + 'Arm', s * 0.253, 1.137, 0);
}
root.updateMatrixWorld(true);
const skeleton = new T.Skeleton(bones),
  batches = {};
function add(mat, part, shape, color, shading, weight) {
  const g = (batches[mat] ??= {
    positions: [],
    uv: [],
    colors: [],
    bones: [],
    weights: [],
    indices: [],
  });
  const start = g.positions.length / 3,
    a = shape.attributes,
    p = V(),
    base = new T.Color(color);
  for (let i = 0; i < a.position.count; i++) {
    p.fromBufferAttribute(a.position, i);
    let [second, t] = weight ? weight(p) : [part, 0];
    g.positions.push(...p.toArray());
    g.bones.push(index[part], index[second], 0, 0);
    g.weights.push(1 - t, t, 0, 0);
    g.uv.push(a.uv.getX(i), a.uv.getY(i));
    g.colors.push(
      ...base
        .clone()
        .multiplyScalar(shading ? shading(p, i) : 1)
        .toArray(),
    );
  }
  for (let i = 0; i < (shape.index?.count ?? a.position.count); i++)
    g.indices.push(start + (shape.index?.getX(i) ?? i));
}
function box(mat, part, color, x, y, z, w, h, d, angle = 0, r = 0.006) {
  add(mat, part, new RoundedBoxGeometry(w, h, d, 1, r).rotateZ(angle).translate(x, y, z), color);
}
function ball(mat, part, color, x, y, z, w, h, d) {
  add(mat, part, new T.SphereGeometry(1, 14, 10).scale(w, h, d).translate(x, y, z), color);
}
// Loft cloth around measured cross sections. Blend at elbows, knees and waist.
function cloth(mat, part, color, x, z, rings, wrinkle, weight) {
  const n = 24,
    points = [],
    uv = [],
    faces = [],
    shades = [];
  for (let j = 0; j < rings.length; j++) {
    const [y, w, d, dx = 0, dz = 0] = rings[j];
    for (let i = 0; i <= n; i++) {
      const a = (2 * pi * i) / n,
        u = i + j * (n + 1),
        fold = Math.sin(86 * y + 3 * a + Math.sin(5 * a - y * 22));
      const f =
        1 + wrinkle * (0.52 * fold + 0.25 * Math.sin(a * 7 + 13 * y) + 0.32 * (rand() - 0.5));
      const wave = wrinkle * 0.058 * Math.sin(2 * a + 12 * y);
      points.push(x + dx + w * f * Math.sin(a), y + wave, z + dz + d * f * Math.cos(a));
      shades.push(0.87 + wrinkle * (1.5 * fold + rand() - 0.7));
      uv.push(i / n, y);
      if (i < n && j) faces.push(u - n - 1, u - n, u, u - n, u + 1, u);
    }
  }
  const shape = new T.BufferGeometry();
  shape.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  shape.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  shape.setIndex(faces);
  add(mat, part, shape, color, (_, i) => shades[i], weight);
}
const ramp = (part, lo, hi) => (p) => [part, T.MathUtils.smoothstep(p.y, lo, hi)];
const canvas = 0x766344,
  trim = 0x46382c,
  black = 0x23201b,
  ash = 0xb49b74;
cloth(
  'Jacket',
  'Hips',
  0xffffff,
  0,
  0,
  [
    [0.849, 0.04, 0.07],
    [0.855, 0.18, 0.133],
    [0.866, 0.198, 0.153],
    [0.885, 0.203, 0.15],
    [0.91, 0.197, 0.147],
    [0.95, 0.19, 0.144],
    [0.973, 0.195, 0.153],
    [1.012, 0.18, 0.134],
    [1.043, 0.177, 0.131],
    [1.06, 0.174, 0.136],
    [1.09, 0.186, 0.143],
    [1.13, 0.174, 0.136],
    [1.19, 0.18, 0.135],
    [1.245, 0.192, 0.143],
    [1.31, 0.206, 0.155],
    [1.38, 0.219, 0.14],
    [1.433, 0.246, 0.119],
    [1.477, 0.234, 0.097],
    [1.506, 0.156, 0.083],
    [1.53, 0.069, 0.062],
  ],
  0.067,
  ramp('Chest', 0.98, 1.16),
);
cloth(
  'Kit',
  'Chest',
  0x934731,
  0,
  -0.017,
  [
    [1.423, 0.065, 0.072],
    [1.464, 0.147, 0.135],
    [1.485, 0.153, 0.133],
    [1.504, 0.139, 0.136],
    [1.524, 0.129, 0.117],
    [1.545, 0.134, 0.12],
    [1.566, 0.115, 0.11],
    [1.577, 0.103, 0.105],
    [1.589, 0.081, 0.086],
    [1.592, 0.064, 0.059],
  ],
  0.145,
);
cloth(
  'Kit',
  'Hips',
  0x514635,
  0,
  0,
  [
    [0.774, 0.065, 0.075],
    [0.796, 0.164, 0.121],
    [0.86, 0.184, 0.135],
    [0.936, 0.185, 0.13],
    [0.96, 0.14, 0.1],
  ],
  0.05,
);
for (const s of [-1, 1]) {
  const k = s < 0 ? 'L' : 'R',
    arm = k + 'Arm',
    leg = k + 'Thigh',
    foot = k + 'Foot';
  cloth(
    'Jacket',
    k + 'Elbow',
    0xffffff,
    s * 0.255,
    0,
    [
      [0.848, 0.044, 0.044],
      [0.856, 0.054, 0.059],
      [0.902, 0.052, 0.062],
      [0.917, 0.065, 0.067],
      [0.942, 0.071, 0.075],
      [0.963, 0.064, 0.069],
      [0.992, 0.071, 0.077],
      [1.03, 0.067, 0.078],
      [1.075, 0.074, 0.08],
      [1.101, 0.068, 0.07],
      [1.133, 0.065, 0.076],
      [1.161, 0.073, 0.071],
      [1.195, 0.069, 0.078],
      [1.242, 0.078, 0.083, -s * 0.008],
      [1.33, 0.083, 0.091, -s * 0.019],
      [1.39, 0.088, 0.102, -s * 0.036],
      [1.44, 0.084, 0.092, -s * 0.05],
      [1.475, 0.061, 0.073, -s * 0.06],
      [1.491, 0.035, 0.04, -s * 0.07],
      [1.492, 0.001, 0.001, -s * 0.07],
    ],
    0.095,
    ramp(arm, 1.075, 1.198),
  );
  box('Jacket', arm, 0xe8e6dc, s * 0.301, 1.302, 0, 0.031, 0.134, 0.116, -s * 0.18, 0.013);
  box('Kit', arm, trim, s * 0.315, 1.337, 0, 0.014, 0.035, 0.105, -s * 0.18);
  cloth(
    'Kit',
    k + 'Shin',
    0x655945,
    s * 0.114,
    0,
    [
      [0.141, 0.057, 0.065],
      [0.171, 0.066, 0.076],
      [0.198, 0.075, 0.08],
      [0.219, 0.079, 0.084],
      [0.231, 0.065, 0.073],
      [0.25, 0.079, 0.08],
      [0.282, 0.073, 0.077],
      [0.315, 0.076, 0.087],
      [0.39, 0.079, 0.092],
      [0.45, 0.076, 0.082],
      [0.479, 0.073, 0.09],
      [0.503, 0.083, 0.086, 0, -0.013],
      [0.522, 0.085, 0.092, 0, -0.014],
      [0.545, 0.081, 0.09, 0, -0.016],
      [0.57, 0.077, 0.086],
      [0.609, 0.083, 0.094],
      [0.65, 0.09, 0.099],
      [0.69, 0.092, 0.107],
      [0.725, 0.098, 0.11],
      [0.78, 0.105, 0.119, -s * 0.014],
      [0.85, 0.108, 0.124, -s * 0.025],
      [0.92, 0.089, 0.11, -s * 0.025],
      [0.938, 0.06, 0.069, -s * 0.025],
    ],
    0.105,
    ramp(leg, 0.465, 0.596),
  );
  box('Kit', leg, 0x645644, s * 0.204, 0.708, 0.006, 0.045, 0.146, 0.151, 0, 0.018);
  box('Kit', leg, 0x84735a, s * 0.213, 0.766, 0.006, 0.042, 0.044, 0.165);
  box('Kit', foot, black, s * 0.12, 0.024, -0.054, 0.136, 0.046, 0.29, 0, 0.022);
  box('Kit', foot, trim, s * 0.12, 0.071, -0.061, 0.135, 0.093, 0.263, 0, 0.044);
  cloth(
    'Kit',
    foot,
    trim,
    s * 0.12,
    0,
    [
      [0.05, 0.06, 0.072],
      [0.11, 0.071, 0.087],
      [0.143, 0.068, 0.082],
      [0.173, 0.067, 0.078],
      [0.184, 0.072, 0.082],
      [0.197, 0.068, 0.074],
    ],
    0.04,
  );
  for (let n = 0; n < 5; n++)
    box(
      'Kit',
      foot,
      ash,
      s * 0.12,
      0.106 + 0.013 * n,
      -0.104 + 0.006 * n,
      0.077,
      0.006,
      0.012,
      n % 2 ? 0.08 : -0.08,
    );
}
// Keep the original face and hand topology and UV seams, discard the hidden body and helpers.
const vertices = [],
  uvs = [],
  faces = [];
for (const line of unzip('3dobjs/base.obj')) {
  const [code, ...data] = line.trim().split(/\s+/);
  if (code === 'g' && data[0] !== 'body') break;
  if (code === 'v') vertices.push(V(...data.map(Number)));
  if (code === 'vt') uvs.push(data.map(Number));
  if (code === 'f') faces.push(data.map((pair) => pair.split('/').map((n) => n - 1)));
}
for (const line of unzip('macrodetails/asian-male-young.target')) {
  if (!/^\d/.test(line)) continue;
  const [i, ...delta] = line.split(/\s+/).map(Number);
  vertices[i].add(V(...delta));
}
function anatomy(part, test, convert) {
  const pos = [],
    uv = [],
    idx = [],
    known = new Map();
  for (const face of faces) {
    if (!face.every(([i]) => test(vertices[i]))) continue;
    const f = face.map(([i, u]) => {
      const key = i + '-' + u;
      if (!known.has(key)) {
        known.set(key, pos.length / 3);
        pos.push(...convert(vertices[i].clone()).toArray());
        uv.push(uvs[u][0], 1 - uvs[u][1]);
      }
      return known.get(key);
    });
    for (let i = 2; i < f.length; i++) idx.push(f[0], f[i - 1], f[i]);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  add('Skin', part, g, 0xffffff, (p) => (part === 'Head' && p.y < 1.63 && p.z < -0.118 ? 0.68 : 1));
}
anatomy(
  'Head',
  (p) => p.y > 5.21,
  (p) =>
    p
      .multiplyScalar(0.108)
      .add(V(0, 0.936, -0.01))
      .applyAxisAngle(V(0, 1, 0), pi),
);
for (const s of [-1, 1]) {
  const wrist = V(4.32 * s, 2.02, 1.47),
    q = new T.Quaternion().setFromUnitVectors(V(s * 0.85, -0.86, 1.37).normalize(), V(0, -1, 0));
  anatomy(
    (s < 0 ? 'L' : 'R') + 'Elbow',
    (p) => s * p.x > 4.02 && p.z > 1.05,
    (p) =>
      p
        .sub(wrist)
        .applyQuaternion(q)
        .multiplyScalar(0.099)
        .add(V(s * 0.257, 0.854, 0)),
  );
  ball('Kit', 'Head', 0xada292, s * 0.033, 1.693, -0.127, 0.013, 0.012, 0.013);
  ball('Kit', 'Head', 0x271912, s * 0.033, 1.693, -0.138, 0.006, 0.006, 0.004);
}
// Short, irregular crop, graded at the nape.
for (let i = 0; i < 540; i++) {
  const a = rand() * pi * 2,
    t = (1.42 + 0.51 * Math.cos(a) + rand() * 0.16) * Math.sqrt(rand());
  const x = 0.092 * Math.sin(t) * Math.sin(a),
    z = 0.114 * Math.sin(t) * Math.cos(a) - 0.033,
    y = 1.71 + 0.116 * Math.cos(t);
  const g = new T.ConeGeometry(0.012 + rand() * 0.007, 0.017 + rand() * 0.019, 4);
  g.rotateZ(-x * 7 - 0.36)
    .rotateX((z + 0.03) * 10)
    .translate(x, y, z);
  add('Kit', 'Head', g, [0x32271e, 0x271d18, 0x201b15, 0x44342a][i % 4]);
}
ball('Kit', 'Head', 0x241a16, 0, 1.745, -0.028, 0.091, 0.088, 0.109);
ball('Kit', 'Head', 0x2c211b, 0, 1.705, 0.022, 0.084, 0.098, 0.064);
const pack = (...args) => box('Pack', 'Chest', ...args);
cloth(
  'Pack',
  'Chest',
  canvas,
  0,
  0.201,
  [
    [0.914, 0.108, 0.047],
    [0.939, 0.168, 0.082],
    [0.983, 0.179, 0.097],
    [1.08, 0.181, 0.107],
    [1.121, 0.172, 0.1],
    [1.194, 0.179, 0.111],
    [1.306, 0.174, 0.107],
    [1.35, 0.176, 0.102],
    [1.398, 0.168, 0.1],
    [1.43, 0.146, 0.077],
    [1.449, 0.097, 0.047],
    [1.451, 0.008, 0.01],
  ],
  0.08,
);
for (const s of [-1, 1]) {
  pack(trim, s * 0.15, 1.477, 0.01, 0.058, 0.053, 0.247, s * 0.18, 0.023);
  for (const sign of [-1, 1])
    pack(trim, s * 0.15, 1.29, sign * 0.13, 0.057, 0.422, 0.046, -s * 0.108, 0.018);
  pack(canvas, s * 0.165, 1.083, 0.215, 0.091, 0.208, 0.156, 0, 0.033);
  pack(trim, s * 0.163, 1.166, 0.22, 0.105, 0.047, 0.169, 0, 0.016);
  pack(trim, s * 0.143, 1.216, 0.289, 0.035, 0.437, 0.022, -s * 0.094);
  for (const y of [1.015, 1.253, 1.35]) {
    pack(trim, s * 0.126, y, 0.319, 0.153, 0.032, 0.018, s * 0.25);
    pack(black, s * 0.135, y + 0.003, 0.333, 0.039, 0.046, 0.014, s * 0.25);
    pack(ash, s * 0.135, y + 0.003, 0.34, 0.021, 0.026, 0.005, s * 0.25);
  }
}
pack(trim, 0.02, 1.17, 0.297, 0.226, 0.29, 0.094, 0.04, 0.046);
pack(canvas, 0.02, 1.161, 0.32, 0.215, 0.268, 0.08, 0.04, 0.032);
for (let i = 0; i < 4; i++)
  pack(0x514530, 0.028, 1.081 + i * 0.046, 0.36, 0.193, 0.026, 0.01, 0.04);
pack(canvas, 0, 1.36, 0.277, 0.278, 0.109, 0.111, 0.035, 0.043);
pack(trim, 0, 1.395, 0.272, 0.235, 0.018, 0.123);
pack(0xe97525, 0.164, 1.302, 0.343, 0.024, 0.154, 0.009, 0.196);
pack(0xe49546, 0.162, 1.355, 0.345, 0.026, 0.017, 0.01, 0.196);
// Rifle is a separate skinned mesh. Local axis follows the sling on the left side of the pack.
const gun = (g, color) =>
  add('Rifle', 'Carry', g.rotateZ(-0.206).translate(-0.112, 1.32, 0.386), color);
const plate = (x, y, w, h, d, c, angle = 0) =>
  gun(new RoundedBoxGeometry(w, h, d, 1, 0.005).rotateZ(angle).translate(x, y, 0), c);
const tube = (x, y, r, h, c) => gun(new T.CylinderGeometry(r, r, h, 14).translate(x, y, 0), c);
const steel = 0x393636,
  graphite = 0x242323,
  walnut = 0x906846;
plate(0, 0, 0.066, 0.29, 0.059, steel);
plate(0.018, -0.051, 0.052, 0.11, 0.061, walnut);
plate(0.004, -0.157, 0.043, 0.099, 0.046, walnut, -0.4);
plate(-0.014, -0.303, 0.081, 0.221, 0.055, walnut, 0.055);
plate(-0.009, -0.404, 0.108, 0.026, 0.059, graphite);
plate(-0.046, -0.077, 0.074, 0.039, 0.042, steel, 0.15);
plate(0.008, 0.206, 0.061, 0.191, 0.056, walnut);
tube(0, 0.419, 0.013, 0.253, steel);
tube(0, 0.528, 0.019, 0.087, graphite);
tube(0, 0.314, 0.018, 0.037, graphite);
for (let n = 0; n < 8; n++) plate(0.004, 0.154 + 0.017 * n, 0.051, 0.007, 0.058, graphite);
for (const y of [0.121, -0.012]) plate(0.042, y, 0.078, 0.017, 0.032, steel);
tube(0.081, 0.048, 0.021, 0.227, graphite);
for (const y of [-0.06, 0.145, 0.166, 0.111, 0.022]) tube(0.081, y, 0.027, 0.022, steel);
tube(0.081, 0.183, 0.026, 0.006, 0xb98c57);
plate(0.004, -0.281, 0.088, 0.037, 0.068, trim);
plate(0.009, 0.234, 0.069, 0.029, 0.069, trim);
for (const [name, data] of Object.entries(batches)) {
  const g = new T.BufferGeometry();
  for (const [attr, values, size] of [
    ['position', data.positions, 3],
    ['uv', data.uv, 2],
    ['color', data.colors, 3],
    ['skinWeight', data.weights, 4],
  ])
    g.setAttribute(attr, new T.Float32BufferAttribute(values, size));
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(data.bones, 4));
  g.setIndex(data.indices);
  g.computeVertexNormals();
  const mat = new T.MeshStandardMaterial({
    name,
    vertexColors: true,
    color: name === 'Jacket' ? 0x67624c : 0xffffff,
    roughness: name === 'Rifle' ? 0.48 : 0.89,
    metalness: name === 'Rifle' ? 0.52 : 0,
  });
  const m = new T.SkinnedMesh(g, mat);
  m.name = name;
  m.bind(skeleton);
  root.add(m);
}
// Independent clips allow transitions between walking, running, vaulting and cover.
const animations = [];
for (const [name, seconds, pose, speed] of [
  ['Idle', 3, 0, 0],
  ['Walk', 1, 0, 0.52],
  ['Run', 0.63, 0, 1],
  ['Crouch', 2, 1, 0],
  ['Sneak', 0.84, 1, 0.57],
  ['Prone', 2, 2, 0],
  ['Crawl', 1, 2, 0.55],
  ['Vault', 0.42, 3, 0],
  ['Aim', 1, 0, 0],
]) {
  const times = Array.from({ length: 25 }, (_, i) => (i * seconds) / 24),
    tracks = [],
    low = pose === 1,
    down = pose === 2,
    over = pose === 3;
  function rotate(joint, fn) {
    tracks.push(
      new T.QuaternionKeyframeTrack(
        joint + '.quaternion',
        times,
        times.flatMap((t) =>
          new T.Quaternion().setFromEuler(new T.Euler(...fn((t / seconds) * 2 * pi))).toArray(),
        ),
      ),
    );
  }
  const height = [0.936, 0.67, 0.22, 0.736][pose];
  tracks.push(
    new T.VectorKeyframeTrack(
      'Hips.position',
      times,
      times.flatMap((t) => {
        const a = (t / seconds) * 2 * pi;
        return [
          0.023 * speed * Math.cos(a),
          height - speed * 0.048 * Math.cos(2 * a) - speed * 0.036 + 0.004 * Math.sin(a),
          0,
        ];
      }),
    ),
  );
  rotate('Chest', (a) => [
    down ? -1.52 : over ? -0.81 : low ? -0.48 : -0.064 - speed * 0.27 + 0.021 * Math.sin(a),
    speed * 0.173 * Math.cos(a),
    0.04 * speed * Math.sin(a),
  ]);
  rotate('Head', (a) => [down ? 1.06 : low ? 0.34 : 0.052 + speed * 0.19, -0.07 * Math.sin(a), 0]);
  for (const s of [-1, 1]) {
    const k = s < 0 ? 'L' : 'R',
      swing = (a) => speed * Math.cos(a) * s,
      bend = (a) => speed * Math.max(0, s * Math.sin(a));
    rotate(k + 'Thigh', (a) => [
      down
        ? -1.48 + 0.35 * swing(a)
        : over
          ? s > 0
            ? 1.55
            : 0.15
          : low
            ? 0.975 + 0.68 * swing(a)
            : 0.24 * speed + 0.837 * swing(a) + 0.37 * bend(a),
      0,
      down ? s * 0.18 : s * 0.033,
    ]);
    rotate(k + 'Shin', (a) => [
      down
        ? -0.05 - 0.56 * bend(a)
        : over
          ? -1.14
          : (low ? -1.694 : -0.018) - speed * 0.335 - bend(a) * 1.04,
      0,
      0,
    ]);
    rotate(k + 'Foot', (a) => [
      down ? -0.93 : low ? 0.719 : 0.018 + 0.116 * speed - 0.56 * swing(a),
      0,
      0,
    ]);
    rotate(k + 'Arm', (a) => [
      down
        ? 1.44 - 0.62 * swing(a)
        : over
          ? 1.34
          : name === 'Aim'
            ? 0.95
            : -0.14 - 0.68 * swing(a) - speed * 0.156,
      0,
      s * (down ? 0.66 : 0.081 + speed * 0.074),
    ]);
    rotate(k + 'Elbow', (a) => [
      down ? 1.43 : over ? 0.62 : name === 'Aim' ? 1.26 : 0.34 + speed * 0.9 - 0.2 * swing(a),
      0,
      0,
    ]);
  }
  animations.push(new T.AnimationClip(name, seconds, tracks));
}
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
const glb = await new GLTFExporter().parseAsync(root, { binary: true, animations });
writeFileSync('prototype/wwwroot/art/rescuer.glb', Buffer.from(glb));
console.log(glb.byteLength, 'bytes', bones.length, 'bones', animations.length, 'clips');
