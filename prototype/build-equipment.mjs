// Baked once into rescuer.glb. All dimensions are in metres. Each outfit uses
// one skinned draw, so buckles and radio leads cost no per-frame transforms.
import * as T from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const V = (...xyz) => new T.Vector3(...xyz);
const rubber = 0x1e2525,
  web = 0x393f37,
  seam = 0x908875,
  amber = 0xff923a;
const steel = 0x465053,
  dark = 0x242c2e,
  light = 0x838b85,
  canvas = 0x687160;
const sides = [-1, 1];

// The wrist carries its socket in rifle coordinates. Author the digits relative
// to the same reference so neither glove has to be parented to the weapon.
export function bindHands(joint) {
  for (const sign of sides) {
    const left = sign < 0,
      k = left ? 'L' : 'R';
    const grip = left ? [-0.042, -0.06, -0.123] : [0.047, -0.072, 0.19];
    const wrist = joint(k + 'Wrist', k + 'Elbow', sign * 0.255, 0.854, 0);
    wrist.userData.grip = grip;
    wrist.rotation.set(-Math.PI / 2, left ? -Math.PI / 2 : 0, 0, 'YXZ');
    for (const [name, pivot] of [
      ['Thumb', left ? [-0.045, -0.05, -0.153] : [0.037, -0.04, 0.186]],
      ['Index', left ? [0.003, -0.059, -0.148] : [0.056, -0.039, 0.149]],
      ['Fingers', left ? [0.003, -0.059, -0.179] : [0.053, -0.076, 0.14]],
    ]) {
      const finger = joint(k + name, k + 'Wrist', sign * 0.255, 0.854, 0);
      finger.position.fromArray(pivot).sub(V(...grip));
    }
  }
}

