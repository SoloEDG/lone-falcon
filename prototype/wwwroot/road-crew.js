import * as T from './three.js';
import { patrolBatch } from './compact-patrol.js';
import { limb } from './field-motion.js';
import { hinge, frontZ, backZ, seatX, swing } from './road-crew-cabin.js';

const { smoothstep: ease, clamp, lerp } = T.MathUtils;
const half = Math.PI / 2;
const angle = (value) => Math.atan2(Math.sin(value), Math.cos(value));
const door = (t) => ease(t, 0, 0.44) - ease(t, 1.18, 1.65);

// Door, seat, hand and ankle coordinates are local to the suspension. The
// same actor walks up and sits down, without switching to a second skeleton.
function passenger(a, truck, index) {
  const root = a.root,
    contact = a.contact,
    origin = root.parent;
  const pilot = index === 0,
    rear = !pilot;
  const parts = a.levels.filter(({ mesh }) => !['Station', 'Rifle', 'Pack'].includes(mesh.name));
  const interior = patrolBatch()(parts);
  interior.name = 'CabinPassenger';
  interior.visible = false;
  root.add(interior);
  const bone = (name) => root.getObjectByName(name);
  const hips = bone('Hips'),
    chest = bone('Chest'),
    head = bone('Head');
  const sides = ['L', 'R'].map((s, i) => {
    const thigh = bone(s + 'Thigh'),
      shin = bone(s + 'Shin'),
      foot = bone(s + 'Foot');
    const arm = bone(s + 'Arm'),
      elbow = bone(s + 'Elbow'),
      wrist = bone(s + 'Wrist');
    return {
      side: i ? 1 : -1,
      thigh,
      shin,
      foot,
      arm,
      elbow,
      wrist,
      leg: limb(thigh, shin, foot.position),
      hand: limb(arm, elbow, wrist.position),
    };
  });
  const v = new T.Vector3(),
    pole = new T.Vector3(),
    inv = new T.Quaternion();
  const size = root.scale.x;
  let low = false;
  function attach(value) {
    if (root.parent !== truck.body) {
      truck.body.add(root);
      if (pilot) bone('Rifle').visible = bone('Pack').visible = false;
    }
    root.visible = true;
    if (low === value) return;
    low = value;
    interior.visible = low;
    for (const { mesh } of parts) mesh.visible = !low;
  }
  function release() {
    if (root.parent !== truck.body) return;
    attach(false);
    origin.add(root);
    if (pilot) bone('Rifle').visible = bone('Pack').visible = true;
    else root.visible = contact.visible = false;
  }

  function drive(j, clock, lean, brake, startle, still, pull) {
    // Keep the close face until the door frame has passed the camera.
    attach(!(j.returning && j.boarding < 4.42));
    const side = index === 2 ? 1 : -1;
    root.position.set(side * seatX, 0, rear ? backZ : frontZ);
    root.rotation.set(0, 0, 0);
    contact.visible = false;
    const turn = pilot ? j.car.steer : 0;
    const breath = still ? 0 : 0.009 * Math.sin(2.5 * clock + index * 1.83);
    const lookup = pilot ? -0.16 * turn : side * (0.14 + 0.18 * Math.sin(1.37 * clock + index));
    hips.position.set(0, 0.936 / size, 0);
    hips.rotation.set(0, 0, 0);
    chest.rotation.set(-0.104 + brake - 0.24 * startle + breath, lookup * 0.24, lean);
    head.rotation.set(0.075 - 0.53 * brake - 0.22 * startle, lookup, -lean * 0.54);
    for (const arm of sides) {
      const k = arm.side;
      arm.thigh.rotation.set(1.51, 0, k * 0.065);
      arm.shin.rotation.set(-1.8, 0, 0);
      arm.foot.rotation.set(0.29, 0, 0);
      if (k === side && pull > 0) {
        v.set(k * (0.26 + 0.31 * pull), 1.114 + 0.079 * pull, -0.23 - 0.12 * pull);
        reach(arm, v);
      } else if (pilot) {
        // Wheel rim at ten and two, following the actual steering angle.
        const a = k * 1.11 + 0.74 * turn;
        const h = 0.153 * Math.cos(a);
        v.set(0.156 * Math.sin(a), 1.228 + h * 0.93, -0.54 - frontZ - h * 0.37 + 0.055);
        reach(arm, v);
      } else {
        arm.arm.rotation.set(0.43 + 0.31 * startle, 0, k * 0.08);
        arm.elbow.rotation.set(0.91 + 0.61 * startle, -k * 0.21, -k * 0.26);
        arm.wrist.rotation.set(0.02, 0, 0);
      }
    }
  }
  function reach(arm, target) {
    inv.copy(chest.quaternion).invert();
    target
      .multiplyScalar(1 / size)
      .sub(hips.position)
      .sub(chest.position)
      .applyQuaternion(inv);
    pole.set(arm.side * 0.29, -1, 0.49);
    arm.hand(target, pole);
    arm.wrist.rotation.set(-0.2, 0, 0);
  }

  // The hand follows the handle's circular path. Lift the leading boot onto
  // the sill before the pelvis crosses it, then draw the trailing foot in.
  function enter(t, k, fromX, fromZ, duration, fast) {
    attach(false);
    const seat = rear ? backZ : frontZ;
    const run = clamp(1 + t / duration, 0, 1);
    const gather = ease(t, -0.38, 0.07);
    const open = door(t);
    const step = ease(t, 0.39, 1.27);
    const sit = ease(t, 0.63, 1.28);
    const duck = Math.sin(Math.PI * ease(t, 0.2, 1.38));
    const reachOut = ease(t, -0.23, 0.04) * (1 - ease(t, 0.49, 0.82));
    // Run around the open rear door, then turn in toward the driver's seat.
    const curve = pilot && duration > 1;
    const approachZ = seat + (curve ? 0.09 : 0.235);
    const laneX = k * 1.43;
    const cross = curve ? run * run : run;
    const advance = curve ? 1 - (1 - run) ** 2.4 : run;
    const x = lerp(lerp(fromX, laneX, cross), k * seatX, step);
    const z = lerp(lerp(fromZ, approachZ, advance), seat, step);
    const heading = Math.atan2(
      (fromX - laneX) * (curve ? 2 * run : 1),
      (fromZ - approachZ) * (curve ? 2.4 * (1 - run) ** 1.4 : 1),
    );
    const yaw = (heading + angle(k * half - heading) * gather) * (1 - ease(t, 0.61, 1.25));
    root.rotation.set(0, yaw, 0);
    root.position.set(x, 0, z);
    a.detail(0, fast);
    contact.visible = step < 0.42;
    if (contact.visible) {
      contact.position
        .copy(root.position)
        .applyQuaternion(truck.root.quaternion)
        .add(truck.root.position);
      contact.position.y = 0.017;
      contact.rotation.y = truck.root.rotation.y + yaw;
    }
    const distance = curve
      ? 0.91 * ((fromZ - approachZ) * advance + (laneX - fromX) * cross)
      : run * Math.hypot(laneX - fromX, approachZ - fromZ);
    const phase = distance * 2.33 + index;
    const jog = (1 - gather) * Math.min(1, duration);
    const wave = Math.sin(phase);
    const lift = 0.215 * Math.sin(Math.PI * step);
    hips.position.set(
      0.023 * jog * wave,
      (0.936 - 0.069 * jog * wave * wave + lift - 0.071 * duck) / size,
      0,
    );
    hips.rotation.set(0, 0, 0);
    chest.rotation.set(
      -0.093 - 0.217 * jog - 0.73 * duck,
      -0.15 * jog * wave + k * 0.13 * duck,
      -k * 0.11 * duck,
    );
    head.rotation.set(
      0.06 + 0.14 * jog + 0.22 * duck,
      -0.1 * jog * wave - k * 0.23 * Math.sin(Math.PI * gather),
      0,
    );
    for (const leg of sides) {
      const s = leg.side,
        lead = s === k;
      const raise = ease(t, lead ? 0.28 : 0.62, lead ? 0.68 : 1.08);
      const bend = Math.sin(Math.PI * raise);
      const stride = s * 0.364 * jog * wave;
      const height =
        0.112 + 0.181 * jog * Math.max(0, -s * Math.cos(phase)) + 0.565 * raise + 0.154 * bend;
      v.set(s * 0.122, height, stride - 0.33 * raise - 0.129 * bend)
        .multiplyScalar(1 / size)
        .sub(hips.position);
      pole.set(s * 0.18, 0, -1);
      leg.leg(v, pole);
      leg.foot.quaternion.multiplyQuaternions(leg.thigh.quaternion, leg.shin.quaternion).invert();
      const arm = leg;
      const hold = lead ? reachOut : 0;
      const latch = hinge(rear);
      const radius = (rear ? 0.811 : 1.086) - 0.143;
      const hx = k * (0.94 + 0.07 * Math.cos(open * swing) + radius * Math.sin(open * swing)) - x;
      const hz = latch + radius * Math.cos(open * swing) - 0.07 * Math.sin(open * swing) - z;
      const grip = pilot ? 0.46 : 0.36;
      v.set(
        lerp(s * 0.245, Math.cos(yaw) * hx - Math.sin(yaw) * hz, hold),
        lerp(0.951 + 0.096 * jog + 0.174 * duck + 0.112 * s * wave * jog, 1.153, hold),
        lerp(-0.166 - 0.331 * jog * wave * s, -grip, sit) * (1 - hold) +
          (Math.sin(yaw) * hx + Math.cos(yaw) * hz) * hold,
      );
      reach(arm, v);
    }
  }
  return { enter, drive, release };
}

