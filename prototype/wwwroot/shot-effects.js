import * as T from './three.js';
import { bloodBurst } from './splatter.js';
import { clearance } from './chase.js';
import {
  flightFraction,
  reactionAge,
  impactAt,
  recoilAt,
  shoulderImpulse,
  sampleFlight,
} from './flight.js';

const vector = () => new T.Vector3();
const up = new T.Vector3(0, 1, 0);
const { smoothstep } = T.MathUtils;

function projectile(environment) {
  // The jacket, swaged grooves and exposed base share a single lathed mesh.
  const profile = [
    [0, -15],
    [4, -15],
    [5.4, -12],
    [5.4, -9],
    [5.1, -8.7],
    [5.4, -8.3],
    [5.4, -6],
    [5, -5.6],
    [5.4, -5.2],
    [5.4, 0],
    [5.1, 4],
    [4.4, 8],
    [3.2, 12],
    [1.6, 16],
    [0.55, 17.6],
    [0, 17.8],
  ];
  const geometry = new T.LatheGeometry(
    profile.map(([r, y]) => new T.Vector2(r / 1000, y / 1000)),
    24,
  );
  const colors = [];
  for (let i = 0; i < geometry.attributes.position.count; i++) {
    const ring = i % profile.length;
    const color = new T.Color(ring === 4 || ring === 7 ? 0x744525 : ring < 3 ? 0xf1bb72 : 0xd98443);
    colors.push(color.r, color.g, color.b);
  }
  geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  const mesh = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.25,
      metalness: 0.69,
      envMap: environment,
      envMapIntensity: 1.6,
    }),
  );
  mesh.name = 'Flight';
  return mesh;
}

// A continuous, feathered ribbon along the sampled trajectory. Reuse its
// vertices for every round, including short shots which last less than a frame.
function streak() {
  const geometry = new T.PlaneGeometry(1, 1, 1, 10);
  const vertices = geometry.attributes.position;
  vertices.setUsage(T.DynamicDrawUsage);
  const mesh = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      uniforms: { gain: { value: 1 } },
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      blending: T.AdditiveBlending,
      vertexShader: `varying vec2 v;
      void main(){v=uv;gl_Position=projectionMatrix*viewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec2 v;uniform float gain;
      void main(){
        float radius=abs(2.*v.x-1.);
        float core=exp(-radius*radius*60.);
        float falloff=(.25*exp(-6.*radius*radius)+core)*v.y*v.y;
        gl_FragColor=vec4(mix(vec3(1.,.29,.045),vec3(1.,.87,.57),core),gain*falloff);
      }`,
    }),
  );
  mesh.frustumCulled = false;
  const p = vector(),
    axis = vector(),
    side = vector();
  function update(path, time, plan, camera, replay) {
    const width = replay ? 0.0045 : 0.019;
    const tail = (replay ? 0.23 : 3.3) / (path.speed ?? plan.speed);
    for (let i = 0; i <= 10; i++) {
      sampleFlight(path, time - (tail * i) / 10, plan.gravity, p, axis);
      side
        .subVectors(camera, p)
        .cross(axis)
        .normalize()
        .multiplyScalar(width * (1 + i * 0.08));
      vertices.setXYZ(2 * i, p.x - side.x, p.y - side.y, p.z - side.z);
      vertices.setXYZ(2 * i + 1, p.x + side.x, p.y + side.y, p.z + side.z);
    }
    vertices.needsUpdate = true;
    mesh.material.uniforms.gain.value = replay ? 0.23 : 0.92;
  }
  return { mesh, update };
}

function bloomTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 96;
  const ctx = canvas.getContext('2d');
  const glow = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
  glow.addColorStop(0, '#fff');
  glow.addColorStop(0.12, '#ffffffcf');
  glow.addColorStop(0.32, '#ffffff50');
  glow.addColorStop(1, '#ffffff00');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 96, 96);
  return new T.CanvasTexture(canvas);
}

