import * as T from './three.js';
import { lurePoint } from './tactics.js';
import { signal } from './sound.js';

// The mission checks the throw at release and rings it once at .52 s.
// Only a live simulation tick advances this matching visual clock.
export function decoy(world, f, blocks, settings, el, tip) {
  const group = new T.Group();
  group.name = 'Decoy';
  group.visible = false;
  world.scene.add(group);
  const amber = new T.MeshBasicMaterial({ color: 0xffbc52, toneMapped: false });
  const aqua = new T.MeshBasicMaterial({ color: 0x71ffde, toneMapped: false });
  const bead = new T.IcosahedronGeometry(1, 1);
  const trail = new T.InstancedMesh(bead, aqua, 12);
  trail.frustumCulled = false;
  const puck = new T.Mesh(new T.CylinderGeometry(0.086, 0.074, 0.126, 10), amber);
  const ring = new T.Mesh(new T.RingGeometry(0.76, 0.86, 48), aqua);
  ring.rotation.x = -Math.PI * 0.5;
  group.add(trail, puck, ring);
  const from = new T.Vector3(),
    to = new T.Vector3(),
    mark = new T.Object3D();
  let aiming = false,
    age = -1,
    point;
  const button = el('lure'),
    text = el('lureText');
  function cancel() {
    if (!aiming) return;
    aiming = false;
    group.visible = false;
    button.classList.remove('primed');
    text.textContent = '诱饵';
  }
  function plot() {
    point = lurePoint(f, blocks);
    group.visible = !!point;
    if (!point) return;
    // Release from the left hand. Keep the offset inside the player radius
    // so the throw cannot start in an adjacent container.
    from.set(
      f.x - 0.255 * Math.cos(f.yaw),
      Math.max(0.23, f.eye - 0.45),
      f.z - 0.255 * Math.sin(f.yaw),
    );
    to.set(point.x, 0.1, point.z);
    ring.position.set(to.x, 0.046, to.z);
    ring.scale.setScalar(0.73);
    for (let i = 0; i < trail.count; i++) {
      const t = 0.08 + (0.9 * i) / (trail.count - 1);
      mark.position.lerpVectors(from, to, t);
      mark.position.y += 1.326 * t * (1 - t);
      mark.scale.setScalar(0.008 + 0.038 * t);
      mark.updateMatrix();
      trail.setMatrixAt(i, mark.matrix);
    }
    trail.instanceMatrix.needsUpdate = true;
    trail.visible = true;
    puck.visible = false;
  }
  function select(release) {
    if (!aiming) {
      aiming = true;
      button.classList.add('primed');
      text.textContent = '投出';
      plot();
      return tip('转向选点，再点投出。开镜取消');
    }
    plot();
    if (!point || !release(point)) return tip('前方受阻，换个方向');
    cancel();
    group.visible = puck.visible = true;
    trail.visible = false;
    puck.position.copy(from);
    age = 0;
    tip('诱饵已投出');
  }
  function tick(dt) {
    if (aiming) return plot();
    if (age < 0) return;
    const prev = age;
    age += dt;
    if (prev < 0.52 && age >= 0.52) signal(settings.sound, f, blocks, point, false);
    if (age > 3) {
      group.visible = false;
      age = -1;
      return;
    }
    const t = Math.min(1, age / 0.52);
    puck.position.lerpVectors(from, to, t);
    puck.position.y += 1.326 * t * (1 - t);
    puck.rotation.z = 2 * Math.PI * t;
    if (t === 1 && !settings.still) ring.scale.setScalar(0.54 + ((age - 0.52) % 0.62) * 1.9);
  }
  function onMap(ctx) {
    if ((aiming || age >= 0) && point) {
      ctx.strokeStyle = '#75ffdd';
      ctx.lineWidth = 0.74;
      ctx.beginPath();
      ctx.arc(point.x, point.z, 3.2, 0, 2 * Math.PI);
      ctx.stroke();
    }
  }
  return { cancel, select, tick, onMap };
}
