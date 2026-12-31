import * as T from './three.js';
import { roadHalf, roadX, bypassX } from './frontier-route.js';

// All static structures cast onto a single map in world metres. The car and
// party supply their own moving contacts, so there is no moving shadow atlas.
export function terrain(root, maps, owned, time) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 2304;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(4, 0, 0, 4, 256, 0);
  const shadow = new T.CanvasTexture(canvas);
  shadow.flipY = false;
  owned.push(shadow);
  function shade(x, z, w, d, h = 0, alpha = 0.63) {
    const l = x - w / 2,
      r = x + w / 2,
      n = z - d / 2,
      s = z + d / 2;
    const dx = -h * 0.84,
      dz = h * 0.55;
    ctx.fillStyle = 'rgb(14, 17, 21)';
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.moveTo(l, n);
    ctx.lineTo(r, n);
    ctx.lineTo(r, s);
    ctx.lineTo(r + dx, s + dz);
    ctx.lineTo(l + dx, s + dz);
    ctx.lineTo(l + dx, n + dz);
    ctx.closePath();
    ctx.fill();
    ctx.globalAlpha = alpha * 0.5;
    ctx.fillRect(l - 0.2, n - 0.2, w + 0.4, d + 0.4);
  }
  function shadowLine(x1, z1, y1, x2, z2, y2, w, a = 0.68) {
    ctx.globalAlpha = a;
    ctx.strokeStyle = '#151c22';
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(x1 - 0.84 * y1, z1 + 0.55 * y1);
    ctx.lineTo(x2 - 0.84 * y2, z2 + 0.55 * y2);
    ctx.stroke();
  }
  const air = 0xe5d2bc;
  // Three octaves of a low-frequency tile keep the cloud edges stable.
  const noise = new Uint8Array(64 * 64);
  let seed = 127;
  for (let j = 0; j < noise.length; j++) {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    noise[j] = seed >>> 24;
  }
  const clouds = new T.DataTexture(noise, 64, 64, T.RedFormat);
  clouds.wrapS = clouds.wrapT = T.RepeatWrapping;
  clouds.magFilter = T.LinearFilter;
  clouds.generateMipmaps = true;
  clouds.minFilter = T.LinearMipmapLinearFilter;
  clouds.needsUpdate = true;
  owned.push(clouds);
  const sky = new T.Mesh(
    new T.SphereGeometry(172, 44, 22),
    new T.MeshBasicMaterial({
      map: maps.goegap ?? null,
      side: T.BackSide,
      fog: false,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  sky.name = 'FrontierSky';
  sky.material.onBeforeCompile = (sh) => {
    sh.vertexShader =
      'varying vec3 look;\n' +
      sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nlook=position;');
    sh.uniforms.cloudNoise = { value: clouds };
    sh.fragmentShader =
      'uniform sampler2D cloudNoise; varying vec3 look;\n' +
      sh.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #include <map_fragment>
      vec3 d=normalize(look);
      float face=max(0.,dot(d,normalize(vec3(.84,.85,-.55))));
      vec3 blue=mix(vec3(.72,.69,.59),vec3(.044,.235,.47),smoothstep(.0,.35,d.y));
      vec3 sky=mix(blue,diffuseColor.rgb,.28);
      vec2 uv=d.xz*.044/(.13+max(0.,d.y));
      float wisps=texture2D(cloudNoise,uv).r*.61+texture2D(cloudNoise,uv*2.53).r*.27
        +texture2D(cloudNoise,uv*6.77).r*.12;
      sky=mix(sky,vec3(.96,.90,.82),smoothstep(.47,.74,wisps)*.68);
      sky=mix(vec3(.81,.69,.56),sky,smoothstep(-.08,.25,d.y));
      diffuseColor.rgb=sky+vec3(1.,.74,.42)*(.31*pow(face,9.)+.82*pow(face,120.)+1.2*smoothstep(.9995,.9999,face));
    `,
      );
  };
  sky.scale.y = 0.82;
  sky.renderOrder = 10;
  root.add(sky);

  // The road coordinate is signed lateral distance, independent of bends.
  // World-space dirt, painted edges, tar repairs and rubber all survive turns.
  const road = new T.MeshLambertMaterial({ map: maps.gravelly_sand ?? null, color: 0xffffff });
  road.onBeforeCompile = (sh) => {
    sh.uniforms.stone = { value: maps.rocks_ground_08 ?? null };
    sh.uniforms.shadeMap = { value: shadow };
    sh.vertexShader =
      'attribute float service; varying float sideRoad; varying vec2 metre,planar;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\nmetre=uv;planar=position.xz;sideRoad=service;',
      );
    sh.fragmentShader =
      'uniform sampler2D stone,shadeMap; varying float sideRoad; varying vec2 metre,planar;\n' +
      sh.fragmentShader.replace(
        '#include <map_fragment>',
        `
      vec2 world=planar;
      float s=metre.y, x=abs(metre.x);
      vec3 dust=vec3(.53,.36,.22), grit=vec3(.27,.25,.24);
      float macro=.45;
      #ifdef USE_MAP
        dust=texture2D(map,world*.188).rgb;
        grit=texture2D(stone,world*.224).rgb;
        macro=texture2D(map,world*.029).r;
      #endif
      float detail=grit.g;
      float wear=smoothstep(.025,.32,detail);
      float hub=smoothstep(310.,341.,s)*(1.-smoothstep(473.,497.,s));
      vec3 desert=mix(dust,grit*1.21,smoothstep(.1,.5,macro)*.54);
      desert*=mix(vec3(1.49,1.24,.92),vec3(1.36,.87,.61),hub)*(.84+macro*.47);
      vec3 tar=mix(vec3(.082,.09,.101),grit*.64,.29);
      float repair=1.-smoothstep(.018,.075,abs(fract(s*.118+.007*wear)-.5));
      float aa=clamp(fwidth(x),.008,.21);
      float tire=min(abs(x-1.44),abs(x-3.26));
      float tread=1.-smoothstep(.08,.49,tire);
      tar*=(.79+macro*.58)*(.99-.19*tread-.052*repair);
      float bridge=smoothstep(116.,118.,s)*(1.-smoothstep(183.,185.,s));
      float join=abs(fract((s-118.)/8.)-.5);
      float seam=1.-smoothstep(.004,.016+fwidth(s)*.043,join);
      tar=mix(tar,(tar*vec3(1.24,1.19,1.09)+.046)*(1.-.41*seam),bridge);
      float edge=1.-smoothstep(.076-aa,.076+aa,abs(x-4.18));
      float dash=1.-smoothstep(.21,.23+min(.12,fwidth(s)*.08),abs(fract(.125*s)-.5));
      float stripe=1.-smoothstep(.082-aa,.082+aa,x);
      float line=1.-smoothstep(.049-aa,.049+aa,abs(x-.145));
      float centre=mix(stripe*dash,line,max(hub,bridge));
      tar=mix(tar,vec3(.9,.64,.16),centre*(.51+.44*wear));
      tar=mix(tar,vec3(.85,.82,.74),edge*(.46+.44*wear));
      float verge=smoothstep(3.92,5.95,x+.34*(macro-.29));
      tar=mix(tar,desert*.94,verge*.51*(1.-bridge));
      float margin=mix(5.15,6.66,bridge);
      float edgeCut=1.-smoothstep(margin-.18,margin+.22,x+.41*(detail-.2)*(1.-bridge));
      vec3 base=mix(desert,tar,edgeCut);
      // Concrete turning aprons at the outpost, relay and north customs area.
      float bay=min(abs(s-536.)-20.,min(abs(s-291.)-11.,s-36.));
      float ramp=(1.-smoothstep(-.38,.38,bay+.48*macro))*smoothstep(4.47,5.4,x);
      vec2 slab=abs(fract(world*.28)-.5);
      float crack=smoothstep(.49,.5,max(slab.x,slab.y))*(1.-smoothstep(.03,.16,fwidth(s)));
      float slot=abs(fract(s/3.14)-.5);
      float park=(1.-smoothstep(.008,.026,slot))*smoothstep(8.2,8.4,x)*(1.-smoothstep(12.8,13.,x));
      vec3 cement=(vec3(.171,.164,.154)+grit*.28+dust*.15)*(1.-.19*crack);
      cement+=vec3(.36,.29,.14)*park*wear;
      base=mix(base,cement,ramp);
      // Concrete service lane with worn wheel paths and green guide paint.
      float lane=abs(metre.x-sideRoad);
      float fork=(1.-smoothstep(2.55,3.09,lane+.32*detail))*smoothstep(2.1,5.6,sideRoad);
      float rut=1.-smoothstep(.13,.49,abs(lane-.96));
      vec3 track=(cement*vec3(.72,.85,.85)+.31*dust)*(1.-rut*.29);
      track=mix(track,vec3(.17,.68,.55),wear*(1.-smoothstep(.06,.11+aa,abs(lane-2.32))));
      base=mix(base,track,fork);
      float bars=min(abs(s-18.7),abs(s-497.));
      float stop=(1.-smoothstep(.11,.14+aa,bars))*(1.-smoothstep(4.,4.1,x));
      base=mix(base,vec3(.76,.73,.63),stop*wear*.68);
      float shadow=texture2D(shadeMap,vec2(.5+world.x/128.,s/576.)).r;
      base*=mix(vec3(.18,.25,.34),vec3(1.),shadow);
      diffuseColor.rgb*=base;
    `,
      );
  };

  function surface(position, uv, color, index, material, name) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(position, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    if (material === road) {
      const service = [];
      for (let i = 1; i < uv.length; i += 2) service.push(bypassX(uv[i]) - roadX(uv[i]));
      g.setAttribute('service', new T.Float32BufferAttribute(service, 1));
    }
    if (color) g.setAttribute('color', new T.Float32BufferAttribute(color, 3));
    g.setIndex(index);
    g.computeVertexNormals();
    const mesh = new T.Mesh(g, material);
    mesh.name = name;
    root.add(mesh);
  }
  const cliff = new T.MeshLambertMaterial({
    map: maps.rocks_ground_08 ?? null,
    vertexColors: true,
    side: T.DoubleSide,
  });
  cliff.onBeforeCompile = (sh) => {
    sh.vertexShader =
      'varying vec3 cliffP, cliffN;\n' +
      sh.vertexShader.replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\ncliffP=position;cliffN=normal;',
      );
    sh.fragmentShader =
      'varying vec3 cliffP,cliffN;\n' +
      sh.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #ifdef USE_MAP
        vec3 weight=pow(abs(cliffN),vec3(4.));
        weight/=max(.0001,weight.x+weight.y+weight.z);
        vec3 p=cliffP*.127;
        vec3 mineral=weight.x*texture2D(map,p.zy).rgb+weight.y*texture2D(map,p.xz).rgb
          +weight.z*texture2D(map,p.xy).rgb;
        diffuseColor.rgb*=mineral;
      #endif
    `,
      );
  };
  const tint = new T.Color();
  const ridgeShadow = [];
  // Build individual culling sectors. The inner scarp follows the physical
  // boundary, and two continuous ridgelines hide the edge of the playable map.
  for (let sector = 0; sector < 7; sector++) {
    const first = sector * 82,
      last = first + 82;
    const p = [],
      uv = [],
      indices = [];
    for (let z = first; z <= last; z++) {
      const cx = roadX(z),
        width = z >= 118 && z <= 183 ? 6.92 : roadHalf(z) + 1.5;
      p.push(cx - width, 0, z, cx + width, 0, z);
      uv.push(-width, z, width, z);
      const i = (z - first) * 2;
      if (i) indices.push(i - 2, i, i - 1, i - 1, i, i + 1);
    }
    surface(p, uv, null, indices, road, 'Road');
    const vertices = [],
      colors = [],
      coords = [],
      faces = [];
    for (const sign of [-1, 1]) {
      for (let z = first; z <= last; z++) {
        const b = z * 0.1 + sign * 23;
        const canyon =
          T.MathUtils.smoothstep(z, 320, 375) * (1 - T.MathUtils.smoothstep(z, 451, 492));
        const cliffNoise =
          0.48 * Math.sin(0.79 * b) + 0.3 * Math.cos(2.12 * b) + 0.13 * Math.sin(5.4 * b);
        const shelf = T.MathUtils.smoothstep(cliffNoise, -0.42, 0.35);
        const ridge = 3 + 3.4 * shelf + Math.abs(Math.sin(b * 1.5)) + canyon * (11 + 15 * shelf);
        const offset = roadHalf(z) + 0.05 + 0.39 * Math.sin(b * 2.5) ** 2;
        const start = vertices.length / 3;
        let row = 0;
        for (const [out, level, c] of [
          [0, -0.06, 0x9e8069],
          [1, 0.055, 0xf3cf9f],
          [3, 0.18, 0xeab880],
          [4, 0.2, 0xb46740],
          [4.7, 0.39, 0xdf8357],
          [5.1, 0.42, 0x985836],
          [5.65, 0.44, 0xf0ae74],
          [6.1, 0.73, 0xd58861],
          [6.4, 0.76, 0x995033],
          [7.1, 0.82, 0xeeaf77],
          [7.8, 1, 0xefac74],
          [11, 1.03, 0xffcf99],
          [23, 0.43, 0xb97c5b],
          [39, 1.25, 0xce9870],
          [53, 2.03, 0xe7bd9a],
          [87, 1.58, 0xceb294],
        ]) {
          const outer = out >= 23;
          const rock = Math.sin(b * 5.7 + row * 0.83) * 0.28 + Math.sin(b * 16.2) * 0.11;
          const rise = outer
            ? 8.7 + 3.4 * Math.cos(b * 0.56) + 2.6 * Math.sin(1.45 * b) + 0.72 * Math.sin(8.7 * b)
            : ridge;
          const bay =
            z +
            Math.min(1, out * 0.055) *
              (3 * Math.sin(out * 0.52 + sign) + out * 0.109 + 2.4 * Math.sin(b));
          const river =
            T.MathUtils.smoothstep(bay, 105, 120) * (1 - T.MathUtils.smoothstep(bay, 181, 196));
          const x =
            roadX(z) + sign * (offset + out * (1 + 0.13 * Math.cos(b * 1.27)) + (row ? rock : 0));
          const y =
            row === 0
              ? -0.28
              : (level * rise + rock * 0.91) * (1 - river) - river * 5.5 - (out > 80 ? 27 : 0);
          vertices.push(x, y, z);
          if (row === 10 && sign === 1 && z >= 340 && z <= 489)
            ridgeShadow.push([x - 0.84 * y, z + 0.55 * y]);
          coords.push(z * 0.135 + sign * 0.23, (y + out * 0.78) * 0.148);
          tint.set(c).multiplyScalar((0.86 + 0.37 * shelf + rock * 0.24) * (outer ? 1.22 : 1.65));
          colors.push(tint.r, tint.g, tint.b);
          if (row && z !== first) {
            const v = start + row;
            faces.push(v - 17, v - 1, v - 16, v - 16, v - 1, v);
          }
          row++;
        }
      }
    }
    surface(vertices, coords, colors, faces, cliff, 'Escarpment');
  }
  ctx.beginPath();
  ctx.moveTo(63, 340);
  for (const [x, z] of ridgeShadow) ctx.lineTo(x, z);
  ctx.lineTo(63, 490);
  ctx.closePath();
  ctx.fillStyle = '#142634';
  ctx.globalAlpha = 0.53;
  ctx.fill();
  // Close both ends beyond the stop lines, including the reverse camera.
  for (const side of [-1, 1]) {
    const p = [],
      uv = [],
      index = [],
      color = [];
    for (let x = -91; x <= 91; x++) {
      const height = 12 + 5 * Math.sin(0.13 * x) + 2 * Math.sin(0.29 * x) + Math.cos(x);
      const start = p.length / 3;
      for (let j = 0; j < 5; j++) {
        const distance =
          [0, 5, 10, 17, 38][j] + 0.72 * Math.sin(0.25 * x) + 0.31 * Math.cos(2 * x + j);
        p.push(
          x,
          [-1, 0.16, 0.6, 0.94, 0.7][j] * height,
          (side === 1 ? 560 : -12) + side * distance,
        );
        tint.set([0xb88554, 0xdcb375, 0x995334, 0xd69468, 0xb77752][j]).multiplyScalar(1.7);
        color.push(tint.r, tint.g, tint.b);
        uv.push(x * 0.11, j * 0.3);
        const v = start + j;
        if (x > -91 && j) index.push(v - 6, v - 5, v - 1, v - 1, v - 5, v);
      }
    }
    surface(p, uv, color, index, cliff, 'Terminus');
  }
  const water = new T.Mesh(
    new T.PlaneGeometry(320, 97),
    new T.MeshBasicMaterial({
      map: maps.rocks_ground_08 ?? null,
      fog: true,
    }),
  );
  water.name = 'TidalChannel';
  water.rotation.x = -Math.PI / 2;
  water.position.set(10, -3.7, 150);
  water.material.onBeforeCompile = (sh) => {
    sh.uniforms.tide = time;
    sh.fragmentShader =
      'uniform float tide;\n' +
      sh.fragmentShader.replace(
        '#include <map_fragment>',
        `
      float wave=.3, glint=.32, shore=0.;
      #ifdef USE_MAP
        vec2 p=vMapUv*vec2(5.,2.6);
        wave=texture2D(map,p+vec2(tide*.003,tide*.009)).g;
        glint=texture2D(map,p*vec2(1.5,4.7)+vec2(.043*tide,-.019*tide)).r;
        shore=smoothstep(.24,.34,abs(vMapUv.y-.5));
      #endif
      diffuseColor.rgb=mix(vec3(.012,.088,.134),vec3(.15,.37,.39),wave+shore*.54);
      diffuseColor.rgb+=vec3(.76,.83,.91)*smoothstep(.246,.463,glint+wave*.27)*.26;
    `,
      );
  };
  root.add(water);
  return { sky, air, shade, shadowLine };
}
