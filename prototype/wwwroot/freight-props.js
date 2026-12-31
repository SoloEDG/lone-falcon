import * as T from './three.js';
import { mergeGeometries } from './addons/utils/BufferGeometryUtils.js';

const pi = Math.PI;
const sides = [-1, 1];

export function noiseSource(seed = 69) {
  return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}

export function paintTexture(size, paint) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const c = canvas.getContext('2d');
  c.scale(size / 512, size / 512);
  paint(c, noiseSource());
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}

function timber(c, r) {
  c.fillStyle = '#4b3327';
  c.fillRect(0, 0, 512, 512);
  for (let j = 0; j < 8; j++) {
    const y = j * 64;
    c.fillStyle = ['#bd8554', '#c8935f', '#ba8758', '#ce9a63', '#d4a270'][j % 5];
    c.fillRect(0, y, 512, 61);
    c.fillStyle = '#ffd599';
    c.fillRect(0, y, 512, 2);
    c.fillStyle = '#865436';
    c.fillRect(0, y + 58, 512, 3);
    for (let i = 0; i < 91; i++) {
      const x = r() * 590 - 96,
        v = y + r() * 58;
      c.fillStyle = r() > 0.45 ? '#50352627' : '#ffdcaa30';
      c.fillRect(x, v, r() * 230, r() * 1.6);
    }
    const knot = 512 * r();
    c.strokeStyle = '#5839245e';
    for (let i = 0; i < 8; i++) {
      c.beginPath();
      c.ellipse(knot, y + 25, i * 3 + 6, i + 1, 0, 0, pi * 2);
      c.stroke();
    }
    for (const x of [42, 465]) {
      c.fillStyle = '#5d4836';
      c.beginPath();
      c.arc(x, y + 15, 3, 0, pi * 2);
      c.fill();
    }
  }
  c.fillStyle = '#342718cc';
  c.font = '900 38px monospace';
  c.fillText('C·07', 201, 176);
  c.fillStyle = '#eee6cc';
  c.fillRect(203, 330, 110, 62);
  c.fillStyle = '#392e25';
  c.font = 'bold 13px monospace';
  c.fillText('LF 084 2193', 213, 381);
  for (let i = 212; i < 304; i += 5) c.fillRect(i, 339, r() * 3 + 1, 25);
  for (let i = 0; i < 1200; i++) {
    c.fillStyle = r() > 0.7 ? '#d6bf9e55' : '#241b122c';
    c.fillRect(r() * 512, r() * 512, r() * 8, 0.5 + r() * 2);
  }
  c.fillStyle = '#fff';
  c.fillRect(0, 0, 16, 16);
}