export function buildEquipment({ add, bone, cloth }) {
  // Convert each component from the anchor's local axes into bind space.
  // Small hardware shares a subtle baked edge tint instead of another map.
  function batch(material, part, frame = part, origin = [0, 0, 0]) {
    const matrix = bone(frame)
      .matrixWorld.clone()
      .multiply(new T.Matrix4().makeTranslation(...origin.map((n) => -n)));
    function insert(shape, color, x, y, z, rz = 0, rx = 0, ry = 0) {
      shape.rotateZ(rz).rotateX(rx).rotateY(ry).translate(x, y, z).applyMatrix4(matrix);
      const normals = shape.attributes.normal;
      add(
        material,
        part,
        shape,
        color,
        (p, i) =>
          0.96 + 0.095 * normals.getY(i) + 0.035 * Math.sin(130 * p.x + 80 * p.y + 190 * p.z),
      );
    }
    function box(c, x, y, z, w, h, d, r = 0, ...turn) {
      insert(
        r
          ? mergeVertices(new RoundedBoxGeometry(w, h, d, 1, r), 0.00001)
          : new T.BoxGeometry(w, h, d),
        c,
        x,
        y,
        z,
        ...turn,
      );
    }
    function oval(c, x, y, z, w, h, d, ry = 0, n = 10) {
      insert(new T.SphereGeometry(1, n, 6).scale(w, h, d), c, x, y, z, 0, 0, ry);
    }
    function line(c, from, to, r1, r2 = r1, n = 8) {
      const start = V(...from),
        end = V(...to),
        axis = end.clone().sub(start);
      const g = new T.CylinderGeometry(r2, r1, axis.length(), n);
      g.applyQuaternion(new T.Quaternion().setFromUnitVectors(V(0, 1, 0), axis.normalize()));
      insert(g, c, ...start.lerp(end, 0.5).toArray());
    }
    return { box, oval, line, insert };
  }
  for (const side of ['L', 'R']) {
    const cuff = batch('Kit', side + 'Elbow');
    cuff.line(web, [0, -0.23, 0], [0, -0.299, 0], 0.064, 0.046, 12);
    cuff.line(0x665940, [0, -0.239, 0], [0, -0.274, 0], 0.066, 0.057, 12);
    cuff.line(dark, [0, -0.253, 0], [0, -0.267, 0], 0.064, 0.061, 12);
  }
  const glove = (key, part = 'Wrist') =>
    batch('Kit', key + part, key + 'Wrist', bone(key + 'Wrist').userData.grip);
  const leather = 0x535749,
    suede = 0x856e4c,
    piping = 0xb19b75;
  // Trigger hand with a separate index, thumb and three-finger curl.
  const palm = glove('R');
  palm.oval(leather, 0.044, -0.069, 0.158, 0.031, 0.05, 0.055);
  palm.oval(suede, 0.062, -0.071, 0.16, 0.018, 0.041, 0.045);
  palm.line(leather, [0.047, -0.072, 0.196], [0.036, -0.067, 0.157], 0.049, 0.044);
  const right = glove('R', 'Fingers');
  for (let j = 0; j < 3; j++) {
    const y = -0.061 - 0.019 * j,
      z = 0.108 + 0.007 * j;
    right.oval(suede, 0.049, y, z + 0.016, 0.018, 0.012, 0.019);
    right.line(leather, [0.053, y, z + 0.026], [0.029, y, z - 0.004], 0.012, 0.011);
    right.line(suede, [0.029, y, z - 0.004], [-0.014, y, z - 0.012], 0.011, 0.009);
    right.line(leather, [-0.014, y, z - 0.012], [-0.025, y, z + 0.005], 0.009, 0.008);
  }
  const index = glove('R', 'Index'),
    thumb = glove('R', 'Thumb');
  index.line(suede, [0.056, -0.039, 0.149], [0.048, -0.034, 0.086], 0.014, 0.011);
  index.line(leather, [0.048, -0.034, 0.086], [0.031, -0.038, 0.052], 0.011, 0.009);
  thumb.line(leather, [0.037, -0.04, 0.186], [-0.025, -0.051, 0.162], 0.02, 0.016);
  thumb.line(suede, [-0.025, -0.051, 0.162], [-0.038, -0.055, 0.104], 0.016, 0.012);
  const support = glove('L');
  support.oval(suede, -0.013, -0.054, -0.181, 0.055, 0.029, 0.068, 0.16);
  support.oval(leather, -0.04, -0.055, -0.136, 0.034, 0.037, 0.042);
  for (let j = 0; j < 4; j++) {
    const z = -0.148 - 0.022 * j,
      finger = glove('L', j ? 'Fingers' : 'Index');
    finger.line(leather, [0.003, -0.059, z], [0.036, -0.039, z], 0.014, 0.012);
    finger.line(suede, [0.036, -0.039, z], [0.042, -0.003 + j * 0.002, z - 0.008], 0.012, 0.011);
    finger.oval(suede, 0.042, -0.006, z - 0.007, 0.012, 0.015, 0.012);
    finger.line(leather, [0.042, -0.004, z - 0.008], [0.026, 0.007, z - 0.012], 0.011, 0.008);
    finger.line(piping, [0.053, -0.014, z - 0.005], [0.053, -0.021, z - 0.005], 0.002);
  }
  const leftThumb = glove('L', 'Thumb');
  leftThumb.line(leather, [-0.046, -0.05, -0.153], [-0.05, 0.005, -0.185], 0.017, 0.015);
  leftThumb.line(suede, [-0.05, 0.005, -0.185], [-0.037, 0.02, -0.219], 0.015, 0.011);

  // Contrasting snood leaves the guard's brow, nose bridge and eyes visible.
  cloth(
    'Patrol',
    'Head',
    0x3f4b4c,
    0,
    -0.047,
    [
      [1.523, 0.076, 0.078],
      [1.544, 0.124, 0.124],
      [1.58, 0.114, 0.132],
      [1.609, 0.106, 0.128],
      [1.635, 0.103, 0.129],
      [1.657, 0.1, 0.127],
      [1.665, 0.101, 0.123],
      [1.67, 0.093, 0.117],
    ],
    0.037,
  );
  rifle(batch);
  pack(batch, cloth);
  for (const role of ['Rescuer', 'Patrol', 'Mechanic', 'Fitter', 'Station']) {
    headgear(role, batch(role, 'Head'));
    if (role !== 'Station') uniform(role, batch, cloth);
  }
}

