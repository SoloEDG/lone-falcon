import * as T from './three.js';
import { transport } from './transport.js';

const { lerp, smoothstep: ease, clamp } = T.MathUtils;
const pi = Math.PI,
  vec = (...p) => new T.Vector3(...p);
const sides = [-1, 1];

// Keep each forearm and upper arm at the length defined by its own rig.
// The elbow points out while the wrist stays on the line above the chest.
function grip(root, side) {
  const k = side < 0 ? 'L' : 'R';
  const arm = root.getObjectByName(k + 'Arm'),
    lower = root.getObjectByName(k + 'Elbow'),
    hand = root.getObjectByName(k + 'Wrist'),
    chest = arm.parent;
  const top = lower.position.clone().normalize(),
    bottom = hand.position.clone().normalize();
  const a = lower.position.length(),
    b = hand.position.length();
  const target = vec(),
    elbow = vec(),
    tip = vec(),
    rotation = new T.Quaternion(),
    inverse = new T.Quaternion();
  return (high, strength) => {
    inverse.copy(chest.quaternion).invert();
    target
      .set(0.044 * side, high ? 0.615 : 0.336, -0.288)
      .applyQuaternion(inverse)
      .sub(arm.position);
    const d = clamp(target.length(), 0.065, a + b - 0.001);
    target.normalize();
    const along = (a * a - b * b + d * d) / (2 * d);
    elbow.set(side, -0.85, 0.3);
    elbow
      .addScaledVector(target, -target.dot(elbow))
      .normalize()
      .multiplyScalar(Math.sqrt(Math.max(0, a * a - along * along)))
      .addScaledVector(target, along);
    tip.copy(target).multiplyScalar(d).sub(elbow).normalize();
    rotation.setFromUnitVectors(top, elbow.normalize());
    arm.quaternion.slerp(rotation, strength);
    rotation.invert().multiply(inverse.setFromUnitVectors(bottom, tip));
    lower.quaternion.slerp(rotation, strength);
    rotation.multiplyQuaternions(arm.quaternion, lower.quaternion).invert();
    hand.quaternion.slerp(rotation, strength);
  };
}

function rider(actor, side) {
  const left = grip(actor.root, -1),
    right = grip(actor.root, 1);
  const slung = actor.gun.quaternion.clone(),
    rest = actor.gun.position.clone();
  const offset = vec(),
    sill = vec();
  return (t, pos, anchor, bottom, dropZ, hull, fast, focus, still) => {
    const { root, contact, gun } = actor;
    const mount = ease(t, side < 0 ? 5.52 : 5.66, side < 0 ? 6 : 6.13);
    root.visible = mount > 0 && t < 8.5;
    if (!root.visible) return;
    const u = clamp((t - 6) / 2.5, 0, 1);
    const release = ease(u, 0.837, 1);
    const slide = ease(u, side < 0 ? 0 : 0.052, 1);
    const height = (hull.position.y - 0.715) * (1 - slide);
    // Emerge to either side, turn to the sector and put one boot down
    // just ahead of the other. The final heading matches the mission.
    const yaw = dropZ > 0 ? -side * 0.15 : -pi + side * 0.15;
    const swing = still ? 0 : 0.2 * Math.sin(7 * t + side);
    root.rotation.set(0, yaw + (0.39 * side + swing) * (1 - release), 0, 'YXZ');
    offset.set(0, 0, 0.295 * (1 - release)).applyQuaternion(root.quaternion);
    // Leave the rope at shoulder height, then transfer weight to the boots.
    // A diverted landing point must not move when the mission takes over.
    const gripHeight = height + 1.34 * (1 - release);
    root.position.lerpVectors(bottom, anchor, Math.min(1, gripHeight / anchor.y)).add(offset);
    root.position.y = height;
    if (mount < 1) {
      sill.set(side * 0.59, -0.7, -0.02).applyMatrix4(hull.matrixWorld);
      root.position.lerp(sill, 1 - mount);
    }
    actor.detail(root.position.distanceTo(pos), fast, focus);
    const tuck = 0.34 * (1 - release) + 0.46 * ease(u, 0.84, 1) + 0.63 * (1 - mount);
    actor.motion.pose(0, tuck, 0, 0, false, -0.22, 0, 0, false, 0, 0, 0, 0, (1 - release) * 0.91);
    gun.position.lerp(rest, 1 - release);
    gun.quaternion.slerp(slung, 1 - release);
    left(side < 0, 1 - release);
    right(side > 0, 1 - release);
    contact.visible = height < 0.38;
    contact.position.set(root.position.x, 0.012, root.position.z);
  };
}