function enamel(c, r) {
  const base = c.createLinearGradient(0, 0, 0, 512);
  for (const [a, tint] of [
    [0, '#64231e'],
    [0.07, '#cd3021'],
    [0.34, '#bd2315'],
    [0.68, '#be241e'],
    [0.93, '#902218'],
    [1, '#552721'],
  ])
    base.addColorStop(a, tint);
  c.fillStyle = base;
  c.fillRect(0, 0, 512, 512);
  for (const y of [48, 410]) {
    c.fillStyle = '#302d29';
    c.fillRect(0, y, 512, 42);
    c.fillStyle = '#ffb43e';
    for (let x = -28; x < 550; x += 32) {
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + 14, y);
      c.lineTo(x + 32, y + 42);
      c.lineTo(x + 18, y + 42);
      c.fill();
    }
  }
  c.textAlign = 'center';
  for (const x of [64, 192, 320, 448]) {
    c.save();
    c.translate(x, 245);
    c.scale(1, 2.3);
    c.rotate(pi / 4);
    c.fillStyle = '#f8eac3';
    c.fillRect(-33, -33, 66, 66);
    c.fillStyle = '#332821';
    c.fillRect(-29, -29, 58, 58);
    c.fillStyle = '#ffb532';
    c.fillRect(-26, -26, 52, 52);
    c.rotate(-pi / 4);
    c.fillStyle = '#291f1b';
    c.beginPath();
    c.moveTo(-13, 14);
    c.bezierCurveTo(-24, 2, -12, -1, -12, -10);
    c.lineTo(-7, -3);
    c.bezierCurveTo(-1, -13, -5, -14, 2, -26);
    c.bezierCurveTo(17, -12, 7, -11, 14, -2);
    c.lineTo(16, -7);
    c.bezierCurveTo(22, -1, 22, 10, 11, 14);
    c.closePath();
    c.fill();
    c.fillStyle = '#ffba34';
    c.beginPath();
    c.moveTo(-6, 14);
    c.lineTo(1, -6);
    c.lineTo(9, 14);
    c.fill();
    c.fillStyle = '#291f1b';
    c.fillRect(-17, 17, 34, 3);
    c.restore();
    c.fillStyle = '#f5dfb0';
    c.font = '900 35px sans-serif';
    c.save();
    c.translate(x, 395);
    c.scale(0.56, 1);
    c.fillText('FUEL 03', 0, 0);
    c.restore();
  }
  for (let i = 0; i < 800; i++) {
    c.fillStyle = r() > 0.5 ? '#ffebbb1d' : '#130f0a2e';
    c.fillRect(r() * 512, r() * 512, 0.2 + r() * 2, r() * 42);
  }
  for (let i = 0; i < 2800; i++) {
    const x = r() * 512,
      y = i % 3 ? r() * 512 : [14, 123, 377, 496][i % 4] + (r() - 0.5) * 36;
    c.fillStyle = r() > 0.3 ? '#3019137e' : '#ecbb8b75';
    c.fillRect(x, y, r() * 4, r() * 6);
  }
  c.fillStyle = '#fff';
  c.fillRect(0, 0, 16, 16);
}

// A small white swatch in the painted atlas lets hardware and panels share
// the same draw. All dimensions are in metres before instance scaling.
function body() {
  const parts = [];
  function add(g, tint, x, y, z, rx = 0, ry = 0, rz = 0, paint = false) {
    g.rotateX(rx).rotateZ(rz).rotateY(ry).translate(x, y, z);
    const { uv, position } = g.attributes;
    const colors = new Float32Array(position.count * 3);
    const col = new T.Color(tint);
    for (let i = 0; i < position.count; i++) {
      col.toArray(colors, i * 3);
      if (!paint) uv.setXY(i, 0.015, 0.985);
    }
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    parts.push(g);
  }
  const box = (tint, x, y, z, w, h, d, ry = 0, rz = 0, paint = false) =>
    add(new T.BoxGeometry(w, h, d), tint, x, y, z, 0, ry, rz, paint);
  const tube = (tint, y, r, h, x = 0, z = 0, segments = 24) =>
    add(new T.CylinderGeometry(r, r, h, segments), tint, x, y, z);
  return { add, box, tube, finish: () => mergeGeometries(parts) };
}

function caseGeometry() {
  const { box: b, finish } = body();
  b(0xffffff, 0, 0.85, 0, 2, 1.63, 1.7, 0, 0, true);
  for (let face = 0; face < 4; face++) {
    const angle = (face * pi) / 2;
    const span = face % 2 ? 1.8 : 2.1,
      depth = face % 2 ? 1.05 : 0.9;
    function rail(tint, x, y, n, w, h, d, tilt = 0) {
      b(
        tint,
        x * Math.cos(angle) + n * Math.sin(angle),
        y,
        n * Math.cos(angle) - x * Math.sin(angle),
        w,
        h,
        d,
        angle,
        tilt,
      );
    }
    for (const s of sides) {
      rail(0xd6a16e, 0, 0.85 + 0.772 * s, depth - 0.004, span, 0.142, 0.103);
      rail(0xc59059, s * (span / 2 - 0.104), 0.854, depth - 0.008, 0.132, 1.41, 0.09);
      rail(0xdfb177, s * span * 0.263, 0.845, depth - 0.006, 0.097, 1.485, 0.082, -s * 0.345);
      rail(0x5b5040, s * span * 0.327, 0.85, depth + 0.052, 0.064, 1.688, 0.016);
      for (const v of sides) {
        rail(
          0x493e33,
          s * (span / 2 - 0.135),
          0.85 + v * 0.762,
          depth + 0.054,
          0.247,
          0.115,
          0.016,
        );
        rail(
          0xb6b09c,
          s * (span / 2 - 0.153),
          0.85 + v * 0.761,
          depth + 0.069,
          0.043,
          0.044,
          0.019,
        );
      }
    }
  }
  for (const s of sides) b(0x4f483e, s * 0.685, 1.684, 0, 0.069, 0.035, 1.92);
  return finish();
}
function drumGeometry() {
  const { add, tube, finish } = body();
  add(
    new T.CylinderGeometry(0.454, 0.454, 1.252, 28, 1, true),
    0xffffff,
    0,
    0.636,
    0,
    0,
    pi * 0.25,
    0,
    true,
  );
  for (const y of [0.034, 0.319, 0.96, 1.244]) {
    tube(0x432421, y, 0.469, 0.063);
    tube(0x6f4c3f, y + 0.011, 0.477, 0.031);
    tube(0xa78160, y + 0.026, 0.471, 0.009);
  }
  tube(0x812a1e, 1.24, 0.451, 0.034);
  tube(0xb2442a, 1.257, 0.369, 0.014);
  for (const s of sides) {
    tube(0x48291e, 1.26, 0.067, s < 0 ? 0.029 : 0.026, s * 0.282, 0, 8);
    tube(0xa2937d, 1.277, 0.049, 0.018, s * 0.282, 0, 8);
    tube(0x554330, 1.286, 0.032, 0.01, s * 0.282, 0, 6);
  }
  return finish();
}

