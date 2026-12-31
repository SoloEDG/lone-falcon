import * as T from './three.js';
import { runWeight, strideLength } from './gait.js';
import { nightOwl, owlMuzzle } from './night-owl.js';
import { grenade } from './freight-props.js';
import { RoundedBoxGeometry } from './addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from './addons/utils/BufferGeometryUtils.js';

const { smoothstep, lerp, clamp } = T.MathUtils;
const bone = 0xe4e8d9,
  ice = 0x8cb0b6,
  amber = 0xef7029,
  copper = 0xdb9f53;
const black = 0x19262b,
  slate = 0x38505a,
  edge = 0x789198;
const glove = 0x75583d,
  leather = 0x493926,
  seam = 0xc3a377;
const vec = (...v) => new T.Vector3(...v);

// Brushed steel and short scratches in one small mipmapped tile. The red
// and green channels encode paint wear and roughness for both weapons.
function finishMap() {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 256;
  const brush = tile.getContext('2d');
  const grain = brush.createImageData(256, 256);
  let seed = 7391;
  const random = () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  for (let row = 0; row < 256; row++) {
    const stripe = random() * 16;
    for (let x = 0; x < 256; x++) {
      const i = 4 * (row * 256 + x);
      grain.data[i + 1] = 148 + random() * 83 + stripe;
      grain.data[i + 2] = 83 + stripe * 3 + random() * 91;
      grain.data[i + 3] = 255;
    }
  }
  brush.putImageData(grain, 0, 0);
  brush.strokeStyle = '#d568ef';
  for (let i = 0; i < 104; i++) {
    const x = random() * 256,
      y = random() * 256;
    brush.beginPath();
    brush.moveTo(x, y);
    brush.lineTo(x + 3 + random() ** 3 * 34, y + random() * 9 - 4);
    brush.lineWidth = 0.35 + random() * 0.58;
    brush.stroke();
  }
  const texture = new T.CanvasTexture(tile);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  return texture;
}

// Bake each connected piece into a single coloured mesh. All dimensions are
// in local metres, with the viewing direction along -Z.
function batch(parent, material, name) {
  const parts = [];
  function add(g, color, x, y, z, rx = 0, ry = 0, rz = 0) {
    if (g.index) g = g.toNonIndexed();
    g.rotateX(rx).rotateY(ry).rotateZ(rz).translate(x, y, z);
    const { position, normal, uv } = g.attributes,
      base = new T.Color(color);
    const colors = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      const u = position.getX(i),
        v = position.getY(i),
        w = position.getZ(i);
      const value = 0.91 + 0.085 * normal.getY(i) + 0.025 * Math.sin(411 * u + 563 * v - 281 * w);
      colors[3 * i] = base.r * value;
      colors[3 * i + 1] = base.g * value;
      colors[3 * i + 2] = base.b * value;
      uv.setXY(i, (w + u * 0.66) * 5, (v - u * 0.48) * 5);
    }
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    parts.push(g);
  }
  function box(color, x, y, z, w, h, d, r = 0, rx = 0, rz = 0) {
    add(
      r ? new RoundedBoxGeometry(w, h, d, 1, r) : new T.BoxGeometry(w, h, d),
      color,
      x,
      y,
      z,
      rx,
      0,
      rz,
    );
  }
  function oval(color, x, y, z, w, h, d, rz = 0) {
    add(new T.SphereGeometry(1, 12, 8).scale(w, h, d), color, x, y, z, 0, 0, rz);
  }
  function shaft(color, z, len, r, y = 0, x = 0) {
    add(new T.CylinderGeometry(r, r, len, 16), color, x, y, z, Math.PI / 2);
  }
  function finish() {
    const mesh = new T.Mesh(mergeGeometries(parts), material);
    mesh.name = name;
    mesh.frustumCulled = false;
    parent.add(mesh);
    return mesh;
  }
  return { box, oval, shaft, add, finish };
}

