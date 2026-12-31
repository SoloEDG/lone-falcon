import * as T from './three.js';
import { bodyBalance, runWeight, strideLength } from './gait.js';

const { lerp, clamp, smoothstep } = T.MathUtils;
const tau = Math.PI * 2;
const vec = () => new T.Vector3();
const reloadLift = (t) => smoothstep(t, 0, 0.26) - smoothstep(t, 0.74, 1);

// Solve in the parent's local space. Both segments keep their authored
// lengths. The pole picks the knee / elbow side when a joint bends.
export function limb(upper, lower, end) {
  const a = lower.position.length(),
    b = end.length();
  const restA = lower.position.clone().normalize(),
    restB = end.clone().normalize();
  const axis = vec(),
    joint = vec(),
    tip = vec();
  const rotation = new T.Quaternion();
  return (target, pole, floor = -Infinity) => {
    axis.subVectors(target, upper.position);
    const d = clamp(axis.length(), Math.abs(a - b) + 0.001, a + b - 0.0001);
    axis.normalize();
    const along = (a * a - b * b + d * d) / (2 * d);
    const radius = Math.sqrt(Math.max(0, a * a - along * along));
    joint.copy(pole).addScaledVector(axis, -pole.dot(axis)).normalize();
    // A knee can run into the floor while the ankle stays planted. Intersect
    // the bend circle with the floor plane, preserving both bone lengths.
    const height = floor - upper.position.y - axis.y * along;
    const flat = axis.x * axis.x + axis.z * axis.z;
    if (joint.y * radius < height && flat > 1e-6 && radius > 1e-6) {
      const y = Math.min(height / radius, Math.sqrt(flat));
      const side = Math.sign(joint.x * axis.z - joint.z * axis.x) || 1;
      const offset = side * Math.sqrt(Math.max(0, flat - y * y));
      joint.set(
        (axis.z * offset - axis.x * axis.y * y) / flat,
        y,
        (-axis.x * offset - axis.z * axis.y * y) / flat,
      );
    }
    joint.multiplyScalar(radius).addScaledVector(axis, along);
    tip.copy(axis).multiplyScalar(d).sub(joint).normalize();
    upper.quaternion.setFromUnitVectors(restA, joint.normalize());
    rotation.setFromUnitVectors(restB, tip);
    lower.quaternion.copy(upper.quaternion).invert().multiply(rotation);
  };
}

