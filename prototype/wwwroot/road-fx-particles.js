import * as T from './three.js';
import { clouds, fan, fireball } from './demolition-fx.js';
import { instances, flush, noiseSource, paintTexture } from './freight-props.js';
import { roadX, solids } from './frontier-route.js';

const { smoothstep: ease, clamp } = T.MathUtils;
const up = new T.Vector3(0, 1, 0);
const cover = solids.map(({ x, z, w, d, h }) => [x, z, w, d, h]);
const cinders = [0x403629, 0x272725, 0x59594c, 0x8d3926];
const boards = [0xdcb68d, 0x6f5335, 0xd63926, 0xece3c8];

export function roadParticles(root, flat, owned) {
  const fog = clouds(root);
  const sprite = root.getObjectByName('Billows');
  owned.push(sprite.material.uniforms.field.value);
  const radial = paintTexture(96, (c) => {
    const gradient = c.createRadialGradient(256, 256, 0, 256, 256, 256);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.54, 'rgba(255,255,255,.75)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = gradient;
    c.fillRect(0, 0, 512, 512);
  });
  owned.push(radial);
  const bright = new T.MeshBasicMaterial({
    toneMapped: false,
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
  });
  const shadowMat = new T.MeshBasicMaterial({
    map: radial,
    transparent: true,
    depthWrite: false,
    opacity: 0.82,
    color: 0x1b1310,
  });
  const shade = instances(
    root,
    new T.PlaneGeometry().rotateX(-Math.PI / 2),
    shadowMat,
    48,
    'RoadContacts',
  );
  const glow = instances(
    root,
    new T.PlaneGeometry().rotateX(-Math.PI / 2),
    new T.MeshBasicMaterial({
      map: radial,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      toneMapped: false,
    }),
    12,
    'RoadFlash',
  );
  const cubes = new T.BoxGeometry();
  const light = instances(root, cubes, bright, 124, 'RoadTracers');
  const shards = new T.BoxGeometry();
  const colours = new Float32Array(shards.attributes.position.count * 3).fill(1);
  shards.setAttribute('color', new T.BufferAttribute(colours, 3));
  const splinters = instances(root, shards, flat, 64, 'Splinters');
  const colour = new T.Color();
  for (const m of [glow, light, splinters]) m.setColorAt(0, colour);
  const tmp = new T.Object3D(),
    delta = new T.Vector3();
  const trails = Array.from({ length: 84 }, () => ({ age: 10 })),
    blasts = Array.from({ length: 7 }, () => ({ age: 10 }));
  const rnd = noiseSource(9127);
  let lastEvent = -1,
    cursor = 0,
    burst = 0,
    tick = 0,
    emit = false;
  function finish(mesh) {
    flush(mesh);
    if (mesh.instanceColor && mesh.visible) mesh.instanceColor.needsUpdate = true;
  }
  function push(mesh, col, intensity = 1) {
    if (mesh.count >= mesh.instanceMatrix.count) return;
    tmp.updateMatrix();
    if (col !== undefined) mesh.setColorAt(mesh.count, colour.set(col).multiplyScalar(intensity));
    mesh.setMatrixAt(mesh.count++, tmp.matrix);
  }
  function floor(mesh, x, z, yaw, w, d, col, power) {
    tmp.position.set(x, mesh === shade ? 0.023 : 0.041, z);
    tmp.rotation.set(0, -yaw, 0);
    tmp.scale.set(w, 1, d);
    push(mesh, col, power);
  }
  function contact(x, z, yaw, w, d) {
    floor(shade, x, z, yaw, w, d);
  }
  function streak(x, y, z, dx, dy, dz, r, tint, power) {
    delta.set(dx, dy, dz);
    const length = delta.length();
    if (length < 0.001 || r <= 0) return;
    tmp.position.set(x + dx * 0.5, y + dy * 0.5, z + dz * 0.5);
    tmp.quaternion.setFromUnitVectors(up, delta.multiplyScalar(1 / length));
    tmp.scale.set(r, length, r);
    push(light, tint, power);
  }
  function muzzle(x, y, z, yaw, flash, still) {
    if (flash <= 0.02) return;
    const size = still ? 0.24 : 0.45;
    fog.add(x, y, z, size, size, yaw * 1.3, 0.91 * flash, 2, 0.71, 0.09);
    if (still) return;
    const dx = Math.sin(yaw),
      dz = -Math.cos(yaw);
    streak(x, y, z, dx * 0.44 * flash, 0.014, dz * 0.44 * flash, 0.093 * flash, 0xffcb68, 2);
    for (let i = 0; i < 3; i++) {
      const a = i * 2.094 + flash,
        side = Math.cos(a) * 0.144;
      streak(
        x,
        y,
        z,
        dx * 0.21 - dz * side,
        0.151 * Math.sin(a),
        dz * 0.21 + dx * side,
        0.045 * flash,
        0xffb84b,
        2.1,
      );
    }
  }
  function trail(x, y, z, smoke, size, opacity) {
    const p = trails[cursor++ % trails.length];
    p.x = x;
    p.y = y;
    p.z = z;
    p.size = size;
    p.smoke = smoke;
    p.alpha = opacity;
    p.v = 0.55 + rnd() * 0.83;
    p.a = rnd() * 6.28;
    p.age = 0;
  }
  function wheels(v, hp, damaged, still) {
    if (!emit || still) return;
    const c = Math.cos(v.yaw),
      s = Math.sin(v.yaw),
      speed = Math.abs(v.speed);
    const loose = Math.abs(v.x - roadX(v.z)) > 4.05;
    if (speed > 3) {
      const intensity = ease(speed, 3, 14) * (loose ? 0.62 : 0.27);
      const offset = v.speed > 0 ? 1.69 : -1.69;
      for (const k of [-1, 1]) {
        const px = v.x + c * k * 0.98 - s * offset,
          pz = v.z + s * k * 0.98 + c * offset;
        trail(px, 0.21, pz, false, loose ? 1.57 : 1.13, intensity);
        if (damaged && k < 0)
          streak(
            v.x + c * k - s * offset,
            0.12,
            v.z + s * k + c * offset,
            -s * 0.47,
            0.11,
            c * 0.47,
            0.025,
            0xff9921,
            1.3,
          );
      }
    }
    if (hp < 0.74) {
      const scale = 1 - hp;
      trail(
        v.x + 1.66 * s - 0.52 * c,
        1.31,
        v.z - 1.66 * c - 0.52 * s,
        true,
        0.81 + scale,
        0.27 + scale * 0.4,
      );
    }
  }
  function rounds(e, still) {
    const dx = e.tx - e.x,
      dy = e.ty - e.y,
      dz = e.tz - e.z;
    const duration = e.duration ?? clamp(Math.hypot(dx, dy, dz) / 245, 0.068, 0.181);
    const t = duration ? e.age / duration : 0.94 + 8 * e.age;
    if (t >= 1.15 || t < 0) return;
    const tint = e.source === -1 ? 0xffdd82 : 0xff6c37;
    const head = Math.min(1, 0.09 + t * 0.91),
      tail = Math.max(0, t - 0.15),
      len = head - tail;
    const thickness = still ? 0.017 : 0.036;
    // A leading bright core and a much fainter after-image share the same
    // endpoints as the simulation. Never extend a tracer through a victim.
    streak(
      e.x + dx * tail,
      e.y + dy * tail,
      e.z + dz * tail,
      dx * len,
      dy * len,
      dz * len,
      thickness,
      tint,
      still ? 0.83 : 1.7,
    );
    if (!still) {
      const n = Math.min(len, 0.071);
      streak(
        e.x + dx * (head - n),
        e.y + dy * (head - n),
        e.z + dz * (head - n),
        dx * n,
        dy * n,
        dz * n,
        0.058,
        0xffeaac,
        1.53,
      );
    }
  }
  function debris(e, j, fast, still) {
    const t = e.age - (e.delay ?? 0);
    if (t < 0) return;
    const blast = e.type === 'blast',
      wood = e.type === 'break',
      ram = e.type === 'ram';
    const n = blast ? 25 : wood ? 13 : ram ? 17 : 7;
    const scale = still ? 0.36 : 1;
    let px = e.x,
      pz = e.z;
    const y = e.y ?? 0.81;
    // Simulation damage is centred on a vehicle. Move the visible ricochet
    // to the struck panel so it cannot be hidden inside an opaque body.
    if (e.type === 'hit') {
      const target = e.target === -1 ? (j.riding ? j.car : null) : j.battle.actors[e.target];
      const source = e.source === -1 ? j : j.battle.actors[e.source];
      if (target && source) {
        const dx = source.x - e.x,
          dz = source.z - e.z;
        const length = Math.hypot(dx, dz) || 1;
        const c = Math.cos(target.yaw),
          s = Math.sin(target.yaw);
        const truck = target === j.car || target.kind === 'truck';
        const side = truck ? 0.99 : target.kind === 'barrel' ? 0.49 : 0.24;
        const depth = truck ? 2.11 : side;
        const f = Math.min(
          side / (Math.abs(dx * c + dz * s) + 0.001),
          depth / (Math.abs(dz * c - dx * s) + 0.001),
          2.22 / length,
        );
        px += dx * f;
        pz += dz * f;
      }
    }
    const large = blast || wood;
    if (t < 0.11 && !blast)
      fog.add(px, y, pz, 0.49, 0.49, t * 5, 0.79 * (1 - t / 0.11), 2, 0.39, 0.12);
    if (t < 0.48 && !large)
      fog.add(
        px + 0.06,
        y + 0.46 * t,
        pz,
        0.49 + t,
        0.47 + t,
        t,
        0.49 * (1 - t / 0.48),
        -1,
        1.1,
        1.1,
      );
    if (!large && t > 0.41) return;
    for (let i = 0; i < (fast ? n * 0.65 : n); i++) {
      const a = e.id * 1.17 + i * 2.4,
        seed = Math.sin(i * 657 + e.id * 0.244) * 0.5 + 0.5;
      const vx = Math.cos(a),
        vz = Math.sin(a);
      const hot = i % 3 > 0 || !large;
      const life = hot ? 0.136 + seed * 0.31 : 0.65 + 0.53 * seed;
      if (t > life) continue;
      const speed = (blast ? 8 : wood ? 4 : 7) * (0.45 + 0.96 * seed) * scale;
      const distance = (speed * t) / (1 + 1.16 * t);
      const height = Math.max(
        0.042,
        y + (blast ? 7.7 : 4.8) * (0.33 + seed) * t * scale - 9 * t * t,
      );
      const x = px + vx * distance,
        z = pz + vz * distance;
      const fade = 1 - ease(t, life * 0.63, life);
      if (hot) {
        const size = (0.065 + seed * 0.27) * fade;
        streak(
          x,
          height,
          z,
          vx * size,
          (0.73 - 1.23 * t) * size,
          vz * size,
          0.013 + 0.023 * fade,
          i % 4 ? 0xffab32 : 0xffee9f,
          1.8 * fade,
        );
      } else {
        tmp.position.set(x, height, z);
        tmp.rotation.set(a + t * 9, seed + t * 4, 2 * a + t * 11);
        tmp.scale.set((wood ? 0.79 : 0.27) * fade, 0.049 * fade, (0.096 + seed * 0.127) * fade);
        push(splinters, (wood ? boards : cinders)[i % 4]);
      }
    }
  }
  function start(j, dt, fast) {
    shade.count = glow.count = light.count = splinters.count = 0;
    tick += dt;
    const delay = fast ? 0.084 : 0.054;
    emit = tick >= delay;
    if (emit) tick %= delay;
    for (const t of trails) t.age += dt;
    for (const blast of blasts) blast.age += dt;
    // Keep independent, short-lived visual tails after an event leaves the
    // simulation's ring. No game object is mutated by this renderer.
    for (const e of j.battle.events) {
      if (e.id <= lastEvent) continue;
      lastEvent = e.id;
      if (e.type !== 'blast' && e.type !== 'break') continue;
      const b = blasts[burst++ % blasts.length];
      b.age = e.age;
      b.x = e.x;
      b.y = e.y ?? 0.87;
      b.z = e.z;
      b.oil = e.type === 'blast';
      b.breaks = !b.oil;
      b.dirs = fan(cover, e.x, e.z, 14, 5.3);
    }
  }
  function end(j, camera, fast, still) {
    for (const b of blasts) {
      if (b.age > (b.oil ? 6 : 1.12)) continue;
      if (b.oil) {
        contact(b.x, b.z, 0.1 * b.x, 4.58, 4.11);
        if (!still && b.age < 0.61)
          floor(glow, b.x, b.z, 0, 10, 10, 0xff681c, 1.4 * (1 - ease(b.age, 0, 0.61)));
      }
      if (b.age < 3.54) fireball(fog, b, fast, still);
    }
    for (const e of j.battle.events) {
      if (e.type === 'shot') rounds(e, still);
      else if (e.type === 'hit' || e.type === 'ram' || e.type === 'blast' || e.type === 'break')
        debris(e, j, fast, still);
    }
    for (const t of trails) {
      const u = t.age * (t.smoke ? 0.91 : 1.4);
      if (u > 1) continue;
      const width = t.size * (0.53 + u * t.v);
      const y = t.y + (t.smoke ? 1.59 : 0.54) * u * t.v;
      fog.add(
        t.x + 0.4 * u * t.v,
        y,
        t.z,
        width,
        width * (t.smoke ? 1.16 : 0.68),
        t.a + u * 0.6,
        t.alpha * (1 - ease(u, 0.1, 1)),
        t.smoke ? 0 : -1,
        t.smoke ? 0.51 : 1.45,
        2.7,
      );
    }
    for (const m of [light, splinters, shade, glow]) finish(m);
    camera.updateMatrixWorld();
    fog.draw(camera, fast);
  }
  function reset() {
    for (const b of blasts) b.age = 10;
    for (const p of trails) p.age = 10;
    lastEvent = -1;
    tick = cursor = burst = 0;
  }
  return { start, end, reset, contact, wheels, muzzle, fog };
}