function buildReceiver(rig, metal) {
  const { box: b, shaft: c, add, finish } = batch(rig, metal, 'Falcon07');
  // Split spine and inset, with an open sight so the centre stays clear.
  b(black, 0, -0.01, 0.063, 0.082, 0.079, 0.38, 0.012);
  b(bone, 0, 0.011, 0.073, 0.085, 0.064, 0.34, 0.015);
  b(ice, 0, 0.04, 0.091, 0.054, 0.014, 0.306, 0.006);
  b(slate, 0, 0.048, 0.091, 0.031, 0.006, 0.278, 0.002);
  b(bone, 0, 0.052, 0.093, 0.017, 0.003, 0.25);
  // Inlaid sight rail, alternating engraved witness marks and two
  // captive screws. All added detail stays in the receiver's one draw.
  b(black, 0, 0.0538, 0.104, 0.013, 0.0014, 0.191);
  b(copper, 0, 0.0548, 0.105, 0.002, 0.001, 0.162);
  for (let i = 0; i < 13; i++) {
    const z = 0.021 + i * 0.013;
    b(i % 3 ? edge : amber, -0.006, 0.055, z, i % 3 ? 0.004 : 0.009, 0.001, 0.002);
  }
  for (const z of [0.028, 0.166]) {
    for (const sign of [-1, 1]) {
      add(new T.CylinderGeometry(0.0045, 0.005, 0.0016, 10), slate, 0.02 * sign, 0.047, z);
      b(black, 0.02 * sign, 0.048, z, 0.005, 0.0007, 0.0014);
    }
  }
  b(amber, 0, 0.013, 0.185, 0.087, 0.067, 0.024, 0.011);
  b(black, 0, 0.014, 0.235, 0.089, 0.07, 0.029, 0.012);
  b(slate, 0, -0.004, 0.294, 0.075, 0.076, 0.113, 0.018);
  b(black, 0, -0.019, 0.346, 0.085, 0.112, 0.032, 0.011);
  b(amber, 0, -0.016, -0.068, 0.085, 0.067, 0.06, 0.009);
  b(black, 0, -0.032, -0.127, 0.081, 0.049, 0.107, 0.007);
  b(slate, 0, 0.042, -0.052, 0.067, 0.019, 0.122, 0.003);
  for (let i = 0; i < 8; i++)
    b(i === 7 ? edge : black, 0, 0.054, -0.106 + 0.015 * i, 0.062, 0.009, 0.009, 0.001);
  for (const s of [-1, 1]) {
    b(black, s * 0.043, 0.003, 0.066, 0.003, 0.027, 0.145, 0.001);
    b(ice, s * 0.045, 0.004, 0.076, 0.003, 0.012, 0.114);
    b(copper, s * 0.046, 0.003, 0.039, 0.003, 0.008, 0.034);
    for (let i = 0; i < 3; i++)
      b(
        i === 0 ? black : amber,
        s * 0.043,
        -0.002,
        -0.014 + i * 0.012,
        0.003,
        0.059,
        0.007,
        0,
        -0.26,
      );
    for (const j of [-0.084, 0.148, 0.216]) {
      add(
        new T.CylinderGeometry(0.0038, 0.0038, 0.006, 8),
        black,
        s * 0.043,
        0.012,
        j,
        0,
        0,
        Math.PI / 2,
      );
    }
    b(black, s * 0.018, 0.063, -0.029, 0.008, 0.025, 0.019, 0.003);
    b(0xb1f3ca, s * 0.018, 0.069, -0.019, 0.005, 0.004, 0.002);
  }
  // Fore-end, insulated vents and muzzle band.
  c(slate, -0.317, 0.452, 0.018);
  c(black, -0.235, 0.232, 0.029, 0.004);
  b(bone, 0, -0.002, -0.236, 0.072, 0.07, 0.226, 0.017);
  b(amber, 0, -0.028, -0.237, 0.074, 0.032, 0.221, 0.009);
  b(ice, 0, 0.034, -0.237, 0.05, 0.012, 0.204, 0.005);
  for (let i = 0; i < 6; i++) {
    b(black, 0, 0.04, -0.307 + 0.028 * i, 0.033, 0.003, 0.012, 0.001);
    for (const s of [-1, 1])
      b(amber, s * 0.036, 0.008, -0.314 + 0.027 * i, 0.003, 0.013, 0.012, 0, -0.28);
  }
  for (const z of [-0.363, -0.123]) c(black, z, 0.028, 0.041);
  c(ice, -0.423, 0.092, 0.019);
  c(amber, -0.465, 0.024, 0.021);
  c(black, -0.518, 0.05, 0.017);
  c(slate, -0.565, 0.065, 0.023);
  c(black, -0.599, 0.006, 0.022);
  c(0x090f11, -0.603, 0.004, 0.014);
  for (let j = 0; j < 3; j++) c(edge, -0.55 - 0.012 * j, 0.003, 0.0236);
  for (const s of [-1, 1])
    b(black, s * 0.013, 0.045, -0.493, 0.005, 0.057, 0.021, 0.002, 0, -0.12 * s);
  b(black, 0, 0.045, -0.495, 0.006, 0.045, 0.009);
  b(amber, 0, 0.067, -0.491, 0.005, 0.007, 0.003);
  finish();
  const mag = batch(rig, metal, 'ViewMagazine');
  mag.box(slate, 0, -0.112, -0.08, 0.061, 0.161, 0.09, 0.009, 0.13);
  mag.box(black, 0, -0.19, -0.091, 0.067, 0.022, 0.096, 0.004, 0.13);
  for (let j = 0; j < 3; j++)
    mag.box(black, -0.031, -0.12, -0.112 + 0.023 * j, 0.004, 0.123, 0.009, 0, 0.13);
  return mag.finish();
}