// One dynamic mesh for both ropes. Cross sections run from the moving
// hoist anchors down to the assigned landing spots. No per-frame geometry.
function cablePair(group) {
  const vertices = new T.BufferAttribute(new Float32Array(2 * 21 * 5 * 3), 3);
  vertices.setUsage(T.DynamicDrawUsage);
  const indices = [];
  for (let line = 0; line < 2; line++)
    for (let j = 0; j < 20; j++)
      for (let i = 0; i < 5; i++) {
        const base = (line * 21 + j) * 5,
          a = base + i,
          b = base + ((i + 1) % 5);
        indices.push(a, b, a + 5, b, b + 5, a + 5);
      }
  const g = new T.BufferGeometry();
  g.setAttribute('position', vertices);
  g.setIndex(indices);
  const ropes = new T.Mesh(g, new T.MeshBasicMaterial({ color: 0x332a1e, side: T.DoubleSide }));
  ropes.name = 'DropRopes';
  ropes.frustumCulled = false;
  group.add(ropes);
  const point = vec();
  return (line, t, from, to, strength, still) => {
    ropes.visible = strength > 0.001;
    if (!ropes.visible) return;
    const loose = still ? 0 : 1 - 0.85 * ease(t, 5.58, 6.1) + 0.42 * ease(t, 8.49, 8.8);
    for (let j = 0; j <= 20; j++) {
      const v = j / 20;
      point.lerpVectors(from, to, v * strength);
      const sway = 0.156 * loose * Math.sin(pi * v) * strength;
      point.x += sway * Math.sin(v * 6 - t * 3.6 + line);
      point.z += sway * Math.cos(v * 4 - t * 3.1 + line);
      for (let i = 0; i < 5; i++) {
        const a = (2 * pi * i) / 5;
        vertices.setXYZ(
          (line * 21 + j) * 5 + i,
          point.x + 0.024 * Math.sin(a),
          point.y,
          point.z + 0.024 * Math.cos(a),
        );
      }
    }
    vertices.needsUpdate = true;
  };
}

function wash(group) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const ctx = canvas.getContext('2d'),
    ramp = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
  ramp.addColorStop(0, '#fff');
  ramp.addColorStop(0.44, '#ffffff9a');
  ramp.addColorStop(1, '#ffffff00');
  ctx.fillStyle = ramp;
  ctx.fillRect(0, 0, 64, 64);
  const map = new T.CanvasTexture(canvas);
  const material = (color) =>
    new T.MeshBasicMaterial({ map, color, transparent: true, depthWrite: false });
  const shadow = new T.Mesh(new T.PlaneGeometry(9.6, 13).rotateX(-pi / 2), material(0x201f1a));
  const cloud = new T.InstancedMesh(new T.PlaneGeometry(), material(0xc79e67), 28);
  cloud.name = 'RotorWash';
  shadow.name = 'TransportShadow';
  cloud.instanceMatrix.setUsage(T.DynamicDrawUsage);
  cloud.frustumCulled = false;
  const puff = new T.Object3D();
  group.add(cloud, shadow);
  return (t, camera, hull, fast, still) => {
    const power = ease(t, 3.1, 5.8) * (1 - ease(t, 8.8, 10.4));
    shadow.visible = power > 0;
    cloud.visible = !still && power > 0;
    shadow.material.opacity = 0.49 * power;
    shadow.position.set(hull.position.x - 0.57, 0.018, hull.position.z + 0.64);
    shadow.rotation.y = hull.rotation.y;
    if (!cloud.visible) return;
    cloud.count = fast ? 14 : 28;
    cloud.material.opacity = power * (fast ? 0.23 : 0.158);
    puff.quaternion.copy(camera.quaternion);
    for (let i = 0; i < cloud.count; i++) {
      const life = (t * 0.831 + i * 0.618) % 1;
      const radius = 1.3 + life * (3.9 + 1.6 * Math.sin(i * 4.7));
      const a = i * 2.4 + t * 0.49;
      const scale = Math.sin(pi * life);
      puff.position.set(
        hull.position.x + radius * Math.cos(a),
        0.12 + life * life * 0.87,
        hull.position.z + radius * Math.sin(a),
      );
      puff.scale.set((2.4 + life * 3.4) * scale, (0.96 + life * 1.69) * scale, 1);
      puff.updateMatrix();
      cloud.setMatrixAt(i, puff.matrix);
    }
    cloud.instanceMatrix.needsUpdate = true;
  };
}