// Both patrols and the player use the same contacts, authored on the wrist
// nodes of the GLB. All targets below are first solved in chest space.
export function rifleMotion(root) {
  const bone = (name) => root.getObjectByName(name);
  const chest = bone('Chest'),
    carry = bone('Carry'),
    mag = bone('Magazine');
  const rest = carry.quaternion.clone();
  const arms = ['L', 'R'].map((key) => {
    const arm = bone(key + 'Arm'),
      elbow = bone(key + 'Elbow'),
      wrist = bone(key + 'Wrist');
    return {
      left: key === 'L',
      arm,
      elbow,
      wrist,
      thumb: bone(key + 'Thumb'),
      index: bone(key + 'Index'),
      curl: bone(key + 'Fingers'),
      grip: vec().fromArray(wrist.userData.grip),
      reach: elbow.position.length() + wrist.position.length() - 0.001,
      neutral: wrist.quaternion.clone(),
      bend: limb(arm, elbow, wrist.position),
    };
  });
  const inverse = new T.Quaternion(),
    orientation = new T.Quaternion(),
    angle = new T.Euler();
  const target = vec(),
    pole = vec(),
    offset = vec();
  function relax() {
    mag.position.set(0, 0, 0);
    carry.quaternion.copy(rest);
    for (const { left, wrist, neutral, thumb, index, curl } of arms) {
      wrist.quaternion.copy(neutral);
      thumb.rotation.set(0, left ? 0.38 : -0.5, 0);
      index.rotation.set(0, left ? 0 : -0.18, left ? -0.67 : 0);
      curl.rotation.set(0, left ? 0 : -0.69, left ? -0.48 : 0);
    }
  }
  function hold(
    pitch,
    down = 0,
    tuck = 0,
    wave = 0,
    reload = 0,
    recoil = 0,
    roll = 0,
    compact = false,
    swap = 0,
    check = 0,
  ) {
    inverse.copy(chest.quaternion).invert();
    const t = reload > 0 ? clamp(1 - reload / (compact ? 1.1 : 1.35), 0, 1) : 0;
    const handling = reloadLift(t);
    const lower = smoothstep(Math.min(swap, 0.56 - swap), 0, 0.26);
    const rack = compact ? smoothstep(t, 0.68, 0.769) - smoothstep(t, 0.799, 0.883) : 0;
    const take = smoothstep(t, 0.09, 0.32) - smoothstep(t, 0.68, 0.91);
    // Pause briefly at full extension, then seat the magazine with a short push.
    const pull = smoothstep(t, 0.32, 0.47) - smoothstep(t, 0.535, 0.665);
    const release = 4 * take * (1 - take);
    const signal = wave * (1 - handling);
    // Swing about the shoulder, including while crossing the low wall.
    const dip = smoothstep(tuck, 0, 0.65),
      fold = smoothstep(tuck, 0.33, 1);
    const elevation = lerp(
      lerp(clamp(pitch, -0.46, 0.53) - 0.28 * signal - 0.24 * handling, -0.96, dip),
      clamp(pitch, -0.105, 0.25) * (1 - dip) - 0.026 * handling,
      down,
    );
    orientation.setFromEuler(
      angle.set(
        elevation + recoil * (0.068 - 0.036 * down) - lower * (0.86 - 0.76 * down),
        fold * (1.05 + 0.48 * down) + 0.42 * lower + 0.16 * check,
        (compact ? 0.58 : 0.38) * handling + roll + 0.36 * lower + 0.32 * check,
        'YXZ',
      ),
    );
    carry.quaternion.copy(inverse).multiply(orientation);
    carry.position.set(0.113, 0.384, 0).applyQuaternion(chest.quaternion);
    carry.position.x +=
      0.012 - 0.012 * handling + 0.034 * down + 0.057 * Math.max(0, pitch) * (1 - down);
    carry.position.y +=
      0.015 - 0.036 * handling + 0.012 * down - 0.159 * dip * down + 0.035 * handling * down;
    carry.position.z += 0.026 * recoil - 0.036 * tuck + 0.058 * check;
    carry.position.y -= 0.072 * lower * (1 - down);
    if (compact) carry.position.x -= 0.019;
    carry.position.add(offset.set(0, 0, -0.347 + 0.035 * tuck).applyQuaternion(orientation));
    carry.position.applyQuaternion(inverse);

    // The support palm travels below the fore-end before grasping the
    // magazine. Pull and reseat only while the grip is fully closed.
    mag.position.set(-0.041 * pull, -(0.136 - 0.093 * down * dip) * pull, -0.022 * pull);
    for (const { left, arm, elbow, wrist, grip, thumb, index, curl, bend, reach } of arms) {
      target.copy(grip);
      if (left) {
        if (compact) {
          target.z -= 0.016 + 0.055 * take - 0.042 * rack;
          target.x -= 0.033 * rack;
          target.y += 0.102 * rack;
        }
        target.x -= 0.024 * release + 0.16 * signal;
        target.y -= 0.073 * take + (0.074 - 0.038 * down) * release - 0.172 * signal;
        target.z += 0.164 * take + 0.074 * signal + 0.068 * check;
        target.add(mag.position);
      } else if (compact) target.z -= 0.072;
      target.applyQuaternion(carry.quaternion).add(carry.position);
      // The support arm extends first when the shoulders counter-rotate.
      // Draw the whole stock in before solving the trigger hand, so the
      // support palm never floats past the fore-end during a high aim.
      if (left && target.distanceToSquared(arm.position) > reach * reach) {
        offset.subVectors(arm.position, target);
        offset.multiplyScalar(1 - reach / offset.length());
        carry.position.add(offset);
        target.add(offset);
      }
      pole.set(left ? -0.76 : 0.76, -1 + 0.48 * down, 0.34).applyQuaternion(inverse);
      bend(target, pole);
      // Cancel forearm twist so the fingers stay in rifle coordinates.
      wrist.quaternion
        .multiplyQuaternions(arm.quaternion, elbow.quaternion)
        .invert()
        .multiply(carry.quaternion);
      if (left) {
        const loosen = release + 0.95 * signal;
        wrist.quaternion.multiply(
          orientation.setFromEuler(angle.set(0.58 * signal, 0, -0.15 * release)),
        );
        thumb.rotation.y = 0.58 * loosen;
        index.rotation.z = -0.86 * loosen;
        curl.rotation.z = -0.78 * loosen;
      } else {
        thumb.rotation.y = 0;
        index.rotation.y = -0.16 * handling + 0.18 * recoil;
        curl.rotation.y = 0;
      }
    }
  }
  return { hold, relax };
}