export function roadCrew(truck, driver, makePassengers) {
  const pilot = passenger(driver, truck, 0);
  const crew = makePassengers();
  const team = crew.map((a, i) => passenger(a, truck, i + 1));
  for (const a of crew) a.root.visible = a.contact.visible = false;
  let prior,
    riding,
    lastX,
    lastZ,
    clock = 0,
    departure = 1,
    doorSide = -1;
  let startX = 0,
    startZ = 0,
    lean = 0,
    brake = 0,
    shock = 0,
    health;
  const v = new T.Vector3();
  function draw(j, dt, camera, aim, still, fast, menu) {
    const { car } = j;
    const changed = prior !== j;
    if (changed) {
      prior = j;
      riding = j.riding;
      departure = 1;
      clock = lean = brake = shock = 0;
      health = undefined;
    }
    clock += dt;
    if (riding !== j.riding) {
      riding = j.riding;
      departure = 0;
      const x = (riding ? lastX : j.x) - car.x,
        z = (riding ? lastZ : j.z) - car.z;
      startX = x * Math.cos(car.yaw) + z * Math.sin(car.yaw);
      startZ = z * Math.cos(car.yaw) - x * Math.sin(car.yaw);
      doorSide = startX > 0 ? 1 : -1;
      if (Math.abs(startZ) > 2.3 || Math.abs(startX) < 1.1) departure = 1;
    }
    lastX = j.x;
    lastZ = j.z;
    truck.wheel.rotation.z = -car.steer * 0.74;
    const follow = 1 - Math.exp(-dt * 7);
    const corner = car.steer * clamp(Math.abs(car.speed) / 13, 0, 1);
    lean += ((still ? 0 : 0.137 * corner) - lean) * follow;
    brake += ((still ? 0 : clamp(car.acceleration * 0.012, -0.17, 0.085)) - brake) * follow;
    shock = Math.max(0, shock - dt * 2.8);
    const hp = j.battle?.hp;
    if (hp < health) shock = 1;
    health = hp;
    const flinch = still ? 0 : Math.max(Math.sin(shock * Math.PI), 0.64 * (j.battle?.damage ?? 0));
    const seat = (person, t = 2) =>
      person.drive(j, clock, lean, brake, flinch, still, 1 - ease(t, 1.28, 1.63));
    const local = (x, y, z) =>
      v.set(x, y, z).applyQuaternion(truck.root.quaternion).add(truck.root.position);
    if (j.returning) {
      const t = j.boarding;
      const lead = t - 1.29,
        second = t - 1.57,
        last = t - 2.53;
      if (lead < 1.31) team[0].enter(lead, -1, -1.52, 4.74, 1.29, fast);
      else seat(team[0], lead);
      if (second < 1.31) team[1].enter(second, 1, 1.43, 5.76, 1.57, fast);
      else seat(team[1], second);
      if (last < 1.31) pilot.enter(last, -1, -3.51, 3.85, 2.53, fast);
      else seat(pilot, last);
      truck.open(door(last), door(lead), door(second));
      if (t < 4.8) {
        const orbit = ease(t, 0, 2.46);
        const fade = 1 - ease(t, 3.81, 4.8);
        camera.position.lerp(
          local(-5.95 + orbit * 0.71, 2.18 - 0.6 * orbit, 6.28 - 5.22 * orbit),
          fade,
        );
        aim.lerp(local(-0.47, 1.09, 3.49 - 3.36 * ease(t, 0, 2.39)), fade);
        camera.fov = lerp(camera.fov, 49, fade);
        if (still) {
          camera.position.copy(local(-6.7, 2.24, 5.6));
          aim.copy(local(-0.45, 1.02, 1.6));
        }
      }
    } else {
      for (const a of team) a.release();
      if (menu) departure = 1;
      if (departure < 1) {
        departure = Math.min(1, departure + dt * (still ? 3 : 1.35 + Math.abs(car.speed) * 0.23));
        const s = riding ? departure : 1 - departure;
        const t = lerp(-0.23, 1.65, s);
        pilot.enter(t, doorSide, startX, startZ, 0.23, fast);
        truck.open(doorSide < 0 ? door(t) : 0, 0, 0, doorSide > 0 ? door(t) : 0);
        if (!still) {
          const blend = ease(s, 0, 0.24) * (1 - ease(s, 0.55, 1));
          camera.position.lerp(local(doorSide * 4.05, 1.82, 1.73), blend);
          aim.lerp(local(doorSide * 0.72, 1.09, 0.05), blend);
        }
      } else {
        truck.open(0, 0, 0);
        if (riding) seat(pilot);
        else pilot.release();
      }
    }
  }
  // Upload both the close-up and seated meshes at selection time. Drawing
  // only the close-ups leaves the first cabin frame to compile a shader on
  // mobile GPUs. The briefing replaces this 2px viewport in the same tick.
  function warm(renderer, scene, camera) {
    const viewport = renderer.getViewport(new T.Vector4());
    const hidden = [];
    camera.position.set(0, 1.3, 5);
    camera.lookAt(0, 1, 0);
    for (const person of [driver, ...crew]) {
      person.root.traverse((part) => {
        if (!part.visible && (part === person.root || part.name === 'CabinPassenger')) {
          hidden.push(part);
          part.visible = true;
        }
      });
    }
    try {
      renderer.setViewport(0, 0, 2, 2);
      renderer.render(scene, camera);
    } finally {
      for (const part of hidden) part.visible = false;
      renderer.setViewport(viewport);
    }
  }
  return { draw, warm };
}