// Allow overlapping cases on a sustained automatic burst. Keep the
// ejection point on the receiver, independent from muzzle and camera motion.
export function casings(scene, plan, carry, environment) {
  const geometry = new T.CylinderGeometry(0.006, 0.007, 0.04, 10);
  const brass = new T.MeshStandardMaterial({
    color: 0xde9f45,
    metalness: 0.72,
    roughness: 0.26,
    envMap: environment,
  });
  const cases = Array.from({ length: 7 }, () => {
    const mesh = new T.Mesh(geometry, brass);
    mesh.visible = false;
    scene.add(mesh);
    return { mesh, v: vector(), age: 1 };
  });
  const rotation = new T.Quaternion();
  let next = 0;
  function eject(compact) {
    const shell = cases[next++ % cases.length];
    shell.age = 0;
    shell.mesh.scale.y = compact ? 0.54 : 1;
    carry.localToWorld(shell.mesh.position.set(0.037, 0.009, 0.052));
    shell.v.set(1.18, 1.39, 0.85).applyQuaternion(carry.getWorldQuaternion(rotation));
  }
  function draw(dt, hide) {
    for (const shell of cases) {
      const { mesh, v } = shell;
      if (hide) shell.age = 1;
      mesh.visible = shell.age < 0.84;
      if (!mesh.visible) continue;
      shell.age += dt;
      const p = mesh.position;
      const free = clearance(plan.blocks, p.x, p.y, p.z, v.x * dt, 0, v.z * dt, 0.012);
      if (free < 1) {
        v.x *= -0.16;
        v.z *= -0.16;
      }
      p.addScaledVector(v, dt);
      p.y -= 0.5 * plan.gravity * dt * dt;
      v.y -= plan.gravity * dt;
      mesh.rotation.set(1.3 + shell.age * 22, 0.34, shell.age * 13);
      if (p.y < 0.022) {
        p.y = 0.022;
        v.multiplyScalar(0.45);
        v.y *= -0.64;
      }
    }
  }
  return { eject, draw };
}

