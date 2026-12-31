import * as T from './three.js';
import { createFrontier } from './frontier.js';
import { solids } from './frontier-route.js';
import { range, gate, terminal } from './convoy.js';
import { fieldMotion } from './field-motion.js';
import { batch } from './transport.js';
import { roadCrew } from './road-crew.js';
import { roadFX } from './road-fx.js';
import { rover } from './rover.js';

// One mesh for the dispatch terminal, including posts and signal strips.
function terminalModel(scene) {
  const b = batch(scene, 'FieldRelay', new T.MeshStandardMaterial({ vertexColors: true }));
  const { x, z } = terminal;
  b.box(0x434845, x, 0.135, z, 1.23, 0.27, 1.04);
  b.box(0xe89532, x, 0.65, z, 0.68, 1, 0.59);
  b.box(0x263034, x, 1.37, z, 0.79, 0.54, 0.72);
  for (const k of [-1, 1]) {
    b.box(0x1f4554, x + k * 0.4, 1.4, z, 0.023, 0.286, 0.461);
    for (let i = 0; i < 5; i++)
      b.box(
        0xa2e5cd,
        x + k * 0.415,
        1.487 - i * 0.044,
        z - 0.086 + i * 0.013,
        0.011,
        0.023,
        0.189 + i * 0.026,
      );
    b.box(0xf3b848, x + k * 0.415, 1.418, z + 0.15, 0.014, 0.11, 0.028);
    for (let i = 0; i < 4; i++)
      b.box(0xb6cacc, x + k * 0.414, 1.204, z - 0.136 + i * 0.089, 0.021, 0.038, 0.053);
    b.box(0x45494c, x + k * 0.38, 1.645, z, 0.186, 0.054, 0.797);
    b.box(0x2a3941, x + k * 0.317, 0.411, z, 0.061, 0.117, 0.614);
    b.box(0x4acbbd, x, 1.4, z + k * 0.37, 0.56, 0.27, 0.025);
    for (let i = 0; i < 4; i++)
      b.box(0x313b3b, x + k * 0.343, 0.54 + 0.062 * i, z, 0.03, 0.029, 0.421);
  }
  b.tube(0x343735, 0.028, [x + 0.32, 1.63, z], [x + 0.32, 2.4, z], 0.014);
  b.box(0x434845, x, 1.655, z, 0.874, 0.052, 0.791);
  b.box(0xe69636, x, 1.859, z, 0.039, 0.401, 0.027);
  b.finish();
  const marker = new T.Group();
  for (const r of [1, 1.27]) {
    const ring = new T.Mesh(
      new T.RingGeometry(r - 0.065, r, 48).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ color: 0xffc352, toneMapped: false }),
    );
    ring.position.y = 0.027;
    marker.add(ring);
  }
  scene.add(marker);
  return marker;
}

function followDistance(x, z, dx, dz, car) {
  // Shorten the boom behind walls, cargo, and the parked vehicle.
  let f = 1;
  function clip(ox, oz, w, d) {
    if (Math.abs(ox - x) > Math.abs(dx) + w || Math.abs(oz - z) > Math.abs(dz) + d) return;
    const a = (ox - x - w) / (dx || 0.00001),
      b = (ox - x + w) / (dx || 0.00001);
    const c = (oz - z - d) / (dz || 0.00001),
      e = (oz - z + d) / (dz || 0.00001);
    const near = Math.max(Math.min(a, b), Math.min(c, e));
    if (near >= 0 && near < Math.min(Math.max(a, b), Math.max(c, e))) f = Math.min(f, near);
  }
  for (const s of solids) clip(s.x, s.z, s.w / 2 + 0.24, s.d / 2 + 0.24);
  if (car) {
    const c = Math.abs(Math.cos(car.yaw)),
      s = Math.abs(Math.sin(car.yaw));
    clip(car.x, car.z, 1.13 * c + 2.19 * s, 1.13 * s + 2.19 * c);
  }
  return f;
}