function buildHands(rig, fabric) {
  const support = new T.Group();
  rig.add(support);
  const hand = batch(support, fabric, 'SupportGlove');
  hand.oval(glove, -0.014, -0.057, 0, 0.058, 0.036, 0.062, -0.26);
  hand.oval(leather, -0.049, -0.042, -0.013, 0.017, 0.035, 0.052, -0.35);
  hand.oval(0x594330, -0.009, -0.065, 0.041, 0.044, 0.03, 0.029, -0.26);
  for (let j = 0; j < 7; j++)
    hand.box(
      seam,
      (j - 3) * 0.008 - 0.012,
      -0.059,
      0.07 - 0.001 * (j - 3) ** 2,
      0.004,
      0.002,
      0.001,
    );
  hand.oval(glove, -0.046, -0.012, -0.012, 0.015, 0.024, 0.047, -0.35);
  hand.oval(0xb3855b, -0.046, 0.002, -0.035, 0.012, 0.014, 0.026, -0.3);
  for (let i = 0; i < 4; i++) {
    const z = -0.04 + i * 0.024;
    hand.oval(glove, 0.018, -0.048, z, 0.035, 0.018, 0.012, 0.59);
    hand.oval(leather, 0.043, -0.023, z, 0.011, 0.025, 0.011, -0.24);
    hand.oval(glove, 0.04, -0.006, z, 0.011, 0.016, 0.011, 0.4);
    hand.box(seam, -0.05, -0.031, z, 0.002, 0.003, 0.015);
  }
  hand.finish();
  const arm = batch(rig, fabric, 'SupportSleeve');
  arm.add(new T.CylinderGeometry(0.046, 0.057, 1, 16), 0x596054, 0, 0.5, 0);
  for (const [y, h, r, c] of [
    [0.16, 0.29, 0.059, 0x4a5146],
    [0.62, 0.13, 0.052, leather],
    [0.73, 0.065, 0.053, 0x302d23],
    [0.86, 0.21, 0.048, glove],
  ]) {
    arm.add(new T.CylinderGeometry(r, r * 1.03, h, 16), c, 0, y, 0);
  }
  for (let i = 0; i < 10; i++)
    arm.add(
      new T.CylinderGeometry(0.052, 0.052, 0.012, 16),
      i === 9 ? seam : 0x465040,
      0,
      0.32 + i * 0.025,
      0,
    );
  arm.box(slate, -0.046, 0.73, 0.013, 0.011, 0.069, 0.056, 0.005);
  arm.box(amber, -0.052, 0.73, 0.016, 0.003, 0.016, 0.039);
  const sleeve = arm.finish();
  const rear = batch(rig, fabric, 'TriggerGlove');
  rear.oval(leather, 0.023, -0.093, 0.088, 0.058, 0.081, 0.049);
  for (let i = 0; i < 3; i++)
    rear.oval(glove, -0.017, -0.073 - i * 0.021, 0.082, 0.026, 0.013, 0.041);
  rear.finish();
  return { support, sleeve };
}