// +Z points towards the stock. The magazine travels independently in this frame.
function rifle(batch) {
  const { box: B, line: L } = batch('Rifle', 'Carry');
  const barrel = (color, z1, z2, r, y = 0) => L(color, [0, y, z1], [0, y, z2], r, r, 14);
  B(0x667170, 0, 0, 0, 0.066, 0.073, 0.282, 0.006);
  for (const side of sides) {
    for (const z of [-0.094, -0.026, 0.112]) {
      L(rubber, [side * 0.034, 0.004, z], [side * 0.038, 0.004, z], 0.005);
      L(light, [side * 0.038, 0.004, z], [side * 0.039, 0.004, z], 0.0028);
    }
  }
  B(dark, 0, -0.076, 0.145, 0.047, 0.112, 0.056, 0.01, 0, -0.34);
  B(dark, 0, -0.052, 0.084, 0.027, 0.008, 0.065, 0.003);
  B(steel, 0, -0.04, 0.063, 0.009, 0.022, 0.01, 0, 0, -0.36);
  const magazine = batch('Rifle', 'Magazine').box;
  magazine(steel, 0, -0.076, -0.034, 0.05, 0.129, 0.069, 0.008, 0, 0.16);
  magazine(dark, 0, -0.141, -0.044, 0.055, 0.014, 0.073, 0.004, 0, 0.16);
  for (const s of sides) {
    for (let j = 0; j < 3; j++)
      magazine(light, s * 0.025, -0.087, -0.056 + j * 0.02, 0.003, 0.081, 0.004, 0, 0, 0.16);
    B(0x49504f, s * 0.032, 0, 0.006, 0.006, 0.047, 0.224);
    B(0x8f9b98, s * 0.035, -0.018, -0.064, 0.004, 0.004, 0.073);
    B(0xb0956c, s * 0.035, 0.004, 0.082, 0.004, 0.009, 0.042);
    B(0x77705a, s * 0.033, -0.003, -0.224, 0.006, 0.044, 0.139, 0.003);
    for (let n = 0; n < 4; n++)
      B(0x282b28, s * 0.037, 0.001, -0.187 - 0.024 * n, 0.004, 0.012, 0.018);
    B(light, s * 0.035, 0.012, -0.012, 0.005, 0.008, 0.12);
    B(0xa07b51, s * 0.036, -0.012, 0.038, 0.004, 0.013, 0.066);
    for (let j = 0; j < 3; j++) B(light, s * 0.037, -0.009, 0.068 + 0.016 * j, 0.003, 0.008, 0.008);
  }
  B(web, 0, -0.008, 0.26, 0.055, 0.061, 0.254, 0.009);
  B(dark, 0, -0.045, 0.327, 0.052, 0.071, 0.108, 0.012, 0, -0.19);
  B(rubber, 0, -0.022, 0.38, 0.065, 0.131, 0.024, 0.008);
  B(steel, 0, 0.019, 0.24, 0.064, 0.022, 0.159, 0.006);
  B(dark, 0, 0, -0.204, 0.067, 0.072, 0.19, 0.009);
  for (let j = 0; j < 7; j++) B(steel, 0, 0.006, -0.14 - 0.022 * j, 0.069, 0.048, 0.008);
  barrel(steel, -0.29, -0.488, 0.014);
  barrel(0x4d5152, -0.451, -0.574, 0.021);
  barrel(steel, -0.556, -0.569, 0.022);
  barrel(dark, -0.574, -0.575, 0.014);
  barrel(0x090e11, -0.575, -0.576, 0.008);
  for (let j = 0; j < 3; j++) {
    const z = -0.513 - 0.014 * j;
    barrel(0x232727, z, z - 0.005, 0.0216);
    barrel(0x77736b, z - 0.005, z - 0.006, 0.0218);
  }
  for (let j = 0; j < 4; j++) barrel(dark, -0.461 - 0.009 * j, -0.466 - 0.009 * j, 0.022);
  barrel(light, -0.309, -0.329, 0.019);
  B(dark, 0, 0.04, -0.041, 0.048, 0.014, 0.222, 0.004);
  for (let k = 0; k < 9; k++) B(steel, 0, 0.049, -0.155 + 0.024 * k, 0.052, 0.008, 0.012);
  for (const z of [-0.11, 0.018]) B(steel, 0, 0.064, z, 0.032, 0.037, 0.019, 0.003);
  barrel(rubber, 0.068, -0.173, 0.022, 0.087);
  for (const z of [0.058, 0.022, -0.096, -0.136, -0.164])
    barrel(0x626a69, z, z - 0.017, 0.029, 0.087);
  barrel(0x6e9da2, -0.181, -0.184, 0.022, 0.087);
  barrel(0x234852, -0.184, -0.185, 0.018, 0.087);
  barrel(0x8aaca7, -0.185, -0.186, 0.016, 0.087);
  barrel(0x9b7342, 0.072, 0.068, 0.021, 0.087);
  L(steel, [0, 0.099, -0.054], [0, 0.123, -0.054], 0.017);
}

