import * as T from './three.js';
import { sampleFlight } from './flight.js';
import { freight, grenade, instances, flush, paintTexture } from './freight-props.js';
import { clouds, concealment, fan, fireball, fragments } from './demolition-fx.js';

const { smoothstep, clamp } = T.MathUtils;
const pi = Math.PI;
function hand(point, f) {
  return point.set(
    f.x - 0.255 * Math.cos(f.yaw),
    Math.max(0.23, f.eye - 0.45),
    f.z - 0.255 * Math.sin(f.yaw),
  );
}
function throwAt(p, start, end, u) {
  p.lerpVectors(start, end, u);
  p.y += 1.326 * u * (1 - u);
  return p;
}
function smoke(scene, maps, plan, puffs) {
  const grenadeMesh = grenade(maps.reflection);
  const aqua = new T.MeshBasicMaterial({
    color: 0x83ffe6,
    toneMapped: false,
    transparent: true,
    opacity: 0.91,
    depthWrite: false,
  });
  const ring = new T.Mesh(new T.RingGeometry(0.37, 0.424, 48), aqua);
  ring.rotation.x = -pi / 2;
  ring.name = 'SmokeLanding';
  ring.visible = false;
  const trail = instances(scene, new T.IcosahedronGeometry(1), aqua, 22, 'SmokeArc');
  // Soft ground contact under the screen, including in the fast profile.
  const shadowMap = paintTexture(64, (c) => {
    const g = c.createRadialGradient(256, 256, 0, 256, 256, 256);
    g.addColorStop(0, '#fff');
    g.addColorStop(0.51, '#ffffff91');
    g.addColorStop(1, '#ffffff00');
    c.fillStyle = g;
    c.fillRect(0, 0, 512, 512);
  });
  const shade = new T.Mesh(
    new T.PlaneGeometry(1, 1).rotateX(-pi / 2),
    new T.MeshBasicMaterial({
      map: shadowMap,
      color: 0x26272a,
      transparent: true,
      depthWrite: false,
    }),
  );
  shade.name = 'ScreenShade';
  shade.visible = false;
  scene.add(grenadeMesh, ring, shade);
  const start = new T.Vector3(),
    end = new T.Vector3(),
    reference = new T.Object3D();
  const fog = new T.FogExp2(0xa2adb4, 0.6);
  const stop = plan.smokeDuration ?? 11.72;
  let flight = -1,
    dirs,
    radius = 0;
  function aim(point, frame) {
    ring.visible = !!point && flight < 0;
    trail.count = 0;
    if (ring.visible) {
      hand(start, frame);
      end.set(point.x, 0.1, point.z);
      ring.position.set(point.x, 0.034, point.z);
      for (let i = 0; i < 22; i++) {
        const u = (i + 1) / 23;
        throwAt(reference.position, start, end, u);
        reference.scale.setScalar(0.011 + u * 0.041);
        reference.updateMatrix();
        trail.setMatrixAt(trail.count++, reference.matrix);
      }
    }
    flush(trail);
  }
  function sync(state, f) {
    const time = state.smokeTime ?? -1;
    if (
      time >= 0 &&
      (flight < 0 || time < flight || end.x !== state.smokeX || end.z !== state.smokeZ)
    ) {
      aim(null);
      hand(start, f);
      end.set(state.smokeX, 0.1, state.smokeZ);
      dirs = fan(plan.blocks, end.x, end.z, 15, 4.5);
    }
    flight = time;
    radius = state.smokeRadius ?? 0;
    grenadeMesh.visible = flight >= 0 && flight < stop;
    shade.visible = grenadeMesh.visible && radius > 0.04;
    if (shade.visible) {
      shade.scale.setScalar(radius * 2.76);
      shade.position.set(end.x, 0.026, end.z);
      shade.material.opacity = 0.49 * smoothstep(radius, 0, 2.8);
    }
    if (!grenadeMesh.visible) return;
    const u = clamp(flight / 0.52, 0, 1);
    throwAt(grenadeMesh.position, start, end, u);
    grenadeMesh.rotation.set(2 * pi * u, 1.43 * u, 0.41 * Math.sin(2 * pi * u));
    if (flight > 0.52) {
      const tip = smoothstep(flight, 0.52, 0.87);
      grenadeMesh.rotation.z = (tip * pi) / 2;
      grenadeMesh.position.y = 0.1 - 0.04 * tip + 0.056 * Math.sin(tip * pi);
    }
  }
  function draw(camera, fast, still) {
    if (!grenadeMesh.visible || flight < 0.52) return;
    concealment(puffs, dirs, end.x, end.z, radius, flight, fast, still, stop);
    const distance = Math.hypot(camera.position.x - end.x, camera.position.z - end.z);
    if (distance < radius) {
      // Billboards alone leave a clear centre once the camera crosses them.
      // Only fog this pass, using the same equation and radius as the mission.
      fog.density = 0.019 + 0.57 * smoothstep(radius - distance, 0, 1.67);
      return fog;
    }
  }
  function clear() {
    aim(null);
    grenadeMesh.visible = shade.visible = false;
    flight = -1;
    radius = 0;
  }
  return { aim, draw, sync, clear };
}

