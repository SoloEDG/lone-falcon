import * as T from './three.js';
import { clearance } from './chase.js';
import { impactMotion, shockRoll } from './impact.js';
import { airlift } from './airlift.js';
import { squadGear } from './squad-gear.js';

import { fieldMotion } from './field-motion.js';
import { patrolHabit } from './gait.js';
import { impactAt, reactionAge, returnFlight, recoilAt } from './flight.js';
import { shotEffects, casings } from './shot-effects.js';

const muzzle = new T.Vector3();
const spin = new T.Quaternion(),
  spinAxis = new T.Vector3();

// Rotate around the pelvis along the blast impulse. The skeleton origin is
// between the boots, so moving that origin along the full arc would throw
// the torso through cover. Stop the shoulders and then the boots separately.
function tumblePose(a, p) {
  const motion = a.displace;
  const u = Math.max(0, a.struck / motion.landing);
  const angle = motion.heading;
  const dx = Math.sin(angle),
    dz = Math.cos(angle);
  const turn = T.MathUtils.smoothstep(u, 0, 1.04);
  const slide = T.MathUtils.smoothstep(u, 0.64, 1.13);
  const tip = 1.56 * turn + 0.048 * Math.sin(Math.PI * slide);
  const twist = angle + p.yaw;
  const swivel = Math.atan2(Math.sin(twist), Math.cos(twist));
  a.root.rotation.set(0, -p.yaw + swivel * 0.82 * turn, 0, 'YXZ');
  spin.setFromAxisAngle(spinAxis.set(dz, 0, -dx), tip);
  a.root.quaternion.premultiply(spin);
  const pivot = 0.86 * Math.sin(tip);
  a.root.position.x -= dx * pivot;
  a.root.position.z -= dz * pivot;
  a.root.position.y += 0.144 * turn + 0.18 * Math.sin(Math.PI * turn);
  a.contact.position.set(p.x + a.offset.x, 0.011, p.z + a.offset.z);
  a.contact.rotation.y = angle;
  a.contact.scale.set(1, 1, 1 + 1.33 * turn);
}

function barrel(carry) {
  return carry.localToWorld(muzzle.fromArray(carry.userData.muzzle));
}

export function equipGuard(a) {
  a.materials.Kit.color.set(0xb6c4ce);
  a.materials.Jacket.color.set(0x8c4936);
  a.materials.Rifle.color.set(0xced6de);
  a.motion = fieldMotion(a.root);
  a.gun = a.root.getObjectByName('Carry');
  a.offset = new T.Vector3();
  a.fall = 0;
  a.struck = 1;
}

