import * as T from './three.js';

const pi = Math.PI,
  tau = 2 * pi;
const vec = (...p) => new T.Vector3(...p);
const sides = [-1, 1];
const drab = 0x535d50,
  pale = 0x8e9382,
  dark = 0x303b37,
  frame = 0x1f2c2b,
  black = 0x161b1c,
  rubber = 0x24272a,
  zinc = 0x899392,
  ochre = 0xe29431,
  bone = 0xeee1bc;

// All fixed panels share one vertex-coloured mesh. Loft elliptical frames
// along the fuselage, then bake the local colour, normals and edge wear.
export function batch(parent, name, material) {
  const xyz = [],
    normals = [],
    colours = [];
  function add(g, colour) {
    const { position, normal } = g.attributes;
    const tint = new T.Color(colour);
    const idx = g.index;
    const n = idx ? idx.count : position.count;
    for (let j = 0; j < n; j++) {
      const i = idx ? idx.getX(j) : j;
      const x = position.getX(i),
        y = position.getY(i),
        z = position.getZ(i);
      const k = 0.97 + 0.06 * normal.getY(i) + 0.038 * Math.sin(137 * x + 159 * y + 67 * z);
      xyz.push(x, y, z);
      normals.push(normal.getX(i), normal.getY(i), normal.getZ(i));
      colours.push(tint.r * k, tint.g * k, tint.b * k);
    }
  }
  function box(c, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    add(new T.BoxGeometry(w, h, d).rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z), c);
  }
  function oval(c, x, y, z, w, h, d) {
    const tiny = Math.max(w, h, d) < 0.15;
    add(new T.SphereGeometry(1, tiny ? 8 : 16, tiny ? 5 : 10).scale(w, h, d).translate(x, y, z), c);
  }
  function tube(c, r, a, b, r2 = r, n = 8) {
    const v = vec(...a),
      end = vec(...b),
      axis = end.clone().sub(v);
    const g = new T.CylinderGeometry(r2, r, axis.length(), n);
    g.applyQuaternion(new T.Quaternion().setFromUnitVectors(vec(0, 1, 0), axis.normalize()));
    add(g.translate(...v.lerp(end, 0.5).toArray()), c);
  }
  function panel(c, ...v) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(v.flat(), 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.computeVertexNormals();
    add(g, c);
  }
  function hull(c, sections) {
    const pos = [],
      indices = [],
      n = 20;
    for (const [z, y, w, h] of sections) {
      const start = pos.length / 3;
      for (let j = 0; j < n; j++) {
        const t = (tau * j) / n;
        pos.push(w * Math.cos(t), y + h * Math.sin(t), z);
        if (start) {
          const a = start + j,
            b = start + ((j + 1) % n);
          indices.push(a - n, b - n, a, a, b - n, b);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    add(g, c);
  }
  function finish() {
    const g = new T.BufferGeometry();
    for (const [name, data] of [
      ['position', xyz],
      ['normal', normals],
      ['color', colours],
    ])
      g.setAttribute(name, new T.Float32BufferAttribute(data, 3));
    const mesh = new T.Mesh(g, material);
    mesh.name = name;
    parent.add(mesh);
    return mesh;
  }
  return { add, box, oval, tube, panel, hull, finish };
}

// Rigid blades with a shallow translucent sweep behind each blade.
// The tail hub rotates independently on the horizontal shaft.
function rotor(parent, x, y, z, length, tail, material) {
  const group = new T.Group();
  parent.add(group);
  group.position.set(x, y, z);
  if (tail) group.rotation.z = -pi / 2;
  const hub = new T.Group();
  group.add(hub);
  const parts = batch(hub, tail ? 'TailRotor' : 'MainRotor', material);
  const n = tail ? 4 : 5;
  const width = length * 0.041;
  const arc = new T.BufferGeometry(),
    points = [],
    alphas = [];
  for (let j = 0; j < n; j++) {
    const angle = (tau * j) / n,
      c = Math.cos(angle),
      s = Math.sin(angle);
    const at = (r, w) => [
      length * r * c - width * w * s,
      length * 0.012 * r,
      length * r * s + width * w * c,
    ];
    parts.tube(zinc, width * 0.22, [0, 0, 0], at(0.19, 0), width * 0.18);
    parts.panel(black, at(0.14, -0.34), at(0.14, 0.34), at(0.935, 0.78), at(0.935, -0.06));
    parts.panel(ochre, at(0.935, -0.06), at(0.935, 0.78), at(1, 0.81), at(1, -0.04));
    for (let k = 0; k < 10; k++) {
      const a = angle - k * 0.065,
        b = a - 0.065;
      for (const [t, r] of [
        [a, 0.22],
        [b, 1],
        [a, 1],
        [a, 0.22],
        [b, 0.22],
        [b, 1],
      ]) {
        points.push(length * r * Math.cos(t), length * 0.012 * r, length * r * Math.sin(t));
        alphas.push(0.075, 0.09, 0.1, 0.16 * (1 - Math.abs(angle - t) / 0.65));
      }
    }
  }
  parts.oval(frame, 0, 0, 0, width * 1.5, width * 0.56, width * 1.5);
  parts.finish();
  arc.setAttribute('position', new T.Float32BufferAttribute(points, 3));
  arc.setAttribute('color', new T.Float32BufferAttribute(alphas, 4));
  const blur = new T.Mesh(
    arc,
    new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
    }),
  );
  hub.add(blur);
  return hub;
}

