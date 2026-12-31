import * as T from './three.js';

// At patrol distance the uniform, face and equipment fit into a few dozen
// pixels. Share one small skinned mesh between guards, keeping the same pose
// and colour cues. The scope and tracking shot still select the full rig.
export function patrolBatch() {
  let geometry;
  const material = new T.MeshLambertMaterial({ vertexColors: true });
  function build(parts) {
    const attrs = ['position', 'normal', 'color', 'skinIndex', 'skinWeight'];
    const arrays = attrs.map(() => []);
    const indices = [];
    for (const { mesh, far } of parts) {
      const map = new Map();
      const { color, map: diffuse } = mesh.material;
      const tint = color.clone().multiplyScalar(mesh.name === 'Skin' ? 0.52 : diffuse ? 0.83 : 1);
      const src = attrs.map((k) => far.attributes[k]);
      for (const i of far.index.array) {
        if (!map.has(i)) {
          map.set(i, arrays[0].length / 3);
          for (let j = 0; j < src.length; j++) {
            const a = src[j];
            if (attrs[j] === 'color')
              arrays[j].push(tint.r * a.getX(i), tint.g * a.getY(i), tint.b * a.getZ(i));
            else for (let c = 0; c < a.itemSize; c++) arrays[j].push(a.getComponent(i, c));
          }
        }
        indices.push(map.get(i));
      }
    }
    const result = new T.BufferGeometry();
    for (const [i, key] of attrs.entries()) {
      const Type = key === 'skinIndex' ? T.Uint16BufferAttribute : T.Float32BufferAttribute;
      result.setAttribute(key, new Type(arrays[i], i < 3 ? 3 : 4));
    }
    result.setIndex(indices);
    return result;
  }
  return (parts) => {
    geometry ??= build(parts);
    const source = parts[0].mesh;
    const mesh = new T.SkinnedMesh(geometry, material);
    mesh.name = 'DistantPatrol';
    mesh.bind(source.skeleton, source.bindMatrix);
    mesh.boundingSphere = source.boundingSphere;
    mesh.receiveShadow = true;
    return mesh;
  };
}