export function fieldMotion(root) {
  const bone = (n) => root.getObjectByName(n);
  const hips = bone('Hips'),
    loadFrame = bone('Load'),
    chest = bone('Chest'),
    spine = chest.position.clone(),
    head = bone('Head'),
    neck = head.position.clone(),
    rifle = rifleMotion(root);
  const loadY = loadFrame.position.y;
  const legs = [];
  for (const key of ['L', 'R']) {
    const upper = bone(key + 'Thigh'),
      lower = bone(key + 'Shin'),
      foot = bone(key + 'Foot');
    const side = key === 'L' ? -1 : 1;
    legs.push({
      side,
      upper,
      lower,
      foot,
      pivot: 0,
      planted: false,
      contact: vec(),
      bend: limb(upper, lower, foot.position),
    });
  }
  const target = vec(),
    pole = vec();
  const inverse = new T.Quaternion(),
    hipInverse = new T.Quaternion(),
    euler = new T.Euler();
  const loadShift = bodyBalance();
  let phase = 0,
    clock = 0,
    weight = 0,
    across = 0,
    forward = 1,
    travel = 1.8,
    run = 0,
    tuck = 0,
    turn = 0,
    balance = 0,
    carryLag = 0,
    lastYaw = root.rotation.y;
  function reset(index = 0) {
    loadShift.reset();
    rifle.relax();
    chest.position.copy(spine);
    head.position.copy(neck);
    clock = index * 1.37;
    phase = (index * 0.381966) % 1;
    weight = tuck = run = 0;
    across = 0;
    forward = 1;
    travel = 1.8;
    turn = 0;
    lastYaw = root.rotation.y;
    carryLag = balance = 0;
    hips.quaternion.identity();
    loadFrame.quaternion.identity();
    loadFrame.position.y = loadY;
    for (const leg of legs) {
      leg.pivot = 0;
      leg.planted = false;
    }
  }
  // The support foot travels back by exactly the distance the body covered.
  // The free foot swings through the remaining part of the cycle.
  function pose(
    dt,
    stance,
    dx,
    dz,
    walking,
    pitch,
    signal,
    reload,
    blocked,
    recoil = 0,
    focus = 0,
    flinch = 0,
    fall = 0,
    airborne = 0,
    compact = false,
    swap = 0,
    hitSide = 0,
    throwing = 0,
    habit = null,
  ) {
    clock += dt;
    const amount = Math.hypot(dx, dz);
    const speed = dt > 0 ? amount / dt : 0;
    const moving = walking && speed > 0.06 && speed < 9;
    if (speed >= 9) {
      // A zone change has no corresponding footfall.
      weight = balance = run = carryLag = 0;
      for (const leg of legs) leg.planted = false;
    }
    const glance = habit?.look ?? 0;
    const check = habit?.check ?? 0;
    const restSide = habit?.shift ?? 0;
    const peek = (habit?.peek ?? 0) * (1 - fall);
    const brace = (habit?.brace ?? 0) * (1 - fall);
    const low = Math.min(1, stance),
      down = Math.max(0, stance - 1);
    const angle = root.rotation.y - lastYaw;
    const yawStep = dt ? Math.atan2(Math.sin(angle), Math.cos(angle)) : 0;
    lastYaw = root.rotation.y;
    if (dt > 0) {
      // Let the ribcage catch up after the legs start or brake. Use a
      // time constant rather than a fixed number of rendered frames.
      balance = lerp(balance, weight, 1 - Math.exp(-dt * 8));
      weight += ((moving ? 1 : 0) - weight) * (1 - Math.exp(-dt * (moving ? 17 : 14)));
      tuck += ((blocked ? 1 : 0) - tuck) * (1 - Math.exp(-dt * 21));
      run = lerp(run, moving ? runWeight(speed) * (1 - low) : 0, 1 - Math.exp(-dt * 10));
      turn = lerp(turn, clamp(yawStep / (dt * 4.5), -1, 1), 1 - Math.exp(-dt * 16));
    }
    if (moving) {
      const yaw = root.rotation.y,
        c = Math.cos(yaw),
        s = Math.sin(yaw);
      const ax = (dx * c - dz * s) / amount,
        fz = (dx * s + dz * c) / amount;
      const response = weight < 0.55 ? 1 : 1 - Math.exp(-dt * 23);
      across = lerp(across, ax, response);
      forward = lerp(forward, fz, response);
      const desired = strideLength(speed, stance, across);
      travel = lerp(travel, desired, weight < 0.55 ? 1 : 1 - Math.exp(-dt * 15));
      phase = (phase + amount / travel) % 1;
    } else {
      // Complete the lifted part of the last step as momentum dies away.
      phase = (phase + Math.abs(yawStep) / 1.72 + dt * weight * 0.87) % 1;
    }
    loadShift.update(dt, moving || speed >= 9 ? speed : 0, dt ? yawStep / dt : 0);
    const bank = loadShift.bank * (1 - low) * (1 - fall) * (1 - focus * 0.75);
    const stride = travel * weight,
      lateral = Math.abs(across) * weight;
    // Walks briefly have two contacts, runs briefly have none. A longer
    // running stride spends the extra distance in the flight phase.
    const stanceTime = Math.min(0.8 / travel, lerp(0.55, 0.3, Math.max(lateral * 0.93, run)));
    const counter = Math.cos(phase * tau) * weight * (1 - low);
    const pivot = Math.abs(turn) * (1 - weight) * (1 - down);
    const sway = Math.sin(phase * tau) * (weight + 0.62 * pivot);
    const resting = (1 - weight) * (1 - 0.73 * focus);
    const breath = (0.83 * Math.sin(clock * 2.25) + 0.17 * Math.sin(clock * 4.5 - 0.47)) * resting;
    const shift = (Math.sin(clock * 1.36) + 2.5 * restSide) * resting * (1 - low);
    const inertia = (weight - balance) * (1 - low);
    const buckle = smoothstep(fall, 0.055, 0.65);
    const fold = smoothstep(fall, 0.28, 0.94);
    const side = hitSide * (flinch + 0.74 * fold);
    // Let the pelvis take the landing, then let the shoulders settle.
    const compress = Math.sin(Math.PI * smoothstep(fall, 0.31, 0.67));
    const drive = run * weight * Math.max(0, -forward);
    const ankleYaw = root.rotation.y;
    const localX = dx * Math.cos(ankleYaw) - dz * Math.sin(ankleYaw);
    const localZ = dx * Math.sin(ankleYaw) + dz * Math.cos(ankleYaw);
    const load = Math.cos((phase - lerp(0.03, 0.15, run)) * tau * 2);
    const rise = Math.max(
      smoothstep(tuck, 0, 0.62),
      reloadLift(1 - reload / (compact ? 1.1 : 1.35)),
    );
    hips.position.set(
      -(0.038 - 0.015 * run + 0.009 * down) * sway,
      lerp(lerp(0.921, 0.655, low), 0.224 + 0.052 * rise, down) -
        weight *
          lerp(
            lerp(0.064 + 0.027 * run, 0.028, low) + (0.024 + 0.009 * run) * load,
            0.011 * load,
            down,
          ) +
        0.003 * breath -
        0.014 * pivot -
        0.013 * recoil * (1 - down),
      0.016 * recoil + 0.028 * sway * down,
    );
    hips.position.x += -0.032 * peek + 0.009 * shift + 0.107 * fold + 0.078 * side;
    hips.position.z += -0.041 * inertia + 0.042 * flinch + 0.085 * buckle;
    hips.position.y = lerp(hips.position.y, 0.36 - 0.148 * fold, buckle);
    hips.position.x -= 0.146 * bank;
    hips.position.y -= 0.058 * compress + 0.079 * brace + loadShift.compress * (1 - low);
    const hipTwist = (1 - down) * (-0.044 * sway - 0.088 * counter + 0.044 * turn + 0.015 * shift);
    hips.rotation.y = hipTwist;
    hipInverse.copy(hips.quaternion).invert();
    for (const leg of legs) {
      const { side, foot, upper, lower, bend } = leg;
      const t = (phase + (side > 0 ? 0.5 : 0)) % 1;
      const swing = clamp((t - stanceTime) / (1 - stanceTime), 0, 1);
      // Roll onto the heel, press through the toe, then fold the trailing
      // shin. Smooth contact ramps avoid a vertical kick on landing.
      const arc = Math.sin(swing * Math.PI) ** 2 * (1 + 0.46 * drive * Math.cos(swing * Math.PI));
      const heel = 1 - smoothstep(Math.min(t, 1 - t), 0, 0.1);
      const toe = 1 - smoothstep(Math.abs(t - stanceTime), 0, 0.14);
      const pitchFoot =
        -forward *
        weight *
        (1 - low) *
        (1 - buckle) *
        (0.13 * heel - 0.19 * toe - (0.18 + 0.33 * run) * arc * (1 - swing));
      const lift = arc * weight;
      const step = stride * (stanceTime * 0.5 - t + smoothstep(swing, 0, 1));
      // Separate the lateral lanes so the trailing boot never crosses its mate.
      const spread = side * (0.16 - 0.035 * weight + 0.045 * low + 0.163 * lateral);
      // Plant one boot in world space as the torso turns. Catch up in the
      // airborne part of the step, with a staggered stance when stopping.
      leg.pivot =
        clamp(leg.pivot - yawStep, -0.58, 0.58) *
        Math.exp(-dt * (3 + arc * 32 + weight * 18 + down * 16));
      const c = Math.cos(leg.pivot),
        s = Math.sin(leg.pivot);
      const baseX = spread + step * across;
      const baseZ = step * forward + (1 - weight) * side * 0.085;
      const x = lerp(c * baseX + s * baseZ, side * (0.235 + 0.118 * lift), down);
      const z = lerp(c * baseZ - s * baseX, 0.79 - 0.19 * lift + 0.045 * side * sway, down);
      const y = lerp(
        0.109 + lift * (0.091 + 0.108 * run) + 0.077 * arc * pivot,
        0.206 - 0.019 * down + 0.053 * lift,
        down,
      );
      target.set(x, y, z);
      // Retain the planted foot across small changes of heading or pace.
      // A large discontinuity (restart, vault, or reversal) releases the pin.
      const support = (moving || pivot > 0.08) && swing === 0 && down === 0 && !fall;
      if (support && leg.planted) {
        const pin = leg.contact;
        const px = pin.x * Math.cos(yawStep) - pin.z * Math.sin(yawStep) - localX;
        const pz = pin.x * Math.sin(yawStep) + pin.z * Math.cos(yawStep) - localZ;
        const release = smoothstep((px - x) ** 2 + (pz - z) ** 2, 0.0025, 0.0225);
        target.set(lerp(px, x, release), y, lerp(pz, z, release));
      }
      leg.planted = support;
      leg.contact.copy(target);
      // The ankle rotates around the end of the planted sole. Dimensions
      // correspond to the heel and toe offsets in the skinned boot mesh.
      const sole = pitchFoot > 0 ? 0.091 : -0.199;
      const rollY = Math.sin(pitchFoot),
        rollZ = 1 - Math.cos(pitchFoot);
      target.y += sole * rollY - 0.108 * rollZ;
      target.z += 0.108 * rollY + sole * rollZ;
      target.x = lerp(target.x, 0.21 * side, buckle);
      target.z = lerp(target.z, 0.28 + side * 0.14, buckle);
      target.y = lerp(target.y, 0.109, buckle);
      // Release both support feet in flight. The nearer knee folds first
      // while the trailing boot reaches forward to take the landing.
      target.y += airborne * (side < 0 ? 0.177 : 0.072);
      target.z += airborne * (side < 0 ? 0.124 : -0.237);
      target.x += airborne * side * 0.062;
      target.sub(hips.position).applyQuaternion(hipInverse);
      pole
        .set(
          side * (0.1 + 0.21 * low + 0.92 * down + 0.46 * buckle),
          -0.33 * down - 0.32 * buckle,
          -1,
        )
        .applyQuaternion(hipInverse);
      bend(target, pole, fall ? 0.139 - hips.position.y : -Infinity);
      inverse.multiplyQuaternions(upper.quaternion, lower.quaternion).invert();
      foot.quaternion.setFromEuler(
        euler.set(
          pitchFoot +
            Math.sin(swing * tau) * weight * forward * 0.15 * low * (1 - down) -
            0.53 * down +
            airborne * side * 0.32,
          leg.pivot - side * (0.065 + 0.21 * down),
          0,
          'YXZ',
        ),
      );
      foot.quaternion.premultiply(hipInverse).premultiply(inverse);
    }

    // Roll the base of the spine forward onto the supporting elbow. Lift
    // the chest again before folding the fore-end against cover.
    const tilt = (1.31 - 0.21 * weight) * down * (1 - rise);
    chest.position.set(0, spine.y * Math.cos(tilt), -spine.y * Math.sin(tilt));
    const crouch = lerp(-0.074, -0.48, low);
    const lean =
      lerp(crouch, -1.52, down) -
      (0.044 + 0.076 * run) * weight * (1 - low) +
      (0.011 * breath + 0.045 * recoil) * (1 - down);
    const twist = 0.042 * sway + 0.068 * counter + 0.096 * turn * (1 - down) + 0.17 * glance;
    // Counter-rotate the shoulders and pelvis. Load straps sit high on the
    // shoulders while the bottom of the bag trails each footfall.
    const torso =
      lean - 0.085 * brace - 0.144 * inertia - 0.048 * drive + 0.143 * flinch - 0.76 * fold;
    chest.rotation.set(
      torso - 0.16 * compress - 0.11 * throwing - 0.042 * check,
      twist -
        hipTwist +
        0.015 * shift +
        0.18 * flinch +
        0.24 * fold -
        0.27 * side -
        0.29 * throwing,
      bank + 0.104 * peek -
        0.055 * across * weight +
        0.027 * sway +
        0.045 * down * sway -
        0.015 * shift -
        0.55 * fold -
        0.24 * side,
    );
    carryLag = lerp(carryLag, weight * load, 1 - Math.exp(-dt * 18));
    loadFrame.rotation.set(
      0.024 * carryLag + 0.085 * inertia - 0.019 * recoil,
      0.036 * sway - 0.045 * turn,
      0.047 * sway + 0.018 * turn - 0.32 * bank,
    );
    loadFrame.position.y = loadY + 0.011 * carryLag + 0.004 * recoil;
    // Tuck the chin to the left of the stock and extend the neck as the
    // rib cage rolls onto the ground. The sight must clear the cap brim.
    inverse.copy(chest.quaternion).invert();
    head.position
      .set(-0.013 - 0.025 * low - 0.025 * down + 0.032 * tuck * low, 0.052 * down, 0.024 * down)
      .applyQuaternion(inverse)
      .add(neck);
    head.rotation.set(
      -torso * 0.82 -
        0.064 +
        0.208 * down +
        pitch * 0.43 +
        0.116 * flinch -
        0.42 * fold -
        0.26 * check,
      -0.55 * twist + 0.22 * turn * (1 - down) + 0.038 * shift - 0.15 * flinch + glance,
      -0.71 * bank - 0.022 * sway + 0.16 * side - 0.068 * peek,
    );
    const wave = Math.max(throwing, signal > 0 ? Math.sin(Math.PI * signal) * (1 - down) : 0);
    const bob = (0.006 * breath + 0.018 * weight * load) * (1 - focus) * (1 - down);
    const lower = 0.13 * drive * (1 - focus) * (1 - recoil) + 0.08 * inertia + 0.22 * buckle;
    rifle.hold(
      pitch + bob - lower + 0.15 * flinch,
      down,
      tuck,
      wave,
      reload,
      recoil,
      -0.035 * sway - 0.054 * drive + 0.21 * flinch + 0.36 * fold,
      compact,
      swap,
      check,
    );
  }
  return { pose, reset };
}
