import * as T from './three.js';

const pi = Math.PI;
const V = (x, y, z) => new T.Vector3(x, y, z);

// Bind-space measurements in mm. All ornaments share the actor's existing
// palette. Only the silhouette is indexed in the far mesh.
export function portraitDetail(root, levels, boss) {
  const skin = root.getObjectByName('Skin');
  const bones = skin.skeleton.bones;
  const head = bones.indexOf(root.getObjectByName('Head'));
  const chest = bones.indexOf(root.getObjectByName('Chest'));
  const positions = [],
    colors = [],
    joints = [],
    weights = [],
    faces = [],
    far = [];
  let joint = head;
  function add(g, paint, coarse = false) {
    const base = positions.length / 3,
      p = g.attributes.position;
    const shade = new T.Color();
    for (let i = 0; i < p.count; i++) {
      positions.push(p.getX(i) * 0.001, p.getY(i) * 0.001, p.getZ(i) * 0.001);
      if (typeof paint === 'function') paint(shade, i);
      else shade.set(paint);
      colors.push(shade.r, shade.g, shade.b);
      joints.push(joint, 0, 0, 0);
      weights.push(1, 0, 0, 0);
    }
    for (const i of g.index.array) faces.push(base + i);
    if (coarse === true) for (const i of g.index.array) far.push(base + i);
    else if (coarse) for (const i of coarse) far.push(base + i);
  }
  function oval(c, x, y, z, w, h, d, coarse = false, n = 10, a = 0) {
    add(
      new T.SphereGeometry(1, n, Math.max(4, n / 2)).scale(w, h, d).rotateZ(a).translate(x, y, z),
      c,
      coarse,
    );
  }
  function ribbon(c, points, w, h, mode = 0, coarse = false) {
    const curve = new T.CatmullRomCurve3(points.map((p) => V(...p)));
    const count = points.length * 2;
    const pos = [],
      idx = [],
      reduced = [];
    for (let i = 0; i <= count; i++) {
      const f = i / count,
        p = curve.getPoint(f),
        t = curve.getTangent(f);
      const normal = mode === 0 ? V(0, 0, -1) : mode === 1 ? V(1, 0, 0) : V(0, 1, 0);
      const side = t.clone().cross(normal).normalize();
      const up = side.clone().cross(t).normalize();
      const profile = (0.15 + 0.85 * Math.sin(pi * f) ** 0.53) * (1 - f ** 6);
      for (let j = 0; j < 6; j++) {
        const q = p
          .clone()
          .addScaledVector(side, w * Math.cos((j * pi) / 3) * profile)
          .addScaledVector(up, h * Math.sin((j * pi) / 3) * profile);
        pos.push(q.x, q.y, q.z);
        if (i) {
          const a = (i - 1) * 6 + j,
            b = (i - 1) * 6 + ((j + 1) % 6);
          idx.push(a, a + 6, b, b, a + 6, b + 6);
          if (coarse && i % 2 === 0 && j % 2 === 0) {
            const m = (i - 2) * 6 + j,
              n = (i - 2) * 6 + ((j + 2) % 6);
            reduced.push(m, m + 12, n, n, m + 12, n + 12);
          }
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    add(g, c, reduced);
  }
  const hair = boss ? 0x211e20 : 0x2a1b1c;
  const hairLight = boss ? 0x918681 : 0x795438;
  const tint = new T.Color(hairLight);
  const points = [],
    idx = [],
    lod = [],
    brightness = [];
  const cols = 72,
    rows = 12;
  const grid = (i, j) => j * cols + ((i + cols) % cols);
  function quad(dst, i, j, s, t = s) {
    const a = grid(i, j),
      b = grid(i + s, j);
    dst.push(a, b, b + cols * t, a, b + cols * t, a + cols * t);
  }
  for (let j = 0; j <= rows; j++)
    for (let i = 0; i < cols; i++) {
      const f = j / rows,
        a = (i * pi * 2) / cols;
      const forward = Math.cos(a),
        side = Math.sin(a);
      const line = boss
        ? 1.5 -
          (0.61 + 0.093 * forward) * forward +
          0.045 * Math.sin(4 * a + 0.22) +
          0.045 * Math.cos(6 * a)
        : 1.72 -
          (0.73 + 0.124 * forward) * forward +
          0.03 * Math.sin(4 * a + 0.22) +
          0.064 * Math.cos(6 * a);
      const b = f * line;
      const u = Math.sin(b);
      const sweep = boss ? 0.256 : 0.57;
      const theta = a + (1 - f) ** 1.38 * sweep;
      const wave = Math.sin(25 * a + 0.85 * Math.cos(5 * f));
      let x = ((boss ? 99 : 94) + 0.76 * wave) * Math.sin(theta) * u;
      let y = 1690 + (boss ? 135 : 143) * Math.cos(b);
      let z = (boss ? -29 : -37) - ((boss ? 132 : 125) + 0.74 * wave) * Math.cos(theta) * u;
      // Taper the back of the hair into the nape.
      const nape =
        T.MathUtils.smoothstep(f, 0.77, 1) * T.MathUtils.smoothstep(-forward, 0.07, 0.67);
      z -= (boss ? 26 : 17) * nape;
      x *= 1 - 0.17 * nape;
      const temple =
        T.MathUtils.smoothstep(f, 0.78, 1) * T.MathUtils.smoothstep(forward, 0.38, 0.9);
      z += (boss ? 13 : 5) * temple;
      if (!boss) {
        x -= 12 * Math.cos(b);
        y += 9 * Math.max(0, -side) * u;
      }
      points.push(x, y, z);
      const silver = boss ? 0.27 * Math.sin(a) ** 4 * f ** 3 : 0;
      brightness.push(
        0.048 + 0.056 * wave + 0.106 * Math.sin(7 * a) ** 2 + 0.047 * Math.cos(b) + silver,
      );
      if (j < rows) quad(idx, i, j, 1);
      if (j % 2 === 0 && i % 4 === 0 && j < rows) quad(lod, i, j, 4, 2);
    }
  // Turn the hairline inwards to keep the temples closed from below.
  for (let i = 0; i < cols; i++) {
    const j = grid(i, rows) * 3;
    points.push(points[j] * 0.66, points[j + 1] * 0.8 + 338, (points[j + 2] + 30) * 0.64 - 30);
    brightness.push(0.014);
    quad(idx, i, rows, 1);
    if (i % 4 === 0) {
      const a = grid(i, rows),
        b = grid(i + 4, rows);
      lod.push(a, b, b + cols, a, b + cols, a + cols);
    }
  }
  const scalp = new T.BufferGeometry();
  scalp.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  scalp.setIndex(idx);
  add(scalp, (c, i) => c.set(hair).lerp(tint, brightness[i]), lod);
  for (const s of [-1, 1]) {
    const x = boss ? 36 : 33,
      y = boss ? 1693 : 1692,
      z = boss ? -121 : -120;
    oval(0xcab9a9, s * x, y, z, 16.5, 8, 10.1, false, 16);
    oval(0x291d1b, s * x, y + 0.8, z - 9.5, 5.75, 5.8, 1.2, false, 14);
    oval(boss ? 0x584332 : 0x644124, s * x, y, z - 10, 4.95, 5.05, 1.05, false, 12);
    oval(0x120e0c, s * x, y + 0.5, z - 11, 2.8, 3.1, 0.6, false, 10);
    oval(0xfff4dc, s * x + 1.6, y + 2.6, z - 11.6, 0.91, 0.78, 0.38, false, 6);
    const brow = boss
      ? [
          [17, 1704, -140],
          [24, 1705, -141],
          [42, 1713, -136],
          [55, 1712, -126],
          [65, 1704, -112],
        ]
      : [
          [15, 1712, -138],
          [27, 1713, -137],
          [43, 1715, -132],
          [53, 1713, -124],
          [60, 1708, -117],
        ];
    ribbon(
      boss ? hair : 0x492e27,
      brow.map(([x, y, z]) => [s * x, y, z]),
      boss ? 3.62 : 1.96,
      1.54,
      0,
      true,
    );
  }
  if (!boss) {
    oval(0x37221e, 0, 1760, 76, 63, 67, 65, true, 10);
    for (let i = 0; i < 6; i++) {
      const a = (pi * i) / 3;
      const curl = (r, off, z) => [r * Math.sin(a + off), 1760 + r * Math.cos(a + off), z];
      ribbon(
        i % 2 ? 0x472923 : 0x2c1817,
        [
          curl(30, -0.42, 46),
          curl(59, -0.26, 63),
          curl(63, 0.1, 95),
          curl(46, 0.5, 122),
          curl(10, 0.9, 134),
        ],
        17,
        10,
      );
    }
    oval(0x2a7372, 0, 1745, 84, 71, 11, 66, false, 14, 0.24);
    oval(0xb89262, 53, 1756, 122, 19, 11, 7, false, 10, 0.22);
    for (const s of [-1, 1]) {
      ribbon(
        0x442721,
        [
          [s * 48, 1758, -106],
          [s * 77, 1728, -88],
          [s * 83, 1680, -77],
          [s * 76, 1629, -89],
          [s * 60, 1594, -92],
        ],
        8.3,
        5.3,
        1,
        true,
      );
      ribbon(
        0x663d2c,
        [
          [s * 59, 1743, -105],
          [s * 76, 1714, -88],
          [s * 78, 1664, -85],
          [s * 63, 1610, -101],
        ],
        1.24,
        0.9,
        1,
      );
      oval(0xebb461, s * 82, 1655, -42, 5.3, 5.3, 5.3);
      oval(0xcfece1, s * 82, 1654, -45, 3.4, 3.4, 3.4);
    }
    ribbon(
      0x3b2725,
      [
        [14, 1754, -133],
        [-6, 1739, -142],
        [-45, 1723, -134],
        [-66, 1699, -108],
      ],
      2.6,
      1.2,
    );
    ribbon(
      0x4b3027,
      [
        [14, 1754, -133],
        [-13, 1734, -143],
        [-33, 1720, -139],
        [-42, 1705, -134],
      ],
      1.2,
      0.88,
    );
    for (let k = 0; k < 4; k++) {
      ribbon(
        [0x462421, 0x3a201c, 0x563229, 0x351d19, 0x42251e][k],
        [
          [26 - k * 3, 1773 + k * 7, -105 + k * 10],
          [6 - k * 2, 1751 + k * 10, -139 + k * 7],
          [-45 - k * 2, 1730 + k * 10, -133 + k * 6],
          [-72 - k, 1712 + k * 6, -100 + k * 6],
          [-80, 1672 + k * 7, -67 + k * 5],
        ],
        11,
        6,
        0,
        k % 2 === 0,
      );
    }
    ribbon(
      0x38201d,
      [
        [13, 1773, -111],
        [42, 1752, -129],
        [61, 1734, -115],
        [78, 1685, -74],
      ],
      13,
      9,
      0,
      true,
    );
  } else {
    for (const s of [-1, 1]) {
      ribbon(
        0x393232,
        [
          [s * 65, 1756, -90],
          [s * 81, 1732, -79],
          [s * 91, 1706, -64],
          [s * 82, 1663, -70],
        ],
        11,
        6,
        1,
        true,
      );
      ribbon(
        0x332524,
        [
          [s * 0.5, 1637, -141],
          [s * 16, 1637, -138],
          [s * 29, 1629, -134],
          [s * 35, 1612, -126],
        ],
        4.5,
        2.6,
        0,
        true,
      );
    }
  }
  joint = chest;
  function bar(c, x, y, z, w, h, d, angle = 0) {
    add(new T.BoxGeometry(w, h, d).rotateZ(angle).translate(x, y, z), c, true);
  }
  if (boss) {
    for (const s of [-1, 1]) {
      // Gilt double chevrons on the heavy vest and its shoulder bars.
      for (const sy of [0, 17]) bar(0xd9a65a, s * 28, 1345 + sy, -233, 64, 7, 5, s * 0.34);
      for (const y of [1421, 1437]) bar(0xe9ba64, s * 271, y, -112, 75, 8, 6, s * 0.22);
    }
    oval(0xcfa05c, 0, 1379, -225, 13, 13, 6, true, 8);
  } else {
    // Reinforced webbing and a brushed belt clasp sit above the jacket seam.
    bar(0x283941, 0, 1180, -146, 290, 37, 19);
    bar(0xc4b390, 0, 1180, -161, 65, 35, 16);
    bar(0x4f5753, 0, 1180, -170, 48, 24, 5);
    bar(0xb6b8af, 0, 1180, -173, 27, 5, 3);
    for (const s of [-1, 1]) {
      bar(0x31515f, s * 101, 1180, -150, 22, 42, 26);
      bar(0xe3a059, s * 101, 1180, -165, 18, 13, 6);
    }
  }
  const fine = new T.BufferGeometry();
  for (const [name, attr] of Object.entries({
    position: new T.Float32BufferAttribute(positions, 3),
    color: new T.Float32BufferAttribute(colors, 3),
    skinIndex: new T.Uint16BufferAttribute(joints, 4),
    skinWeight: new T.Float32BufferAttribute(weights, 4),
  }))
    fine.setAttribute(name, attr);
  fine.setIndex(faces);
  fine.computeVertexNormals();
  const low = new T.BufferGeometry();
  for (const [k, v] of Object.entries(fine.attributes)) low.setAttribute(k, v);
  low.setIndex(far);
  const mat = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.64 });
  const mesh = new T.SkinnedMesh(fine, mat);
  mesh.name = boss ? 'Commander' : 'Engineer';
  mesh.bind(skin.skeleton, skin.bindMatrix);
  mesh.boundingSphere = skin.boundingSphere;
  mesh.castShadow = mesh.receiveShadow = true;
  root.add(mesh);
  levels.push({ mesh, fine, far: low });
}
