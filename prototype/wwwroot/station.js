import * as T from './three.js';

// D01. Coordinates share the metre grid used by TrialMotion.Blocks.
export function station(scene, maps, layout) {
  let seed = 1712;
  function rnd() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const pi = Math.PI,
    half = pi / 2,
    ink = 0x373532,
    glass = 0x34454a,
    green = 0x45716b,
    rust = 0x9b6943,
    cream = 0xffe6bd,
    sand = 0xdfb979,
    grey = 0x968571;
  const wall = 'cracked_concrete_wall',
    metal = 'rusty_metal_02_diff',
    roof = 'corrugated_iron_diff',
    wood = 'worn_planks_diff';
  const cube = new T.BoxGeometry(),
    pipe = new T.CylinderGeometry(1, 1, 1, 16),
    stone = new T.DodecahedronGeometry(1, 0);
  const batches = new Map(),
    temp = new T.Object3D();
  // Project texture coordinates in metres before instancing so tall walls and narrow trim use the same texel density.
  function part(tex, c, x, y, z, w, h, d, ry = 0, rz = 0, rx = 0, g = cube) {
    const key = (tex || 'plain') + g.uuid;
    if (!batches.has(key)) batches.set(key, { g, tex, parts: [] });
    temp.position.set(x, y, z);
    temp.scale.set(w, h, d);
    temp.rotation.set(rx, ry, rz, 'YXZ');
    temp.updateMatrix();
    batches.get(key).parts.push([temp.matrix.clone(), new T.Color(c)]);
  }
  function post(tex, c, x, y, z, r, h, rz = 0, rx = 0) {
    part(tex, c, x, y, z, r, h, r, 0, rz, rx, pipe);
  }
  function surface(tex, instanced = false) {
    const mat = new T.MeshStandardMaterial({
      map: maps[tex] || null,
      normalMap: maps[tex + '_nor_gl'] || null,
      roughness: tex === metal ? 0.67 : 0.94,
      metalness: tex === metal ? 0.21 : 0,
    });
    mat.normalScale.setScalar(tex === wall ? 0.79 : 0.7);
    if (tex && instanced)
      mat.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader.replace(
          '#include <uv_vertex>',
          `
        #include <uv_vertex>
        vec3 wp=(instanceMatrix*vec4(position,1.)).xyz;
        vec3 n=abs(normalize(mat3(instanceMatrix)*normal));
        vMapUv=(n.y>.8?wp.xz:n.x>.72?wp.zy:wp.xy)*.39;
        #ifdef USE_NORMALMAP
          vNormalMapUv=vMapUv;
        #endif
      `,
        );
      };
    return mat;
  }
  // Gravel shoulders and wheel tracks blend into the compacted sand.
  const road = surface('gravelly_sand');
  road.map.anisotropy = 4;
  road.onBeforeCompile = (shader) => {
    shader.uniforms.rocks = { value: maps.rocks_ground_08 };
    shader.uniforms.grit = { value: maps.rocks_ground_08_nor_gl };
    shader.fragmentShader =
      'uniform sampler2D rocks; uniform sampler2D grit;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      vec2 t=vMapUv;
      float lane=abs((t.x-16.)*5.+sin(t.y*1.83)*.28);
      float rut=smoothstep(.13,.38,abs(lane-1.06));
      vec3 dust=texture2D(map,t).rgb;
      vec3 rock=texture2D(rocks,t*.87).rgb;
      float edge=clamp(.16+smoothstep(2.,5.,lane)*.62+(texture2D(map,t*.31).r-.19)*1.8,0.,1.)*rut;
      diffuseColor.rgb*=mix(dust*vec3(1.43,1.49,1.68),rock*1.18,edge)*(.82+.18*rut);
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      vec3 detail=mix(texture2D(normalMap,t).xyz,texture2D(grit,t*.87).xyz,edge)*2.-1.;
      normal=normalize(tbn*detail);
    `,
        );
  };
  const plane = new T.PlaneGeometry(160, 160).rotateX(-half);
  const uv = plane.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 32, uv.getY(i) * 32);
  const ground = new T.Mesh(plane, road);
  ground.receiveShadow = true;
  scene.add(ground);
  function building(x, z, w, d, h, tint) {
    part(wall, tint, x, h / 2, z, w, h, d);
    part('red_brick_03', cream, x, 0.45, z, w + 0.06, 0.9, d + 0.06);
    part(wall, grey, x, 0.95, z, w + 0.13, 0.11, d + 0.13);
    // Drain pipes, brackets, overhanging roof and exposed rafter ends.
    for (const side of [-1, 1]) {
      const dx = x + side * (w / 2 - 0.24);
      post(metal, green, dx, h / 2, z + d / 2 + 0.12, 0.072, h);
      for (let y = 0.32; y < h; y += 1.25) post(metal, ink, dx, y, z + d / 2 + 0.12, 0.089, 0.067);
    }
    for (let i = 0; i < w / 0.56; i++)
      part(wood, grey, x - w / 2 + i * 0.56, h - 0.32, z + d / 2 + 0.142, 0.116, 0.142, 0.44);
    part(roof, 0xa08770, x, h + 0.074, z, w + 0.49, 0.12, d + 0.56);
    for (const dy of [0, -0.27]) part(wall, cream, x, h + dy, z, w + 0.22, 0.12, d + 0.19);
    for (let i = 0; i < Math.floor(w / 2); i++) windowAt(x - w / 2 + 1.16 + 2 * i, z + d / 2, 1.83);
  }
  function windowAt(x, z, y) {
    part(null, glass, x, y, z + 0.035, 1.06, 1.87, 0.066);
    for (const dx of [-0.55, 0, 0.55]) part(metal, green, x + dx, y, z + 0.089, 0.067, 2, 0.082);
    for (const dy of [-0.94, 0.21, 0.94])
      part(metal, green, x, y + dy, z + 0.096, 1.16, 0.063, 0.089);
    part(wall, cream, x, y - 1, z + 0.12, 1.27, 0.14, 0.33);
  }
  function sign(text, x, y, z, w, h, bg) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = Math.round((512 * h) / w);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, canvas.height);
    ctx.strokeStyle = ctx.fillStyle = '#f0dbb2';
    ctx.lineWidth = 4;
    ctx.strokeRect(9, 9, 494, canvas.height - 18);
    ctx.font = 'bold ' + Math.floor(canvas.height * 0.59) + 'px serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 256, canvas.height * 0.52, 466);
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshStandardMaterial({ map }));
    m.position.set(x, y, z);
    m.receiveShadow = true;
    scene.add(m);
  }
  function wire(a, b, sag) {
    const v = new T.Vector3(...a),
      w = new T.Vector3(...b),
      mid = v.clone().lerp(w, 0.5);
    mid.y -= sag;
    const line = new T.TubeGeometry(new T.QuadraticBezierCurve3(v, mid, w), 24, 0.018, 4);
    scene.add(new T.Mesh(line, new T.MeshBasicMaterial({ color: ink })));
  }
  // Station facade, open through the centre and at the signal window.
  for (const side of [-1, 1]) {
    building(side * 8.2, -20.5, 7.5, 6.5, 5.52, sand);
    part(wall, sand, side * 4.5, 2.36, -13, 0.6, 4.72, 8);
    part('red_brick_03', cream, side * 4.5, 0.4, -13, 0.66, 0.8, 8.12);
    for (let i = 0; i < 3; i++) {
      const pz = -10.86 - i * 2;
      part(wood, cream, side * 3.97, 0.494, pz, 0.42, 0.083, 1.88);
      for (const dz of [-0.78, 0.78])
        part(metal, ink, side * 3.97, 0.232, pz + dz, 0.35, 0.464, 0.087);
      for (let n = 0; n < 3; n++)
        part(wood, cream, side * 4.12, 0.73 + 0.128 * n, pz, 0.083, 0.095, 1.88);
    }
    part(wall, sand, side * 2.89, 3.73, -9.27, 2.76, 1.68, 0.26);

    for (const dx of [1.48, 4.39]) {
      const x = side * dx;
      post(metal, green, x, 1.87, -7.64, 0.086, 3.74);
      for (const y of [0.21, 3.45]) post(metal, green, x, y, -7.64, 0.147, 0.41);
      for (const dir of [-1, 1])
        for (let i = 0; i < 8; i++) {
          const a = ((i + 0.5) * half) / 8;
          post(
            metal,
            green,
            x + dir * 1.21 * (1 - Math.cos(a)),
            2.52 + 1.21 * Math.sin(a),
            -7.64,
            0.042,
            0.26,
            -dir * a,
          );
        }
    }
    for (let i = 0; i < 4; i++)
      part(metal, green, side * 4.16, 2.19, -10 - i * 1.76, 0.12, 4.4, 0.12);
  }
  part(wall, sand, 0, 4.62, -13, 9.6, 0.72, 8.3);
  for (const y of [4.15, 4.87, 5.1]) part(wall, cream, 0, y, -9.01, 9.96, 0.14, 0.51);
  part(roof, green, 0, 3.94, -8.26, 12.4, 0.098, 2.94, 0, 0, 0.14);
  part(metal, green, 0, 3.69, -6.84, 12.48, 0.16, 0.15);
  for (let i = -13; i <= 13; i++)
    part(metal, green, i * 0.47, 3.85, -8.2, 0.055, 0.092, 2.79, 0, 0, 0.14);
  sign('黄 沙 车 站', 0, 3.06, -8.79, 3.32, 0.69, '#21453f');
  part(wall, grey, 0, 0.474, -17, 9, 0.948, 0.61);
  part(wall, sand, 0, 3.56, -17, 9, 1.62, 0.61);
  for (let x = -4; x <= 4; x += 8) part(wall, sand, x, 1.98, -17, 1, 2.4, 0.61);
  for (const x of [-3, 0, 3]) post(metal, ink, x, 1.22, -31, 0.12, 2.44);
  part(metal, green, 0, 2.5, -31.25, 9.12, 1.71, 0.37);
  // Clock tower, with a recessed face, minute indices and a flared roof.
  const tx = 2.76;
  part(wall, sand, tx, 7.21, -13, 3.61, 4.91, 3.74);
  for (const y of [5.35, 6.43, 9.28, 9.63]) part(wall, cream, tx, y, -13, 3.92, 0.14, 4.08);
  for (const s of [-1, 1]) part(wall, cream, tx + s * 1.64, 7.46, -11.1, 0.26, 4.19, 0.28);
  post(metal, ink, tx, 7.92, -11.074, 1.13, 0.15, 0, half);
  post(null, cream, tx, 7.92, -10.969, 1.019, 0.086, 0, half);
  for (let i = 0; i < 12; i++) {
    const a = (i * pi) / 6;
    part(
      null,
      ink,
      tx + 0.858 * Math.sin(a),
      7.92 + 0.858 * Math.cos(a),
      -10.89,
      0.073,
      0.19,
      0.052,
      0,
      -a,
    );
  }
  for (const a of [0.76, -1.61])
    part(
      null,
      ink,
      tx + 0.335 * Math.sin(a),
      7.92 + 0.335 * Math.cos(a),
      -10.84,
      0.067,
      0.72,
      0.054,
      0,
      -a,
    );
  part(roof, 0x836450, tx, 10.08, -13, 3.29, 1.04, 3.29, pi / 4, 0, 0, new T.ConeGeometry(1, 1, 4));
  post(metal, ink, tx, 10.94, -13, 0.041, 1.28);
  // Rusted water tower beside the rail line.
  const wx = -12.2,
    wz = -5.15;
  for (const a of [-1, 1])
    for (const b of [-1, 1]) {
      post(metal, ink, wx + a, 3.04, wz + b, 0.101, 6.08);
      for (const y of [1.64, 4.34]) post(metal, ink, wx, y, wz + a, 0.047, 3.37, 0.648 * b);
      part(metal, ink, wx, 2.96, wz + a, 2.36, 0.143, 0.13);
    }
  post(metal, 0xa77657, wx, 7.36, wz, 1.69, 2.78);
  for (let i = 0; i < 5; i++) post(metal, ink, wx, 6 + i * 0.677, wz, 1.737, 0.066);
  part(metal, grey, wx, 9.03, wz, 1.94, 0.73, 1.94, 0, 0, 0, new T.ConeGeometry(1, 1, 20));
  for (let i = 0; i < 22; i++)
    part(metal, ink, wx + 0.62, 0.19 + i * 0.33, wz + 1.67, 0.57, 0.044, 0.054);
  for (const i of [0.33, 0.91]) post(metal, ink, wx + i, 3.74, wz + 1.67, 0.035, 7.48);
  for (const x of [-16, -17.45]) part(metal, ink, x, 0.087, 0, 0.093, 0.17, 100);
  for (let i = -50; i <= 50; i++) part(wood, grey, -16.73, 0.036, i * 0.79, 2.48, 0.081, 0.18);
  for (const x of [-14.88, 14.9]) {
    for (const z of [-22, -9, 4, 17, 30]) {
      post(wood, grey, x, 3.55, z, 0.106, 7.1);
      part(wood, grey, x, 6.7, z, 2.2, 0.134, 0.14);
      for (const side of [-0.79, 0.79]) {
        post(null, ink, x + side, 6.88, z, 0.079, 0.27);
        wire([x + side, 6.97, z], [x + side, 6.97, z + 13], 1.48);
      }
    }
  }
  wire([-14.88, 7.04, 4], [14.9, 7.04, 4], 3.95);
  // Repair shed, crawl gap and the broken crossing wall.
  for (const [i, [x, z, w, d]] of layout.entries()) {
    if (i === 13 || i === 3) building(x, z, w, d, i === 3 ? 3.83 : 4.71, cream);
    if (i === 0 || i === 1 || i === 2 || i === 4 || i === 5) {
      const h = [0.53, 2.41, 2.81, 0, 1.22, 1.16][i];
      part(i === 2 || i === 1 ? wood : wall, i === 2 ? 0x96b1b5 : grey, x, h / 2, z, w, h, d);
      if (i === 1 || i === 2) {
        for (const dx of [-1.84, -0.62, 0.62, 1.84])
          part(metal, green, x + dx, h * 0.5, z + d / 2 + 0.036, 0.09, h, 0.11);
        for (const y of [0.18, h - 0.16])
          part(metal, green, x, y, z + d / 2 + 0.04, w, 0.135, 0.12);
        part(roof, grey, x, h + 0.18, z, w + 0.27, 0.13, d + 0.52, 0, 0, 0.13);
      }
      if (i === 0) {
        for (let q = 0; q < 51; q++) {
          const a = x + (rnd() - 0.5) * w;
          part(
            wall,
            q % 2 ? grey : cream,
            a,
            0.064 + rnd() * 0.12,
            z + d / 2 + rnd() * 0.47,
            0.05 + rnd() * 0.32,
            0.04 + rnd() * 0.21,
            0.06 + rnd() * 0.25,
            rnd(),
            rnd() * 0.81,
            0,
            stone,
          );
        }
      }
      for (let n = 0; n < w * 4; n++)
        part(
          wall,
          n % 2 ? sand : cream,
          x - w / 2 + 0.13 + n * 0.25,
          h + 0.022 + rnd() * 0.075,
          z + d / 2 - 0.24,
          0.241,
          0.18,
          0.47,
          0,
          (rnd() - 0.5) * 0.21,
        );
      if (i === 2) sign('修 理 铺', x, 1.91, z + d / 2 + 0.131, 2.37, 0.63, '#244659');
    }
    if (i >= 6 && i <= 8) part(wall, cream, x, 1.85, z, w, 3.7, d);
  }
  // The long, sunlit wall on the left is the side of the depot.
  for (const z of [2.63, -0.61]) {
    part('painted_metal_shutter', 0x789795, -7.453, 1.44, z, 0.103, 2.88, 2.18);
    for (const dz of [-1.075, 1.075]) part(metal, green, -7.338, 1.46, z + dz, 0.18, 2.92, 0.09);
    part(roof, green, -7.25, 2.93, z, 0.85, 0.085, 2.66, 0, -0.24);
  }
  part(wall, sand, -5, 0.472, 7, 5, 0.944, 0.5);
  part(wall, cream, -5, 0.994, 7, 5, 0.11, 0.55);
  for (let n = 0; n < 6; n++)
    part(wood, cream, -5, 0.51, 7.314, 0.1, 0.74, 0.075, 0, 0.61 * (n % 2 ? -1 : 1));
  part(roof, green, 5, 0.991, 7, 5, 0.22, 3);
  for (const x of [2.595, 7.405])
    for (const z of [5.68, 8.32]) part(metal, ink, x, 0.48, z, 0.14, 0.96, 0.157);
  for (let n = 0; n < 5; n++)
    part(wood, cream, 3.13 + n * 0.88, 1.136, 7, 0.81, 0.12, 2.97, 0, 0, 0.038 * (n % 2 ? -1 : 1));
  for (const x of [2.72, 7.23]) post(metal, grey, x, 1.39, 7, 0.057, 0.67);
  part(wood, cream, 4.97, 1.66, 7, 4.61, 0.155, 0.086);
  for (const z of [5.61, 8.39]) part(metal, 0x815638, 5, 0.936, z, 5, 0.153, 0.19);
  part(roof, grey, 10, 3.71, 0, 6.21, 0.17, 8.96);
  for (const z of [-3.88, 3.88]) post(metal, green, 7.57, 1.82, z, 0.119, 3.64);
  part('red_brick_03', cream, 11.978, 0.56, 0, 0.11, 1.12, 7.46);
  part('painted_metal_shutter', 0x657775, 10, 1.55, -3.668, 3.18, 3.1, 0.12);
  for (const x of [8.34, 11.67]) part(metal, green, x, 1.6, -3.54, 0.12, 3.2, 0.2);
  for (let i = 0; i < 3; i++) post(null, ink, 11.41, 0.147 + i * 0.239, -2.62, 0.465, 0.228);
  for (const z of [-3.23, 0, 3.23]) part(metal, ink, 9.75, 3.5, z, 4.67, 0.195, 0.13);
  for (const y of [0.47, 1.18, 1.94, 2.61]) part(wood, cream, 11.91, y, 0.8, 0.73, 0.079, 5.17);
  for (let i = 0; i < 16; i++)
    post(
      metal,
      i % 2 ? green : rust,
      11.79,
      0.65 + (i % 3) * 0.743,
      3 - rnd() * 4.41,
      0.136,
      0.335,
    );
  // Parked bus: rubber, metal hubs, bumper, panes, rain gutters.
  part(metal, cream, -11, 1.38, -14, 3.38, 1.87, 5.97);
  part(metal, green, -11, 0.672, -14, 3.48, 0.48, 6.04);
  part(roof, cream, -11, 2.41, -14, 3.5, 0.211, 6.04);
  for (const s of [-1, 1]) {
    part(null, glass, -11 + s * 0.792, 1.75, -10.986, 1.478, 0.982, 0.058);
    post(null, cream, -11 + s * 1.296, 0.824, -10.925, 0.169, 0.149, 0, half);
    for (const z of [-15.75, -12.36]) {
      post(null, ink, -11 + s * 1.56, 0.49, z, 0.488, 0.46, half);
      post(metal, grey, -11 + s * 1.82, 0.49, z, 0.279, 0.072, half);
    }
    for (let i = 0; i < 5; i++)
      part(null, glass, -11 + s * 1.701, 1.73, -16.36 + i * 1.156, 0.055, 0.92, 1.04);
  }
  for (let i = 0; i < 6; i++) part(null, ink, -11, 0.676 + i * 0.078, -10.95, 1.59, 0.042, 0.054);
  part(metal, grey, -11, 0.42, -10.87, 3.56, 0.181, 0.27);
  for (let i = -4; i < 5; i++) building(19.6, i * 6.56, 8, 6.3, 3.22 + rnd() * 3, sand);
  for (let i = -3; i < 4; i++) building(i * 7, 29, 6.74, 5, 3 + rnd() * 2, cream);
  for (let i = 0; i < 1250; i++) {
    const x = (rnd() - 0.5) * 32,
      z = rnd() * 42 - 21;
    const r = (0.013 + rnd() ** 3 * 0.119) * (Math.abs(x) < 2.15 ? 0.38 : 1);
    part(
      null,
      [0x907359, 0xd3b38d, 0x695340, 0x977d68][i % 4],
      x,
      0.002,
      z,
      r,
      r * 0.49,
      r * 0.79,
      rnd() * pi,
      rnd() * 0.55,
      0,
      stone,
    );
  }
  const blade = new T.ConeGeometry(1, 1, 3);
  for (let i = 0; i < 142; i++) {
    const x = (i % 2 ? -1 : 1) * (2.78 + rnd() ** 2 * 12),
      z = rnd() * 33 - 14;
    for (let j = 0; j < 13; j++) {
      const h = 0.09 + rnd() * 0.29;
      part(
        null,
        j % 2 ? 0xb19455 : 0xcbb17a,
        x + rnd() * 0.38,
        h * 0.332,
        z + rnd() * 0.31,
        0.014,
        h,
        0.01,
        rnd() * pi,
        rnd() * 2 - 1,
        0,
        blade,
      );
    }
  }
  function flush() {
    for (const { tex, g, parts } of batches.values()) {
      const m = new T.InstancedMesh(g, surface(tex, true), parts.length);
      m.castShadow = g !== blade && g !== stone;
      m.receiveShadow = true;
      parts.forEach(([matrix, color], i) => {
        m.setMatrixAt(i, matrix);
        m.setColorAt(i, color);
      });
      scene.add(m);
    }
  }
  function interactive(x, y, z, w, h, d, c) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshStandardMaterial({ color: c }));
    m.position.set(x, y, z);
    m.castShadow = true;
    scene.add(m);
    return m;
  }
  const lights = [-1, 1].map((s) =>
    interactive(s * 1.8, 1.02, -16.71, 3.36, 0.126, 0.24, 0x334a54),
  );
  const recording = interactive(9, 0.93, 1, 0.29, 0.246, 0.185, ink);
  part(wood, cream, 9, 0.4, 1, 0.71, 0.8, 0.63);
  for (const y of [0.1, 0.72]) part(metal, grey, 9, y, 1, 0.731, 0.054, 0.658);
  for (let i = 0; i < 4; i++)
    recording.add(interactive(0, -0.046 + 0.029 * i, 0.098, 0.18, 0.012, 0.019, grey));
  recording.add(interactive(0.108, 0.253, 0, 0.014, 0.325, 0.014, ink));
  flush();
  return { lights, recording };
}
