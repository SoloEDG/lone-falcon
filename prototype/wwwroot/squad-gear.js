import * as T from './three.js';
import { mergeGeometries } from './addons/utils/BufferGeometryUtils.js';

const jackets = [0x8c4936, 0xc07227, 0x638062, 0x526881].map((c) => new T.Color(c));
const slate = 0x334154,
  carbon = 0x1c262d,
  brass = 0xf3aa3c,
  red = 0xda4927,
  khaki = 0xa79a6e;
const sides = [-1, 1];

// patrolBatch appends each part's unique coarse vertices in order. Mark the
// jacket once on the shared mesh so distance never changes a team's colour.
export function uniformTint(distant, parts) {
  const g = distant.geometry;
  if (!g.hasAttribute('jacket')) {
    const mask = new Uint8Array(g.attributes.position.count);
    let start = 0;
    for (const { mesh, far } of parts) {
      const end = start + new Set(far.index.array).size;
      if (mesh.material.name === 'Jacket') mask.fill(1, start, end);
      start = end;
    }
    g.setAttribute('jacket', new T.BufferAttribute(mask, 1));
  }
  const mat = (distant.material = distant.material.clone());
  const dye = new T.Color();
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.dye = { value: dye };
    shader.vertexShader =
      'attribute float jacket; uniform vec3 dye;\n' +
      shader.vertexShader.replace(
        '#include <color_vertex>',
        '#include <color_vertex>\nvColor.rgb *= mix(vec3(1.),dye,jacket);',
      );
  };
  return (role) => {
    const c = jackets[role],
      base = jackets[0];
    dye.setRGB(c.r / base.r, c.g / base.g, c.b / base.b);
  };
}

// One rigid batch per moving part. A role changes the outer shape even
// from behind, where neither face nor the front of the weapon is visible.
function shape(name, material, make) {
  const parts = [];
  function add(g, c, x, y, z, rx = 0, rz = 0) {
    g.rotateX(rx).rotateZ(rz).translate(x, y, z);
    const color = new T.Color(c);
    const n = g.attributes.position.count;
    const rgb = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) color.toArray(rgb, 3 * i);
    g.setAttribute('color', new T.BufferAttribute(rgb, 3));
    parts.push(g);
  }
  const box = (c, x, y, z, w, h, d, rx, rz) => add(new T.BoxGeometry(w, h, d), c, x, y, z, rx, rz);
  const dome = (c, x, y, z, w, h, d) =>
    add(new T.SphereGeometry(1, 10, 6).scale(w, h, d), c, x, y, z);
  const barrel = (c, z, r, len) =>
    add(new T.CylinderGeometry(r, r, len, 12), c, 0, 0.091, z, Math.PI / 2);
  make(box, dome, barrel);
  const part = new T.Mesh(mergeGeometries(parts), material);
  part.name = name;
  part.castShadow = part.receiveShadow = true;
  return part;
}

function flare() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d');
  c.translate(64, 64);
  function streak(x, y, a) {
    c.save();
    c.rotate(a);
    c.scale(x, y);
    const glow = c.createRadialGradient(0, 0, 0, 0, 0, 63);
    for (const [u, tint] of [
      [0, '#ffffff'],
      [0.15, '#fff5b9'],
      [0.38, '#ff6921ab'],
      [1, '#fb430000'],
    ])
      glow.addColorStop(u, tint);
    c.fillStyle = glow;
    c.fillRect(-64, -64, 128, 128);
    c.restore();
  }
  streak(0.68, 0.68, 0);
  streak(1, 0.074, -0.13);
  streak(0.57, 0.079, 1.44);
  streak(0.21, 0.21, 0);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  return new T.SpriteMaterial({
    map,
    blending: T.AdditiveBlending,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    toneMapped: false,
  });
}