function pack(batch, cloth) {
  // Compress the load towards the shoulder blades. Keep one clear insignia
  // above the lower webbing so it reads during a normal over-shoulder run.
  const { box: B, line: L } = batch('Pack', 'Chest');
  cloth(
    'Pack',
    'Chest',
    0x676952,
    0,
    0.204,
    [
      [0.945, 0.09, 0.045],
      [0.96, 0.163, 0.084],
      [1.034, 0.177, 0.102],
      [1.125, 0.17, 0.095],
      [1.223, 0.177, 0.11],
      [1.328, 0.174, 0.107],
      [1.4, 0.169, 0.093],
      [1.44, 0.126, 0.074],
      [1.45, 0.01, 0.01],
    ],
    0.045,
  );
  B(0x39473e, 0, 0.109, 0.297, 0.263, 0.291, 0.119, 0.043);
  B(0x899075, 0, 0.11, 0.324, 0.242, 0.267, 0.09, 0.036);
  B(0x37443c, 0, 0.178, 0.37, 0.187, 0.076, 0.017, 0.008);
  for (const s of sides) {
    B(0xf0c680, s * 0.025, 0.176, 0.381, 0.065, 0.012, 0.006, 0.002, s * 0.58);
    B(web, s * 0.092, 0.109, 0.368, 0.018, 0.234, 0.017, 0.005);
    for (let i = 0; i < 9; i++) B(seam, s * 0.092, 0.025 + 0.019 * i, 0.378, 0.005, 0.008, 0.002);
    B(0x4d5541, s * 0.137, 0.162, 0.288, 0.036, 0.396, 0.042, 0.009, -s * 0.072);
    for (const y of [0.065, 0.225]) {
      B(dark, s * 0.143, y, 0.314, 0.053, 0.04, 0.016, 0.004);
      B(seam, s * 0.143, y, 0.324, 0.031, 0.018, 0.006);
    }
  }
  for (let i = 0; i < 3; i++) {
    B(0x475142, 0, 0.032 + 0.037 * i, 0.37, 0.18, 0.021, 0.02, 0.004);
    for (let j = -2; j <= 2; j++) B(seam, j * 0.036, 0.032 + 0.037 * i, 0.381, 0.004, 0.019, 0.003);
  }
  B(web, 0, 0.293, 0.282, 0.28, 0.107, 0.106, 0.027);
  B(0x808767, 0, 0.296, 0.31, 0.259, 0.09, 0.073, 0.022);
  B(rubber, 0, 0.32, 0.347, 0.222, 0.009, 0.006);
  for (const sign of sides) {
    const x = 0.116 * sign;
    B(web, x, 0.11, 0.363, 0.005, 0.198, 0.006);
    B(0x9b956e, x, 0.186, 0.369, 0.014, 0.027, 0.007, 0, -0.19 * sign);
    for (let j = 0; j < 8; j++)
      B(0xa7a58b, 0.085 * sign, 0.155 + j * 0.008, 0.38, 0.002, 0.004, 0.003);
    L(web, [0.169 * sign, 0.09, 0.274], [0.169 * sign, 0.254, 0.25], 0.009);
  }
  B(amber, 0.064, 0.3, 0.351, 0.016, 0.044, 0.006, 0.002, -0.14);
  for (let i = 0; i < 3; i++)
    B(0xe3d7b4, -0.08 + i * 0.018, 0.292, 0.351, 0.008, 0.019, 0.005, 0, -0.28);
  // Double rows of bar tacks, zipper pulls and an elastic keeper. The
  // small pieces only survive into the close mesh.
  for (const side of sides) {
    for (let i = 0; i < 11; i++) {
      B(0xc2ae81, side * 0.074, 0.022 + 0.016 * i, 0.38, 0.0027, 0.008, 0.002);
    }
    for (const y of [0.065, 0.225]) {
      B(rubber, side * 0.143, y, 0.328, 0.009, 0.022, 0.005);
      B(0x9e9979, side * 0.143, y, 0.332, 0.003, 0.011, 0.002);
    }
    L(0x282e27, [side * 0.108, 0.32, 0.35], [side * 0.109, 0.289, 0.356], 0.0036);
    B(0xb49865, side * 0.109, 0.282, 0.357, 0.008, 0.013, 0.004, 0, side * 0.1);
  }
  for (let j = 0; j < 31; j++) B(0x736952, -0.104 + 0.0069 * j, 0.32, 0.35, 0.0025, 0.006, 0.002);
  B(0x2a322e, 0, 0.29, 0.348, 0.098, 0.032, 0.003);
  B(0xbdb698, -0.042, 0.29, 0.351, 0.003, 0.023, 0.002);
  // Small stencil woven into the radio pouch. Keep it with the fabric
  // so it stays registered as the pack settles on the shoulder straps.
  const stitch = (x, y, w, h) => B(0xe0d8af, x, 0.29 + y, 0.351, w, h, 0.0018);
  stitch(-0.026, 0, 0.003, 0.02);
  stitch(-0.021, -0.008, 0.011, 0.003);
  stitch(-0.011, 0, 0.003, 0.02);
  stitch(-0.006, 0.008, 0.011, 0.003);
  stitch(-0.007, 0.001, 0.009, 0.003);
  for (const sign of sides) {
    stitch(0.012, sign * 0.008, 0.011, 0.003);
    stitch(0.012 + sign * 0.005, 0, 0.003, 0.016);
  }
  stitch(0.028, 0.008, 0.013, 0.003);
  B(0xe0d8af, 0.03, 0.289, 0.351, 0.003, 0.018, 0.0018, 0, -0.35);
  // Soft rescue pouch, pull tab and radio wired through the left strap.
  B(0x525e50, 0.185, 0.048, 0.222, 0.099, 0.23, 0.167, 0.03);
  B(0x7a7b5b, 0.188, 0.133, 0.222, 0.106, 0.066, 0.175, 0.018);
  B(0xcb642e, 0.19, 0.049, 0.222, 0.105, 0.049, 0.173, 0.007);
  B(amber, 0.217, 0.085, 0.312, 0.02, 0.089, 0.007, 0.002);
  B(web, -0.177, 0.134, 0.2, 0.115, 0.279, 0.154, 0.017);
  B(steel, -0.181, 0.181, 0.21, 0.108, 0.207, 0.131, 0.015);
  B(rubber, -0.181, 0.268, 0.21, 0.112, 0.071, 0.14, 0.008);
  B(0x293330, -0.181, 0.267, 0.282, 0.085, 0.049, 0.006);
  B(0x224044, -0.182, 0.27, 0.286, 0.059, 0.026, 0.003);
  B(0xbae3ab, -0.197, 0.273, 0.289, 0.021, 0.005, 0.002);
  for (let i = 0; i < 4; i++)
    B(0xa8c0a4, -0.175 + 0.005 * i, 0.27 + 0.0015 * i, 0.289, 0.003, 0.007 + 0.003 * i, 0.002);
  B(0xc65831, -0.215, 0.227, 0.28, 0.009, 0.012, 0.004);

  L(rubber, [-0.215, 0.3, 0.2], [-0.237, 0.526, 0.22], 0.007, 0.003);
  L(dark, [-0.215, 0.3, 0.2], [-0.219, 0.347, 0.204], 0.011, 0.01);
  L(steel, [-0.16, 0.299, 0.2], [-0.16, 0.33, 0.2], 0.015);
  for (let j = 0; j < 4; j++) B(dark, -0.18, 0.18 + 0.014 * j, 0.279, 0.054, 0.006, 0.008);
  B(0x888869, -0.181, 0.111, 0.201, 0.127, 0.06, 0.164, 0.008);
  L(rubber, [-0.2, 0.295, 0.23], [-0.15, 0.435, 0.114], 0.006);
  L(rubber, [-0.15, 0.435, 0.114], [-0.147, 0.45, -0.043], 0.006);
}