// Add head and shoulder motion after the worker's authored clip has blended.
// PropertyMixer can skip writing unchanged keys when a replay freezes time.
// Restore only our previous offsets before adding another pose.
function escortReactions(a, index) {
  const bone = (name) => a.root.getObjectByName(name);
  const head = bone('Head'),
    chest = bone('Chest');
  const sign = index ? 1 : -1;
  const arm = bone(index ? 'RArm' : 'LArm'),
    elbow = bone(index ? 'RElbow' : 'LElbow');
  const layers = [chest, arm, elbow].map((joint) => ({
    joint,
    before: joint.quaternion.clone(),
    after: joint.quaternion.clone(),
  }));
  let clock = 0,
    age = 2,
    force = 0,
    look = 0,
    bank = 0,
    lag = 0,
    side = sign;
  let moving = false,
    escorting = false,
    alarmed = false;
  a.react = (dt) => {
    for (const { joint, before, after } of layers) {
      if (joint.quaternion.equals(after)) joint.quaternion.copy(before);
      before.copy(joint.quaternion);
    }
    clock += dt;
    age += dt;
    const duck =
      force * T.MathUtils.smoothstep(age, 0, 0.116) * (1 - T.MathUtils.smoothstep(age, 0.19, 0.71));
    const recent =
      force * T.MathUtils.smoothstep(age, 0.2, 0.5) * (1 - T.MathUtils.smoothstep(age, 0.78, 1.27));
    const cycle = (clock + index * 1.11) % (index ? 3.97 : 3.17);
    const glance =
      escorting && moving && alarmed
        ? T.MathUtils.smoothstep(cycle, 0.86, 1.18) *
          (1 - T.MathUtils.smoothstep(cycle, 1.42, 1.93))
        : 0;
    const delta = a.targetYaw - a.root.rotation.y;
    const turn = T.MathUtils.clamp(Math.atan2(Math.sin(delta), Math.cos(delta)), -1, 1);
    // The head finds the turn before the torso. A threatened runner briefly
    // checks the exposed shoulder before returning attention to the path.
    const desired = turn * 0.57 + (recent > 0.05 ? side * recent : sign * glance) * 1.16;
    look += (T.MathUtils.clamp(desired, -1.22, 1.22) - look) * (1 - Math.exp(-dt * 13));
    bank += ((moving ? turn : 0) - bank) * (1 - Math.exp(-dt * 9));
    lag += (look - lag) * (1 - Math.exp(-dt * 6));
    head.rotation.y += look;
    head.rotation.x -= duck * 0.44 + 0.045 * Math.abs(look);
    head.rotation.z += sign * 0.079 * duck - 0.068 * bank;
    chest.rotation.x -= duck * (moving ? 0.23 : 0.16);
    chest.rotation.z += bank * 0.15 - sign * duck * 0.097;
    chest.rotation.y += lag * 0.245;
    if (escorting) {
      arm.rotation.x += duck * (1.03 - arm.rotation.x);
      arm.rotation.z += sign * 0.29 * duck;
      elbow.rotation.x += duck * (1.54 - elbow.rotation.x);
      elbow.rotation.z -= sign * 0.7 * duck;
    }
    for (const { joint, after } of layers) after.copy(joint.quaternion);
  };
  return {
    sync(state, p) {
      if (escorting && state.phase === 'Infiltrate') {
        clock = 0;
        age = 2;
        force = look = bank = lag = 0;
      }
      moving = !!p.walk;
      escorting = state.phase === 'Escort' && !p.ready && !p.response;
      alarmed = !!(state.detected || state.enemyShots || state.pursuers);
    },
    warn(x, z, radius, delay) {
      const pos = a.root.position;
      const distance = Math.hypot(x - pos.x, z - pos.z);
      if (distance > radius || age < 0.29) return;
      force = 1 - 0.66 * T.MathUtils.smoothstep(distance, 1, radius);
      age = -delay - 0.047 - index * 0.073;
      const delta = Math.atan2(pos.x - x, pos.z - z) - a.root.rotation.y;
      side = Math.sin(delta) < 0 ? -1 : 1;
    },
  };
}