export function grenade(environment, material) {
  const { add, box, tube, finish } = body();
  tube(0x415648, 0, 0.051, 0.164);
  tube(0xf0e2ba, 0.002, 0.052, 0.059);
  for (const y of [-0.08, 0.078]) tube(0x13201e, y, 0.056, 0.012);
  for (const y of [-0.067, 0.067]) tube(0x859589, y, 0.052, 0.003);
  for (const y of [-0.022, 0.026]) tube(0x46605b, y, 0.0524, 0.003);
  // A stamped double chevron on the band. The lever and pull ring share
  // the same merged batch as the canister in both views.
  for (const s of [-1, 1]) {
    for (const y of [-0.007, 0.006])
      box(0x294341, s * 0.009, y, 0.052, 0.021, 0.006, 0.002, 0, -0.52 * s);
  }
  add(new T.TorusGeometry(0.019, 0.0022, 6, 20), 0xabc0b9, -0.035, 0.092, 0.031, 0.42);
  box(0xd08435, -0.025, 0.103, 0.021, 0.028, 0.008, 0.012);
  tube(0x364644, 0.094, 0.032, 0.027);
  box(0xb2b9ab, 0.001, 0.114, 0, 0.085, 0.014, 0.025);
  box(0x69736f, 0.056, 0.043, 0, 0.012, 0.144, 0.022, 0, 0.19);
  const mesh = new T.Mesh(
    finish(),
    material ??
      new T.MeshStandardMaterial({
        vertexColors: true,
        envMap: environment,
        roughness: 0.43,
        metalness: 0.37,
      }),
  );
  mesh.name = 'SmokeCanister';
  mesh.visible = false;
  return mesh;
}

function cracks(c, r) {
  c.translate(256, 256);
  for (let n = 0; n < 96; n++) {
    const a = r() * pi * 2;
    const length = (0.22 + r() * 0.78) * 244;
    c.save();
    c.scale(1, 0.69);
    c.rotate(a);
    c.fillStyle = n % 4 ? '#2c150ce9' : '#e1b07b';
    c.beginPath();
    c.moveTo(0, -4);
    c.lineTo(length * 0.46, r() * 19 - 8);
    c.lineTo(length, r() * 11 - 4);
    c.lineTo(length * 0.54, r() * 22 - 3);
    c.lineTo(5, 9);
    c.closePath();
    c.fill();
    c.restore();
  }
  const g = c.createRadialGradient(0, 0, 14, 0, 0, 119);
  g.addColorStop(0, '#170e09');
  g.addColorStop(0.45, '#38190be0');
  g.addColorStop(1, '#5d2e1400');
  c.fillStyle = g;
  c.fillRect(-128, -128, 256, 256);
}
function stain(c, r) {
  const g = c.createRadialGradient(256, 256, 52, 256, 256, 252);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.46, '#ffffffab');
  g.addColorStop(1, '#ffffff00');
  c.fillStyle = g;
  c.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 5800; i++) {
    const a = r() * pi * 2,
      t = r() * 238;
    c.clearRect(256 + t * Math.cos(a), 256 + t * Math.sin(a), r() * 7, r() * 5);
  }
}
export function instances(scene, geometry, material, count, name) {
  const mesh = new T.InstancedMesh(geometry, material, Math.max(count, 1));
  mesh.name = name;
  mesh.frustumCulled = false;
  mesh.count = 0;
  mesh.visible = false;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(mesh);
  return mesh;
}
export function flush(mesh) {
  mesh.visible = mesh.count > 0;
  mesh.instanceMatrix.needsUpdate = true;
}

