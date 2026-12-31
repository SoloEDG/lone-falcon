// Offline, deterministic short-range ambient occlusion. Sample only the
// wearer’s own layers, so a stowed rifle never bakes into the backpack.
import * as T from 'three';

const scale = 225; // voxels per metre
const directions = Array.from({ length: 64 }, (_, i) => {
  const y = (i + 0.5) / 32 - 1,
    r = Math.sqrt(1 - y * y);
  return new T.Vector3(r * Math.sin(i * 2.39996), y, r * Math.cos(i * 2.39996));
});

export function bakeOcclusion(...parts) {
  const box = new T.Box3();
  for (const g of parts) {
    g.computeBoundingBox();
    box.union(g.boundingBox);
  }
  const span = box.getSize(new T.Vector3()).multiplyScalar(scale).ceil().addScalar(3);
  const cells = new Uint8Array(span.x * span.y * span.z);
  const index = (x, y, z) => Math.floor(x) + span.x * (Math.floor(y) + span.y * Math.floor(z));
  const a = new T.Vector3(),
    b = a.clone(),
    c = a.clone(),
    p = a.clone(),
    q = a.clone(),
    v = a.clone();
  function grid(position, i, out) {
    return out.fromBufferAttribute(position, i).sub(box.min).multiplyScalar(scale).addScalar(1);
  }
  // Fill just the triangle surfaces. The volume is discarded before export.
  for (const g of parts) {
    const { position } = g.attributes;
    const ids = g.index.array;
    for (let i = 0; i < ids.length; i += 3) {
      grid(position, ids[i], a);
      grid(position, ids[i + 1], b);
      grid(position, ids[i + 2], c);
      const rows = Math.ceil(Math.max(a.distanceTo(b), a.distanceTo(c))) + 1;
      for (let row = 0; row <= rows; row++) {
        p.lerpVectors(a, b, row / rows);
        q.lerpVectors(a, c, row / rows);
        const n = Math.ceil(p.distanceTo(q)) + 1;
        for (let j = 0; j <= n; j++) {
          v.lerpVectors(p, q, j / n);
          cells[index(v.x, v.y, v.z)] = 1;
        }
      }
    }
  }
  for (const g of parts) {
    const { position, normal, color } = g.attributes;
    for (let i = 0; i < position.count; i++) {
      const n = a.fromBufferAttribute(normal, i);
      grid(position, i, p).addScaledVector(n, 1.1);
      let blocked = 0,
        total = 0;
      for (const ray of directions) {
        const weight = n.dot(ray);
        if (weight <= 0) continue;
        total += weight;
        for (let d = 1; d <= 24; d++) {
          v.copy(p).addScaledVector(ray, d);
          if (v.x < 0 || v.x >= span.x || v.y < 0 || v.y >= span.y || v.z < 0 || v.z >= span.z)
            break;
          if (!cells[index(v.x, v.y, v.z)]) continue;
          blocked += weight * (1 - d / 25);
          break;
        }
      }
      const shade = 1 - (0.76 * blocked) / total;
      color.setXYZ(i, color.getX(i) * shade, color.getY(i) * shade, color.getZ(i) * shade);
    }
  }
}