export function yardActors(scene, actors, crew, { ring, hatch, time }, plan, carry, environment) {
  const reactions = crew.slice(0, 2).map(escortReactions);
  const props = plan.blocks.filter((b) => b[5] === 3 || b[5] === 8);
  let shockAge = 1,
    shockDistance = 0,
    shockSide = 1;
  // At full auto several rounds can be in flight at once. Keep their
  // trajectories and contact bursts independent, with one cinematic round.
  const shots = Array.from({ length: 4 }, (_, i) =>
    shotEffects(scene, plan, environment, true, i !== 0),
  );
  let next = 0,
    outgoing = shots[0];
  const incoming = shotEffects(scene, plan, environment, false);
  const brass = casings(scene, plan, carry, environment);
  squadGear(actors, environment);
  const watchSeed = Math.floor(Math.random() * 4294967296);
  actors.forEach((actor, index) => {
    actor.habit = patrolHabit(index, watchSeed);
  });
  const drop =
    actors.length >= plan.patrols + 2
      ? airlift(scene, actors.slice(plan.patrols), environment)
      : null;
  const clip = new T.Matrix4(),
    frustum = new T.Frustum();
  const bounds = new T.Sphere(new T.Vector3(), 1.96);
  // Only solid buildings and containers can hide the entire silhouette.
  // Inset footprints to leave room for the outstretched rifle and feet.
  // A tower, vehicle, low parapet or open doorway cannot be an occluder.
  const solids = plan.blocks
    .filter(([, , w, d, , kind]) => (kind === 1 || kind === 2) && w > 2.6 && d > 2.6)
    .map(([x, z, w, d, h]) => [x, z, w - 2.6, d - 2.6, h - 0.06]);
  function visible(eye, at, seen) {
    bounds.center.set(at.x, at.y + 0.94, at.z);
    if (!frustum.intersectsSphere(bounds)) return false;
    // Visibility from the player does not account for a shoulder camera
    // peeking around a corner. Only reject a fully covered camera ray.
    if (seen) return true;
    const dx = at.x - eye.x,
      dz = at.z - eye.z;
    return clearance(solids, eye.x, eye.y, eye.z, dx, at.y + 2.2 - eye.y, dz, 0) === 1;
  }
  let frameIndex = 0;
  let state,
    player,
    flight = null,
    boarding = null;
  function retaliate() {
    const shooter = actors[state.attacker];
    for (const r of reactions) r.warn(player.x, player.z, 14, 0.025);
    incoming.launch(
      returnFlight(barrel(shooter.gun).toArray(), player.x, player.eye * 0.88, player.z, plan),
    );
  }
  function sync(s, frame) {
    state = s;
    player = frame;
    ring.visible = s.phase === 'Escort';
    if (s.phase === 'Safe') {
      // Only the visual sequence runs here. The mission has already finished.
      const first = s.crew[0].x > s.crew[1].x ? 0 : 1;
      boarding = { t: 0, first };
    } else if (boarding) {
      boarding = null;
      hatch.rotation.x = 0;
    }
    for (const [i, a] of actors.entries()) {
      const p = s.guards[i];
      // Pre-dress only the rappelling pair. A pursuit on a quiet extraction
      // can occupy these slots directly, with its own bridge-supplied roles.
      if (p) a.outfit(p.role);
      else if (s.dropTime >= 0 && i < plan.patrols + 2) a.outfit(i === plan.patrols ? 1 : 3);
      if (!p) {
        if (a.active) {
          a.motion.reset();
          a.contact.scale.setScalar(1);
        }
        a.root.visible = a.contact.visible = a.active = false;
        continue;
      }
      a.root.position.set(p.x, 0, p.z);
      if (!a.active || (p.alive && a.fall > 0)) {
        a.active = true;
        a.aim = -0.17;
        a.fall = 0;
        a.struck = 1;
        a.displace = null;
        a.contact.rotation.y = 0;
        a.offset.set(0, 0, 0);
        a.lastX = p.x;
        a.lastZ = p.z;
        a.poseTime = 0;
        a.posed = false;
        a.root.rotation.set(0, -p.yaw, 0, 'YXZ');
        a.motion.reset(i + 1);
      }
    }
    for (const [i, a] of crew.entries()) {
      const p = s.crew[i];
      a.root.visible = !!p;
      if (!p) continue;
      a.root.position.set(p.x, 0, p.z);
      reactions[i]?.sync(s, p);
      a.targetYaw = p.ready ? Math.atan2(p.x - hatch.position.x, p.z - hatch.position.z) : -p.yaw;
      if (s.phase === 'Infiltrate') a.root.rotation.y = a.targetYaw;
      a.nod = p.response ? 0.27 * Math.sin((Math.PI * p.response) / (i === 0 ? 0.22 : 0.54)) : 0;
      const low = s.pose !== 0 && p.speed <= 3.1 && !s.exit;
      a.motion =
        s.phase === 'Infiltrate' || p.response
          ? i === 0
            ? 'WatchDoor'
            : 'Shield'
          : !p.walk
            ? low
              ? 'Crouch'
              : 'Idle'
            : low
              ? 'Sneak'
              : p.speed < 3.3
                ? 'Walk'
                : 'Run';
      a.rate = p.walk
        ? T.MathUtils.clamp(p.speed / (low ? 3 : a.motion === 'Run' ? 5.25 : 1.85), 0.4, 1.4)
        : 1;
    }
  }
  function shot(path, replay) {
    const compact = state.weapon === 1;
    if (replay) for (const effect of shots) effect.stop();
    outgoing = compact && !replay ? shots[next++ % shots.length] : shots[0];
    outgoing.launch(path, compact);
    const blast = path.surface === 8 && props[path.prop];
    for (const r of reactions) {
      if (blast) r.warn(blast[0], blast[1], 19, path.duration);
      else if (player) r.warn(player.x, player.z, compact ? 5 : 10, 0);
    }
    if (path.surface === 8 && props[path.prop]) {
      const origin = props[path.prop];
      for (const i of path.blastHits) {
        const a = actors[i],
          p = state.guards[i];
        a.struck = -path.duration;
        a.displace = impactMotion(path, p, plan.blocks, plan.gravity, origin, plan.blastRadius);
      }
      if (player) {
        const dx = origin[0] - player.x,
          dz = origin[1] - player.z;
        shockDistance = Math.hypot(dx, dz);
        shockSide = dx * Math.cos(player.yaw) + dz * Math.sin(player.yaw) < 0 ? 1 : -1;
        shockAge = -path.duration - shockDistance / 343;
      }
    }
    if (state.target >= 0) {
      const i = state.target;
      actors[i].displace = impactMotion(path, state.guards[i], plan.blocks, plan.gravity);
    }
    if (replay) {
      incoming.stop();
      flight = {
        index: state.target,
        t: 0,
        muzzle: path.duration * (path.speed ?? plan.speed) >= 2.5,
      };
    } else {
      if (state.target >= 0) actors[state.target].struck = -path.duration;
      if (player && player.focus < 0.6) brass.eject(compact);
    }
  }
  function replay(t) {
    const contact = flight && flight.t < impactAt && t >= impactAt;
    if (flight) flight.t = t;
    if (boarding) boarding.t = t;
    return contact;
  }
  function stop() {
    if (flight && flight.t < impactAt) actors[flight.index].struck = 0;
    flight = null;
    for (const effect of shots) effect.stop();
    incoming.stop();
  }
  function cinematic(pos, aim, still) {
    if (boarding) {
      const { x, z } = hatch.position;
      pos.set(x - 5.8, 2.08, z - 7.6);
      aim.set(x - 1.12, 1.32, z - 0.5);
      return 36;
    } else if (flight) {
      const a = actors[flight.index];
      const offset = a.displace(reactionAge(flight.t), a.offset);
      return outgoing.cinematic(pos, aim, flight.t, still, offset);
    }
  }
  function board() {
    const { t, first } = boarding;
    const { x, z } = hatch.position;
    const smooth = T.MathUtils.smoothstep;
    hatch.rotation.x = 1.68 * (smooth(t, 0, 0.18) - smooth(t, 0.86, 1));
    for (let i = 0; i < 2; i++) {
      const a = crew[i],
        p = state.crew[i];
      const lead = i === first;
      const progress = T.MathUtils.clamp((t - (lead ? 0 : 0.15)) / 0.7, 0, 1);
      a.root.visible = progress < 1;
      if (!a.root.visible) continue;
      // Round the rear bumper on the outside before stepping up into the van.
      const lane = x + (lead ? 0.55 : -0.55);
      const turnX = x - 2.5,
        turnZ = z - (lead ? 2.06 : 1.62);
      let fromX = p.x,
        fromZ = p.z,
        toX = turnX,
        toZ = turnZ,
        k = progress / 0.51;
      if (progress >= 0.51) {
        fromX = turnX;
        fromZ = turnZ;
        toX = lane;
        toZ = z - 1.36;
        k = (progress - 0.51) / 0.26;
      }
      if (progress >= 0.77) {
        fromX = lane;
        fromZ = z - 1.36;
        toX = lane;
        toZ = z + 0.26;
        k = (progress - 0.77) / 0.23;
      }
      a.root.position.set(
        T.MathUtils.lerp(fromX, toX, k),
        0.43 * smooth(progress, 0.82, 0.97),
        T.MathUtils.lerp(fromZ, toZ, k),
      );
      a.targetYaw = Math.atan2(fromX - toX, fromZ - toZ);
      a.motion = progress === 0 ? 'Idle' : progress < 0.51 ? 'Run' : 'Walk';
      a.rate = progress < 0.51 ? 0.85 : 1.12;
      a.nod = 0;
    }
  }
  function draw(dt, pos, fast, focus, still, blood, camera) {
    frustum.setFromProjectionMatrix(
      clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
    );
    frameIndex++;
    if (!flight && shockAge < 0.52) shockAge += dt;
    if (boarding) board();
    if (!still && !flight) time.value += dt;
    brass.draw(dt, still || fast || focus > 0.6 || !!flight || !!boarding);
    for (const a of crew) {
      if (!a.root.visible) continue;
      if (flight) continue;
      const delta = a.targetYaw - a.root.rotation.y;
      a.root.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * 15));
    }
    const recoil = incoming.kick;
    for (const effect of shots) effect.draw(dt, pos, !!flight, still, fast, focus, blood);
    incoming.draw(dt, pos, false, still, fast, focus);
    drop?.(state, plan.patrols, camera, fast, focus, still, boarding);
    for (const [i, a] of actors.entries()) {
      const p = state.guards[i];
      if (state.chiefEscaped && i === plan.chief) {
        a.root.visible = a.contact.visible = false;
        continue;
      }
      if (!p) continue;
      const hit = flight?.index === i;
      // During slow motion the pose, dust and lens impulse share the same
      // contact time. Normal play can then continue from that exact pose.
      if (hit) {
        a.struck = flight.t < impactAt ? -1 : reactionAge(flight.t);
      } else if (!flight) {
        a.struck += dt;
      }
      const tumble = a.displace?.tumble && !p.alive;
      if (!p.alive) {
        const settle = a.displace?.landing ?? 0.55;
        const linger = tumble ? 1.25 : 0.58;
        a.fall = T.MathUtils.clamp((a.struck - settle * 0.27) / (settle * 0.73 + linger), 0, 1);
      }
      if (a.displace) {
        a.displace(a.struck, a.offset);
        a.root.position.set(p.x, 0, p.z).add(a.offset);
        if (p.alive && a.struck >= 0.34) a.displace = null;
      }
      const distance = a.root.position.distanceTo(pos);
      const kick = i === state.attacker ? recoil : 0;
      // Keep nearby shadow casters, shooters and reactions live even when
      // their bodies fall just outside the lens. Gameplay always ticks.
      const show =
        !boarding &&
        a.fall < 1 &&
        (distance < 11 || hit || kick > 0 || !!a.displace || visible(pos, a.root.position, p.seen));
      a.root.visible = a.contact.visible = show;
      if (!show) {
        a.posed = false;
        a.poseTime = 0;
        a.lastX = p.x;
        a.lastZ = p.z;
        continue;
      }
      const delta = -p.yaw - a.root.rotation.y;
      const step = flight ? 0 : dt;
      const heading = a.posed ? Math.atan2(Math.sin(delta), Math.cos(delta)) : 0;
      a.habit.update(step, p, heading);
      if (!a.posed) a.root.rotation.y = -p.yaw;
      else {
        const limit = step * (p.sees ? 9.5 : 6.1);
        a.root.rotation.y += T.MathUtils.clamp(heading * (1 - Math.exp(-step * 12)), -limit, limit);
      }
      // Solve joints in a stable local frame before applying the tumble.
      const air = a.offset.y;
      if (tumble) a.root.rotation.set(0, -p.yaw, 0, 'YXZ');
      else if (air || a.root.rotation.x || a.root.rotation.z) {
        const c = Math.cos(a.root.rotation.y),
          s = Math.sin(a.root.rotation.y);
        const span = Math.max(0.2, Math.hypot(a.offset.x, a.offset.z));
        a.root.rotation.x = (1.14 * air * (s * a.offset.x + c * a.offset.z)) / span;
        a.root.rotation.z = (-1.04 * air * (c * a.offset.x - s * a.offset.z)) / span - 0.34 * air;
      }
      const flinch = recoilAt(a.struck * 0.67) * (1 + (a.displace?.force ?? 0) * 0.45);
      a.detail(distance, fast, hit ? 1 : focus);
      a.warning(p, distance, focus);
      const ready = p.walk && p.alive;
      const elevation =
        p.sees && player
          ? Math.atan2(state.eye * 0.88 - 1.4, Math.hypot(p.x - player.x, p.z - player.z))
          : p.cover
            ? -0.048
            : p.flank
              ? -0.27
              : p.search || p.alert
                ? -0.12
                : (ready ? -0.28 : -0.34) + 0.18 * a.habit.lift - 0.09 * a.habit.check;
      a.aim = T.MathUtils.lerp(a.aim ?? -0.17, elevation, 1 - Math.exp(-step * 12));
      // The world transform and contact shadow still track every step.
      // For a small, unalerted silhouette stagger expensive limb solving,
      // preserving accumulated time and distance for the next stride.
      a.poseTime += step;
      const rest =
        a.posed &&
        !kick &&
        !a.displace &&
        !p.aim &&
        !p.search &&
        !p.flank &&
        !p.cover &&
        !p.alert &&
        !focus &&
        distance > 24 &&
        step > 0 &&
        a.poseTime + step <= 1 / 27 &&
        (frameIndex + i) % 2 === 1;
      if (!rest && (!flight || (hit && flight.t >= impactAt) || !a.posed)) {
        a.motion.pose(
          a.poseTime,
          i >= plan.patrols && !p.pursuit && state.dropTime >= 8.5
            ? 0.46 * (1 - T.MathUtils.smoothstep(state.dropTime, 8.5, 8.95))
            : 0,
          p.x - a.lastX,
          p.z - a.lastZ,
          ready,
          a.aim,
          0,
          0,
          tumble && a.struck > a.displace.landing * 0.68,
          kick,
          0,
          flinch,
          tumble ? 0.14 * a.fall : a.fall,
          Math.min(1, air / 0.37 + (tumble ? 0.12 * Math.sin(Math.PI * a.fall) : 0)),
          false,
          0,
          a.displace?.side ?? 0,
          0,
          a.habit,
        );
        a.poseTime = 0;
        a.posed = true;
        a.lastX = p.x;
        a.lastZ = p.z;
      }
      if (tumble) {
        tumblePose(a, p);
        continue;
      }
      a.contact.position.set(a.root.position.x, 0.011, a.root.position.z);
      a.contact.scale.setScalar(1 + 0.66 * a.offset.y);
    }
  }
  return {
    sync,
    shot,
    retaliate,
    replay,
    stop,
    cinematic,
    draw,
    get roll() {
      return shockSide * shockRoll(shockAge, shockDistance);
    },
    get muzzle() {
      return barrel(carry);
    },
    get bolt() {
      return flight ? 0 : outgoing.bolt;
    },
    get shoulder() {
      return flight ? 0 : outgoing.shoulder;
    },
    get kick() {
      return flight ? 0 : outgoing.kick;
    },
    get tracking() {
      return !!flight;
    },
    get depth() {
      return flight && flight.muzzle ? outgoing.depth : 0;
    },
    get showMuzzle() {
      return !!flight?.muzzle && flight.t < 0.19;
    },
    get flying() {
      return !!flight || !!boarding;
    },
  };
}