export function freight(scene, rows, maps, renderer) {
  const solid = (g, paint, count, name, metalness) => {
    const mat = new T.MeshStandardMaterial({
      map: paintTexture(512, paint),
      vertexColors: true,
      metalness,
      roughness: 0.66,
      envMap: maps.reflection,
      envMapIntensity: 0.58,
    });
    const mesh = instances(scene, g, mat, count, name);
    mesh.castShadow = mesh.receiveShadow = true;
    return mesh;
  };
  const drums = solid(drumGeometry(), enamel, rows.length, 'FuelDrums', 0.32);
  const boxes = solid(caseGeometry(), timber, rows.length, 'CargoCases', 0.06);
  const decal = (name, tint, paint, n, opacity) =>
    instances(
      scene,
      new T.PlaneGeometry(),
      new T.MeshBasicMaterial({
        color: tint,
        map: paintTexture(256, paint),
        depthWrite: false,
        transparent: true,
        opacity,
      }),
      n,
      name,
    );
  const hits = decal('WoodFractures', 0xffffff, cracks, rows.length * 2, 1);
  const contacts = decal('FreightShade', 0x251b13, stain, rows.length, 0.62);
  const scorch = decal('BlastScars', 0x251b16, stain, rows.length, 0.93);
  const item = new T.Object3D();
  function put(mesh, x, y, z, w, h, d, rx = 0, ry = 0) {
    item.position.set(x, y, z);
    item.scale.set(w, h, d);
    item.rotation.set(rx, ry, 0, 'YXZ');
    item.updateMatrix();
    mesh.setMatrixAt(mesh.count++, item.matrix);
  }
  return (shadow = true) => {
    boxes.count = drums.count = hits.count = contacts.count = scorch.count = 0;
    for (const row of rows) {
      const { x, z, w, h, d, oil, hp } = row;
      if (!hp) {
        if (oil) put(scorch, x, 0.018, z, 4.93, 4.21, 1, -pi / 2, 0.42 * x);
        else put(contacts, x, 0.017, z, w * 1.5, d * 1.42, 1, -pi / 2);
        continue;
      }
      if (oil) put(drums, x, 0, z, w / 0.96, h / 1.28, d / 0.96);
      else put(boxes, x, 0, z, w / 2.1, h / 1.7, d / 1.8);
      put(contacts, x, 0.014, z, w * 1.66, d * 1.66, 1, -pi / 2);
      for (let i = 0; i < row.marks.length; i++) {
        const p = row.marks[i],
          scale = i ? 0.91 : 0.56;
        const sx = p.x > x ? 1 : -1,
          sz = p.z > z ? 1 : -1;
        const dx = w / 2 - Math.abs(x - p.x),
          dz = d / 2 - Math.abs(z - p.z);
        const side = dx < dz,
          top = h - p.y < Math.min(dx, dz);
        put(
          hits,
          side && !top ? x + sx * (w / 2 + 0.09) : p.x,
          top ? h + 0.027 : p.y,
          !side && !top ? z + sz * (d / 2 + 0.088) : p.z,
          scale,
          scale,
          1,
          top ? -pi / 2 : 0,
          top ? 0 : side ? (sx * pi) / 2 : sz < 0 ? pi : 0,
        );
      }
    }
    for (const mesh of [drums, boxes, hits, contacts, scorch]) flush(mesh);
    if (shadow) renderer.shadowMap.needsUpdate = true;
  };
}
