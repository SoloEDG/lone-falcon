import * as T from './three.js';
import { palmFrond, tuft } from './foliage.js';

// Bake road furniture into spatial batches once. No per-bolt object traversal,
// material switching, or full-map instance buffer updates during the drive.
export function kit(root, maps, owned) {
  let seed = 3791;
  const rnd = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  const cube = new T.BoxGeometry();
  const pipe = new T.CylinderGeometry(1, 1, 1, 9);
  const tower = new T.CylinderGeometry(0.47, 1, 1, 12);
  const round = new T.CylinderGeometry(1, 1, 1, 20);
  const rock = new T.IcosahedronGeometry(1, 0);
  const leaf = palmFrond(),
    grass = tuft();
  const dish = new T.SphereGeometry(1, 22, 7, 0, Math.PI * 2, Math.PI * 0.5, Math.PI * 0.5);
  const eye = new T.SphereGeometry(1, 14, 8);
  const material = new T.MeshLambertMaterial({
    vertexColors: true,
    map: maps.cracked_concrete_wall ?? null,
    side: T.DoubleSide,
  });
  // Metre-scale mottling lets small props and large facades share a program.
  material.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace(
      '#include <map_fragment>',
      `
      #ifdef USE_MAP
        float patina=texture2D(map,vMapUv).g;
        diffuseColor.rgb*=.75+.61*patina;
      #endif
    `,
    );
  };
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d');
  const lettering = new T.CanvasTexture(canvas);
  lettering.colorSpace = T.SRGBColorSpace;
  lettering.anisotropy = 2;
  owned.push(lettering);
  const labels = new T.MeshBasicMaterial({ map: lettering, toneMapped: false });
  const batches = new Map();
  let active = null;
  function bucket(z, paint = material) {
    if (active) return active;
    const band = Math.floor(z / 82);
    const key = paint === labels ? 'signs' : band;
    if (!batches.has(key)) batches.set(key, blank(paint));
    return batches.get(key);
  }
  function blank(mat) {
    return { p: [], n: [], c: [], uv: [], i: [], mat };
  }
  const matrix = new T.Matrix4(),
    quat = new T.Quaternion(),
    euler = new T.Euler();
  const pos = new T.Vector3(),
    scale = new T.Vector3(),
    normalMatrix = new T.Matrix3();
  const v = new T.Vector3(),
    normal = new T.Vector3(),
    color = new T.Color(),
    axis = new T.Vector3(0, 1, 0);
  function emit(g, c, tile = 0.163) {
    const { position: p, normal: n, color: t } = g.attributes;
    const batch = bucket(pos.z);
    const start = batch.p.length / 3;
    matrix.compose(pos, quat, scale);
    normalMatrix.getNormalMatrix(matrix);
    color.set(c);
    for (let j = 0; j < p.count; j++) {
      v.fromBufferAttribute(p, j).applyMatrix4(matrix);
      normal.fromBufferAttribute(n, j).applyNormalMatrix(normalMatrix);
      batch.p.push(v.x, v.y, v.z);
      batch.n.push(normal.x, normal.y, normal.z);
      const side = Math.abs(normal.x) > 0.66;
      batch.uv.push((side ? v.z : v.x) * tile, (Math.abs(normal.y) > 0.66 ? v.z : v.y) * tile);
      const ao = T.MathUtils.lerp(0.7, 1, T.MathUtils.smoothstep(v.y, -0.27, 0.64));
      if (t)
        batch.c.push(color.r * t.getX(j) * ao, color.g * t.getY(j) * ao, color.b * t.getZ(j) * ao);
      else batch.c.push(color.r * ao, color.g * ao, color.b * ao);
    }
    if (g.index) for (const id of g.index.array) batch.i.push(start + id);
    else for (let j = 0; j < p.count; j++) batch.i.push(start + j);
  }
  function box(c, x, y, z, w, h, d, ry = 0, rz = 0, rx = 0, g = cube) {
    pos.set(x, y, z);
    scale.set(w, h, d);
    quat.setFromEuler(euler.set(rx, ry, rz, 'YXZ'));
    emit(g, c);
  }
  function post(c, x, y, z, r, h, rx = 0, rz = 0, g = r > 0.4 ? round : pipe) {
    box(c, x, y, z, r, h, r, 0, rz, rx, g);
  }
  function beam(c, a, b, w, depth = w, g = cube) {
    pos.set((a[0] + b[0]) * 0.5, (a[1] + b[1]) * 0.5, (a[2] + b[2]) * 0.5);
    v.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    scale.set(w, v.length(), depth);
    quat.setFromUnitVectors(axis, v.normalize());
    emit(g, c);
  }
  function cable(c, a, b, sag, r = 0.036) {
    let prev = a;
    for (let k = 1; k <= 9; k++) {
      const u = k / 9;
      const next = [
        a[0] + (b[0] - a[0]) * u,
        a[1] + (b[1] - a[1]) * u - 4 * sag * u * (1 - u),
        a[2] + (b[2] - a[2]) * u,
      ];
      beam(c, prev, next, r);
      prev = next;
    }
  }
  let signIndex = 0;
  function sign(title, subtitle, x, y, z, w, h, bg = '#105461', fg = '#fcf2d9') {
    const offset = signIndex++ * 128;
    ctx.fillStyle = bg;
    ctx.fillRect(0, offset, 1024, 128);
    ctx.strokeStyle = fg;
    ctx.lineWidth = 3;
    ctx.strokeRect(6, offset + 5, 1012, 118);
    ctx.fillStyle = fg;
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.font = 'bold 73px sans-serif';
    ctx.fillText(title, 34, offset + 66, 593);
    ctx.textAlign = 'right';
    ctx.font = 'bold 47px sans-serif';
    ctx.fillText(subtitle, 985, offset + 66, 353);
    const b = bucket(z, labels);
    const start = b.p.length / 3;
    const u0 = 1 - (offset + 127) / 1024,
      u1 = 1 - (offset + 1) / 1024;
    b.p.push(
      x - w / 2,
      y - h / 2,
      z,
      x + w / 2,
      y - h / 2,
      z,
      x - w / 2,
      y + h / 2,
      z,
      x + w / 2,
      y + h / 2,
      z,
    );
    b.uv.push(0.001, u0, 0.999, u0, 0.001, u1, 0.999, u1);
    b.i.push(start, start + 1, start + 2, start + 2, start + 1, start + 3);
    box(0x29383b, x, y, z - 0.1, w + 0.095, h + 0.095, 0.14);
  }
  function mesh(data, name) {
    const geo = new T.BufferGeometry();
    for (const [key, arr, dim] of [
      ['position', data.p, 3],
      ['uv', data.uv, 2],
      ['color', data.c, 3],
      ['normal', data.n, 3],
    ])
      if (arr.length) geo.setAttribute(key, new T.Float32BufferAttribute(arr, dim));
    geo.setIndex(data.i);
    const model = new T.Mesh(geo, data.mat);
    model.name = name;
    root.add(model);
    return model;
  }
  function rotor(build) {
    active = blank(material);
    build();
    const blades = mesh(active, 'Turbine');
    active = null;
    return blades;
  }
  function build() {
    for (const [name, b] of batches) mesh(b, 'Route ' + name);
    batches.clear();
    for (const geo of [tower, cube, pipe, round, rock, leaf, grass, dish, eye]) geo.dispose();
  }
  return {
    box,
    post,
    beam,
    cable,
    sign,
    rnd,
    rock,
    leaf,
    grass,
    eye,
    dish,
    pipe,
    tower,
    rotor,
    build,
  };
}