export function demolition(scene, plan, maps, combat, renderer, lamp) {
  // Keep bridge order stable even after the movement layer splices dead
  // obstacles from plan.blocks. No scene traversal on impact.
  const rows = plan.blocks
    .filter((b) => b[5] === 3 || b[5] === 8)
    .map(([x, z, w, d, h, k]) => ({
      x,
      z,
      w,
      d,
      h,
      oil: k === 8,
      hp: k === 8 ? 1 : 3,
      goal: k === 8 ? 1 : 3,
      marks: [],
    }));
  const refresh = freight(scene, rows, maps, renderer);
  refresh();
  const puffs = clouds(scene);
  const grenade = smoke(scene, maps, plan, puffs);
  const chips = fragments(scene, plan.blocks, maps);
  const events = [];
  const lampPos = lamp.position.clone(),
    tint = lamp.color.clone();
  const lampPower = lamp.intensity,
    range = lamp.distance;
  let lit = false,
    frame;
  function restore() {
    if (!lit) return;
    lamp.position.copy(lampPos);
    lamp.color.copy(tint);
    lamp.intensity = lampPower;
    lamp.distance = range;
    lit = false;
  }
  function clear() {
    restore();
    events.length = 0;
    for (const row of rows) {
      row.goal = row.hp = row.oil ? 1 : 3;
      row.marks.length = 0;
    }
    grenade.clear();
    chips.clear();
    refresh();
  }
  const { sync, shot } = combat;
  combat.smokeAim = (point, f = frame) => grenade.aim(point, f);
  combat.sync = (s, f) => {
    sync(s, f);
    frame = f;
    if (s.props) {
      if (rows.some((row, i) => s.props[i] > row.goal)) clear();
      for (let i = 0; i < rows.length; i++) rows[i].goal = s.props[i] ?? rows[i].hp;
    }
    grenade.sync(s, f);
  };
  function schedule(row, delay, hit) {
    const { oil, goal } = row;
    const breaks = goal <= 0;
    const x = breaks ? row.x : hit.x,
      z = breaks ? row.z : hit.z,
      y = breaks ? row.h * 0.52 : hit.y;
    let normal;
    if (!breaks) {
      const dx = row.w / 2 - Math.abs(hit.x - row.x),
        dz = row.d / 2 - Math.abs(hit.z - row.z);
      normal = new T.Vector3();
      if (row.h - hit.y < Math.min(dx, dz)) normal.y = 1;
      else if (dx < dz) normal.x = Math.sign(hit.x - row.x);
      else normal.z = Math.sign(hit.z - row.z);
    }
    events.push({ row, goal, hit, age: -delay, breaks, oil, x, y, z, normal, started: false });
  }
  combat.shot = (path, ...args) => {
    shot(path, ...args);
    const row = rows[path.prop];
    if (!row) return;
    const point = sampleFlight(path, path.duration, plan.gravity, new T.Vector3());
    schedule(row, path.duration, point);
    // A blast may bring down other visible crates in the same bridge tick.
    if (row.oil)
      for (const other of rows) {
        if (other !== row && other.hp > 0 && other.goal === 0 && !other.oil) {
          const d = Math.hypot(other.x - row.x, other.z - row.z);
          schedule(other, path.duration + d * 0.008, new T.Vector3(other.x, other.h / 2, other.z));
        }
      }
  };
  function draw(dt, camera, fast, still) {
    if (combat.tracking) dt = 0;
    const fog = grenade.draw(camera, fast, still);
    const busy = fast || events.length >= 3;
    let dirty = false,
      shadow = false,
      power = 0,
      brightest;
    for (let i = events.length - 1; i >= 0; i--) {
      const e = events[i];
      e.age += dt;
      if (e.age < 0) continue;
      const { row, oil, breaks } = e;
      if (!e.started) {
        e.started = true;
        e.dirs = fan(plan.blocks, e.x, e.z, oil ? 13 : 6, oil ? 4.5 : 1.84);
        row.hp = e.goal;
        if (!oil && !breaks) row.marks.push(e.hit);
        dirty = true;
        shadow ||= breaks;
        chips.emit(e, busy, still);
      }
      if (e.age > (oil ? 3.54 : breaks ? 1.11 : 0.49)) {
        events.splice(i, 1);
        continue;
      }
      fireball(puffs, e, busy, still);
      if (oil && !still) {
        const light = (1 - smoothstep(e.age, 0, 0.55)) * (0.63 + 0.37 * Math.exp(-e.age * 16));
        if (light > power) {
          power = light;
          brightest = e;
        }
      }
    }
    if (!events.length)
      for (const row of rows) {
        // Restoring a checkpoint can jump straight to a damaged scene without
        // a live shot. Reflect the state quietly rather than replaying blasts.
        if (row.hp !== row.goal) {
          row.hp = row.goal;
          dirty = shadow = true;
          chips.clear();
        }
      }
    if (dirty) refresh(shadow);
    chips.draw(dt, rows);
    puffs.draw(camera, busy);
    // Reuse the existing unshadowed yard fill. No extra point light shader
    // variant or lighting pass is introduced on the economical profile.
    if (brightest && lamp.visible) {
      lamp.position.set(brightest.x, 1.26, brightest.z);
      lamp.color.set(0xff822b);
      lamp.distance = 9.6;
      lamp.intensity = 159 * power;
      lit = true;
    } else restore();
    return fog;
  }
  return { draw, clear };
}