function headgear(role, { box: B, oval: E, line: L, insert }) {
  const player = role === 'Rescuer',
    guard = role === 'Patrol';
  const crown = (color, w, h, d, y, depth = 1.63) => {
    insert(
      new T.SphereGeometry(1, 20, 9, 0, 2 * Math.PI, 0, depth).scale(w, h, d),
      color,
      0,
      y,
      0.002,
    );
  };
  if (role === 'Mechanic') {
    crown(0xe9cf97, 0.121, 0.119, 0.149, 0.163, 1.56);
    B(0xf1dca8, 0, 0.24, -0.005, 0.043, 0.106, 0.213, 0.02);
    E(0xbc965b, 0, 0.164, -0.031, 0.134, 0.011, 0.189, 0, 18);
    E(0xe8ca83, 0, 0.17, -0.032, 0.134, 0.009, 0.189, 0, 18);
    B(dark, 0, 0.209, -0.142, 0.096, 0.054, 0.036, 0.009);
    for (const s of sides) E(0xfff1c5, s * 0.019, 0.209, -0.163, 0.014, 0.014, 0.007);
    return;
  }
  if (role === 'Fitter') {
    for (const s of sides) {
      E(0x352a22, s * 0.035, 0.153, -0.102, 0.026, 0.005, 0.005, -s * 0.23);
      L(0x452f22, [s * 0.086, 0.137, -0.017], [s * 0.079, 0.082, -0.044], 0.012, 0.009);
    }
    crown(0x795640, 0.111, 0.121, 0.138, 0.17, 1.65);
    E(0x51382c, 0, 0.171, 0.004, 0.114, 0.017, 0.143, 0, 16);
    B(0xe2b874, 0, 0.19, -0.137, 0.047, 0.024, 0.005, 0.002);
    for (const s of sides) {
      L(web, [s * 0.109, 0.087, 0.013], [s * 0.096, 0.212, 0.019], 0.009);
      E(amber, s * 0.104, 0.088, 0.009, 0.032, 0.057, 0.045);
      E(dark, s * 0.121, 0.087, 0.009, 0.023, 0.042, 0.03);
    }
    return;
  }
  const shell = guard ? 0x475461 : player ? 0x525e49 : 0x85684b;
  crown(shell, 0.115, 0.114, 0.142, 0.17);
  if (!guard) {
    E(web, 0, 0.163, -0.064, 0.112, 0.01, 0.146, 0, 18);
    E(shell, 0, 0.168, -0.065, 0.112, 0.008, 0.146, 0, 18);
    B(web, 0, 0.211, -0.135, 0.081, 0.042, 0.01, 0.004);
    for (const s of sides) B(0xeab86e, s * 0.013, 0.21, -0.141, 0.034, 0.006, 0.003, 0, s * 0.58);
    if (!player) return;
  } else {
    for (const s of sides) {
      B(0x34424a, s * 0.111, 0.192, 0.004, 0.022, 0.045, 0.128, 0.009);
      for (let j = 0; j < 3; j++)
        B(0x768182, s * 0.123, 0.193, 0.03 - j * 0.029, 0.008, 0.007, 0.013);
      B(0x536169, s * 0.072, 0.247, 0.004, 0.018, 0.024, 0.112, 0.008, 0, 0, s * 0.21);
    }
    for (const sign of sides) {
      // Straps run along the shell to the front mount.
      const at = (t) => [sign * 0.058, 0.17 + 0.102 * Math.sin(t), -0.125 * Math.cos(t)];
      for (let j = 0; j < 7; j++)
        L(0x333e41, at(0.22 + j * 0.23), at(0.45 + j * 0.23), 0.0033, 0.0033, 5);
      B(0xaba488, sign * 0.089, 0.21, -0.089, 0.015, 0.009, 0.011, 0, 0, 0, -0.48 * sign);
      B(0x8b9394, sign * 0.08, 0.174, -0.109, 0.009, 0.006, 0.01);
    }
    E(0x2c373e, 0, 0.164, -0.006, 0.122, 0.016, 0.155, 0, 18);
    B(dark, 0, 0.219, -0.143, 0.084, 0.061, 0.027, 0.007);
    B(0x626967, 0, 0.219, -0.157, 0.061, 0.043, 0.009, 0.003);
    for (const s of sides) B(rubber, s * 0.021, 0.219, -0.163, 0.009, 0.028, 0.006);
  }
  for (const s of sides) {
    L(dark, [s * 0.101, 0.176, 0.017], [s * 0.112, 0.071, 0.014], 0.008);
    E(rubber, s * 0.105, 0.095, 0.004, 0.034, 0.06, 0.048);
    E(guard ? 0x4e5b62 : 0x6e745e, s * 0.123, 0.093, 0.004, 0.027, 0.051, 0.042);
    E(steel, s * 0.143, 0.096, 0.001, 0.008, 0.032, 0.027);
    B(dark, s * 0.108, 0.18, 0.037, 0.016, 0.038, 0.083, 0.007);
    if (guard) L(web, [s * 0.107, 0.091, 0.015], [s * 0.056, -0.023, -0.088], 0.009);
  }
  if (player) {
    // Reinforced crown, edge binding, vent eyelets and rear adjuster.
    for (let k = 0; k < 6; k++) {
      const a = (k * Math.PI) / 3 + 0.52;
      const at = (t) => [
        0.116 * Math.sin(a) * Math.sin(t),
        0.17 + 0.115 * Math.cos(t),
        0.002 + 0.143 * Math.cos(a) * Math.sin(t),
      ];
      for (let j = 0; j < 6; j++) L(0x747b60, at(j * 0.26), at((j + 1) * 0.26), 0.0026, 0.0026, 5);
      E(dark, ...at(0.96), 0.005, 0.005, 0.005, 0, 6);
    }
    E(web, 0, 0.286, 0, 0.013, 0.005, 0.013);
    B(web, 0, 0.171, 0.139, 0.108, 0.019, 0.009, 0.003);
    B(steel, -0.026, 0.171, 0.145, 0.021, 0.02, 0.005);
    for (let j = 0; j < 4; j++) B(rubber, 0.014 + j * 0.01, 0.171, 0.145, 0.004, 0.004, 0.003);
    L(dark, [0.142, 0.091, -0.011], [0.131, 0.044, -0.109], 0.004);
    L(steel, [0.131, 0.044, -0.109], [0.051, 0.027, -0.153], 0.004);
    E(dark, 0.046, 0.027, -0.153, 0.024, 0.012, 0.012);
    for (const s of sides) {
      E(dark, s * 0.041, 0.131, -0.103, 0.054, 0.024, 0.022, -s * 0.34);
      E(0x344143, s * 0.041, 0.132, -0.109, 0.05, 0.021, 0.022, -s * 0.34);
      E(0x61787b, s * 0.041, 0.14, -0.12, 0.04, 0.007, 0.012, -s * 0.34);
      L(rubber, [s * 0.082, 0.134, -0.081], [s * 0.105, 0.123, 0.005], 0.007);
    }
    B(rubber, 0, 0.14, -0.121, 0.035, 0.008, 0.009, 0.003);
  }
}