export function highway(renderer, scene, maps, driver, shadow, makePassengers) {
  const terrain = createFrontier(scene, maps);
  const truck = rover(scene, maps);
  const occupants = roadCrew(truck, driver, makePassengers);
  const fx = roadFX(scene, maps, truck, renderer);
  const beacon = terminalModel(scene);
  const motion = fieldMotion(driver.root);
  const camera = new T.PerspectiveCamera(55, 1, 0.05, 245);
  occupants.warm(renderer, scene, camera);
  const aim = new T.Vector3();
  const fog = scene.fog;
  const dust = new T.FogExp2(0xe5c39b, 0.018);
  let prior, previousX, previousZ, lastMode, heading;
  function draw(j, main, dt, menu, still, fast, storm) {
    const { car, x, z, riding, battle } = j;
    const changed = prior !== j || lastMode !== riding;
    if (changed) {
      prior = j;
      lastMode = riding;
      previousX = x;
      previousZ = z;
      heading = j.yaw;
      driver.root.rotation.y = -j.yaw;
      motion.reset();
    }
    terrain.update(x, z, dt, still);
    scene.fog = storm ? dust : fog;
    truck(car, still);
    beacon.position.set(j.target.x, 0, j.target.z);
    beacon.scale.setScalar(j.intel ? 3 : 1);
    driver.root.visible = shadow.visible = !riding;
    const dx = x - previousX,
      dz = z - previousZ;
    previousX = x;
    previousZ = z;
    if (!riding) {
      const moving = dt > 0 && Math.hypot(dx, dz) > 0.05 * dt;
      const turn = -(battle.target ? battle.gunYaw : j.yaw) - driver.root.rotation.y;
      driver.root.rotation.y +=
        Math.atan2(Math.sin(turn), Math.cos(turn)) * (1 - Math.exp(-dt * 12));
      driver.root.position.set(x, 0, z);
      shadow.position.set(x, 0.023, z);
      shadow.rotation.y = driver.root.rotation.y;
      motion.pose(
        dt,
        0,
        dx,
        dz,
        moving,
        battle.target ? battle.gunPitch : j.pitch - 0.13,
        battle.flash,
        0,
        false,
      );
      driver.detail(0, fast);
    }
    camera.aspect = main.aspect;
    camera.fov = menu ? 47 : riding ? 56 + (still ? 0 : 0.23 * Math.abs(car.speed)) : 55;
    if (menu) {
      camera.position.set(-4.8, 1.77, 545.5);
      aim.set(-2.46, 1.13, 539.5);
    } else {
      const offset = j.yaw - heading;
      heading += Math.atan2(Math.sin(offset), Math.cos(offset)) * (1 - Math.exp(-dt * 10));
      const yaw = riding ? heading + j.orbit + (j.rear ? Math.PI : 0) : j.yaw;
      const c = Math.cos(yaw),
        s = Math.sin(yaw);
      const boom = riding ? (j.rear ? 6.85 : 7.75) : 4.05;
      const side = riding ? 0 : 0.77;
      const vx = -s * boom + c * side,
        vz = c * boom + s * side;
      const factor = followDistance(x, z, vx, vz, riding ? null : car);
      const height = riding ? 3.08 : 2.05;
      camera.position.set(
        x + vx * factor,
        height - j.pitch * boom + (1 - factor) * (riding ? 3.7 : 0.5),
        z + vz * factor,
      );
      const ahead = riding ? 8.4 : 5;
      aim.set(x + s * ahead, (riding ? -0.42 : 0.52) + j.pitch * ahead, z - c * ahead);
      if (!riding && factor < 0.26) driver.root.visible = shadow.visible = false;
    }
    occupants.draw(j, dt, camera, aim, still, fast, menu);
    if (!still && !menu && !j.loading) {
      camera.position.y += 0.064 * battle.damage * Math.sin(19 * battle.damage);
      aim.y += 0.064 * battle.flash;
    }
    camera.lookAt(aim);
    fx.update(j, dt, fast, still, camera);
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    // The HUD projects its marker using the exact camera used for this pass.
    const enemy = battle.target;
    j.locked = false;
    if (enemy) {
      aim.set(enemy.x, enemy.y, enemy.z).project(camera);
      j.lockX = aim.x;
      j.lockY = aim.y;
      j.locked = aim.z > 0 && aim.z < 1 && Math.abs(aim.x) < 0.91 && Math.abs(aim.y) < 0.78;
    }
    const target = j.action === '驾驶' || (!j.riding && range(j, j.target) > 12) ? car : j.target;
    const marker = aim
      .set(target.x, target === gate || j.returning ? 3.5 : 2.63, target.z)
      .project(camera);
    j.markerX = marker.x;
    j.markerY = marker.y;
    j.markerCar = target === car;
    j.visible =
      marker.z > 0 &&
      marker.z < 1 &&
      Math.abs(marker.x) < 0.79 &&
      marker.y > -0.54 &&
      marker.y < 0.65 &&
      range(j, target) < 108;
  }
  return { draw, materials: driver.materials };
}