export function squadGear(actors, environment) {
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    envMap: environment,
    roughness: 0.74,
    metalness: 0.09,
  });
  const assault = shape('AssaultRig', material, (b, d) => {
    b(carbon, 0, 0.286, 0.143, 0.268, 0.31, 0.149);
    b(0x754936, 0, 0.279, 0.225, 0.202, 0.23, 0.036);
    b(brass, 0, 0.313, 0.245, 0.195, 0.028, 0.008);
    b(brass, 0, 0.27, 0.245, 0.195, 0.014, 0.008);
    for (const side of sides) {
      d(0x65392d, side * 0.208, 0.36, -0.01, 0.093, 0.09, 0.124);
      b(brass, side * 0.247, 0.372, -0.06, 0.078, 0.045, 0.148, 0, -side * 0.3);
      for (let i = 0; i < 2; i++) {
        const x = side * (0.062 + i * 0.07);
        b(carbon, x, 0.235, -0.153, 0.054, 0.156, 0.058, 0.06);
        b(0xb9743f, x, 0.272, -0.187, 0.055, 0.037, 0.015);
      }
    }
    b(slate, 0.106, 0.507, 0.18, 0.009, 0.225, 0.01);
  });
  const cape = shape('SniperMantle', material, (b, d) => {
    d(0x4a523e, 0, 0.412, 0.024, 0.292, 0.104, 0.176);
    d(0x475039, 0, 0.274, 0.123, 0.21, 0.213, 0.101);
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12,
        x = 0.25 * Math.cos(a),
        z = 0.15 * Math.sin(a);
      const shade = [0x788563, 0x464d3c, khaki, 0x67764d][i % 4];
      b(
        shade,
        x,
        0.364 + (i % 3) * 0.023,
        z,
        0.067,
        0.117 + 0.068 * Math.sin(4.35 * i),
        0.069,
        -z * 0.9,
        Math.sin(i) * 0.35,
      );
    }
  });
  const hood = shape('SniperHood', material, (b, d) => {
    d(0x546444, 0, 0.149, 0.039, 0.151, 0.15, 0.143);
    d(0x6b744d, 0, 0.205, -0.006, 0.149, 0.096, 0.172);
    b(0x29312b, 0, 0.171, -0.123, 0.22, 0.041, 0.063);
    for (const side of sides)
      b(khaki, 0.12 * side, 0.139, -0.056, 0.046, 0.126, 0.062, -0.32, 0.18 * side);
  });
  const optic = shape('SniperOptic', material, (b, d, tube) => {
    tube(carbon, -0.059, 0.032, 0.279);
    tube(0x485250, -0.162, 0.043, 0.082);
    tube(carbon, -0.206, 0.034, 0.009);
    tube(0xa45737, -0.212, 0.029, 0.005);
    for (const z of [0.046, -0.097]) {
      tube(0x7e7e6c, z, 0.034, 0.018);
      b(carbon, 0, 0.043, z, 0.038, 0.058, 0.021);
    }
    d(carbon, 0, 0.122, -0.032, 0.022, 0.022, 0.022);
  });
  const plates = shape('HeavyPlates', material, (b, d) => {
    b(slate, 0, 0.246, 0.147, 0.359, 0.35, 0.177);
    b(carbon, 0, 0.267, 0.238, 0.325, 0.249, 0.039);
    b(slate, 0, 0.246, -0.139, 0.351, 0.306, 0.094);
    for (const s of sides) {
      d(carbon, 0.229 * s, 0.355, -0.006, 0.126, 0.134, 0.143);
      b(0x687e8b, 0.276 * s, 0.367, 0.006, 0.119, 0.153, 0.223, 0, -s * 0.38);
      b(red, 0.329 * s, 0.35, 0.002, 0.031, 0.062, 0.221, 0, -s * 0.38);
      for (const z of [-0.193, 0.257]) {
        b(carbon, 0.078 * s, 0.273, z, 0.135, 0.18, 0.034);
        b(red, 0.064 * s, 0.291, z + Math.sign(z) * 0.02, 0.096, 0.038, 0.014, 0, s * 0.37);
        b(0x98a6aa, 0.064 * s, 0.229, z + Math.sign(z) * 0.02, 0.092, 0.014, 0.014);
      }
    }
  });
  const helm = shape('HeavyHelmet', material, (b, d) => {
    d(slate, 0, 0.193, 0.005, 0.155, 0.139, 0.165);
    b(0x101b23, 0, 0.124, -0.145, 0.223, 0.126, 0.066);
    b(0x55707d, 0, 0.151, -0.18, 0.204, 0.053, 0.011);
    b(0xabcacc, 0, 0.167, -0.188, 0.169, 0.008, 0.004);
    for (const side of sides) {
      b(carbon, 0.123 * side, 0.129, 0, 0.066, 0.157, 0.136);
      b(red, 0.154 * side, 0.116, -0.012, 0.012, 0.039, 0.106);
    }
  });
  const optics = flare();
  for (const a of actors) {
    const chest = a.root.getObjectByName('Chest'),
      head = a.root.getObjectByName('Head');
    const group = (bone, ...models) =>
      models.map((model) => {
        const part = model.clone();
        bone.add(part);
        part.visible = false;
        return part;
      });
    const bodies = group(chest, assault, cape, plates);
    const [cap, helmet] = group(head, hood, helm);
    const [scope] = group(a.gun, optic);
    const glint = new T.Sprite(optics.clone());
    glint.name = 'SniperGlint';
    glint.visible = false;
    glint.position.set(0, 0.091, -0.227);
    scope.add(glint);
    let current = -1;
    a.outfit = (role = 0) => {
      if (current === role) return;
      current = role;
      a.materials.Jacket.color.copy(jackets[role]);
      a.tint(role);
      for (let i = 0; i < bodies.length; i++) bodies[i].visible = role === i + 1;
      cap.visible = scope.visible = role === 2;
      helmet.visible = role === 3;
      glint.visible = false;
    };
    a.warning = (p, distance, focus) => {
      const value = p.aim ?? 0;
      glint.visible = current === 2 && !!p.alive && !!p.sees && !!p.seen && value > 0;
      if (!glint.visible) return;
      const power = T.MathUtils.smoothstep(value, 0, 0.98);
      glint.material.opacity = 0.44 + 0.56 * power;
      glint.scale.setScalar(
        T.MathUtils.clamp(distance * 0.062, 0.42, 3.3) * (0.61 + power * 0.81) * (1 - 0.49 * focus),
      );
    };
  }
}