function uniform(role, batch, cloth) {
  const guard = role === 'Patrol',
    player = role === 'Rescuer',
    blue = role === 'Mechanic';
  const combat = guard || player;
  const base = guard ? 0x475661 : player ? 0x5c685b : blue ? 0x26586d : 0x9f5731;
  const { box: B } = batch(role, 'Chest');
  // Curved side panels hug the rib cage, taper under the arms and end
  // before the neck. The liner is visible only at the seams.
  if (combat) {
    cloth(
      role,
      'Chest',
      guard ? 0x374346 : 0x424e43,
      0,
      0,
      [
        [1.089, 0.167, 0.129],
        [1.1, 0.2, 0.163],
        [1.155, 0.199, 0.166],
        [1.296, 0.221, 0.175],
        [1.375, 0.231, 0.163],
        [1.432, 0.215, 0.146],
        [1.476, 0.162, 0.122],
        [1.49, 0.1, 0.077],
      ],
      0.018,
    );
    B(base, 0, 0.242, -0.146, 0.306, 0.292, 0.077, 0.033);
    if (guard) B(base, 0, 0.231, 0.148, 0.292, 0.281, 0.074, 0.03);
  }
  for (const s of sides) {
    B(base, 0.134 * s, 0.322, -0.105, 0.074, 0.249, 0.109, 0.017, 0.13 * s, 0.29);
    B(dark, 0.137 * s, 0.324, -0.157, 0.072, 0.064, 0.022, 0.006, 0.13 * s);
    B(combat ? light : 0xdfd9bb, 0.137 * s, 0.324, -0.169, 0.049, 0.034, 0.006, 0, 0.13 * s);
    B(base, 0.142 * s, 0.417, 0.002, 0.084, 0.067, 0.222, 0.027, -0.12 * s);
    B(base, 0.141 * s, 0.305, 0.104, 0.074, 0.246, 0.099, 0.018, -0.1 * s, -0.29);
    const leg = batch(role, (s < 0 ? 'L' : 'R') + 'Shin');
    if (combat) {
      for (let i = 0; i < 3; i++)
        B(web, s * 0.19, 0.068 + i * 0.049, 0.011, 0.035, 0.025, 0.193, 0.005);
      leg.box(web, 0, -0.024, -0.08, 0.138, 0.156, 0.064, 0.026);
      leg.oval(base, 0, -0.018, -0.103, 0.066, 0.068, 0.023);
      leg.box(steel, 0, -0.021, -0.125, 0.072, 0.014, 0.006);
    } else {
      // Retroreflective harness on both sides remains visible on extraction.
      for (const face of sides) {
        B(base, s * 0.113, 0.242, face * 0.135, 0.081, 0.321, 0.047, 0.013, 0.136 * s);
        B(0xe1debd, s * 0.113, 0.242, face * 0.161, 0.037, 0.315, 0.009, 0, 0.136 * s);
      }
      leg.line(0xdbcda6, [0, -0.143, 0.016], [0, -0.175, 0.016], 0.096, 0.094, 14);
    }
    if (guard) {
      const { box } = batch(role, (s < 0 ? 'L' : 'R') + 'Arm');
      box(0x36444a, 0.064 * s, -0.055, -0.003, 0.092, 0.16, 0.183, 0.037, s * 0.16);
      for (const j of [-1, 1]) {
        box(0x6c7374, s * 0.108, -0.059, 0.057 * j, 0.012, 0.092, 0.007, 0, s * 0.16);
        box(0xb0a084, s * 0.117, -0.052, 0.049 * j, 0.007, 0.009, 0.008, 0, s * 0.16);
      }
      box(0xd25632, 0.109 * s, -0.061, -0.003, 0.015, 0.042, 0.131, 0.006, s * 0.16);
    }
  }
  if (combat) {
    B(dark, 0, 0.27, -0.187, 0.233, 0.068, 0.023, 0.011);
    for (let i = -1; i <= 1; i++) {
      const x = i * 0.096;
      B(dark, x, 0.125, -0.182, 0.09, 0.142, 0.068, 0.013);
      B(base, x, 0.128, -0.191, 0.085, 0.127, 0.074, 0.012);
      B(web, x, 0.172, -0.207, 0.085, 0.043, 0.055, 0.007);
      B(rubber, x, 0.147, -0.236, 0.018, 0.041, 0.011);
      B(light, x, 0.143, -0.242, 0.011, 0.009, 0.003);
      for (const side of sides) {
        B(0x293534, x + 0.029 * side, 0.105, -0.229, 0.003, 0.066, 0.003);
        B(0x8d907b, x + 0.029 * side, 0.17, -0.235, 0.012, 0.004, 0.003);
      }
    }
    if (guard) {
      B(0xd25632, 0, 0.269, -0.2, 0.122, 0.016, 0.006);
      for (let i = 0; i < 3; i++) B(steel, 0, 0.186 + i * 0.045, 0.188, 0.251, 0.022, 0.012);
    } else {
      for (const s of sides) B(amber, s * 0.02, 0.268, -0.201, 0.049, 0.009, 0.004, 0, s * 0.54);
    }
  } else {
    B(base, 0, 0.122, -0.145, 0.342, 0.059, 0.048, 0.014);
    B(0xeee2bc, 0, 0.122, -0.171, 0.322, 0.028, 0.007);
    B(dark, 0, 0.26, -0.157, 0.012, 0.241, 0.009);
    B(dark, -0.056, 0.269, -0.164, 0.071, 0.093, 0.013);
    B(0xf3e6c8, -0.056, 0.269, -0.172, 0.064, 0.073, 0.006);
    B(blue ? 0x1a7c91 : 0xe67f1c, -0.056, 0.292, -0.177, 0.064, 0.012, 0.002);
    for (let j = 0; j < 2; j++)
      B(0x738177, -0.06, 0.27 - j * 0.014, -0.177, 0.041 - j * 0.008, 0.007, 0.002);
  }
}
