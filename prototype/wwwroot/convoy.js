import { constrain, roadX, bypassX } from './frontier-route.js';

export const terminal = { x: 4, z: 290 };
export const boardingTime = 4.8;
export const camp = { x: 0, z: 540 };
export const gate = { x: 0, z: 22 };
const limit = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const approach = (v, target, amount) => v + limit(target - v, -amount, amount);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const range = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

// A short physics step keeps steering, braking and contact independent of the
// display rate. The game clock can pause without advancing an unattended car.
export function convoy(returning = false) {
  const car = { x: 0, z: 540, yaw: 0, steer: 0, speed: 0, roll: 0, acceleration: 0 };
  if (returning) Object.assign(car, { ...gate, yaw: Math.PI });
  const j = {
    x: returning ? car.x : -2.15,
    z: returning ? car.z : 541.65,
    yaw: returning ? car.yaw : 0.14,
    pitch: 0,
    car,
    returning,
    riding: returning,
    intel: returning,
    boarding: returning ? 0 : boardingTime,
    bypass: false,
    detour: false,
    rear: false,
    arrived: false,
    get loading() {
      return this.boarding < boardingTime;
    },
    get canBranch() {
      return returning && this.z > 130 && this.z < 259 && this.riding;
    },
    assist: true,
    walkX: 0,
    walkZ: 0,
    orbit: 0,
    lookTime: 0,
    get target() {
      return returning ? camp : this.intel ? gate : terminal;
    },
    get action() {
      if (this.loading) return '跳过';
      if (returning) return '';
      if (this.intel && range(this, gate) <= 9 && (!this.riding || Math.abs(car.speed) < 1))
        return '进货场';
      if (this.riding) return Math.abs(car.speed) < 1 ? '下车' : '';
      if (!this.intel && range(this, terminal) <= 3.25) return '取情报';
      return range(this, car) < 3.6 ? '驾驶' : '';
    },
    use() {
      const action = this.action;
      if (!action) return action;
      if (action === '跳过') this.boarding = boardingTime;
      if (action === '取情报') {
        this.intel = true;
        this.battle?.repair();
      }
      if (action === '驾驶') {
        this.riding = true;
        this.x = car.x;
        this.z = car.z;
        this.yaw = car.yaw;
      }
      if (action === '下车') {
        // Try both doors, then the tailgate. Never place the player inside
        // a collision volume or between the chassis and a bridge rail.
        const c = Math.cos(car.yaw),
          s = Math.sin(car.yaw);
        for (const [a, b] of [
          [2, 0],
          [-2, 0],
          [0, 3],
          [0, -3],
        ]) {
          const x = car.x + c * a - s * b,
            z = car.z + s * a + c * b;
          const p = constrain(x, z, x, z, 0.37);
          if (Math.hypot(x - p.x, z - p.z) > 0.32 || range(p, terminal) < 1) continue;
          this.riding = false;
          Object.assign(this, p);
          this.yaw =
            range(this, terminal) < 10 && !this.intel
              ? Math.atan2(terminal.x - p.x, p.z - terminal.z) * 0.46
              : car.yaw;
          break;
        }
        if (this.riding) return '无空位';
        car.speed = 0;
      }
      this.rear = false;
      this.orbit = this.pitch = this.walkX = this.walkZ = 0;
      return action;
    },
    recover() {
      if (this.loading) return;
      this.rear = this.bypass = this.detour = false;
      car.x = roadX(car.z);
      car.yaw = returning || car.z < this.target.z - 8 ? Math.PI : 0;
      car.speed = car.acceleration = car.steer = this.orbit = this.pitch = 0;
      this.riding = true;
      this.x = car.x;
      this.z = car.z;
      this.yaw = car.yaw;
      this.walkX = this.walkZ = 0;
    },
    look(dx, dy) {
      if (this.riding) {
        this.orbit += dx;
        this.lookTime = 1.1;
      } else this.yaw += dx;
      this.pitch = limit(this.pitch + dy, -0.46, 0.36);
    },
    advance(dt, a, b, brake = false, fire = false) {
      if (this.loading) {
        this.boarding = Math.min(boardingTime, this.boarding + dt);
        return;
      }
      a = limit(a, -1, 1);
      b = limit(b, -1, 1);
      const steps = Math.ceil(dt * 60);
      for (let i = 0; i < steps; i++) {
        const h = dt / steps;
        if (this.riding) drive(h, a, b, brake);
        else walk(h, a, b);
        this.detour =
          returning && this.z >= 260 && this.z <= 324 && Math.abs(this.x - bypassX(this.z)) < 2.8;
        this.battle?.advance(h, fire);
        if (this.battle?.failed) return;
        if (returning && range(this, camp) < 7 && Math.abs(car.speed) < 1.2) {
          this.arrived = true;
          car.speed = 0;
          return;
        }
      }
    },
  };

  function drive(h, a, b, brake) {
    const speed = Math.abs(car.speed);
    const forward = car.z > j.target.z ? 1 : -1;
    const along = (car.z - j.target.z) * forward;
    const line = j.bypass ? bypassX : roadX;
    const corridor = Math.abs(car.x - line(car.z));
    const guided = j.assist && Math.abs(a) < 0.11 && b > 0;
    let wanted = b * (b < 0 ? 6.5 : corridor > 6.2 ? 11 : 23);
    // Pure pursuit steering intersects the centre line some distance ahead.
    // Manual input always overrides the guide, even during final approach.
    const rate = Math.min(1.56, speed * 0.225);
    let turn = a * rate;
    if (guided) {
      const lead = 6.5 + 0.34 * speed;
      const delta = wrap(
        Math.atan2(line(car.z - forward * lead) - car.x, forward * lead) - car.yaw,
      );
      turn = limit(delta * 3.5, -rate, rate);
      if (Math.abs(delta) > 0.58) wanted = Math.min(7, wanted);
      if (corridor < 5.5) {
        const d = Math.max(0, along - 0.24);
        wanted = Math.min(wanted, Math.sqrt(16 * d), 3.9 * d);
      }
    }
    wanted *= j.battle?.speedFactor ?? 1;
    const slowing = Math.sign(wanted) !== Math.sign(car.speed) || Math.abs(wanted) < speed;
    const previous = car.speed;
    car.speed = approach(
      car.speed,
      brake ? 0 : wanted,
      h * (brake ? 15 : !b ? 6.6 : slowing ? 11 : 7.2),
    );
    const response = 1 - Math.exp(-h * 11);
    car.steer += ((rate ? turn / rate : a) - car.steer) * response;
    car.yaw += Math.sign(car.speed) * car.steer * rate * h;
    const dist = car.speed * h;
    const x = car.x + Math.sin(car.yaw) * dist,
      z = car.z - Math.cos(car.yaw) * dist;
    const p = constrain(x, z, car.x, car.z, 2.32);
    // The roadside console is also solid for the car.
    const gap = range(p, terminal);
    if (gap < 2.53) {
      p.x = terminal.x + ((p.x - terminal.x) * 2.53) / gap;
      p.z = terminal.z + ((p.z - terminal.z) * 2.53) / gap;
    }
    if (Math.hypot(x - p.x, z - p.z) > 0.001) car.speed *= 0.42;
    car.roll += (Math.sign(dist) * range(p, car)) / 0.445;
    car.acceleration += (limit((car.speed - previous) / h, -15, 9) - car.acceleration) * response;
    j.x = car.x = p.x;
    j.z = car.z = p.z;
    j.yaw = car.yaw;
    j.lookTime -= h;
    if (j.lookTime <= 0 && speed > 1) {
      j.orbit = wrap(j.orbit) * Math.exp(-h * 4);
      j.pitch *= Math.exp(-h * 4);
    }
  }

  function walk(h, a, b) {
    const c = Math.cos(j.yaw),
      s = Math.sin(j.yaw);
    const scale = 5.25 / Math.max(1, Math.hypot(a, b));
    const response = 1 - Math.exp(-h * 14);
    j.walkX += ((c * a + s * b) * scale - j.walkX) * response;
    j.walkZ += ((s * a - c * b) * scale - j.walkZ) * response;
    const p = constrain(j.x + j.walkX * h, j.z + j.walkZ * h, j.x, j.z, 0.37);
    const u = p.x - car.x,
      v = p.z - car.z,
      cs = Math.cos(car.yaw),
      sn = Math.sin(car.yaw);
    // Slide along the parked vehicle instead of sticking on contact.
    const cross = u * cs + v * sn,
      along = v * cs - u * sn;
    if (Math.abs(cross) < 1.4 && Math.abs(along) < 2.52) {
      const fromSide = Math.abs((j.x - car.x) * cs + (j.z - car.z) * sn) >= 1.4 - 1e-6;
      const push =
        (fromSide ? 1.4 - Math.abs(cross) : 2.52 - Math.abs(along)) *
        Math.sign(fromSide ? cross : along);
      p.x += push * (fromSide ? cs : -sn);
      p.z += push * (fromSide ? sn : cs);
      const safe = constrain(p.x, p.z, p.x, p.z, 0.37);
      if (range(p, safe) > 0.001) return;
    }
    if (range(p, terminal) < 0.92) return;
    j.x = p.x;
    j.z = p.z;
  }
  return j;
}
