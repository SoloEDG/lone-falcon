import * as T from './three.js';
import { mergeGeometries } from './addons/utils/BufferGeometryUtils.js';
import { siteKit } from './site-kit.js';
import { bakeGround, groundSpan } from './ground.js';

// D01. Coordinates share the metre grid used by TrialMotion.Blocks.
export function station(scene, maps, layout) {
  const {
    rnd,
    pi,
    half,
    ink,
    glass,
    green,
    rust,
    cream,
    sand,
    grey,
    wall,
    metal,
    roof,
    wood,
    stone,
    part,
    post,
    surface,
    building,
    sign,
    wire,
    flush,
    blade,
  } = siteKit(scene, maps, true);
  // Gravel shoulders and wheel tracks blend into the compacted sand.
  const road = surface('gravelly_sand');
  road.map.anisotropy = maps.rocks_ground_08.anisotropy = 4;
  const size = 384;
  const cover = new T.DataTexture(bakeGround(layout, size), size, size, T.RedFormat);
  cover.magFilter = cover.minFilter = T.LinearFilter;
  cover.needsUpdate = true;
  road.onBeforeCompile = (shader) => {
    shader.uniforms.cover = { value: cover };
    shader.uniforms.groundSpan = { value: groundSpan };
    shader.uniforms.rocks = { value: maps.rocks_ground_08 };
    shader.uniforms.grit = { value: maps.rocks_ground_08_nor_gl };
    shader.fragmentShader =
      'uniform sampler2D rocks, grit, cover; uniform float groundSpan;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      vec2 t=vMapUv;
      vec2 site = (t-16.) * vec2(5.,-5.);
      float noiseValue = texture2D(map,t*.31).r;
      float branch = 5.*(1.-smoothstep(8.7,17.86,site.y));
      float lane = abs(abs(site.x+.13*sin(t.y*2.64)+.12*(noiseValue-.35))-branch);
      float rut=mix(1.,smoothstep(.09,.31,abs(lane-1.06)),smoothstep(-7.,1.,site.y));
      float tread = smoothstep(.03,.22,fract(site.y*4.2+site.x*.2));
      vec3 dust=texture2D(map,t).rgb;
      vec3 rock=texture2D(rocks,t*.87).rgb;
      float edge=clamp(.16+smoothstep(2.,5.,lane)*.62+(noiseValue-.19)*1.8,0.,1.)*rut;
      diffuseColor.rgb*=mix(dust*vec3(1.35,1.42,1.58),rock*vec3(1.22,1.1,.99),edge)
        *mix(.57+.12*tread,1.,rut)*(.9+.15*noiseValue);
    `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
      vec3 detail=mix(texture2D(normalMap,t).xyz,texture2D(grit,t*.87).xyz,edge)*2.-1.;
      detail.xy*=.63;
      normal=normalize(tbn*detail);
    `,
        )
        .replace(
          '#include <aomap_fragment>',
          `
      #include <aomap_fragment>
      float ao=texture2D(cover,site/groundSpan+.5).r;
      reflectedLight.indirectDiffuse*=ao;
      reflectedLight.directDiffuse*=.52+.48*ao;
      vec2 fromLamp=site-vec2(9.2,1.);
      float pool=max(0.,1.-dot(fromLamp,fromLamp)*.13);
      reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(.55,.33,.14)*pool*pool*ao;
    `,
        );
  };
  const plane = new T.PlaneGeometry(160, 160).rotateX(-half);
  const uv = plane.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 32, uv.getY(i) * 32);
  const ground = new T.Mesh(plane, road);
  ground.receiveShadow = true;
  scene.add(ground);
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
  for (const x of [-4.39, -1.48, 1.48, 4.39]) {
    part(wall, grey, x, 0.156, -7.64, 0.423, 0.312, 0.423);
    part(wall, cream, x, 0.33, -7.64, 0.46, 0.071, 0.46);
    for (const y of [0.6, 2.5, 2.66]) post(metal, green, x, y, -7.64, 0.107, 0.062);
  }
  for (const x of [-3.06, 3.06]) {
    post(metal, ink, x, 3.362, -7.64, 0.022, 0.87);
    post(metal, green, x, 3.032, -7.64, 0.212, 0.064);
    post(null, cream, x, 2.988, -7.64, 0.102, 0.098);
  }
  part(wall, cream, 0, 5.36, -9.22, 9.82, 0.19, 0.63);
  for (let i = 0; i < 13; i++) part(wall, sand, -4.54 + i * 0.757, 5.214, -9.26, 0.15, 0.32, 0.44);
  part(wall, grey, 0, 0.474, -17, 9, 0.948, 0.61);
  part(wall, sand, 0, 3.56, -17, 9, 1.62, 0.61);
  for (let x = -4; x <= 4; x += 8) part(wall, sand, x, 1.98, -17, 1, 2.4, 0.61);
  // Keep the centre matte for the projected puzzle, with metal trim at the perimeter.
  for (const x of [-3, 0, 3]) {
    post(metal, ink, x, 1.22, -31.3, 0.12, 2.44);
    part(wall, grey, x, 0.14, -31.3, 0.57, 0.28, 0.58);
    part(metal, green, x, 0.36, -31.3, 0.34, 0.21, 0.34);
  }
  part(metal, green, 0, 2.5, -31.25, 9.12, 1.71, 0.37);
  part('painted_metal_shutter', 0x486569, 0, 2.5, -31.04, 8.66, 1.5, 0.055);
  for (const side of [-1, 1]) {
    part(metal, cream, 0, 2.5 + side * 0.82, -31, 9.24, 0.085, 0.16);
    part(metal, grey, 4.46 * side, 2.5, -31, 0.18, 1.7, 0.16);
    for (let i = 0; i < 5; i++)
      part(null, i % 2 ? ink : 0xc69d53, 4.45 * side, 2.04 + i * 0.23, -30.91, 0.16, 0.19, 0.013);
  }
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
  for (const dir of [-1, 1]) part(wood, cream, -5, 0.51, 7.314, 0.1, 0.74, 0.075, 0, 0.61 * dir);
  // A light coping and weathered brick base distinguish the vaultable section.
  for (const x of [-7.28, -2.74]) {
    part(wall, grey, x, 0.58, 7, 0.33, 1.16, 0.63);
    part(wall, cream, x, 1.186, 7, 0.49, 0.12, 0.7);
  }
  for (let i = 0; i < 17; i++)
    part('red_brick_03', 0xa27655, -6.92 + i * 0.24, 0.129, 7.27, 0.232, 0.23, 0.065);
  for (let i = 0; i < 4; i++)
    part(wood, 0xdba864, -5 + (i - 1.5) * 0.39, 0.88, 7.291, 0.32, 0.061, 0.024);
  for (const x of [-7.67, -11.3]) post(metal, green, x, 1.54, 8.15, 0.069, 3.08);
  part(roof, 0x986752, -9.47, 3.18, 8.18, 4.58, 0.115, 1.62, 0, 0, 0.16);
  for (let i = 0; i < 10; i++)
    part(wood, i % 2 ? 0x885747 : 0xebcba2, -11.49 + i * 0.45, 2.961, 8.964, 0.444, 0.211, 0.05);
  // The blue plate is above the crawl entrance and clear of the objective marker.
  for (const x of [5.64, 7.41]) part(metal, green, x, 1.89, 8.416, 0.087, 1.46, 0.097);
  part(metal, ink, 6.53, 2.26, 8.46, 2.03, 0.582, 0.108);
  part(roof, green, 6.51, 2.63, 8.31, 2.21, 0.078, 0.91, 0, 0, 0.21);
  sign('修 理 铺', 6.53, 2.26, 8.53, 1.94, 0.51, '#1b6477');
  for (let i = 0; i < 8; i++)
    part(wood, i % 2 ? 0xffd071 : ink, 2.87 + i * 0.6, 0.977, 8.496, 0.58, 0.147, 0.032);
  for (let i = 0; i < 5; i++)
    part(wood, 0x68999a, 7.68 + i * 0.378, 1.31, 8.098, 0.36, 2.56, 0.064);
  for (const y of [0.32, 2.3]) part(wood, green, 8.49, y, 8.18, 1.86, 0.12, 0.1);
  part(wood, green, 8.49, 1.31, 8.18, 0.12, 2.71, 0.1, 0, 0.67);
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
  // Fixed shop fittings, kept against the existing shelves and back wall.
  for (const z of [-1.66, 0.04, 1.76, 3.28]) part(metal, ink, 11.53, 1.33, z, 0.116, 2.694, 0.092);
  part(wood, grey, 11.72, 0.085, 0.79, 0.807, 0.19, 5.17);
  for (let i = 0; i < 4; i++) {
    part(metal, 0xd05232, 11.55, 0.3 + i * 0.193, 2.36, 0.48, 0.178, 1.282);
    part(metal, cream, 11.296, 0.35 + i * 0.193, 2.36, 0.043, 0.035, 0.73);
  }
  part(wood, grey, 11.55, 1.02, 2.36, 0.58, 0.128, 1.483);
  const hose = new T.TorusGeometry(0.29, 0.031, 5, 22);
  for (const z of [2.39, 3.12]) {
    for (const scale of [1, 1.1, 1.2])
      part(null, ink, 11.38, 1.96, z, scale, 1.18 * scale, 1, half, 0, 0, hose);
  }
  for (let j = 0; j < 6; j++) part(wood, grey, 9.854, 3.55, -3.43 + j * 1.38, 4.88, 0.195, 0.126);
  // Warm pool on the floor and a matching emissive bulb on the workbench.
  post(metal, ink, 9.2, 2.931, 1, 0.028, 1.06);
  post(metal, green, 9.2, 2.456, 1, 0.328, 0.098);
  const bulb = new T.Mesh(
    new T.CylinderGeometry(0.135, 0.128, 0.153, 12),
    new T.MeshBasicMaterial({ color: 0xffeac7, toneMapped: false }),
  );
  bulb.position.set(9.2, 2.36, 1);
  scene.add(bulb);
  // The overhang shades the fork. All supports are beyond the eastern play boundary.
  part(roof, cream, 14.26, 4.38, 16.27, 6.3, 0.124, 8.15, -0.18);
  for (const z of [12.6, 16.27, 19.94]) {
    post(metal, green, 14.86, 2.17, z, 0.107, 4.34);
    part(metal, green, 13.6, 4.27, z, 4.31, 0.14, 0.11);
  }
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
  for (const x of [-11.78, -10.22]) {
    part(metal, ink, x, 1.42, -10.902, 0.804, 0.023, 0.042, 0, 0.31);
    for (const dx of [-0.54, 0.54]) part(metal, grey, x + dx, 1.721, -10.844, 0.046, 1.054, 0.028);
  }
  for (let i = -4; i < 5; i++) building(19.6, i * 6.56, 8, 6.3, 3.22 + rnd() * 3, sand);
  for (let i = -3; i < 4; i++) building(i * 7, 29, 6.74, 5, 3 + rnd() * 2, cream);
  for (let i = 0; i < 780; i++) {
    const x = (rnd() - 0.5) * 32,
      z = rnd() * 42 - 21;
    if ((x > 7.5 && Math.abs(z) < 4) || (Math.abs(x) < 4.2 && z < -7.6)) continue;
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
  for (let i = 0; i < 142; i++) {
    const x = (i % 2 ? -1 : 1) * (2.78 + rnd() ** 2 * 12),
      z = rnd() * 33 - 14;
    if ((x > 6.3 && Math.abs(z) < 4.5) || (z < -7 && Math.abs(x) < 4.6)) continue;
    for (let j = 0; j < 10; j++) {
      const h = 0.086 + rnd() * 0.21;
      part(
        null,
        j % 2 ? 0x976944 : 0xb69765,
        x + rnd() * 0.38,
        h * 0.332,
        z + rnd() * 0.31,
        0.017,
        h,
        0.014,
        rnd() * pi,
        rnd() * 2 - 1,
        0,
        blade,
      );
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
  const recording = recorder();
  scene.add(recording);
  part(wood, cream, 9, 0.4, 1, 0.71, 0.8, 0.63);
  for (const y of [0.1, 0.72]) part(metal, grey, 9, y, 1, 0.731, 0.054, 0.658);
  part(wood, 0xc68944, 9, 0.8, 1, 0.75, 0.041, 0.69);
  flush();
  return { lights, recording };
}

// Merge in local space so a single visibility change removes the whole collectible.
function recorder() {
  const parts = [];
  function box(x, y, z, w, h, d, color) {
    const g = new T.BoxGeometry(w, h, d).translate(x, y, z);
    const tint = new T.Color(color);
    const colors = new Float32Array(g.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) tint.toArray(colors, i);
    g.setAttribute('color', new T.BufferAttribute(colors, 3));
    parts.push(g);
  }
  box(0, 0, 0, 0.33, 0.28, 0.2, 0xe49b48);
  box(0, 0, 0.103, 0.23, 0.158, 0.009, 0x373532);
  box(0, 0.151, 0, 0.204, 0.024, 0.041, 0x373532);
  for (const side of [-1, 1]) box(side * 0.142, 0, 0.094, 0.037, 0.249, 0.028, 0x968571);
  for (let i = 0; i < 4; i++) box(0, -0.046 + 0.029 * i, 0.114, 0.18, 0.012, 0.02, 0xc3b492);
  box(0.108, 0.245, 0, 0.014, 0.31, 0.014, 0x373532);
  box(0.108, 0.401, 0, 0.034, 0.034, 0.034, 0xff7240);
  const mesh = new T.Mesh(
    mergeGeometries(parts),
    new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.74, emissive: 0x231408 }),
  );
  mesh.position.set(9, 0.96, 1.14);
  mesh.rotation.y = -1.49;
  mesh.castShadow = true;
  return mesh;
}