export function shotEffects(scene, plan, environment, player, burst = false) {
  const trail = streak();
  const spray = player && bloodBurst(scene, plan.gravity);
  const round = player && !burst && projectile(environment);
  const glow = bloomTexture();
  const flash = new T.Sprite(
    new T.SpriteMaterial({
      map: glow,
      color: 0xffc45c,
      transparent: true,
      blending: T.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  const haze = new T.Sprite(
    new T.SpriteMaterial({
      map: glow,
      color: 0xc6b697,
      transparent: true,
      depthWrite: false,
    }),
  );
  const debris = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshBasicMaterial({ color: 0xffd598 }),
    14,
  );
  debris.frustumCulled = false;
  const chip = new T.Object3D();
  const pieces = [trail.mesh, flash, haze, debris];
  if (round) pieces.push(round);
  scene.add(...pieces);
  const point = vector(),
    tangent = vector(),
    side = vector(),
    boom = vector(),
    impact = vector(),
    view = vector();
  let path, age, clock, sparks, progress, length, focalDepth, compact;
  function stop() {
    path = null;
    if (spray) spray.hide();
    for (const m of pieces) m.visible = false;
  }
  stop();

  function launch(shot, suppressed = false) {
    compact = suppressed;
    path = shot;
    age = clock = progress = 0;
    length = (path.speed ?? plan.speed) * path.duration;
    flash.position.fromArray(path.origin);
    sampleFlight(path, path.duration, plan.gravity, impact, tangent);
    sparks = [2, 5, 6, 8].includes(path.surface);
    debris.material.color.set(
      path.surface === -3 ? 0xbba585 : sparks ? 0xffbd51 : path.surface === 3 ? 0xc28b55 : 0xa9997e,
    );
    haze.material.color.set(sparks ? 0xa79885 : 0xd6bf9a);
  }

  function cinematic(pos, aim, t, still, offset) {
    progress = t;
    clock = path.duration * flightFraction(t);
    sampleFlight(path, clock, plan.gravity, point, tangent);
    round.position.copy(point);
    round.quaternion.setFromUnitVectors(up, tangent);
    side.crossVectors(tangent, up).normalize();
    let fov = 38;
    if (still || length < 2.5) {
      // Lock to the final tangent as well as the hit position. The flight
      // tangent keeps changing even when the round itself is hidden.
      sampleFlight(path, path.duration, plan.gravity, point, tangent);
      side.crossVectors(tangent, up).normalize();
      boom
        .copy(tangent)
        .multiplyScalar(-Math.min(3.1, length + 0.32))
        .addScaledVector(side, 1.08);
      boom.y += 0.37;
      aim.copy(impact);
      aim.y -= 0.32;
    } else {
      // Open at the muzzle in profile, move in behind the round, then
      // release the close tracking before contact to keep the target in view.
      point.addScaledVector(offset, 0.51);
      const follow = smoothstep(t, 0, 0.43);
      const reveal = smoothstep(t, 0.49, impactAt + 0.026);
      const after = reactionAge(t);
      const settle = smoothstep(after, 0.02, 0.59);
      const pulse = recoilAt(after * 1.12);
      const open = smoothstep(after, 0.012, 0.233);
      const back =
        0.137 + 0.096 * follow + 1.53 * reveal + 0.91 * open + 0.18 * settle - 0.044 * pulse;
      const sideOffset = 0.27 - 0.216 * follow + 0.74 * reveal + 0.45 * settle;
      boom.copy(tangent).multiplyScalar(-back).addScaledVector(side, sideOffset);
      boom.y += 0.066 - 0.043 * follow + 0.121 * reveal + 0.21 * settle;
      aim.copy(point).addScaledVector(tangent, (0.034 + 0.091 * follow) * (1 - reveal));
      aim.y += 0.009 * (1 - follow) - 0.25 * reveal - 0.33 * open - 0.29 * settle + 0.014 * pulse;
      fov = 42 - 10 * follow + 5 * reveal + 3.8 * open;
    }
    const free = clearance(plan.blocks, point.x, point.y, point.z, boom.x, boom.y, boom.z, 0.055);
    pos.copy(point).addScaledVector(boom, free);
    pos.y = Math.max(0.12, pos.y);
    view.subVectors(aim, pos).normalize();
    focalDepth = Math.max(0.09, boom.subVectors(point, pos).dot(view));
    return fov;
  }

  function draw(dt, pos, replay, still, fast, focus, blood) {
    if (!path) return;
    const time = replay ? clock : Math.min(path.duration, age + Math.min(dt, 0.016));
    const inFlight = replay ? clock < path.duration : age < path.duration;
    const scoped = player && focus > 0.6 && !replay;
    if (round) round.visible = replay && inFlight && !still;
    const flashTime = replay ? progress * 0.75 : age;
    flash.visible = !still && !scoped && flashTime < (compact ? 0.028 : 0.058);
    flash.material.opacity =
      (compact ? 0.42 : replay ? 0.86 : 1.6) * (1 - smoothstep(flashTime, 0.006, 0.058));
    flash.scale.setScalar(
      compact ? 0.098 + flashTime * 0.4 : replay ? 0.16 + flashTime * 0.3 : 0.43 + flashTime * 1.5,
    );
    trail.mesh.visible = inFlight && !still && !scoped;
    if (trail.mesh.visible) trail.update(path, time, plan, pos, replay);
    const fabric = path.surface === -3;
    const since = replay ? reactionAge(progress) : age - path.duration;
    const contact =
      path.surface !== -1 &&
      (!replay || progress >= impactAt) &&
      since >= 0 &&
      since < (fabric ? 0.26 : 0.39);
    const splash = blood && fabric && player && !still;
    if (spray)
      spray.draw(splash && (!replay || progress >= impactAt), since, impact, tangent, fast);
    haze.visible = contact && !still && !splash && (player || !fabric);
    debris.visible = haze.visible && since < (fabric ? 0.18 : 0.23);
    if (haze.visible) {
      haze.position.copy(impact);
      haze.position.y += since * (fabric ? 0.36 : 0.8);
      haze.position.x += since * 0.38;
      haze.scale.setScalar(fabric ? 0.24 + since * 1.63 : 0.45 + since * 2.1);
      haze.material.opacity = fabric
        ? 0.63 * (1 - smoothstep(since, 0, 0.26))
        : 0.65 * (1 - smoothstep(since, 0, 0.39));
      if (fabric) haze.position.addScaledVector(tangent, -0.228 - since * 0.58);
    }
    if (debris.visible) {
      debris.count = fast ? 5 : 14;
      for (let i = 0; i < debris.count; i++) {
        const angle = i * 2.4,
          r = since * (1.2 + (i % 5) * 0.47);
        chip.position.copy(impact);
        if (fabric)
          chip.position.addScaledVector(tangent, -0.183 - since * (0.48 + 0.17 * (i % 3)));
        chip.position.x += Math.cos(angle) * r;
        chip.position.z += Math.sin(angle) * r;
        chip.position.y += since * (0.75 + (i % 4) * 0.57 - plan.gravity * 0.5 * since);
        chip.rotation.set(angle, angle + since * 7, 0);
        const radius = fabric ? 0.0085 * (1 - since / 0.18) : 0.021 * (1 - since / 0.23);
        chip.scale.set(radius * 0.65, radius, radius * (sparks ? 3.3 : 1.2));
        chip.updateMatrix();
        debris.setMatrixAt(i, chip.matrix);
      }
      debris.instanceMatrix.needsUpdate = true;
    }
    age += dt;
    if (!replay && since > 0.4) stop();
  }
  return {
    launch,
    cinematic,
    draw,
    stop,
    get depth() {
      return focalDepth;
    },
    get bolt() {
      return compact && path ? recoilAt((age + 0.006) * 2.5) : 0;
    },
    get shoulder() {
      return path ? shoulderImpulse(age + 0.009, compact) : 0;
    },
    get kick() {
      return path ? (compact ? 0.58 * recoilAt((age + 0.011) * 1.54) : recoilAt(age + 0.012)) : 0;
    },
  };
}