export function firstPerson(scene, maps, hero) {
  const root = new T.Group(),
    rig = new T.Group();
  root.name = 'FirstPerson';
  root.add(rig);
  scene.add(root);
  const metal = new T.MeshStandardMaterial({
    vertexColors: true,
    metalness: 0.47,
    roughness: 0.54,
    roughnessMap: finishMap(),
    envMap: maps.reflection,
    envMapIntensity: 1.14,
  });
  const fabric = new T.MeshStandardMaterial({
    vertexColors: true,
    map: maps.cloth,
    normalMap: maps.fabric_pattern_07_nor_gl,
    normalScale: new T.Vector2(0.42, 0.42),
    roughness: 0.9,
  });
  const held = { value: 1 };
  // Reserve a small near depth interval for the hands. A wall retracts the
  // weapon; collision and ammo still come from the unmodified game world.
  for (const mat of [metal, fabric]) {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.held = held;
      if (mat === metal)
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <roughnessmap_fragment>',
            `#include <roughnessmap_fragment>
           float lacquer = smoothstep(.22,.52,max(diffuseColor.r,diffuseColor.b));
           float nick = texelRoughness.r;
           diffuseColor.rgb *= .914 + .156 * texelRoughness.b;
           diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.49,.55,.58), nick * .46);
           roughnessFactor = clamp(roughnessFactor + .10 * lacquer - .055 * nick, .23, .76);`,
          )
          .replace(
            '#include <metalnessmap_fragment>',
            `#include <metalnessmap_fragment>
           metalnessFactor = mix(.65,.22,lacquer) + .23 * nick;`,
          );
      shader.vertexShader =
        'uniform float held;\n' +
        shader.vertexShader.replace(
          '#include <project_vertex>',
          `
        #include <project_vertex>
        gl_Position.z=mix(gl_Position.z,-gl_Position.w,.982*held);
      `,
        );
    };
  }
  const rifle = new T.Group();
  rig.add(rifle);
  const longMag = buildReceiver(rifle, metal);
  const owl = nightOwl(rig, metal, batch, hero);
  const { support, sleeve } = buildHands(rig, fabric);
  const canister = grenade(maps.reflection, metal);
  canister.name = 'HeldSmoke';
  canister.scale.setScalar(0.83);
  canister.position.y = 0.018;
  support.add(canister);
  let clock = 0,
    stride = 0,
    motion = 0,
    running = 0,
    stow = 0,
    turn = 0,
    lastYaw = 0,
    balance = 0,
    active = false;
  const muzzle = vec(),
    axis = vec(),
    up = vec(0, 1, 0);
  root.visible = false;
  function draw(
    camera,
    enabled,
    replay,
    showMuzzle,
    dt,
    distance,
    stance,
    reload,
    kick,
    focus,
    still,
    yaw,
    blocked,
    compact,
    swap,
    bolt,
    prepare = 0,
    release = 0,
    holding = false,
  ) {
    if (replay) {
      root.visible = active && showMuzzle && !still;
      held.value = 0;
      return;
    }
    owl.select(compact, bolt);
    held.value = 1;
    const was = active;
    active = enabled && focus < 0.62;
    root.visible = active;
    camera.userData.firstMuzzle = null;
    if (!active) return;
    rifle.visible = !compact;
    owl.body.visible = compact;
    const magazine = compact ? owl.mag : longMag;
    const lower = smoothstep(Math.min(swap, 0.56 - swap), 0, 0.28) ** 2;
    clock += dt;
    const speed = dt > 0 ? distance / dt : 0;
    const moving = speed > 0.06 && speed < 9;
    if (!was || speed >= 9) motion = balance = running = stride = 0;
    const run = moving ? runWeight(speed) * (1 - Math.min(1, stance)) : 0;
    running = lerp(running, run, 1 - Math.exp(-dt * 10));
    motion = lerp(motion, moving ? 1 : 0, 1 - Math.exp(-dt * 15));
    balance = lerp(balance, motion, 1 - Math.exp(-dt * 7));
    stow = lerp(stow, blocked ? 1 : 0, 1 - Math.exp(-dt * 17));
    const diff = was ? Math.atan2(Math.sin(yaw - lastYaw), Math.cos(yaw - lastYaw)) : 0;
    lastYaw = yaw;
    turn = lerp(turn, dt ? clamp(diff / dt, -3, 3) : 0, 1 - Math.exp(-dt * 16));
    if (moving) stride = (stride + distance / strideLength(speed, stance)) % 1;
    const rate = still ? 0 : (1 - focus) * (1 - 0.29 * stance);
    const braking = rate * (motion - balance);
    // Let the fore-end settle just after heel contact. The lens and
    // reticle stay steady, and the sighted pose suppresses the motion.
    const cycle = stride * Math.PI * 2;
    const roll = motion * rate * Math.sin(cycle - 0.19) * (0.73 + 0.39 * running);
    const load = Math.cos(2 * cycle - 0.76 - 1.45 * running);
    const rise =
      rate *
      (0.002 * Math.sin(2.3 * clock) -
        motion * ((0.0033 + 0.0031 * running) * load + 0.008 * running));
    const t = reload ? clamp(1 - reload / (compact ? 1.1 : 1.35), 0, 1) : 0;
    const palm = smoothstep(t, 0.09, 0.3) - smoothstep(t, 0.71, 0.91);
    const remove = smoothstep(t, 0.31, 0.46) - smoothstep(t, 0.54, 0.69);
    const tilt = smoothstep(t, 0, 0.27) - smoothstep(t, 0.72, 1);
    const zoom = smoothstep(focus, 0, 0.65);
    const recoil = still ? 0 : kick * (1 - 0.4 * zoom);
    // The bolt follows the cycling action. A full reload seats the stick
    // magazine before the off hand sweeps back onto the charging handle.
    const rack = compact ? smoothstep(t, 0.68, 0.769) - smoothstep(t, 0.799, 0.883) : 0;
    owl.bolt.position.z = bolt;
    const drop = lower * (still ? 0.25 : 0.31) + 0.032 * prepare + 0.024 * braking;
    root.position.copy(camera.position);
    root.quaternion.copy(camera.quaternion);
    rig.position.set(
      lerp(compact ? 0.17 : 0.179, 0.003, zoom) +
        0.007 * roll -
        0.004 * turn * rate -
        (compact ? 0.101 : 0.082) * tilt +
        0.035 * lower,
      lerp(compact ? -0.153 : -0.171, compact ? -0.101 : -0.062, zoom) +
        rise +
        0.006 * recoil +
        0.039 * tilt -
        0.041 * stow -
        drop,
      (compact ? -0.36 : -0.372) + 0.072 * zoom + 0.039 * recoil + 0.052 * stow + 0.039 * lower,
    );
    rig.rotation.set(
      (1 - zoom) * (compact ? 0.047 : 0.024) +
        0.065 * recoil -
        0.46 * stow +
        (compact ? 0.36 : 0.24) * tilt -
        0.86 * lower -
        0.09 * braking -
        (0.037 + 0.064 * running) * motion * rate -
        0.13 * prepare,
      (1 - zoom) * (compact ? 0.215 : 0.128) +
        0.014 * turn * rate +
        0.006 * recoil +
        0.32 * stow -
        0.27 * tilt +
        0.19 * lower,
      -0.025 +
        0.014 * roll +
        0.019 * recoil -
        (compact ? 0.71 : 0.54) * tilt -
        0.29 * lower -
        0.065 * prepare,
      'YXZ',
    );
    magazine.position.set(
      -0.043 * remove,
      -(compact ? 0.194 : 0.155) * remove,
      -(compact ? 0.012 : 0.026) * remove,
    );
    if (compact) {
      support.position
        .set(
          -0.018 * palm - 0.058 * rack,
          -0.051 * palm - 0.069 * Math.sin(palm * Math.PI) + 0.104 * rack,
          -0.146 + 0.109 * palm + 0.044 * rack,
        )
        .add(magazine.position);
      support.rotation.z = 0.17 - 0.75 * rack;
    } else {
      support.rotation.z = 0;
      support.position
        .set(-0.016 * palm, -0.042 * palm - 0.052 * Math.sin(palm * Math.PI), -0.262 + 0.178 * palm)
        .add(magazine.position);
    }
    // Take the support hand off the rail, dip below the frame to fetch
    // the canister, and follow through toward the world-space throw.
    const reach = Math.max(prepare, release);
    const fetch = holding ? Math.sin(prepare * Math.PI) : 0;
    const toss = release * (1 - prepare);
    canister.visible = holding && prepare > 0.5;
    support.position.x -= 0.326 * reach;
    support.position.y += 0.098 * reach - 0.17 * fetch + 0.055 * toss;
    support.position.z += (compact ? 0.064 : 0.174) * reach - 0.166 * toss;
    support.rotation.x = -0.31 * reach - 0.83 * toss;
    support.rotation.z -= 0.35 * reach;
    sleeve.position.set((compact ? -0.255 : -0.225) - 0.13 * reach, -0.251, 0.144);
    axis.copy(support.position).addScaledVector(up, -0.06).sub(sleeve.position);
    sleeve.scale.y = axis.length();
    sleeve.quaternion.setFromUnitVectors(up, axis.normalize());
    camera.userData.firstMuzzle = rig.localToWorld(muzzle.set(0, 0, compact ? owlMuzzle : -0.605));
  }
  return { root, draw };
}
