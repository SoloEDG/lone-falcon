import * as T from './three.js';
import { instances, flush, noiseSource } from './freight-props.js';
import { batch } from './transport.js';
import { roadParticles } from './road-fx-particles.js';
import { roadModels } from './road-fx-models.js';

const { clamp, smoothstep: ease } = T.MathUtils;
const sides = [-1, 1];
const pi = Math.PI;

// Use the actual two sloping glass planes of the rover. Display more impact
// centres as armour drops, without uploading a new texture for each impact.
function damage(body, material) {
  const rnd = noiseSource(421);
  const b = batch(body, 'RoadGlassDamage', material);
  let marks = 0;
  for (const [x, y, side] of [
    [0.36, 1.663, 1],
    [-0.316, 1.601, -1],
    [-0.606, 1.744, 1],
    [0.489, 1.459, -1],
  ]) {
    const glass = (u, v) => {
      const z =
        side > 0 ? 1.556 - ((v - 1.212) * 0.236) / 0.682 : -1.023 + ((v - 1.247) * 0.455) / 0.658;
      return [u, v, z + side * 0.013];
    };
    const core = glass(x, y);
    for (let i = 0; i < 10; i++) {
      const a = i * 0.628 + rnd() * 0.39;
      let prev = core;
      const length = 0.066 + 0.202 * rnd();
      for (let k = 1; k <= 3; k++) {
        const angle = a + 0.2 * (rnd() - 0.5);
        const px = clamp(x + (Math.cos(angle) * length * k) / 3, -0.778, 0.778);
        const py = clamp(y + (Math.sin(angle) * length * k) / 3, 1.328, 1.859);
        const next = glass(px, py);
        b.tube(k === 1 ? 0xe7eef2 : 0xaeccc9, 0.0068 / k, prev, next, 0.0042 / k, 3);
        if (k === 2)
          b.tube(
            0x799fa2,
            0.0026,
            prev,
            glass(px + 0.03 * Math.sin(a), py - 0.024 * Math.cos(a)),
            0.001,
            3,
          );
        prev = next;
      }
    }
    b.oval(0xabc4c6, x, y, core[2], 0.037, 0.035, 0.015);
    b.oval(0x131718, x, y, core[2] + side * 0.01, 0.024, 0.024, 0.015);
    // Rear strike marks are attached only to non-moving panels.
    const xx = side * 0.68,
      yy = 1.2 - 0.075 * marks++;
    b.oval(0x8f785f, xx, yy, 2.071, 0.062, 0.052, 0.021);
    b.oval(0x111516, xx, yy, 2.086, 0.035, 0.037, 0.013);
  }
  // Each impact has exactly the same topology.
  const final = b.finish(),
    step = final.geometry.attributes.position.count / 4;
  final.visible = false;
  return {
    mesh: final,
    draw(hp) {
      final.visible = hp < 0.99;
      if (final.visible)
        final.geometry.setDrawRange(0, step * Math.min(4, 1 + Math.floor((1 - hp) * 4.7)));
    },
  };
}

