// Road units share the convoy's axes: +X east, -Z north, yaw 0 north.
import { roadX, solids } from './frontier-route.js';

const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
const settle = (v, to, step) => v + clamp(to - v, -step, step);
const range = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const angle = (a, b) => Math.atan2(b.x - a.x, a.z - b.z);

function randomSequence(seed) {
  let state = seed | 0;
  return () => {
    let n = (state += 0x6d2b79f5);
    n = Math.imul(n ^ (n >>> 15), n | 1);
    n ^= n + Math.imul(n ^ (n >>> 7), n | 61);
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
  };
}

// Segment against a centred rectangle. Test all three axes at the same
// fraction of the ray so a high turret can see over low cover.
function blocked(x, z, tx, tz, y, ty, w, d, height) {
  if (
    (x > w && tx > w) ||
    (x < -w && tx < -w) ||
    (z > d && tz > d) ||
    (z < -d && tz < -d) ||
    Math.min(y, ty) > height
  )
    return false;
  let start = 0,
    end = 1;
  if (tx !== x) {
    const a = (-w - x) / (tx - x),
      b = (w - x) / (tx - x);
    start = Math.max(start, Math.min(a, b));
    end = Math.min(end, Math.max(a, b));
  }
  if (tz !== z) {
    const a = (-d - z) / (tz - z),
      b = (d - z) / (tz - z);
    start = Math.max(start, Math.min(a, b));
    end = Math.min(end, Math.max(a, b));
  }
  return start <= end && y + (ty - y) * (ty < y ? end : start) <= height;
}

function visible(x, y, z, tx, ty, tz, parked) {
  for (const s of solids) {
    if (
      s.h >= Math.min(y, ty) &&
      blocked(x - s.x, z - s.z, tx - s.x, tz - s.z, y, ty, s.w / 2, s.d / 2, s.h)
    )
      return false;
  }
  if (!parked) return true;
  const c = Math.cos(parked.yaw),
    s = Math.sin(parked.yaw);
  const u = x - parked.x,
    v = z - parked.z,
    a = tx - parked.x,
    b = tz - parked.z;
  return !blocked(
    u * c + v * s,
    v * c - u * s,
    a * c + b * s,
    b * c - a * s,
    y,
    ty,
    1.05,
    2.17,
    1.76,
  );
}

const specs = {
  truck: [1.65, 9],
  guard: [1.37, 2],
  barrel: [0.72, 1],
  barrier: [0.91, 3],
};

