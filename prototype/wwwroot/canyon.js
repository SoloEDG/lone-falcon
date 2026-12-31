import * as T from './three.js';

// One static mesh for the two rings of stratified sandstone. The high shelf
// and scree share a continuous skyline instead of intersecting rock props.
export function canyon(scene, maps) {
  const vertices = [],
    uv = [],
    colors = [],
    indices = [];
  const cuts = 336;
  const strata = [
    [0, 0, 0x967559],
    [0.26, 4, 0xc2986d],
    [0.31, 6, 0x945237],
    [0.36, 6.5, 0xb66b49],
    [0.64, 8, 0xd18c5b],
    [0.68, 8.8, 0x8c5237],
    [0.73, 9.5, 0xe4b287],
    [0.92, 10.2, 0xba7755],
    [1, 11.1, 0xe3ae74],
    [1, 18, 0xbc805b],
  ];
  for (const layer of [0, 1]) {
    const start = vertices.length / 3;
    for (let i = 0; i <= cuts; i++) {
      const a = (i * Math.PI * 2) / cuts,
        t = a + layer * 0.713;
      const ridge =
        0.45 * Math.sin(6 * t + 1.2) + 0.24 * Math.cos(11 * t) + 0.17 * Math.sin(21 * t - 0.4);
      const mesa = T.MathUtils.smoothstep(ridge, -0.38, 0.32);
      const h =
        (layer ? 14 : 5) +
        (layer ? 16 : 11) * mesa +
        2.35 * Math.sin(4 * t) +
        0.79 * Math.sin(37 * t) +
        0.41 * Math.sin(105 * t) +
        0.34 * Math.cos(72 * t);
      const r =
        (layer ? 91 : 63) +
        3.6 * Math.sin(7 * t) +
        Math.sin(14 * t) +
        0.82 * Math.sin(47 * t) +
        0.47 * Math.sin(112 * t);
      const base = Math.sin(8 * t + 0.64) * 1.3;
      for (const [j, [s, depth, tint]] of strata.entries()) {
        const y = -1 + h * s + base + s * 0.64 * Math.sin(16 * t + j * 0.3);
        const radius = r + depth + 0.36 * Math.cos(37 * t + j * 0.8);
        vertices.push(Math.sin(a) * radius, y, Math.cos(a) * radius);
        uv.push(i / 4, y * 0.106);
        const c = new T.Color(tint).multiplyScalar(
          0.82 + 0.12 * Math.sin(17 * t) + 0.09 * Math.cos(47 * t) + 0.08 * Math.cos(99 * t),
        );
        if (layer) c.lerp(new T.Color(0xa39a98), 0.53);
        colors.push(c.r, c.g, c.b);
        if (i && j) {
          const b = start + i * strata.length + j,
            u = b - strata.length;
          indices.push(u - 1, u, b - 1, u, b, b - 1);
        }
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const cliffs = new T.Mesh(
    geo,
    new T.MeshStandardMaterial({
      vertexColors: true,
      map: maps.rocks_ground_08,
      roughness: 0.97,
      color: 0xfff8e8,
      emissive: 0x51352f,
      emissiveIntensity: 0.22,
    }),
  );
  scene.add(cliffs);
}
