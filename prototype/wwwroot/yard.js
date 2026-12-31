import * as T from './three.js';
import { palmFrond, tuft, windMaterial } from './foliage.js';
import { siteKit } from './site-kit.js';
import { dressYard } from './yard-detail.js';
import { canyon } from './canyon.js';
import { bakeGround } from './ground.js';
import { roadWear } from './yard-wear.js';

// Red Canyon freight yard. The main road and the perimeter service lanes stay open.
export function yard(scene, maps, plan, detail) {
  const kit = siteKit(scene, maps, false, detail);
  const {
    part,
    post,
    building,
    sign,
    wire,
    flush,
    surface,
    wall,
    metal,
    roof,
    wood,
    ink,
    green,
    cream,
    glass,
    stone,
    rnd,
    half,
    pi,
  } = kit;
  const orange = 0xb65c33,
    yellow = 0xffbf4c,
    dark = 0x343b37,
    pale = 0xe7c990;
  const grass = tuft(),
    leaf = palmFrond();
  const time = { value: 0 };
  const size = 1024;
  const contact = new T.DataTexture(
    bakeGround(
      plan.blocks.filter((b) => b[5] !== 3 && b[5] !== 8),
      size,
      100,
    ),
    size,
    size,
    T.RedFormat,
  );
  contact.magFilter = contact.minFilter = T.LinearFilter;
  contact.needsUpdate = true;
  function groundShade(x, z, radius) {
    const cx = size * (0.5 + x / 100),
      cz = size * (0.5 + z / 100),
      range = (radius * size) / 100;
    for (let i = Math.floor(cx - range); i <= cx + range; i++) {
      for (let j = Math.floor(cz - range); j <= cz + range; j++) {
        const distance = Math.hypot(i + 0.5 - cx, j + 0.5 - cz) / range;
        if (distance < 1)
          contact.image.data[j * size + i] *=
            1 - 0.76 * (1 - T.MathUtils.smoothstep(distance, 0, 1));
      }
    }
  }
  const mat = surface('gravelly_sand');
  mat.map.anisotropy = 4;
  const wear = roadWear();
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.rock = { value: maps.rocks_ground_08 };
    shader.uniforms.grit = { value: maps.rocks_ground_08_nor_gl };
    shader.uniforms.cover = { value: contact };
    shader.uniforms.roadMask = { value: wear };
    shader.uniforms.detail = detail;
    shader.fragmentShader =
      'uniform sampler2D rock,cover,grit,roadMask; uniform bool detail;\n' +
      shader.fragmentShader
        .replace(
          '#include <map_fragment>',
          `
      vec2 uv=vMapUv;
      vec2 metres=(uv-20.)*vec2(5.,-5.);
      float n=texture2D(map,uv*.27).r;
      vec3 dust=texture2D(map,uv).rgb;
      vec3 gravel=texture2D(rock,uv*.74).rgb;
      float x=abs(metres.x);
      float road=(1.-smoothstep(2.9,4.25,x+(n-.28)*2.6))*smoothstep(-24.,-22.8,metres.y);
      float macro=detail?texture2D(rock,uv*.093).g:.39;
      float chips=detail?smoothstep(.055,.37,texture2D(rock,uv*4.25).r):.64;
      // Two wandering wheel tracks with chevron tread. Fade the fine pattern
      // when more than one tread lands in a pixel to avoid shimmer in motion.
      float track=abs(x-1.7+.073*sin(metres.y*.35))-.96;
      float rut=1.-smoothstep(.117,.43,abs(track));
      float tire=1.-smoothstep(.083,.18,abs(track));
      float tread=(metres.y+.68*abs(track))*6.85;
      float groove=.5+.5*cos(6.2832*tread)*(1.-smoothstep(.1,.6,fwidth(tread)));
      vec3 lane=mix(gravel,dust,.33)*vec3(.57,.63,.69);
      lane=mix(lane,vec3(.101,.113,.128),.32);
      lane*=1.-.18*rut-.23*tire*(.46+.54*groove);
      lane*=.73+.39*macro+.16*chips;
      lane=mix(lane,dust*1.14,smoothstep(1.76,4.35,x+n+macro*.57)*.78);
      float lineWidth=clamp(fwidth(x)*.65,.01,.14);
      float paint=1.-smoothstep(.056-lineWidth,.056+lineWidth,abs(x-3.02));
      float dash=abs(fract(metres.y*.19+.18)-.5);
      float dashAA=clamp(fwidth(metres.y)*.13,.002,.15);
      float line=(1.-smoothstep(.16-dashAA,.16+dashAA,dash))*(1.-smoothstep(.046-lineWidth,.046+lineWidth,abs(x-.12)));
      lane=mix(lane,vec3(.77,.56,.2),max(line,paint)*smoothstep(.12,.41,n)*(.21+.71*chips));
      vec2 local=vec2(.5+metres.x*.122,.5+metres.y*.053);
      vec3 scuff=detail ? texture2D(roadMask,local+vec2(.015*n,.006*chips)).rgb : vec3(0.);
      float oil=scuff.g*smoothstep(.1,.45,macro+.22*chips)*road;
      // Sun-bleached aggregate and a chipped edge on the lane markings.
      float worn = (1.-smoothstep(.10,.35,chips)) * (.38+.62*macro);
      lane = mix(lane,gravel*.71,detail ? worn*.37*max(paint,line) : 0.);
      lane *= 1.-.66*scuff.r;
      lane = mix(lane,lane*vec3(.29,.34,.42),oil);
      lane = mix(lane,dust*1.25,scuff.b*(.22+.44*chips));
      float bay=step(-36.4,metres.y)*step(metres.y,-23.32)*step(x,6.9);
      vec2 slab=abs(fract(metres/2.3)-.5);
      float seam=smoothstep(.491,.5,max(slab.x,slab.y))*(1.-smoothstep(.04,.18,fwidth(metres.y)));
      float edge=abs(fract(metres.y*.25)-.5);
      float slabEdge=smoothstep(.493,.5,edge)*(1.-smoothstep(.025,.15,fwidth(metres.y)));
      vec3 concrete=mix(vec3(.29,.285,.26),dust*.89,.26)*(1.-.26*seam-.11*slabEdge-.35*scuff.r);
      float border=step(abs(x-3.03),.045)+step(abs(metres.y+34.25),.05)*step(x,3.);
      float spill=exp(-.21*pow(abs(x-3.85),2.))*smoothstep(.22,1.,.5+.5*cos((metres.y+30.)*1.496));
      concrete*=.82+vec3(.92,.69,.39)*spill;
      concrete=mix(concrete,vec3(.87,.55,.14),border*.66*smoothstep(.08,.32,n));
      lane=mix(lane,vec3(.54,.39,.24),.075*smoothstep(.19,.45,n));
      diffuseColor.rgb*=mix(mix(mix(dust*1.46,gravel*1.63,smoothstep(.08,.44,n)*.74),lane,road),concrete,bay)
        *(.91+n*.33);
      `,
        )
        .replace(
          '#include <normal_fragment_maps>',
          `
        vec3 fine=texture2D(normalMap,uv).xyz;
        float stones=smoothstep(.08,.44,n)*(1.-bay);
        if(detail) fine=mix(fine,texture2D(grit,uv*.74).xyz,.58*stones);
        vec3 bump=fine*2.-1.;
        bump.xy*=mix(.78,.41,road)*mix(1.,.21,bay);
        bump.x+=.11*track*tire*road;
        bump.xy+=clamp(vec2(dFdx(scuff.r),dFdy(scuff.r)),-.31,.31)*road*.32;
        normal=normalize(tbn*bump);
      `,
        )
        .replace(
          '#include <roughnessmap_fragment>',
          `
        #include <roughnessmap_fragment>
        roughnessFactor=clamp(.91-.15*road-.16*tire*road-.4*bay-.38*oil+.12*(chips-.5),.27,.99);
      `,
        )
        .replace(
          '#include <aomap_fragment>',
          `
        #include <aomap_fragment>
        float shade=texture2D(cover,metres/100.+.5).r;
        reflectedLight.indirectDiffuse*=shade;
        reflectedLight.directDiffuse*=.6+.4*shade;
      `,
        );
  };
  const geo = new T.PlaneGeometry(200, 200).rotateX(-half);
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 40, uv.getY(i) * 40);
  const plane = new T.Mesh(geo, mat);
  plane.receiveShadow = true;
  scene.add(plane);

  // Strapped canvas over timber pallets. Shape the folds once, keeping the
  // collision dimensions and service-lane signs of the original cover.
  const cover = new T.BoxGeometry(1, 1, 1, 36, 8, 5);
  const corners = cover.attributes.position,
    shades = [];
  for (let i = 0; i < corners.count; i++) {
    const x = corners.getX(i),
      y = corners.getY(i),
      z = corners.getZ(i);
    const sag = Math.sin(23 * x + 2.8 * y) + 0.46 * Math.sin(52 * x - 4.6 * y);
    const tuck = Math.cos(12.57 * x);
    const fold = sag * (0.7 - 0.28 * Math.cos(10 * y));
    corners.setZ(i, z * (0.988 + 0.023 * fold));
    corners.setY(i, y - 0.021 * tuck * tuck - 0.013 * sag);
    const k = 0.78 + 0.13 * fold + 0.16 * y;
    shades.push(k, k, k);
  }
  cover.setAttribute('color', new T.Float32BufferAttribute(shades, 3));
  cover.computeVertexNormals();
  const canvasCloth = new T.MeshStandardMaterial({
    vertexColors: true,
    map: maps.cloth,
    normalMap: maps.fabric_pattern_07_nor_gl,
    normalScale: new T.Vector2(0.72, 0.52),
    roughness: 0.81,
  });
  function pallet(x, z, w, h, d) {
    part(wood, 0xf0cd9a, x, h * 0.49, z, w - 0.07, h * 0.98, d - 0.066);
    part(null, 0x548d88, x, 0.798, z, w, 0.774, d, 0, 0, 0, cover);
    for (const side of [-1, 1]) {
      const front = z + (side * d) / 2;
      part(wood, 0xffdeb2, x, 0.075, front, w, 0.11, 0.059);
      part(metal, 0x3c4946, x, 0.43, front, w, 0.045, 0.052);
      for (let i = -2; i <= 2; i++) {
        const px = x + i * w * 0.231;
        part(null, 0x202d29, px, 0.68, front, 0.091, 0.97, 0.052);
        part(metal, 0xc8bda0, px, 0.69, front + side * 0.023, 0.049, 0.99, 0.019);
        part(metal, 0x4b524e, px, 0.55, front + side * 0.04, 0.077, 0.098, 0.018);
        part(wood, cream, px, 0.24, front, 0.064, 0.32, 0.056);
      }
    }
    for (let i = -2; i <= 2; i++)
      part(metal, cream, x + i * w * 0.231, 1.18, z, 0.054, 0.023, d + 0.055);
    if (x > 0) sign('LF  ·  03', x, 0.816, z + d / 2 + 0.058, 1.22, 0.383, '#34605c');
    sign('', x, 0.231, z + d / 2 + 0.044, 2.77, 0.158, '#27292a');
  }

  function freight(x, z, w, d, h, i) {
    const colors = [0x29666d, 0xbc502d, 0x49605d, 0xbe8742];
    const across = w > d;
    for (let k = 0; k < Math.round(h / 2.7); k++) {
      const c = colors[(i + k) % 4],
        y = 1.35 + 2.7 * k;
      part(roof, c, x, y, z, w, 2.67, d);
      for (const s of [-1, 1]) {
        for (const t of [-1, 1]) {
          part(metal, ink, x + s * (w / 2 - 0.06), y, z + t * (d / 2 - 0.06), 0.18, 2.72, 0.18);
          part(metal, c, x, y + t * 1.25, z + (s * d) / 2, w, 0.13, 0.11);
          part(metal, c, x + (s * w) / 2, y + t * 1.25, z, 0.11, 0.13, d);
        }
        for (let q = -1; q <= 1; q++) {
          part(
            metal,
            cream,
            x + s * (across ? w / 2 + 0.035 : q * 0.64),
            y,
            z + (across ? q * 0.64 : s * (d / 2 + 0.035)),
            0.05,
            2.31,
            0.05,
          );
        }
      }
      // The end doors sit inside the steel frame. Put hinges and catches
      // in the existing metal batches, clear of the playable lane.
      const face = (u, v, depth, width, height, tint) =>
        part(
          metal,
          tint,
          x + (across ? w / 2 + depth : u),
          y + v,
          z + (across ? u : d / 2 + depth),
          across ? 0.045 : width,
          height,
          across ? width : 0.045,
        );
      face(0, 0, 0.023, 0.036, 2.34, 0x272c29);
      for (const side of [-1, 1]) {
        face(side * 1.32, 0, 0.017, 0.056, 2.34, ink);
        for (const row of [-0.88, 0, 0.88]) {
          face(side * 1.27, row, 0.05, 0.26, 0.11, 0x858273);
          face(side * 1.335, row, 0.08, 0.063, 0.148, 0x453d34);
        }
        face(side * 0.66, -0.39, 0.07, 0.37, 0.074, 0x9b8867);
        face(side * 0.52, -0.39, 0.096, 0.066, 0.118, ink);
      }
      for (let a = 0.3; a < Math.max(w, d); a += 0.38)
        part(
          roof,
          c,
          x + (across ? a - w / 2 : 0),
          y,
          z + (across ? 0 : a - d / 2),
          across ? 0.1 : w + 0.048,
          2.46,
          across ? d + 0.048 : 0.1,
        );
      sign(
        'RC  ' + (62840 + i * 17 + k),
        x - w / 2 + 0.68,
        y + 0.78,
        z + d / 2 + 0.078,
        1.03,
        0.275,
        '#403932',
      );
      for (const sign of [-1, 1]) {
        for (const dz of [-0.33, 0.33]) {
          const dx = sign * (w / 2 + 0.057);
          part(metal, cream, x + dx, y + 0.86, z + dz, 0.032, 0.172, 0.068);
        }
      }
    }
  }
  function outpost(x, z, w, d, h, i) {
    const tint = [0xe2b584, 0xe6cfaa, 0xb6c6b9, 0xc98663][i % 4];
    building(x, z, w, d, h, tint);
    const side = Math.sign(-x);
    for (let level = 0; level < (h > 5 ? 2 : 1); level++) {
      const y = 1.78 + level * 2.92;
      for (let p = 0; p < Math.floor(d / 2); p++) {
        const zz = z - d / 2 + 1 + p * 2,
          xx = x + (side * w) / 2;
        part(null, glass, xx, y, zz, 0.08, 1.52, 1.25);
        for (const dy of [-0.78, 0, 0.78])
          part(wood, cream, xx + side * 0.06, y + dy, zz, 0.12, 0.07, 1.43);
        for (const dz of [-0.63, 0, 0.63])
          part(wood, dark, xx + side * 0.06, y, zz + dz, 0.13, 1.62, 0.075);
        part(roof, green, xx + side * 0.31, y + 0.91, zz, 0.83, 0.055, 1.57, 0, -0.23 * side);
      }
      if (level) {
        part(wall, pale, x, 3.4, z, w + 0.35, 0.24, d + 0.36);
        for (let p = -1; p < 2; p++) part(null, glass, x + p * 2, y, z + d / 2, 1.24, 1.5, 0.11);
      }
    }
    for (const s of [-1, 1]) {
      part(wall, tint, x + (s * (w - 0.3)) / 2, h + 0.37, z, 0.21, 0.59, d);
      part(wall, tint, x, h + 0.37, z + (s * (d - 0.3)) / 2, w, 0.59, 0.21);
    }
    post(metal, 0x5a7769, x + 0.4, h + 0.85, z, 0.85, 1.5);
    for (let j = 0; j < 3; j++) post(metal, dark, x + 0.4, h + 0.29 + j * 0.59, z, 0.87, 0.074);
    post(metal, dark, x - 1.7, h + 1.76, z, 0.055, 3.7);
    for (let j = 0; j < 3; j++)
      part(metal, dark, x - 1.7, h + 2.94 + j * 0.3, z, 1.81 - j * 0.32, 0.04, 0.04);
  }
  function tower(x, z, w, d, h) {
    part(wall, 0xb59f84, x, h / 2, z, w, h, d);
    for (const s of [-1, 1]) {
      for (const t of [-1, 1]) post(metal, ink, x + s * 1.56, 6, z + t * 1.55, 0.127, 8);
      for (const t of [-1, 1]) part(metal, dark, x, 5, z + s * 1.55, 0.15, 5.44, 0.12, 0, t * 0.63);
    }
    part(wood, cream, x, 7.32, z, 4.55, 0.32, 4.55);
    part(roof, green, x, 7.96, z, 3.93, 1.1, 3.93);
    part(null, glass, x, 8.91, z, 3.68, 0.9, 3.68);
    for (const s of [-1, 1]) {
      for (let k = -2; k <= 2; k++) {
        part(metal, ink, x + k * 0.918, 8.94, z + 1.84 * s, 0.074, 1.08, 0.09);
        part(metal, ink, x + 1.84 * s, 8.94, z + k * 0.918, 0.09, 1.08, 0.074);
      }
      part(metal, ink, x, 8.47, z + 1.87 * s, 3.85, 0.12, 0.14);
      part(metal, cream, x, 9.414, z + 1.87 * s, 4.16, 0.09, 0.11);
    }
    part(roof, 0xa4492b, x, 9.61, z, 4.72, 0.23, 4.72);
    post(metal, dark, x, 10.6, z, 0.063, 4.2);
    part(null, orange, x + 0.81, 12.24, z, 1.58, 0.66, 0.06);
    for (let j = 0; j < 21; j++)
      part(metal, cream, x, 0.25 + j * 0.34, z + 1.98, 0.53, 0.048, 0.052);
    for (const s of [-1, 1]) post(metal, dark, x + s * 0.25, 3.6, z + 1.98, 0.045, 7.4);
  }
  const hatch = new T.Group();
  function transport(x, z) {
    part(metal, dark, x, 0.64, z, 2.95, 0.58, 6.3);
    part(metal, 0x52706a, x, 1.38, z, 2.96, 1.13, 6.29);
    part(roof, 0xe3d9b4, x, 2.01, z - 1.07, 3, 1.21, 4.19);
    part(null, glass, x, 2.12, z + 1.88, 2.81, 0.82, 1.64);
    part(metal, cream, x, 2.58, z + 1.9, 3.04, 0.13, 1.94);
    for (const s of [-1, 1]) {
      for (const dz of [-1.91, 1.89]) {
        post(null, 0x353531, x + s * 1.35, 0.57, z + dz, 0.57, 0.41, half);
        post(metal, cream, x + s * 1.56, 0.57, z + dz, 0.29, 0.063, half);
        post(metal, 0x58584d, x + s * 1.599, 0.57, z + dz, 0.133, 0.07, half);
        for (let i = 0; i < 28; i++) {
          const a = (pi * i) / 14;
          part(
            null,
            i % 2 ? 0x302e2c : 0x3a3731,
            x + s * 1.37,
            0.57 + 0.55 * Math.cos(a),
            z + dz + 0.55 * Math.sin(a),
            0.408,
            0.042,
            0.087,
            0,
            0,
            a,
          );
        }
        part(metal, green, x + s * 1.52, 1.185, z + dz, 0.32, 0.085, 1.39);
      }
      for (let j = 0; j < 4; j++)
        part(metal, green, x + s * 1.51, 1.81, z - 2.8 + j * 1.08, 0.07, 1.6, 0.07);
      for (const v of [0, 1])
        part(null, 0x27775d, x + s * 1.52, 1.95, z - 1.17, 0.05, v ? 0.91 : 0.31, v ? 0.31 : 0.91);
      part(null, 0xe85f30, x + s * 1.32, 0.97, z - 3.255, 0.18, 0.35, 0.06);
    }
    // Liftgate and a recessed, dark doorway for the extraction shot.
    part(null, 0x0c1116, x, 1.48, z - 3.18, 2.47, 2.06, 0.05);
    part(metal, ink, x, 0.34, z - 3.36, 2.64, 0.15, 0.56);
    part(null, yellow, x, 0.395, z - 3.65, 2.48, 0.045, 0.04);
    hatch.position.set(x, 2.52, z - 3.24);
    const panel = new T.Mesh(
      new T.BoxGeometry(2.49, 2.06, 0.08),
      new T.MeshStandardMaterial({ color: 0x4e6b60, roughness: 0.64 }),
    );
    panel.position.y = -1.03;
    hatch.add(panel);
    const trim = new T.MeshStandardMaterial({ color: cream });
    for (const width of [0.24, 0.85]) {
      const stripe = new T.Mesh(new T.BoxGeometry(width, 1.09 - width, 0.04), trim);
      stripe.position.set(0, -0.89, -0.05);
      hatch.add(stripe);
    }
    scene.add(hatch);
  }
  // Command truck. The armour and recessed tyres stay inside the original
  // six-by-three metre cover. The north step lines up with the escape route.
  function commandTruck(x, z) {
    const paint = 0x78877f,
      trim = 0x45544f,
      rubber = 0x202425,
      rim = 0xb6bfb1,
      red = 0xb44529;
    const panel = (color, dx, y, dz, w, h, d, rz = 0, rx = 0, tex = metal) =>
      part(tex, color, x + dx, y, z + dz, w, h, d, 0, rz, rx);
    const tyre = (color, dx, y, dz, r, d) => post(null, color, x + dx, y, z + dz, r, d, 0, half);
    panel(rubber, 0, 0.614, 0, 5.54, 0.47, 2.26);
    panel(trim, -0.07, 1.116, 0, 5.68, 0.77, 2.51);
    panel(paint, -0.68, 1.74, 0, 4.36, 1.24, 2.56);
    panel(paint, -0.58, 2.39, 0, 4.39, 0.11, 2.63);
    panel(trim, -1.66, 2.473, 0, 1.23, 0.136, 1.14);
    for (let i = -3; i <= 3; i++) panel(rim, -1.66 + 0.142 * i, 2.548, 0, 0.077, 0.055, 1);
    panel(paint, 2.128, 1.403, 0, 1.38, 0.294, 2.51, -0.098);
    panel(rubber, 1.731, 1.916, 0, 0.174, 1.124, 2.54, 0.514);
    panel(trim, 2.854, 1.142, 0, 0.077, 0.748, 2.57);
    panel(rubber, 2.894, 1.174, 0, 0.049, 0.527, 1.37);
    for (let i = -2; i <= 2; i++) panel(rim, 2.93, 1.168 + 0.089 * i, 0, 0.052, 0.029, 1.36);
    for (const s of [-1, 1]) {
      panel(trim, 2.882 * s, 0.748, 0, 0.229, 0.297, 2.803);
      panel(trim, 0.366, 2.483, s * 1.085, 1.86, 0.159, 0.105);
      panel(glass, 1.809, 1.958, s * 0.579, 0.062, 0.756, 1.046, 0.514);
      panel(glass, 0.99, 1.975, s * 1.292, 0.771, 0.544, 0.043);
      panel(trim, 1.53, 1.664, s * 1.362, 0.095, 0.093, 0.258);
      panel(paint, 1.501, 1.86, s * 1.43, 0.169, 0.36, 0.128);
      panel(rubber, 2.904, 1.197, s * 1.006, 0.074, 0.362, 0.541);
      panel(0xf7e3af, 2.954, 1.24, s * 1.006, 0.026, 0.123, 0.45, 0, 0, null);
      panel(0xf19338, 2.958, 1.094, s * 1.154, 0.03, 0.086, 0.158);
      panel(trim, 2.876, 0.751, s * 0.626, 0.228, 0.863, 0.091);
      panel(rubber, -2.868, 1.591, 0.558 * s, 0.067, 1.535, 1.094);
      panel(paint, -2.933, 1.592, 0.558 * s, 0.087, 1.471, 1.038);
      panel(red, -2.965, 1.253, 1.178 * s, 0.054, 0.334, 0.109);
      panel(glass, -2.984, 1.968, 0.56 * s, 0.021, 0.274, 0.668);
      panel(rim, -2.985, 1.444, 0.168 * s, 0.018, 0.082, 0.176);
      for (const a of [-1.899, 1.873]) {
        panel(trim, a, 1.286, 1.323 * s, 1.1, 0.127, 0.312);
        tyre(rubber, a, 0.566, 1.258 * s, 0.553, 0.386);
        tyre(0x353935, a, 0.566, 1.454 * s, 0.422, 0.029);
        tyre(rim, a, 0.566, 1.471 * s, 0.303, 0.033);
        tyre(trim, a, 0.566, 1.488 * s, 0.229, 0.015);
        for (let i = 0; i < 20; i++) {
          const theta = (i * pi) / 10;
          panel(
            i % 2 ? 0x383835 : 0x292928,
            a + 0.55 * Math.sin(theta),
            0.567 + 0.55 * Math.cos(theta),
            1.286 * s,
            0.102,
            0.039,
            0.367,
            -theta,
            0,
            null,
          );
          if (i % 2) continue;
          tyre(
            rim,
            a + 0.17 * Math.sin(theta),
            0.566 + 0.17 * Math.cos(theta),
            1.498 * s,
            0.021,
            0.004,
          );
        }
        for (const t of [-1, 1])
          panel(trim, a + t * 0.585, 1.137, 1.327 * s, 0.491, 0.126, 0.307, -t * 0.66);
        groundShade(x + a, z + 1.217 * s, 0.711);
      }
      panel(trim, -0.186, 0.605, 1.313 * s, 1.693, 0.113, 0.365);
      panel(rim, -0.191, 0.676, 1.47 * s, 1.476, 0.034, 0.038);
      panel(rubber, -0.175, 1.576, 1.288 * s, 1.207, 1.53, 0.084);
      panel(paint, -0.175, 1.576, 1.346 * s, 1.139, 1.449, 0.074);
      panel(trim, -0.175, 1.992, 1.394 * s, 1.006, 0.354, 0.049);
      panel(glass, -0.175, 1.992, 1.424 * s, 0.86, 0.205, 0.037);
      panel(red, -0.175, 1.734, 1.39 * s, 1.14, 0.074, 0.033);
      panel(red, -1.808, 1.734, 1.293 * s, 2.03, 0.074, 0.049);
      panel(red, 1.125, 1.734, 1.293 * s, 1.336, 0.074, 0.049);
      panel(rim, -0.539, 1.515, 1.411 * s, 0.229, 0.057, 0.095);
      for (const y of [1.11, 2.161]) panel(rim, 0.394, y, 1.423 * s, 0.162, 0.111, 0.087);
      sign('K   07', x - 1.804, 1.994, z + 1.293 * s, 0.793, 0.314, '#343a35', s === 1 ? 0 : pi);
      for (let i = 0; i < 9; i++)
        panel(trim, -2.294 + i * 0.127, 1.507, s * 1.295, 0.074, 0.174, 0.04, -0.31);
    }
  }
  plan.blocks.forEach(([x, z, w, d, h, kind], i) => {
    if (kind === 0 && z === 27) return pallet(x, z, w, h, d);
    if (kind === 1) return outpost(x, z, w, d, h, i);
    if (kind === 2 && x === -24 && z === 12) return commandTruck(x, z);
    if (kind === 2) return freight(x, z, w, d, h, i);
    if (kind === 5) return transport(x, z);
    if (kind === 6) return tower(x, z, w, d, h);
    if (kind === 3 || kind === 8) return; // Movable batches in demolition.js.
    part(wall, kind === 4 ? 0xe0c298 : 0xb4a991, x, h / 2, z, w, h, d);
    part(wall, pale, x, h, z, w + 0.1, 0.14, d + 0.11);
    if (kind === 0) {
      const y = x === -6 ? 0.265 : h - 0.275;
      sign('', x, y, z + d / 2 + 0.014, 2.92, 0.238, '#27292a');
      for (const side of [-1, 1]) {
        part(metal, ink, x + side * (w * 0.5 - 0.25), 0.065, z + d / 2, 0.245, 0.115, 0.062);
        part(
          metal,
          0xb5ad92,
          x + side * (w * 0.5 - 0.25),
          0.642,
          z + d / 2 + 0.01,
          0.068,
          0.92,
          0.038,
        );
      }
    }
    if (kind === 7) {
      for (let j = -Math.max(w, d) / 2; j < Math.max(w, d) / 2; j += 5)
        part(wall, 0x847563, x + (w > d ? j : 0), 1.45, z + (w > d ? 0 : j), 1.26, 3.23, 1.26);
    }
  });

  // A recognizable sawtooth roof and two tall ventilators frame the entrance.
  for (const s of [-1, 1]) {
    part(roof, 0x627b77, s * 3.86, 5.91, -30, 8.12, 0.23, 14.7, 0, -s * 0.24);
    part(roof, 0x946346, s * 3.8, 5.84, -23.1, 8.11, 0.36, 0.28, 0, -s * 0.24);
    for (const z of [-36, -29, -23.5]) {
      part(metal, ink, s * 6.59, 2.55, z, 0.18, 5.08, 0.16);
      if (s === 1) part(metal, green, 0, 4.91, z, 13.6, 0.17, 0.16);
    }
    for (let i = 0; i < 4; i++) part(roof, 0x47756f, s * 6.81, 4.64, -25 - i * 3, 0.16, 0.29, 2.25);
    for (const x of [4.12, 6.85]) part(metal, 0x386665, s * x, 2.6, -23.13, 0.24, 5.2, 0.22);
    for (let i = 0; i < 10; i++)
      part(null, i % 2 ? yellow : ink, s * 4.13, 0.15 + i * 0.29, -22.99, 0.26, 0.28, 0.06);
    part(null, 0xfde3a4, s * 3.4, 4.65, -30, 1.64, 0.07, 0.29);
    part(roof, green, s * 5.57, 2.36, -23.16, 2.48, 4.64, 0.16);
  }
  part(roof, 0x394f50, 0, 5.12, -23.35, 14.6, 1.16, 0.59);
  part(roof, 0xb16d45, 0, 6.04, -23.47, 7.6, 1.22, 0.32);
  sign('03   转运仓', 0, 5.28, -23, 6.5, 1.16, '#813c20');
  sign('03', 0.23, 2.86, -36.07, 2.63, 1.99, '#644f3e');
  // The service entrance is the gap between the two rear wall sections.
  part(wall, 0xdec196, -3.9, 4.1, -36.5, 3.4, 1.8, 0.6);
  for (const s of [-1, 1]) {
    part(metal, green, -3.9 + s * 1.71, 1.7, -36.5, 0.17, 3.4, 0.81);
    for (let j = 0; j < 8; j++)
      part(null, j % 2 ? yellow : dark, -3.9 + s * 1.71, 0.16 + j * 0.32, -36.5, 0.18, 0.31, 0.839);
  }
  sign('检 修 通 道', -3.91, 3.8, -36.14, 3, 0.79, '#296052');
  sign('←  西侧检修道', -5.36, 0.799, 27.57, 3.28, 0.598, '#23565a');
  sign('检修道　↑', -18, 2.8, 28.08, 5, 1.02, '#23565a');
  for (const z of [-36.55, -23.47]) {
    for (let j = 0; j < 13; j++) {
      const h = 1.91 - Math.abs(j - 6) * 0.25;
      part(roof, 0x687b73, (j - 6) * 1.07, 4.87 + h * 0.5, z, 1.09, h, 0.24);
    }
  }
  // The bridge crane spans the eastern stackyard. Supports sit on cargo footprints.
  for (const z of [10, -14]) {
    for (const s of [-1, 1]) {
      part(metal, orange, 15 + s * 0.66, 5.29, z, 0.29, 10.58, 0.38);
      part(metal, orange, 15 + s * 0.67, 8.8, z + s, 0.32, 3.75, 0.4, 0, 0, s * 0.64);
    }
    part(metal, dark, 15, 9.73, z, 2.84, 0.33, 2.31);
  }
  for (const s of [-1, 1]) {
    part(metal, orange, 15 + s * 0.75, 10.63, -2, 0.54, 1.32, 32);
    part(metal, pale, 15 + s * 0.75, 11.4, -2, 0.62, 0.18, 32);
  }
  for (const z of [-17, 13]) {
    part(metal, orange, 15, 10.76, z, 3.43, 1.16, 0.3);
    for (const dx of [-1.32, 1.32]) part(null, cream, 15 + dx, 10.84, z + 0.2, 0.38, 0.48, 0.17);
  }
  part(roof, yellow, 14, 9.35, 5, 2.89, 1.24, 2.88);
  part(null, glass, 14, 9.43, 5, 3, 0.69, 2.96);
  for (const x of [14.84, 15.16]) post(metal, ink, x, 7.2, -5, 0.034, 5.7);
  part(metal, yellow, 15, 4.41, -5, 1.11, 0.47, 0.84);
  sign('', 15, 4.43, -4.56, 0.92, 0.31, '#302b21');
  for (const side of [-1, 1]) {
    part(metal, ink, 14 + side * 0.89, 9.43, 6.52, 0.09, 1.02, 0.096);
    part(metal, ink, 14 + side * 1.44, 9.43, 6.5, 0.14, 1.15, 0.12);
    part(metal, ink, 15 + side * 0.51, 4.43, -5, 0.1, 0.62, 0.91);
  }
  for (let k = 0; k < 7; k++) {
    const theta = k * 0.55;
    part(
      metal,
      ink,
      15 - 0.16 * Math.cos(theta),
      3.95 - 0.16 * Math.sin(theta),
      -5,
      0.086,
      0.13,
      0.088,
      0,
      -theta,
    );
  }
  // Cable runs, sodium lights, and distant industrial silhouettes.
  for (const side of [-1, 1]) {
    const x = side * 32.75;
    for (let z = -39; z <= 39; z += 13) {
      post(wood, 0x705340, x, 4.15, z, 0.118, 8.3);
      part(wood, dark, x, 7.92, z, 2.68, 0.119, 0.13);
      for (const dx of [-0.94, 0.94]) wire([x + dx, 8, z], [x + dx, 8, z + 13], 1.53);
    }
    for (let j = 0; j < 5; j++) {
      const tx = side * (9 + j * 4.35),
        tz = -49 - rnd() * 6,
        h = 8 + rnd() * 6;
      post(metal, j % 2 ? 0xc69f7a : 0x758788, tx, h / 2, tz, 2.08, h);
      for (let i = 0; i <= 5; i++) post(metal, dark, tx, h * (0.04 + i * 0.19), tz, 2.12, 0.131);
      post(roof, pale, tx, h, tz, 2.25, 0.21);
    }
  }
  // Layered sandstone outcrops, broken ridges and scree along the perimeter.
  canyon(scene, maps);
  for (let i = 0; i < 730; i++) {
    const x = (rnd() - 0.5) * 64,
      z = (rnd() - 0.5) * 83;
    if (Math.abs(x) < 3.46 || (z < -23 && Math.abs(x) < 7)) continue;
    const r = 0.041 + rnd() ** 3 * 0.26;
    if (Math.abs(x + 24) < 3.23 && Math.abs(z - 12) < 1.66) continue;
    part(
      null,
      i % 2 ? 0x967453 : 0xae9066,
      x,
      0.006,
      z,
      r,
      0.54 * r,
      r,
      rnd() * pi,
      0.14,
      0,
      stone,
    );
    groundShade(x - 0.38 * r, z + 0.19 * r, 2.14 * r + 0.1);
    if (i % 3) continue;
    groundShade(x + 0.14, z + 0.1, 0.38);
    for (let j = 0; j < 8; j++)
      part(
        null,
        j % 2 ? 0x8b8e48 : 0xbfb275,
        x + 0.42 * rnd(),
        0.001,
        z + 0.25 * rnd(),
        0.013,
        0.16 + rnd() * 0.22,
        0.18,
        j,
        0.8 - rnd() * 1.6,
        0,
        grass,
      );
  }
  // Sparse desert palms beyond the road and in the walled courtyards.

  for (const [x, z] of [
    [-23, 26],
    [-15, 17],
    [-23, 4],
    [-16, -18],
    [26, 23],
    [30, 6],
    [31, -13],
    [-26, -25],
    [13, -35],
    [27, -37],
  ]) {
    const h = 4.75 + rnd() * 3;
    post(wood, 0x907450, x, h / 2, z, 0.145, h);
    groundShade(x, z, 0.64);
    for (let j = 0; j < 10; j++)
      post(wood, 0x6b5338, x, h - 0.11 - j * 0.16, z, 0.18 - 0.003 * j, 0.077);
    for (let j = 0; j < 18; j++) {
      const a = j * 2.4,
        l = 1.2 + rnd() * 0.69;
      part(
        null,
        [0x687a48, 0x707432, 0x979448][j % 3],
        x,
        h,
        z,
        l,
        l,
        l * 1.24,
        a,
        0,
        -0.75 + j * 0.073 + rnd() * 0.19,
        leaf,
      );
    }
  }
  // A continuous service-route colour, including both sides of the
  // warehouse. The signs and fixtures stay on the solid footprints.
  const service = 0x337d81;
  sign('南门  01    ←', -29.5, 2.05, 42.31, 4.55, 0.94, '#315351', pi);
  sign('03    /    检 修 门   →', -30, 2.05, -42.28, 4.45, 0.92, '#245957');
  sign('03    检修门', -3.88, 3.84, -36.86, 3, 0.73, '#205f62', pi);
  sign('南 门 接 应    01', 0.1, 2.15, 42.25, 5.2, 0.92, '#295b4d', pi);
  sign('货箱区  B', 10.7, 1.5, 11.62, 3.05, 0.77, '#87442c');
  for (const z of [-30, -15, 0, 15, 30]) {
    part(metal, service, -32.43, 1.28, z, 0.069, 1.16, 2.84);
    for (const offset of [-0.46, 0.46]) {
      for (const sign of [-1, 1])
        part(
          null,
          cream,
          -32.38,
          1.3 + 0.17 * sign,
          z + offset,
          0.06,
          0.09,
          0.54,
          0,
          0,
          -0.76 * sign,
        );
    }
    for (const dx of [-0.35, 0.35])
      part(null, 0xebb663, -29.5 + dx, 0.012, z, 0.11, 0.014, 0.86, dx > 0 ? -0.92 : 0.92);
  }
  // Guard rails, pulley cables and an enclosed maintenance gantry on the crane.
  for (const x of [14.2, 15.8]) {
    for (const y of [11.85, 12.26]) part(metal, dark, x, y, -2, 0.063, 0.064, 32);
    for (let z = -18; z <= 14; z += 2) post(metal, orange, x, 11.9, z, 0.035, 0.95);
  }
  // Cargo bay details above head level or flush against the loading walls.
  for (const side of [-1, 1]) {
    part(metal, service, side * 6.67, 0.64, -30, 0.052, 0.68, 12.32);
    part(metal, cream, side * 6.62, 1.05, -30, 0.04, 0.068, 12.32);
    for (const z of [-34.2, -30, -25.8]) {
      part(metal, ink, side * 3.85, 4.77, z, 2.05, 0.095, 0.51);
      part(null, 0xf7e3af, side * 3.85, 4.7, z, 1.98, 0.08, 0.38);
      for (const offset of [-0.75, 0.75])
        post(metal, dark, side * 3.85 + offset, 5.29, z, 0.022, 0.98);
    }
    part(metal, ink, side * 6.22, 4.25, -30, 0.11, 0.14, 12);
    for (const z of [-35, -32, -29, -26])
      part(metal, cream, side * 6.44, 4.21, z, 0.48, 0.08, 0.14);
  }
  part(metal, green, 2.5, 0.63, -36.14, 8.35, 0.72, 0.09);
  part(null, yellow, 2.5, 1.08, -36.13, 8.35, 0.07, 0.07);
  for (const x of [-5.35, -2.43]) {
    part(null, ink, x, 1.62, -36.02, 0.18, 3.15, 0.14);
    part(null, cream, x, 1.95, -35.93, 0.11, 0.59, 0.06);
  }
  // Faded parking lines and worn steel trench drains mark the loading apron.
  for (const z of [-22.25, 22.7]) {
    for (let j = -7; j <= 7; j++) {
      part(metal, ink, 0.43 * j, 0.009, z, 0.39, 0.009, 0.21);
      for (const dz of [-0.07, 0, 0.07])
        part(metal, 0x6f6b58, 0.43 * j, 0.015, z + dz, 0.37, 0.009, 0.026);
    }
    for (const side of [-1, 1])
      part(null, 0xe2bb78, side * 1.95, 0.008, z + 1.08, 2.35, 0.009, 0.092);
  }
  // Bolted steel loading apron across the southern gate.
  for (let col = -2; col <= 2; col++) {
    for (let row = 0; row < 3; row++) {
      const x = col * 1.63,
        z = 30.8 + row * 1.63;
      part(metal, (col + row) % 2 ? 0x929993 : 0x858f90, x, 0.002, z, 1.619, 0.016, 1.618);
      for (const side of [-1, 1]) {
        part(metal, 0x454a43, x + side * 0.767, 0.012, z, 0.024, 0.005, 1.594);
        for (const v of [-0.683, 0, 0.683]) {
          part(null, 0x4d514a, x + side * 0.706, 0.012, z + v, 0.037, 0.009, 0.037);
        }
      }
      if (col === -2 || col === 2) {
        for (let i = -4; i <= 4; i++)
          part(metal, i % 2 ? yellow : ink, x, 0.012, z + i * 0.175, 0.117, 0.01, 0.167, 0, 0, 0);
      }
    }
  }
  dressYard(kit, plan);
  flush(
    new Map([
      [cover, canvasCloth],
      [grass, windMaterial(time, false)],
      [leaf, windMaterial(time, true)],
    ]),
    new Map([
      [grass, (i) => i % 2 === 0],
      [leaf, (i) => i % 2 === 0 || i % 18 === 17],
      [stone, (_, m) => Math.hypot(m.elements[0], m.elements[1], m.elements[2]) > 0.092],
    ]),
  );
  const halo = new T.Mesh(
    new T.RingGeometry(4.32, 4.5, 72).rotateX(-half),
    new T.MeshBasicMaterial({
      color: 0x70edd5,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    }),
  );
  halo.position.set(0, 0.025, plan.exit);
  halo.visible = false;
  scene.add(halo);
  return { ring: halo, hatch, time };
}