export function roadCombat(j, options = {}) {
  const returning = !!(options.returning ?? j.returning);
  const chief = returning && !!options.chiefAlive;
  const random = randomSequence(options.seed ?? Math.floor(Math.random() * 4294967296));
  const actors = [],
    events = [],
    waves = [],
    car = j.car;
  let eventId = 0,
    teamDelay = 0,
    reload = 0,
    impactDelay = 0;
  const b = {
    actors,
    events,
    returning,
    chiefAlive: chief,
    hp: options.hp ?? 100,
    tires: options.tires ?? 100,
    health: 100,
    kills: 0,
    destroyed: 0,
    shots: 0,
    hits: 0,
    escaped: 0,
    wave: 0,
    total: 0,
    threat: '',
    distance: 0,
    target: null,
    flash: 0,
    damage: 0,
    gunYaw: j.yaw,
    gunPitch: 0,
    muzzle: { x: j.x, y: 1.38, z: j.z },
    repaired: false,
    wounded: false,
    get failed() {
      return this.hp <= 0 || this.health <= 0;
    },
    get speedFactor() {
      return 0.71 + 0.0029 * this.tires;
    },
    repair() {
      if (this.repaired || this.failed || returning) return false;
      this.hp = this.tires = this.health = 100;
      this.repaired = true;
      return true;
    },
    // Process an edge immediately against the current lock. A held press
    // uses the same cooldown in update(), never a queued shot after release.
    press() {
      if (j.loading || this.failed || j.arrived || !this.target || reload > 0) return;
      aimAndFire(true);
    },
    advance,
  };

  // Slots and event IDs never change over the course of one journey.
  function group(z, title) {
    const w = { z, title, number: waves.length + 1, started: false, members: [] };
    waves.push(w);
    return w;
  }

  function add(wave, kind, lane, z, mode) {
    const [y, hp] = specs[kind];
    const unit = {
      id: actors.length,
      kind,
      mode,
      x: roadX(z) + lane,
      y,
      z,
      yaw: mode === 'convoy' ? 0 : Math.PI,
      lane,
      home: z,
      speed: 0,
      roll: 0,
      gunYaw: Math.PI,
      aim: 0,
      hp,
      maxHp: hp,
      active: false,
      alive: true,
      death: -1,
      age: 0,
      flash: 0,
      hit: 0,
      delay: 0.3 + random() * 0.38,
      wave: wave.number,
      title: wave.title,
      side: Math.sign(lane),
      vx: 0,
      vz: 0,
      cutting: 0,
    };
    actors.push(unit);
    wave.members.push(unit);
    return unit;
  }

  function blockade(z, bridge) {
    const w = group(z, bridge ? '桥头封锁' : '峡谷伏击');
    const side = random() < 0.5 ? -1 : 1;
    // One open lane; the drum can clear both the roadblock and its guard.
    add(w, 'barrier', 0.87 * side, z, 'block');
    add(w, 'barrel', 3.55 * side, z + 0.45, 'block');
    add(w, 'guard', 4.3 * side, z - 2.45, 'ambush');
    add(w, 'guard', -3.85 * side, z - 6.1, 'ambush');
  }

  function convoy(z) {
    const w = group(z, '武装车队');
    const side = random() < 0.5 ? -1 : 1;
    add(w, 'truck', side * 3.35, z, 'convoy');
    add(w, 'truck', -side * 3.35, z - 11, 'convoy');
  }

  if (returning) {
    const side = random() < 0.5 ? -1 : 1;
    for (const [z, sign] of [
      [58, side],
      [178, -side],
      [347, side],
      [408, -side],
    ]) {
      if (z === 408 && !chief) continue;
      const w = group(z, '追兵逼近');
      const truck = add(w, 'truck', 3.6 * sign, z - 28, 'pursuit');
      truck.speed = 17;
      truck.yaw = Math.PI;
      if (chief) truck.hp = truck.maxHp = 11;
    }
  } else {
    const count = 1 + Math.floor(random() * 3);
    if (count === 1 && random() < 0.34) {
      blockade(194 + random() * 8, true);
    } else {
      if (random() < 0.7) blockade(419 + random() * 40, false);
      else convoy(424 + random() * 21);
      if (count >= 2) blockade(193 + random() * 10, true);
      if (count === 3) convoy(90 + random() * 9);
    }
  }
  b.total = waves.length;

  function emit(type, x, y, z, source, target, power = 1, tx = x, ty = y, tz = z) {
    const event = { id: ++eventId, type, age: 0, x, y, z, tx, ty, tz, source, target, power };
    events.push(event);
    return event;
  }

  function hurt(amount, tires, source) {
    if (j.riding) {
      b.hp = Math.max(0, b.hp - amount);
      b.tires = Math.max(0, b.tires - tires);
    } else {
      b.wounded = true;
      b.health = Math.max(0, b.health - amount);
    }
    b.damage = 1;
    emit('hit', j.x, j.riding ? 1.36 : 1.2, j.z, source, -1, Math.min(1, amount / 12));
  }

  function hit(a, damage, source, fromX, fromZ, delay = 0) {
    if (!a.alive) return;
    a.hp = Math.max(0, a.hp - damage);
    a.hit = 1;
    a.contactDelay = delay;
    emit('hit', a.x, a.y, a.z, source, a.id, Math.min(1, damage / 3)).delay = delay;
    if (a.hp > 0) return;
    a.alive = false;
    a.aim = a.flash = 0;
    a.death = 0;
    if (a.kind === 'guard') {
      const scale = 4.7 / Math.max(0.1, Math.hypot(a.x - fromX, a.z - fromZ));
      a.vx = (a.x - fromX) * scale;
      a.vz = (a.z - fromZ) * scale;
      b.kills++;
      emit('kill', a.x, a.y, a.z, source, a.id);
    } else if (a.kind === 'barrier') {
      emit('break', a.x, a.y, a.z, source, a.id);
    } else {
      if (a.kind === 'truck') b.destroyed++;
      emit('blast', a.x, 0.86, a.z, source, a.id, a.kind === 'truck' ? 1 : 0.82);
      // Only fuel drums chain into nearby positions; a destroyed pursuit
      // vehicle can safely be passed while it coasts out of the lane.
      if (a.kind === 'barrel') {
        for (const other of actors) {
          if (!other.active || !other.alive || range(a, other) > 6.4) continue;
          if (visible(a.x, a.y, a.z, other.x, other.y, other.z, null))
            hit(other, 6, a.id, a.x, a.z);
        }
        const d = range(a, j);
        if (d < 6.4 && visible(a.x, a.y, a.z, j.x, 1.2, j.z, j.riding ? null : car))
          hurt(Math.ceil((1 - d / 6.4) * (j.riding ? 15 : 54)), 12, a.id);
      }
    }
  }

  function moveTruck(a, dt, desired, offset, direction) {
    const x = a.x,
      z = a.z;
    a.speed = settle(a.speed, desired, dt * (desired > a.speed ? 9 : 13));
    a.z += direction * dt * a.speed;
    a.lane = settle(a.lane, offset, dt * 3.7);
    a.x = roadX(a.z) + a.lane;
    const distance = Math.hypot(a.x - x, a.z - z);
    a.roll += distance / 0.445;
    if (distance > 0.0001) {
      const delta = Math.atan2(a.x - x, z - a.z) - a.yaw;
      a.yaw += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * 11));
    }
  }

  function retreat(a) {
    a.mode = 'peel';
    a.aim = 0;
    a.cutting = 0;
  }

  function chase(a, dt) {
    const gap = a.z - j.z;
    const pace = j.riding ? Math.max(0, car.speed) : 0;
    const offset = j.x - roadX(j.z);
    // Keep both pursuers in separate lanes on the main road when the
    // player commits to the east fork. The lead car peels to the west.
    const fork = j.bypass && j.z > 215 && j.z < 324;
    const forkLane = a.id === 0 ? -4.75 : -1.25;
    if (j.detour && j.z >= 260 && j.z <= 324 && a.mode !== 'peel') {
      b.escaped++;
      retreat(a);
    }
    if (a.mode !== 'peel' && (j.z > 500 || a.z > 502 || a.age > 11 || j.z > a.home + 184))
      retreat(a);
    if (a.mode === 'peel') {
      a.cutting += dt;
      moveTruck(a, dt, a.cutting < 0.68 ? pace + 1 : 0, fork ? forkLane : a.side * 3.8, 1);
      if (a.cutting >= 3 || gap < -45) a.active = false;
      return;
    }
    if (a.mode === 'pursuit' && gap > -14) {
      a.mode = 'flank';
      if (!fork && Math.abs(offset) > 1) a.side = -Math.sign(offset);
    }
    if (a.mode === 'flank' && gap >= 9.5) a.mode = 'cut';
    if (a.mode === 'cut') {
      a.cutting += dt;
      const lane = clamp(offset, -2.1, 2.1);
      moveTruck(a, dt, Math.max(2.5, pace - 6.5), lane, 1);
      if (a.cutting > 3.6 || gap < -4.5) retreat(a);
    } else {
      const speed = a.mode === 'flank' ? pace + (chief ? 8.8 : 7.8) : pace + 11;
      moveTruck(a, dt, Math.min(34, speed), fork ? forkLane : a.side * 3.55, 1);
    }
  }

  function corpse(a, dt) {
    a.death += dt;
    if (a.death > 2.4) {
      a.active = false;
      return;
    }
    if (a.kind === 'truck') {
      a.speed = Math.max(0, a.speed - dt * 34);
      moveTruck(a, dt, 0, a.lane, returning ? 1 : -1);
    } else if (a.kind === 'guard') {
      const weight = Math.exp(-4.2 * a.death);
      a.x += a.vx * dt * weight;
      a.z += a.vz * dt * weight;
    }
  }

  function contact(a) {
    if (!j.riding || a.mode === 'peel' || Math.abs(j.z - a.z) > 6) return;
    const c = Math.cos(car.yaw),
      s = Math.sin(car.yaw);
    const dx = a.x - j.x,
      dz = a.z - j.z;
    const truck = a.kind === 'truck',
      wall = a.kind === 'barrier';
    const w = truck ? 1.05 : wall ? 1.8 : 0.45;
    const d = truck ? 2.2 : wall ? 0.33 : 0.45;
    if (Math.abs(dx * c + dz * s) > 1.05 + w || Math.abs(dz * c - dx * s) > 2.2 + d) return;
    if (truck && impactDelay > 0) return;
    emit('ram', a.x, a.y, a.z, -1, a.id);
    if (truck) {
      impactDelay = 1.5;
      hurt(7, 8, a.id);
      hit(a, Math.abs(car.speed) > 14 ? 5 : 2, -1, j.x, j.z);
      if (returning && a.alive) retreat(a);
      car.speed *= 0.78;
    } else {
      if (wall) {
        hurt(6, 12, a.id);
        car.speed *= 0.81;
      }
      hit(a, a.hp, -1, j.x, j.z);
    }
  }

  function hostile(a, dt, safe, d) {
    a.gunYaw = angle(a, j);
    if (a.kind === 'guard') a.yaw = a.gunYaw;
    a.delay -= dt;
    const turret = a.kind === 'truck';
    const y = turret ? 2.16 : 1.35,
      ty = j.riding ? 1.36 : 1.2;
    if (
      safe ||
      a.mode === 'peel' ||
      a.delay > 0 ||
      d > (returning ? 46 : 54) ||
      !visible(a.x, y, a.z, j.x, ty, j.z, j.riding ? null : car)
    ) {
      a.aim = 0;
      return;
    }
    a.aim = Math.min(1, a.aim + dt / (chief ? 0.7 : 0.82));
    if (a.aim < 1 || teamDelay > 0) return;
    const reach = turret ? 1.04 : 0.962;
    emit(
      'shot',
      a.x + Math.sin(a.gunYaw) * reach,
      y,
      a.z - Math.cos(a.gunYaw) * reach,
      a.id,
      -1,
      1,
      j.x,
      ty,
      j.z,
    );
    a.flash = 1;
    a.aim = 0;
    a.delay = chief ? 0.86 : 0.98;
    teamDelay = 0.97;
    hurt(!j.riding ? 12 : returning ? 5 : 4, returning ? 3 : 2, a.id);
  }

  function aimAndFire(fire) {
    const facing = j.yaw + (j.riding ? j.orbit + (j.rear ? Math.PI : 0) : 0);
    // Leave a short window to spot the roadblock and choose a lane before
    // the mounted weapon locks on. A dismounted rifle can engage sooner.
    const reachLimit = j.riding ? (returning ? 38 : 46) : 82;
    const m = b.muzzle;
    m.y = j.riding ? 2.16 : 1.38;
    let target = null,
      best = Infinity;
    for (const a of actors) {
      if (!a.alive || !a.active || a.mode === 'peel') continue;
      const d = range(j, a);
      if (d > reachLimit || (a.kind === 'barrel' && d < 7.2)) continue;
      const off = 1 - Math.cos(angle(j, a) - facing);
      if (!j.riding && off > 0.13) continue;
      const score =
        d + off * (j.riding ? 5 : 240) + (a.kind === 'barrel' ? -16 : a.kind === 'barrier' ? 8 : 0);
      if (score >= best || !visible(j.x, m.y, j.z, a.x, a.y, a.z, j.riding ? null : car)) continue;
      target = a;
      best = score;
    }
    b.target = target;
    b.gunYaw = target ? angle(j, target) : facing;
    b.gunPitch = target ? Math.atan2(target.y - m.y, range(j, target)) : j.pitch || 0;
    const reach = j.riding ? 1.04 : 0.8;
    m.x = j.x + Math.sin(b.gunYaw) * reach;
    m.z = j.z - Math.cos(b.gunYaw) * reach;
    if (!fire || reload > 0 || !target) return;
    b.flash = 1;
    b.shots++;
    b.hits++;
    reload = j.riding ? 0.145 : 0.21;
    const round = emit('shot', m.x, m.y, m.z, -1, target.id, 1, target.x, target.y, target.z);
    // Resolve damage once, but synchronise the glint and debris with the
    // tracer. For a kill keep the explosion and last hit on the same frame.
    round.duration = target.hp <= 1 ? 0 : clamp(range(m, target) / 610, 0.032, 0.135);
    hit(target, 1, -1, j.x, j.z, round.duration);
    if (!target.alive) b.target = null;
  }

  function update(dt, fire) {
    reload -= dt;
    teamDelay -= dt;
    impactDelay -= dt;
    b.damage = Math.max(0, b.damage - dt * 2.6);
    b.flash = Math.max(0, b.flash - dt * 10);
    for (const e of events) e.age += dt;
    while (events.length && events[0].age > 1.2) events.shift();
    for (const w of waves) {
      if (w.started || (returning ? j.z < w.z : j.z - w.z > 96)) continue;
      w.started = true;
      b.wave = w.number;
      for (const a of w.members) a.active = true;
    }
    const safe = returning ? j.z >= 500 : j.z > 499 || Math.abs(j.z - 290) < 27 || j.z < 45;
    let nearest = Infinity;
    b.threat = '';
    for (const a of actors) {
      if (!a.active) continue;
      a.flash = Math.max(0, a.flash - dt * 10);
      if (a.contactDelay > 0) a.contactDelay -= dt;
      else a.hit = Math.max(0, a.hit - dt * 5.6);
      if (!a.alive) {
        corpse(a, dt);
        continue;
      }
      a.age += dt;
      if (!returning && j.z < a.z - 36) {
        a.active = false;
        continue;
      }
      if (returning) chase(a, dt);
      else if (a.kind === 'truck')
        moveTruck(a, dt, a.age < 6 && a.z > (a.home > 260 ? 348 : 67) ? 5.4 : 0, a.lane, -1);
      else if (a.kind === 'guard') {
        const phase = a.age * 1.3 + a.id;
        a.x = roadX(a.home) + a.lane + Math.sin(phase) * 0.58;
        a.speed = Math.abs(Math.cos(phase)) * 0.754;
      }
      if (!a.active || a.mode === 'peel') continue;
      contact(a);
      if (!a.alive || a.mode === 'peel') continue;
      const d = range(a, j);
      if (!safe && d < nearest) {
        b.threat = a.mode === 'cut' ? '前方拦截' : a.mode === 'flank' ? '侧翼超车' : a.title;
        nearest = d;
      }
      if (a.kind === 'truck' || a.kind === 'guard') hostile(a, dt, safe, d);
      if (b.failed) return;
    }
    b.distance = Number.isFinite(nearest) ? nearest : 0;
    aimAndFire(fire);
  }

  function advance(dt, fire = false) {
    if (!Number.isFinite(dt) || dt <= 0 || b.failed) return;
    const steps = Math.ceil(dt * 60);
    for (let k = 0; k < steps && !b.failed; k++) update(dt / steps, fire);
  }

  return b;
}
