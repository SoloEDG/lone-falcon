import * as T from './three.js';

// Reuse a single burst for the current shot. One instanced draw for all
// droplets, plus a brief, broken-edged core visible at normal play distance.
export function bloodBurst(scene, gravity) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d');
  c.translate(64, 64);
  let seed = 2147;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  for (let i = 0; i < 170; i++) {
    const angle = random() * Math.PI * 2;
    const distance = 48 * random() ** 2;
    const width = (0.8 + random() * 4.8) * (1 - distance / 62);
    c.beginPath();
    c.ellipse(
      Math.cos(angle) * distance,
      Math.sin(angle) * distance * 0.83,
      width * (1 + random() * 1.63),
      width,
      angle + 0.2,
      0,
      Math.PI * 2,
    );
    c.fillStyle = i % 4 ? 'rgba(116,9,12,.65)' : 'rgba(88,3,9,.82)';
    c.fill();
  }
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  const mist = new T.Sprite(
    new T.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false }),
  );
  const drops = new T.InstancedMesh(
    new T.IcosahedronGeometry(1, 0),
    new T.MeshBasicMaterial({ toneMapped: false }),
    36,
  );
  drops.name = 'HitSpray';
  drops.frustumCulled = false;
  drops.instanceMatrix.setUsage(T.DynamicDrawUsage);
  scene.add(mist, drops);
  const flow = Array.from({ length: drops.count }, (_, i) => {
    drops.setColorAt(i, new T.Color([0x680710, 0x980e15, 0x57060a, 0xb51c15][i % 4]));
    const angle = i * 2.4;
    const speed = 0.68 + random() * 2.69;
    return {
      side: Math.cos(angle) * speed,
      up: 0.72 + Math.sin(angle) * speed,
      forward: random() * 3.4 - 1.78,
      r: 0.004 + random() ** 2 * 0.009,
    };
  });
  const bead = new T.Object3D(),
    axis = new T.Vector3(),
    up = new T.Vector3(0, 1, 0),
    side = new T.Vector3();
  function hide() {
    mist.visible = drops.visible = false;
  }
  hide();
  function draw(active, t, point, tangent, fast) {
    if (!active || t < 0 || t >= 0.41) return hide();
    const travel = (1 - Math.exp(-t * 4.4)) / 4.4;
    side.crossVectors(tangent, up).normalize();
    mist.visible = t < 0.22;
    mist.position.copy(point).addScaledVector(tangent, -0.212);
    mist.scale.setScalar(0.21 + travel * 4.8);
    mist.material.opacity = 1 - T.MathUtils.smoothstep(t, 0.047, 0.22);
    drops.visible = true;
    drops.count = fast ? 18 : flow.length;
    for (let i = 0; i < drops.count; i++) {
      const p = flow[i];
      axis.copy(tangent).multiplyScalar(p.forward).addScaledVector(side, p.side);
      axis.y += p.up;
      bead.position.copy(point).addScaledVector(tangent, -0.18).addScaledVector(axis, travel);
      bead.position.y -= 0.5 * gravity * t * t;
      axis.multiplyScalar(Math.exp(-4.4 * t));
      axis.y -= gravity * t;
      bead.quaternion.setFromUnitVectors(up, axis.normalize());
      const r = p.r * (1 - T.MathUtils.smoothstep(t, 0.15, 0.41));
      bead.scale.set(r, r * (1.22 + 2.41 * Math.exp(-8 * t)), r);
      bead.updateMatrix();
      drops.setMatrixAt(i, bead.matrix);
    }
    drops.instanceMatrix.needsUpdate = true;
  }
  return { hide, draw };
}
