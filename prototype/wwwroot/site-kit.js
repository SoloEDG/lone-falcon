import * as T from './three.js';
import { mergeGeometries } from './addons/utils/BufferGeometryUtils.js';

// Shared metre-based surfaces and instanced prop batches.
export function siteKit(scene, maps, workshop = false, detail = null) {
  let seed = 1712;
  function rnd() {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const pi = Math.PI,
    half = pi / 2,
    ink = 0x373532,
    glass = 0x34454a,
    green = 0x567d78,
    rust = 0x9b6943,
    cream = 0xffeed7,
    sand = 0xffdeaa,
    grey = 0x968571;
  const wall = 'cracked_concrete_wall',
    metal = 'rusty_metal_02_diff',
    roof = 'corrugated_iron_diff',
    wood = 'worn_planks_diff';
  const cube = new T.BoxGeometry(),
    pipe = new T.CylinderGeometry(1, 1, 1, workshop ? 10 : 7),
    drum = new T.CylinderGeometry(1, 1, 1, 20),
    stone = new T.IcosahedronGeometry(1, 0);
  const batches = new Map(),
    temp = new T.Object3D();
  // Project texture coordinates in metres before instancing so tall walls and narrow trim use the same texel density.
  function part(tex, c, x, y, z, w, h, d, ry = 0, rz = 0, rx = 0, g = cube) {
    if (c === glass) tex = 'glazing';
    const key = (tex || 'plain') + g.uuid;
    if (!batches.has(key)) batches.set(key, { g, tex, parts: [] });
    temp.position.set(x, y, z);
    temp.scale.set(w, h, d);
    temp.rotation.set(rx, ry, rz, 'YXZ');
    temp.updateMatrix();
    const tint = new T.Color(c);
    if (!workshop) {
      if (tex === wall) {
        if (h > 3 && z < -22 && Math.abs(x) < 8) tint.multiplyScalar(0.78);
        tint.lerp(new T.Color(0xb8ae98), 0.13);
      }
      if (c === glass) tint.set(0x304550);
      if (c === 0xf7e3af || c === 0xfde3a4) tint.multiplyScalar(3.4);
      if (c === 0x27775d) tint.set(0x147570);
    }

    // Tint the sheltered fixtures once, without a point light on every street fragment.
    if (workshop && x > 7.5 && x < 12.5 && Math.abs(z) < 4 && y < 3.7) {
      const lamp = Math.max(0, 1 - Math.hypot(x - 9.2, y - 2.3, z - 1) / 3.8);
      tint.r *= 0.79 + 2.8 * lamp;
      tint.g *= 0.83 + 1.6 * lamp;
      tint.b *= 0.92 + 0.62 * lamp;
    }
    // The yard atlas covers 104 m. Thin trim can alias in that atlas even
    // when clearly visible to the eye at the edge of a window.
    const casts =
      workshop ||
      (y + h / 2 > 0.08 && ((w > 0.075 && d > 0.075) || (h > 0.075 && Math.max(w, d) > 0.075)));
    batches.get(key).parts.push([temp.matrix.clone(), tint, casts]);
  }
  function post(tex, c, x, y, z, r, h, rz = 0, rx = 0) {
    part(tex, c, x, y, z, r, h, r, 0, rz, rx, r > 0.22 ? drum : pipe);
  }
  function surface(tex, instanced = false) {
    if (tex === 'glazing') {
      // One opaque batch for all the backed panes. The near-horizon reflection
      // moves with the viewer, dust accumulates against the bottom sash.
      const glassMat = new T.MeshStandardMaterial({
        envMap: maps.reflection,
        envMapIntensity: 1.32,
        metalness: 0.47,
        roughness: 0.21,
        map: maps.cracked_concrete_wall,
      });
      glassMat.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader
          .replace(
            '#include <map_fragment>',
            `
          float dirt=texture2D(map,vMapUv*vec2(.61,.83)).r;
          float film=1.-smoothstep(.02,.22+.34*dirt,vMapUv.y);
          float row=1.-smoothstep(.0,.043,min(vMapUv.y,1.-vMapUv.y));
          float sill=1.-smoothstep(.0,.082,min(vMapUv.x,1.-vMapUv.x));
          diffuseColor.rgb *= (.52+.65*dirt)*(1.-.63*max(row,sill));
          diffuseColor.rgb += vec3(.052,.085,.13)*smoothstep(.48,.93,vMapUv.y)*(.44+dirt);
          diffuseColor.rgb += vec3(.042,.03,.016)*film;
        `,
          )
          .replace(
            '#include <roughnessmap_fragment>',
            `
          #include <roughnessmap_fragment>
          roughnessFactor+=.27*film+.19*dirt;
        `,
          );
      };
      return glassMat;
    }
    const mat = new T.MeshStandardMaterial({
      map: maps[tex] || null,
      normalMap: maps[tex + '_nor_gl'] || null,
      roughness: tex === metal ? 0.62 : tex === roof ? 0.72 : 0.94,
      metalness: tex === metal ? 0.24 : tex === roof ? 0.13 : 0,
    });
    mat.normalScale.setScalar(tex === wall ? 0.52 : 0.45);
    if (tex === metal || tex === roof) {
      mat.envMap = maps.reflection;
      mat.envMapIntensity = 0.48;
      mat.roughness = tex === metal ? 0.51 : 0.63;
    }
    if (tex && instanced) {
      mat.customProgramCacheKey = () => (detail ? 'yard-patina' : 'station-tiling');
      mat.onBeforeCompile = (shader) => {
        shader.vertexShader = shader.vertexShader.replace(
          '#include <color_vertex>',
          `
          #include <color_vertex>
          vec3 wp=(instanceMatrix*vec4(position,1.)).xyz;
          ${detail ? 'surfaceY=wp.y; pane=uv;' : ''}
          vColor.rgb *= ${detail ? '.62' : '.72'}+.28*smoothstep(0.,.6,wp.y);
          vec3 n=abs(normalize(mat3(instanceMatrix)*normal));
          vMapUv=(n.y>.8?wp.xz:n.x>.72?wp.zy:wp.xy)*${workshop ? '.39' : '.31'};
          #ifdef USE_NORMALMAP
            vNormalMapUv=vMapUv;
          #endif
          `,
        );
        if (!detail) return;
        shader.uniforms.patina = detail;
        shader.uniforms.steelSkin = { value: tex === roof || tex === metal };
        shader.uniforms.fade = { value: tex === wall ? 0.36 : tex === metal ? 0.17 : 0.08 };
        shader.vertexShader = 'varying float surfaceY; varying vec2 pane;\n' + shader.vertexShader;
        shader.fragmentShader =
          'varying float surfaceY; varying vec2 pane; uniform bool patina,steelSkin; uniform float fade;\n' +
          shader.fragmentShader
            .replace(
              '#include <map_fragment>',
              `
          vec3 texel=texture2D(map,vMapUv).rgb;
          float grime=.43, streak=.44;
          if(patina){
            grime=texture2D(map,vMapUv*.321+vec2(.22,.1)).r;
            streak=texture2D(map,vMapUv*vec2(2.6,.15)).r;
          }
          float splash=1.-smoothstep(.0,.35+grime*.84,surfaceY);
          vec2 rim=min(pane,1.-pane);
          float wear=(1.-smoothstep(0.,.014,min(rim.x,rim.y)))*smoothstep(.07,.37,streak);
          float drip=(1.-smoothstep(.0,.18,rim.y))*(1.-smoothstep(.14,.47,streak));
          vec3 base=mix(texel,vec3(dot(texel,vec3(.25,.6,.15))),.24);
          base=mix(base,vec3(.47,.45,.415),fade);
          diffuseColor.rgb*=base*(.84+.28*grime+.18*streak-.33*splash-.29*drip);
          diffuseColor.rgb+=vec3(.082,.067,.046)*wear+vec3(.027,.016,.006)*splash;
          if(patina) {
            // A dry, irregular tideline where dust collects against panels.
            float band=1.-smoothstep(.018,.23,abs(surfaceY-.11-.18*grime-.08*streak));
            diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.34,.208,.105),
              (.11*splash+.19*band)*smoothstep(.08,.39,texel.r));
            float joint=1.-smoothstep(.012,.068,min(rim.x,rim.y));
            diffuseColor.rgb*=1.-.13*joint*(1.-wear);
          }
          if(patina && steelSkin) {
            float oxidation=smoothstep(.27,.615,grime + .45*streak+.18*splash);
            float scale=1.-smoothstep(.015,.21,texel.g);
            float rust=scale*oxidation*(.21+.62*drip+.33*splash);
            diffuseColor.rgb = mix(diffuseColor.rgb,vec3(.23,.088,.034)*(.47+grime),rust);
            diffuseColor.rgb += wear*vec3(.038,.036,.03);
            diffuseColor.rgb *= .89+.21*smoothstep(0.,.26,pane.y);
          }
        `,
            )
            .replace(
              '#include <roughnessmap_fragment>',
              `
          #include <roughnessmap_fragment>
          roughnessFactor=clamp(roughnessFactor+.26*(.43-grime)+.19*splash-.18*wear,.32,.99);
        `,
            );
      };
    }
    return mat;
  }
  const blade = new T.ConeGeometry(1, 1, 3, 1, true);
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
    if (!workshop) {
      part(metal, ink, x, y + 0.86, z + 0.095, 1, 0.076, 0.075);
      part(metal, ink, x, y - 0.88, z + 0.095, 1, 0.052, 0.075);
      for (const dx of [-0.29, 0.29])
        part(metal, grey, x + dx, y + 0.53, z + 0.094, 0.024, 0.62, 0.039);
    }
  }
  const signs = [];
  function sign(text, x, y, z, w, h, bg, yaw = 0) {
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = Math.round((512 * h) / w);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, canvas.height);
    if (!text) {
      // A continuous painted safety stripe, clipped to the concrete panel.
      ctx.fillStyle = '#dda741';
      ctx.transform(1, 0, -0.72, 1, 0, 0);
      for (let k = 0; k < 640; k += 94) ctx.fillRect(k, 0, 47, canvas.height);
      ctx.resetTransform();
    } else {
      ctx.strokeStyle = ctx.fillStyle = '#f0dbb2';
      ctx.lineWidth = 4;
      if (text !== '03') ctx.strokeRect(9, 9, 494, canvas.height - 18);
      ctx.font = '900 ' + Math.floor(canvas.height * (text === '03' ? 0.82 : 0.6)) + 'px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 256, canvas.height * 0.52, 466);
    }
    if (!workshop) {
      ctx.globalAlpha = 0.15;
      let v = 123;
      const random = () => {
        v = (v * 16807) % 2147483647;
        return v / 2147483647;
      };
      for (let k = 0; k < 600; k++) {
        ctx.fillStyle = k % 3 ? '#2b2219' : '#efcf91';
        ctx.fillRect(random() * 512, random() * canvas.height, random() * 10, random() * 2.5);
      }
      ctx.globalAlpha = 1;
    }

    const plane = new T.PlaneGeometry(w, h).rotateY(yaw).translate(x, y, z);
    signs.push({ canvas, plane });
  }
  // One texture and one draw for the road signs, warning paint and freight
  // labels. Inset the UV edges to prevent neighbours bleeding at a distance.
  function paintSigns() {
    if (!signs.length) return;
    const atlas = document.createElement('canvas');
    atlas.width = 1024;
    const heights = [0, 0];
    for (const entry of signs) {
      const column = heights[0] <= heights[1] ? 0 : 1;
      entry.x = column * 512;
      entry.y = heights[column];
      heights[column] += entry.canvas.height + 8;
    }
    atlas.height = Math.max(...heights);
    const ctx = atlas.getContext('2d');
    for (const { canvas, plane, x, y } of signs) {
      ctx.drawImage(canvas, x, y);
      const uv = plane.attributes.uv;
      for (let j = 0; j < uv.count; j++) {
        uv.setXY(
          j,
          (x + 3 + uv.getX(j) * 506) / atlas.width,
          1 - (y + 3 + (1 - uv.getY(j)) * (canvas.height - 6)) / atlas.height,
        );
      }
    }
    const map = new T.CanvasTexture(atlas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const m = new T.Mesh(
      mergeGeometries(signs.map((s) => s.plane)),
      new T.MeshStandardMaterial({
        map,
        emissiveMap: map,
        emissive: 0xffffff,
        emissiveIntensity: workshop ? 0.33 : 0.32,
      }),
    );
    m.receiveShadow = true;
    scene.add(m);
    signs.length = 0;
  }
  const wires = [];
  function wire(a, b, sag) {
    const v = new T.Vector3(...a),
      w = new T.Vector3(...b),
      mid = v.clone().lerp(w, 0.5);
    mid.y -= sag;
    wires.push(new T.TubeGeometry(new T.QuadraticBezierCurve3(v, mid, w), 14, 0.018, 4));
  }
  function flush(overrides = new Map(), reduce = new Map()) {
    paintSigns();
    if (wires.length)
      scene.add(new T.Mesh(mergeGeometries(wires), new T.MeshBasicMaterial({ color: ink })));
    for (const { tex, g, parts } of batches.values()) {
      const m = new T.InstancedMesh(g, overrides.get(g) ?? surface(tex, true), parts.length);
      m.castShadow = g !== blade && g !== stone && !overrides.has(g);
      m.receiveShadow = true;
      // Keep a distributed subset of non-colliding decoration at the
      // front of the existing batch. Neither toggle allocates a new mesh.
      const keep = reduce.get(g);
      if (keep && detail) {
        const base = [], trim = [];
        parts.forEach((p, i) => (keep(i, p[0]) ? base : trim).push(p));
        const count = base.length, total = parts.length;
        parts.splice(0, parts.length, ...base, ...trim);
        m.onBeforeRender = () => { m.count = detail.value ? total : count; };
      }
      // Draw one prefix in the depth pass and keep all instances in the
      // colour pass. No extra material, buffer or draw per shadow group.
      if (m.castShadow && !workshop) {
        parts.sort((a, b) => Number(b[2]) - Number(a[2]));
        const count = parts.findIndex((p) => !p[2]);
        const total = parts.length;
        if (count === 0) m.castShadow = false;
        else if (count > 0) {
          m.onBeforeShadow = () => {
            m.count = count;
          };
          m.onAfterShadow = () => {
            m.count = total;
          };
        }
      }
      parts.forEach(([matrix, color], i) => {
        m.setMatrixAt(i, matrix);
        m.setColorAt(i, color);
      });
      if (keep) m.computeBoundingSphere();
      scene.add(m);
    }
  }
  return {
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
  };
}