export function transport(parent, environment) {
  const hull = new T.Group();
  hull.name = 'Transport';
  hull.rotation.order = 'YXZ';
  parent.add(hull);
  const paint = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.26,
    roughness: 0.56,
    envMap: environment,
    envMapIntensity: 0.54,
    side: T.DoubleSide,
  });
  const windows = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.56,
    roughness: 0.13,
    envMap: environment,
    envMapIntensity: 1.25,
    side: T.DoubleSide,
  });
  const shell = batch(hull, 'Fuselage', paint),
    glass = batch(hull, 'Canopy', windows);
  const { box: b, oval: o, tube: c } = shell;
  shell.hull(drab, [
    [-3.9, 0.33, 0.01, 0.01],
    [-3, 0.28, 0.52, 0.57],
    [-2.1, 0.13, 0.88, 0.85],
    [-1.25, 0.07, 1.07, 0.99],
    [0.1, 0.05, 1.12, 1.06],
    [1.53, 0.04, 1.055, 1.024],
    [2.35, -0.074, 0.94, 0.876],
    [2.96, -0.19, 0.745, 0.646],
    [3.48, -0.35, 0.48, 0.395],
    [3.69, -0.43, 0.04, 0.03],
  ]);
  // Armoured keel, nose turret, optics, antennae and shock absorbers.
  b(dark, 0, -0.874, 0.24, 1.34, 0.28, 3.8);
  b(black, 0, -1.033, 0.24, 0.88, 0.068, 3.5);
  b(pale, 0, -0.949, 1.72, 1.29, 0.055, 0.28);
  o(frame, 0, -0.704, 2.98, 0.36, 0.33, 0.4);
  c(black, 0.158, [0, -0.707, 3.2], [0, -0.73, 3.42]);
  c(0x296878, 0.111, [0, -0.73, 3.42], [0, -0.73, 3.44]);
  c(zinc, 0.026, [0, -0.73, -1.61], [0, -1.53, -1.98], 0.011);
  c(frame, 0.054, [0, -0.62, 2.28], [0, -1.54, 2.42]);
  c(dark, 0.035, [0, -0.88, 1.86], [0, -1.46, 2.42]);
  c(frame, 0.119, [0, 1.14, -0.14], [0, 1.99, -0.14]);
  for (const [y, r] of [
    [1.41, 0.32],
    [1.62, 0.23],
    [1.79, 0.33],
    [1.89, 0.24],
  ])
    c(zinc, r, [0, y, -0.14], [0, y + 0.056, -0.14], r, 14);
  b(dark, 0, 1, 0.02, 1.38, 0.43, 2.07);
  // Tapering tail, dorsal fin and horizontal stabilizer.
  shell.hull(drab, [
    [-8.68, 1.13, 0.026, 0.026],
    [-8.31, 1.08, 0.153, 0.18],
    [-6.8, 0.88, 0.229, 0.254],
    [-3.8, 0.51, 0.39, 0.411],
    [-2.26, 0.29, 0.59, 0.583],
  ]);
  b(dark, 0, 1.56, -8.12, 0.21, 2.36, 0.74, -0.43);
  b(pale, 0, 2.57, -8.56, 0.229, 0.21, 0.752, -0.43);
  b(ochre, 0, 2.36, -8.47, 0.228, 0.21, 0.754, -0.43);
  b(dark, 0, 0.82, -6.78, 2.94, 0.103, 0.593);
  c(black, 0.1, [-0.21, 1.79, -8.23], [0.27, 1.79, -8.23]);
  for (let j = 0; j < 3; j++) {
    const z = -5.5 - j * 0.26,
      r = 0.352 - j * 0.019;
    c(
      j === 1 ? black : ochre,
      r,
      [0, 0.719 + j * 0.033, z],
      [0, 0.74 + j * 0.033, z - 0.178],
      r - 0.014,
      14,
    );
  }
  const doors = [];
  for (const s of sides) {
    // Armour seams, panel catches and hazard stripes.
    b(frame, s * 0.728, -0.607, 0.035, 0.11, 0.13, 3.81);
    b(pale, s * 0.755, -0.715, 0.038, 0.04, 0.038, 3.54);
    for (let j = 0; j < 12; j++) o(zinc, s * 0.798, -0.628, -1.54 + 0.28 * j, 0.023, 0.022, 0.022);
    // Wraparound, independently shaded canopy facets, each with a gasket.
    function window(tint, ...points) {
      glass.panel(tint, ...points);
      points.forEach((p, i) => c(frame, 0.039, p, points[(i + 1) % 4]));
    }
    const top = [s * 0.77, 0.842, 2.13],
      bottom = [s * 0.9, 0.031, 3.04];
    window(0x274550, [0, 0.989, 2.27], top, bottom, [0, 0.083, 3.48]);
    window(
      0x345764,
      top,
      [s * 0.962, 0.836, 1.13],
      [s * 1.125, 0.005, 1.12],
      [s * 1.044, 0.028, 2.11],
    );
    window(0x294550, top, [s * 1.044, 0.028, 2.11], bottom, [s * 0.848, 0.55, 2.61]);
    b(dark, s * 1.037, -0.225, 1.56, 0.062, 0.4, 1.02);
    b(ochre, s * 1.075, -0.21, 1.39, 0.024, 0.117, 0.61);
    c(frame, 0.022, [s * 0.096, 0.1, 3.467], [s * 0.56, 0.532, 2.78]);
    c(zinc, 0.021, [s * 0.432, -0.139, 3.32], [s * 0.614, -0.124, 3.881], 0.012);
    // Twin turbine nacelles with lips, exposed exhausts and cooling slots.
    o(drab, s * 0.695, 1.051, -0.77, 0.423, 0.389, 1.55);
    c(pale, 0.303, [s * 0.695, 1.083, 0.06], [s * 0.695, 1.083, 0.63], 0.27, 16);
    c(black, 0.237, [s * 0.695, 1.083, 0.64], [s * 0.695, 1.083, 0.671], 0.237, 16);
    c(zinc, 0.083, [s * 0.695, 1.083, 0.668], [s * 0.695, 1.083, 0.71], 0.05, 8);
    c(frame, 0.277, [s * 0.706, 1.061, -1.72], [s * 0.779, 1.122, -2.63], 0.238, 12);
    c(black, 0.198, [s * 0.779, 1.122, -2.63], [s * 0.784, 1.124, -2.659], 0.198, 12);
    for (let j = 0; j < 7; j++)
      b(black, s * 1.105, 1.097, -0.39 - j * 0.104, 0.019, 0.17, 0.039, 0.31);
    for (const z of [-0.29, 0.017]) c(zinc, 0.028, [s * 0.31, 1.29, z], [s * 0.215, 1.937, z]);
    c(frame, 0.053, [s * 0.44, 1, 0.76], [s * 0.437, 1.6, 0.439], 0.024);
    // Recessed sill and open sliding door with matching two-tone livery.
    b(black, s * 1.116, 0.062, -0.045, 0.031, 1.48, 1.863);
    b(frame, s * 1.148, -0.56, -0.01, 0.039, 0.21, 1.83);
    for (const y of [-0.734, 0.853]) b(pale, s * 1.168, y, -0.68, 0.073, 0.063, 3.31);
    for (const z of [-0.992, 0.911]) b(drab, s * 1.16, 0.053, z, 0.122, 1.57, 0.083);
    const door = batch(hull, 'SlidingDoor', paint);
    door.box(drab, s * 1.201, 0.072, -0.046, 0.086, 1.548, 1.79);
    door.box(frame, s * 1.25, 0.375, 0.076, 0.023, 0.673, 1.379);
    door.box(0x32515d, s * 1.266, 0.375, 0.076, 0.019, 0.554, 1.25);
    door.box(pale, s * 1.255, -0.166, -0.065, 0.018, 0.068, 1.764);
    door.box(ochre, s * 1.256, -0.27, -0.063, 0.019, 0.118, 1.766);
    door.box(frame, s * 1.268, -0.035, 0.619, 0.045, 0.051, 0.276);
    for (const side of sides)
      door.box(bone, s * 1.261, -0.461, -0.28 + 0.105 * side, 0.035, 0.061, 0.245, 0.52 * side);
    doors.push(door.finish());
    c(frame, 0.046, [s * 0.71, 0.885, 0.034], [s * 1.925, 0.918, 0.034]);
    c(zinc, 0.03, [s * 0.82, 1.027, -0.47], [s * 1.76, 0.937, 0.034]);
    o(ochre, s * 1.852, 0.891, 0.034, 0.115, 0.115, 0.115);
    // Narrow stub wings carry paired launch tubes clear of the exit.
    b(dark, s * 1.422, -0.383, 1.55, 1.207, 0.137, 0.794, 0, 0, s * 0.057);
    for (const z of [1.34, 1.79]) c(drab, 0.04, [s * 0.757, -0.712, z], [s * 1.44, -0.412, z]);
    c(drab, 0.222, [s * 1.8, -0.626, 1.045], [s * 1.8, -0.626, 2.177], 0.232, 14);
    c(pale, 0.238, [s * 1.8, -0.626, 2.056], [s * 1.8, -0.626, 2.124], 0.238, 14);
    for (let j = 0; j < 6; j++) {
      const a = (j / 6) * tau,
        x = s * 1.8 + 0.135 * Math.cos(a),
        y = -0.626 + 0.135 * Math.sin(a);
      c(black, 0.052, [x, y, 2.18], [x, y, 2.207]);
    }
    // Pneumatic landing wheels with separate hubs and braces.
    c(zinc, 0.068, [s * 0.743, -0.392, -1.695], [s * 1.15, -1.462, -1.745]);
    c(dark, 0.049, [s * 0.474, -0.715, -0.97], [s * 1.15, -1.416, -1.745]);
    for (const [x, y, z, r] of [
      [1.127, -1.447, -1.744, 0.304],
      [0.091, -1.548, 2.43, 0.207],
    ]) {
      c(rubber, r, [s * (x - 0.078), y, z], [s * (x + 0.078), y, z], r, 16);
      c(zinc, r * 0.59, [s * (x + 0.08), y, z], [s * (x + 0.094), y, z], r * 0.59, 12);
      c(frame, r * 0.295, [s * (x + 0.098), y, z], [s * (x + 0.143), y, z], r * 0.295, 12);
    }
    b(ochre, s * 1.35, 0.89, -6.78, 0.173, 0.05, 0.602);
    b(pale, s * 0.954, -0.478, 2.144, 0.09, 0.059, 0.965, 0, s * -0.246, 0);
  }
  shell.finish();
  glass.finish();
  const main = rotor(hull, 0, 1.98, -0.14, 6.33, false, paint);
  const tail = rotor(hull, 0.278, 1.79, -8.23, 1.05, true, paint);
  const lamps = batch(
    hull,
    'NavigationLights',
    new T.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
  );
  lamps.oval(0xff3023, -2.021, -0.357, 1.524, 0.076, 0.076, 0.076);
  lamps.oval(0x45ffb4, 2.021, -0.357, 1.524, 0.076, 0.076, 0.076);
  lamps.oval(0xffebbe, 0, -0.472, 3.65, 0.125, 0.099, 0.076);
  lamps.finish();
  const beacon = new T.Mesh(
    new T.SphereGeometry(0.095, 8, 6),
    new T.MeshBasicMaterial({ color: 0xff2313, toneMapped: false }),
  );
  beacon.position.set(0, 2.768, -8.58);
  hull.add(beacon);
  return { hull, doors, main, tail, beacon };
}