export function roadFX(scene, maps, truck, renderer) {
  const root = new T.Group();
  root.name = 'HighwayCombat';
  scene.add(root);
  const owned = [];
  const paint = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  if (maps.rusty_metal_02_diff)
    paint.onBeforeCompile = (shader) => {
      shader.uniforms.iron = { value: maps.rusty_metal_02_diff };
      shader.vertexShader =
        'varying vec3 localP;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          '#include <begin_vertex>\n localP=position;',
        );
      shader.fragmentShader =
        'uniform sampler2D iron; varying vec3 localP;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
      #include <color_fragment>
      float wear=texture2D(iron,(localP.xy+.64*localP.z)*.94).r;
      float grit=1.-smoothstep(.17,.93,localP.y);
      diffuseColor.rgb*=.82+min(.42,wear*.84);
      diffuseColor.rgb+=vec3(.14,.076,.038)*grit*wear;
      // The two windscreens have a distinct blue base tint. Add sky
      // reflections and a fine dust line parallel to the lower rubber seal.
      if(localP.y>1.239&&localP.y<1.78&&vColor.b>vColor.r*2.1&&abs(localP.z)<1.05) {
        float angle=.5+.5*sin(vViewPosition.x*.093+localP.x*.7+localP.y*4.);
        float light=smoothstep(1.275,1.746,localP.y);
        diffuseColor.rgb+=vec3(.075,.101,.116)*light*(.58+.42*angle);
        diffuseColor.rgb+=vec3(.11,.09,.062)*exp(-max(.0,localP.y-1.245)*18.)*wear;
      }
    `,
        );
    };
  const geometry = roadModels(paint);
  const capacity = {
    truck: 6,
    wheel: 26,
    barrel: 12,
    barrier: 10,
    guard: 16,
    leg: 32,
    gunner: 6,
    turret: 7,
    mount: 7,
  };
  const parts = {},
    pools = [];
  const tint = new T.Color();
  for (const [name, g] of Object.entries(geometry)) {
    const mesh = instances(
      root,
      g,
      paint,
      capacity[name],
      'Road' + name[0].toUpperCase() + name.slice(1),
    );
    mesh.setColorAt(0, tint);
    parts[name] = mesh;
    pools.push(mesh);
  }
  const scars = damage(
    truck.body,
    new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }),
  );
  const fx = roadParticles(root, paint, owned);
  const pivot = new T.Object3D(),
    part = new T.Object3D();
  const pos = new T.Vector3(),
    yawEuler = new T.Euler();
  const base = new T.Matrix4(),
    hull = new T.Matrix4(),
    weapon = new T.Matrix4();
  const frame = new T.PerspectiveCamera(56, 2, 0.05, 200);
  function pose(parent, x, y, z, yaw = 0, tilt = 0, roll = 0) {
    pivot.position.set(x, y, z);
    pivot.rotation.set(tilt, yaw, roll, 'YXZ');
    pivot.updateMatrix();
    if (parent) pivot.matrix.premultiply(parent);
    return pivot.matrix;
  }
  function put(name, parent, x = 0, y = 0, z = 0, yaw = 0, tilt = 0, roll = 0) {
    const m = parts[name];
    if (m.count >= m.instanceMatrix.count) return;
    part.position.set(x, y, z);
    part.rotation.set(tilt, yaw, roll, 'YXZ');
    part.updateMatrix();
    if (parent) part.matrix.premultiply(parent);
    m.setColorAt(m.count, tint);
    m.setMatrixAt(m.count++, part.matrix);
  }
  function carrier(actor, still) {
    const { x, z, yaw } = actor;
    const age = Math.max(0, actor.death || 0);
    const dead = !actor.alive;
    const speed = actor.speed || 0,
      hand = actor.id & 1 ? 1 : -1;
    const lift =
      dead && !still
        ? 1.54 * 4 * clamp(age, 0, 1) * (1 - clamp(age, 0, 1)) +
          0.37 * Math.max(0, Math.sin(((age - 1) * pi) / 0.51)) * (age > 1 && age < 1.51 ? 1 : 0)
        : 0;
    const spin = dead && !still ? hand * pi * ease(age, 0, 1.02) : 0;
    const rock = still
      ? 0
      : dead
        ? -0.22 * Math.sin(Math.min(1, age) * pi)
        : 0.014 * Math.sin(actor.roll * 0.61);
    const sag = dead ? 2.42 * ease(age, 1.76, 2.38) : 0;
    const roll = spin + (still ? 0 : 0.04 * actor.hit * hand);
    const height = 0.916 + lift + 0.17 * Math.abs(Math.sin(spin)) - sag;
    base.copy(pose(null, x, height, z, -yaw, rock, roll));
    hull.copy(pose(base, 0, -0.915, 0));
    put('truck', hull);
    for (const s of sides)
      for (const end of sides) {
        const loose = dead && !still && end < 0 && s === hand;
        if (loose) {
          const t = Math.min(age, 2),
            radius = Math.min(t * 4.2, 5.45);
          pos.set(0.974 * s + radius * s, 0, -1.39 + t * 0.74).applyEuler(yawEuler.set(0, -yaw, 0));
          const b = Math.max(0, Math.sin(t * 5.3)) * Math.max(0, 1.3 - t);
          put('wheel', null, x + pos.x, 0.422 + b - sag, z + pos.z, -yaw, age * 14, age * 0.88 * s);
        } else
          put('wheel', hull, s * 0.953, 0.423, end * 1.393, s < 0 ? pi : 0, -s * (actor.roll || 0));
      }
    fx.contact(x, z, yaw, 3.4, 5.77);
    if (dead) return;
    const heading = actor.gunYaw ?? yaw;
    weapon.copy(pose(hull, 0, 2.16, 0, yaw - heading));
    put('gunner', weapon, 0, -0.419, 0.521, 0, -0.084 * actor.flash - 0.084 * actor.aim);
    put('turret', weapon, 0, 0, 0.067 * actor.flash);
    put('mount', weapon, 0, -0.087, 0);
    put('mount', hull, 0, 1.92, 0);
    if (!still && actor.aim > 0.45)
      fx.fog.add(
        x + 0.61 * Math.sin(heading),
        2.28,
        z - 0.61 * Math.cos(heading),
        0.31,
        0.31,
        0,
        actor.aim * 0.83,
        2,
        0.18,
        0.31,
      );
    fx.wheels(actor, actor.hp / actor.maxHp, false, still);
    fx.muzzle(
      x + Math.sin(heading) * 1.04,
      2.16,
      z - Math.cos(heading) * 1.04,
      heading,
      actor.flash,
      still,
    );
  }
  let elapsed = 0;
  function ambusher(a, still) {
    const heading = a.gunYaw ?? a.yaw;
    const age = Math.max(0, a.death || 0),
      fall = ease(age, 0.025, 0.49);
    const lean = still ? 0 : a.hit * 0.169;
    const bend = fall * 1.49;
    const pace = elapsed * 8.1 + a.id;
    const walking = a.alive && !still ? clamp(Math.abs(a.speed) / 0.86, 0, 1) : 0;
    const dip = walking * 0.034 * Math.abs(Math.cos(pace)) + (a.alive ? 0.03 * a.aim : 0);
    base.copy(
      pose(
        null,
        a.x,
        0.861 - dip - fall * 0.664 - ease(age, 1.85, 2.38) * 0.73,
        a.z,
        -heading,
        bend,
        fall * 0.4,
      ),
    );
    put('guard', base, 0, 0, 0, 0, lean - 0.052 * a.aim, (a.id % 2 === 0 ? 1 : -1) * lean * 0.38);
    for (const s of sides) {
      const phase = pace + (s > 0 ? pi : 0);
      const lift = Math.max(0, Math.cos(phase)) * 0.062 * walking;
      put(
        'leg',
        base,
        s * 0.113,
        dip + lift,
        s * 0.082,
        -s * 0.105,
        walking * 0.066 * Math.sin(phase) + s * 0.028,
        s * (0.061 + fall * 0.18) + walking * 0.163 * Math.sin(phase),
      );
    }
    fx.contact(a.x, a.z, heading, 1.04, 1.19 + fall);
    if (a.alive)
      fx.muzzle(
        a.x + 0.962 * Math.sin(heading),
        1.35 - dip,
        a.z - 0.962 * Math.cos(heading),
        heading,
        a.flash,
        still,
      );
  }
  let prior = null,
    disposed = false;
  function update(j, dt = 0, fast = false, still = false, camera = frame) {
    const b = j.battle;
    if (!b || !b.actors) {
      root.visible = scars.mesh.visible = false;
      return;
    }
    root.visible = true;
    if (prior !== j) {
      fx.reset();
      elapsed = 0;
      prior = j;
    }
    elapsed += dt;
    for (const p of pools) p.count = 0;
    fx.start(j, dt, fast);
    const hp = clamp(b.hp / 100, 0, 1);
    const v = j.car;
    scars.draw(hp);
    fx.wheels(v, hp, b.tires < 36, still);
    truck.body.updateWorldMatrix(true, false);
    const gunYaw = j.riding ? (b.gunYaw ?? v.yaw) : v.yaw;
    const pitch = j.riding ? clamp(b.gunPitch || 0, -0.107, 0.48) : 0.038;
    tint.setRGB(1, 1, 1);
    put('mount', truck.body.matrixWorld, 0, 2.129, 0);
    put('turret', truck.body.matrixWorld, 0, 2.206, 0, v.yaw - gunYaw, pitch);
    if (b.muzzle && b.flash > 0.01)
      fx.muzzle(b.muzzle.x, b.muzzle.y, b.muzzle.z, b.gunYaw, b.flash, still);
    for (const a of b.actors) {
      if (!a.active || Math.abs(a.z - j.z) > (fast ? 95 : 128)) continue;
      const hit = still || a.contactDelay > 0 ? 0 : a.hit || 0;
      const fade = a.alive ? 1 : 1 - 0.86 * ease(a.death, 0.017, 0.59);
      tint.setRGB(fade * (1 + hit * 0.85), fade * (1 - hit * 0.16), fade * (1 - hit * 0.36));
      if (a.kind === 'truck') carrier(a, still);
      else if (a.kind === 'guard') ambusher(a, still);
      else if (a.alive && (a.kind === 'barrel' || a.kind === 'barrier')) {
        const oil = a.kind === 'barrel';
        put(a.kind, null, a.x, 0, a.z, -a.yaw, 0, 0.04 * hit);
        fx.contact(a.x, a.z, a.yaw, oil ? 1.45 : 4.8, oil ? 1.49 : 1.26);
      }
    }
    for (const p of pools) {
      flush(p);
      if (p.visible) p.instanceColor.needsUpdate = true;
    }
    if (camera === frame) {
      frame.position.set(j.x, 3, j.z + 6);
      frame.lookAt(j.x, 1, j.z - 4);
    }
    fx.end(j, camera, fast, still);
  }
  // Warm one representative of each shader per frame. This path never draws
  // to the canvas or replaces the render target of an already-running camera.
  if (renderer) {
    const samples = [
      parts.truck,
      scars.mesh,
      ...['Billows', 'RoadContacts', 'RoadTracers', 'RoadFlash', 'Brakes', 'TidalChannel'].map(
        (name) => scene.getObjectByName(name),
      ),
    ].filter(Boolean);
    function warm() {
      if (disposed || !samples.length) return;
      if (!renderer.getRenderTarget() && !renderer.getContext().isContextLost()) {
        const part = samples.shift();
        renderer.compile(part, frame, scene);
      }
      requestAnimationFrame(warm);
    }
    requestAnimationFrame(warm);
  }
  function dispose() {
    disposed = true;
    const geometry = new Set(),
      materials = new Set();
    root.add(scars.mesh);
    root.traverse((m) => {
      if (m.geometry) geometry.add(m.geometry);
      if (m.material) materials.add(m.material);
      if (m.isInstancedMesh) m.dispose();
    });
    for (const item of [...geometry, ...materials, ...owned]) item.dispose();
    root.removeFromParent();
  }
  return { update, dispose };
}