// Aircraft, ropes, boots and wash all sample mission time. No independent
// clock runs through pause, scope replay, mission failure or cancellation.
export function airlift(scene, reserves, environment) {
  const group = new T.Group();
  group.name = 'Airlift';
  group.visible = false;
  scene.add(group);
  const { hull, main, tail, beacon, doors } = transport(group, environment);
  const cables = cablePair(group),
    dust = wash(group);
  const lines = sides.map((side, i) => ({
    side,
    rappel: rider(reserves[i], side),
    anchor: vec(),
    bottom: vec(),
  }));
  return (state, base, camera, fast, focus, still, boarding) => {
    const t = state.dropTime;
    group.visible = t >= 0 && t < 12 && !boarding;
    if (!group.visible) return;
    const x = state.dropX,
      z = state.dropZ;
    // Cross the north warehouses and power lines at altitude. Stay in
    // the central corridor between the tower and the eastern gantry.
    const approach = 1 - ease(t, -1.55, 4.02);
    const exit = ease(t, 9.52, 13.15);
    const lift = ease(t, 8.52, 10.07);
    const wave = still ? 0 : Math.sin(2.8 * t);
    const h =
      7.53 +
      10.8 * approach +
      4.33 * (1 - ease(t, 3.72, 5.77)) +
      7.91 * lift +
      14 * exit +
      0.067 * wave;
    hull.position.set(
      x + 21 * approach - 94 * exit + 0.077 * wave,
      h,
      z - 86 * approach + 51 * exit,
    );
    hull.rotation.set(
      -0.109 * approach -
        0.135 * ease(t, 9.02, 10.34) +
        0.101 * Math.sin(pi * approach) +
        wave * 0.013,
      -1.075 + 0.805 * ease(approach, 0, 0.49) - 0.018 * wave,
      0.17 * Math.sin(pi * approach) - 0.14 * Math.sin(pi * exit) + wave * 0.017,
      'YXZ',
    );
    hull.updateMatrixWorld();
    main.rotation.y = t * (still ? 1.22 : 16.43);
    tail.rotation.y = t * (still ? -2.85 : -20.67);
    beacon.visible = still || t % 1.16 < 0.158;
    const opened = ease(t, 4.43, 5.56) * (1 - ease(t, 8.76, 9.56));
    const length = ease(t, 5.21, 6.21) * (1 - ease(t, 8.52, 9.47));
    for (let i = 0; i < 2; i++) {
      const { side, rappel, anchor, bottom } = lines[i];
      doors[i].position.z = -1.794 * opened;
      anchor.set(side * 1.851, 0.867, 0.034).applyMatrix4(hull.matrixWorld);
      const target = (side < 0 ? state.leftZ : state.rightZ) ?? z;
      bottom.set(x + 1.45 * side, 0.017, lerp(z, target, ease(t, 6, 7.99)));
      cables(i, t, anchor, bottom, length, still);
      if (!state.guards[base + i])
        rappel(t, camera.position, anchor, bottom, z, hull, fast, focus, still);
    }
    dust(t, camera, hull, fast, still);
  };
}
