import * as T from './three.js';

// One bent rachis with pairs of swept leaflets, instanced around each crown.
// Per-vertex colour keeps the overlapping roots dark in both quality modes.
export function palmFrond() {
  const position = [],
    color = [],
    indices = [];
  function strip(a, b, c, d, light) {
    const i = position.length / 3;
    position.push(...a, ...b, ...c, ...d);
    for (const shade of [0.78, 0.86, 1, 0.92]) {
      const value = shade * light;
      color.push(value, value, value * 0.88);
    }
    indices.push(i, i + 1, i + 2, i + 2, i + 1, i + 3);
  }
  const curve = (t) => 0.91 * t - 1.26 * t * t;
  for (let i = 0; i < 17; i++) {
    const t = i / 17,
      next = (i + 1) / 17;
    strip(
      [-0.016, curve(t), t],
      [0.016, curve(t), t],
      [-0.016, curve(next), next],
      [0.016, curve(next), next],
      1.1,
    );
    if (i < 2) continue;
    for (const sign of [-1, 1]) {
      const length = Math.sin(Math.PI * t) ** 0.72;
      const x = sign * length * (0.18 + 0.036 * Math.sin(74 * t + sign));
      const droop = 0.12 * length;
      const tip = t + 0.14 * length;
      strip(
        [0, curve(t), t],
        [0, curve(next), next],
        [x, curve(tip) - droop, tip],
        [x * 0.94, curve(tip) - droop - 0.021, tip + 0.022],
        0.91 + 0.23 * Math.sin(17 * i + sign),
      );
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geo.setAttribute('color', new T.Float32BufferAttribute(color, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function tuft() {
  const geo = new T.BufferGeometry();
  geo.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [-1, 0, 0, 1, 0, 0, -0.6, 0.56, 0.1, 0.55, 0.53, 0.13, 0.2, 1, 0.36],
      3,
    ),
  );
  geo.setAttribute(
    'color',
    new T.Float32BufferAttribute(
      [0.28, 0.22, 0.16, 0.34, 0.24, 0.18, 0.83, 0.73, 0.59, 0.78, 0.74, 0.69, 1.46, 1.38, 1.04],
      3,
    ),
  );
  geo.setIndex([0, 1, 2, 2, 1, 3, 2, 3, 4]);
  geo.computeVertexNormals();
  return geo;
}

export function windMaterial(time, palm) {
  const mat = new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide });
  mat.customProgramCacheKey = () => (palm ? 'frond' : 'tuft');
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.windTime = time;
    shader.vertexShader =
      'uniform float windTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `
      #include <begin_vertex>
      float sway=sin(windTime*1.94+dot(instanceMatrix[3].xz,vec2(.61,.29)));
      ${palm ? 'transformed.y+=sway*.051*position.z;' : 'transformed.x+=sway*1.16*position.y;'}
    `,
      );
  };
  return mat;
}
