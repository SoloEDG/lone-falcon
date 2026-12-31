import * as T from './three.js';
import { GLTFLoader } from './addons/loaders/GLTFLoader.js';
import { clone } from './addons/utils/SkeletonUtils.js';
import { dressCast } from './cast.js';
import { highway } from './highway.js';
import { station } from './station.js';
import { yard } from './yard.js';
import { demolition } from './demolition.js';
import { roster } from './roster.js';
import { fieldMotion } from './field-motion.js';
import { chaseCamera, clearance, bodyOffset } from './chase.js';
import { equipGuard, yardActors } from './yard-actors.js';
import { frameBudget } from './frame-budget.js';
import { patrolBatch } from './compact-patrol.js';
import { uniformTint } from './squad-gear.js';
import { flightLens } from './flight-lens.js';
import { firstPerson } from './first-person.js';

// Changing the number of lights makes Three link another program for every
// material. Keep the yard lights in both profiles, but skip unlit BRDF work.
// Patch only these materials, retaining the original garment and metal hooks.
function shareLighting(scene) {
  const visited = new Set();
  const lights = T.ShaderChunk.lights_fragment_begin.replaceAll(
    'RE_Direct( directLight,',
    'if (any(greaterThan(directLight.color, vec3(0.)))) RE_Direct( directLight,',
  );
  scene.traverse(({ material }) => {
    if (!material?.isMeshStandardMaterial || visited.has(material)) return;
    visited.add(material);
    const before = material.onBeforeCompile;
    const key = material.customProgramCacheKey() + '/yard-fills';
    material.customProgramCacheKey = () => key;
    material.onBeforeCompile = function (shader, renderer) {
      before.call(this, shader, renderer);
      shader.fragmentShader = shader.fragmentShader.replace(
        '#include <lights_fragment_begin>',
        lights,
      );
    };
  });
}

// Tiling ripstop cloth. Bake the weave and worn folds once in UV space so they
// follow the rig. The same neutral albedo also works with the two outfit colours.
function fabric(camo = false) {
  const size = 256;
  const pixels = new Uint8ClampedArray(size * size * 4);
  const step = (2 * Math.PI) / size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = x * step,
        v = y * step;
      const warp = Math.sin(5 * u + 2 * Math.sin(3 * v)) + Math.sin(4 * v - u);
      const folds = Math.sin(15 * v + 2 * warp) + 0.5 * Math.sin(37 * v + 5 * warp);
      const seam = x % 32 === 0 || y % 32 === 0 ? -42 : x % 32 === 1 || y % 32 === 1 ? 19 : 0;
      const thread = ((x + y) % 4 === 0 ? 31 : -10) + seam;
      const lint = 12 * Math.sin(117 * u + 91 * v) * Math.sin(87 * v - 19 * u);
      const i = (y * size + x) * 4;
      pixels[i] = pixels[i + 1] = pixels[i + 2] = 213 + 11 * warp + 12 * folds + thread + lint;
      if (camo) {
        const patch =
          Math.cos(9 * u + warp * 3) + Math.cos(7 * v + warp * 2) + Math.sin(8 * u + 6 * v + warp);
        const fleck = Math.cos(39 * u + 5 * warp) * Math.sin(33 * v + 3 * warp);
        const tone = patch + 0.75 * fleck + 0.25 * Math.sin(u * 23 - v * 37);
        pixels[i] *= tone < -0.85 ? 0.18 : tone > 1.4 ? 1.39 : tone > 0.74 ? 1.04 : 0.53;
        pixels[i + 1] *= tone < -0.85 ? 0.21 : tone > 1.4 ? 1.03 : tone > 0.74 ? 0.78 : 0.63;
        pixels[i + 2] *= tone < -0.85 ? 0.17 : tone > 1.4 ? 0.83 : tone > 0.74 ? 0.54 : 0.46;
      }
      pixels[i + 3] = 255;
    }
  }
  const map = new T.DataTexture(new Uint8Array(pixels.buffer), size, size);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.magFilter = T.LinearFilter;
  map.needsUpdate = true;
  return map;
}

async function resources() {
  const loader = new T.TextureLoader(),
    maps = {};
  const textures = [
    'goegap',
    'red_brick_03',
    'painted_metal_shutter',
    'gravelly_sand',
    'gravelly_sand_nor_gl',
    'rocks_ground_08',
    'rocks_ground_08_nor_gl',
    'cracked_concrete_wall',
    'cracked_concrete_wall_nor_gl',
    'rusty_metal_02_diff',
    'corrugated_iron_diff',
    'worn_planks_diff',
    'fabric_pattern_07_nor_gl',
    'skin',
  ];
  const [person] = await Promise.all([
    new GLTFLoader().loadAsync('./art/rescuer.glb'),
    ...textures.map(async (name) => {
      const tex = await loader.loadAsync('./art/' + name + '.jpg');
      if (!name.endsWith('_nor_gl')) tex.colorSpace = T.SRGBColorSpace;
      if (name === 'skin') tex.flipY = false;
      else if (name !== 'goegap') tex.wrapS = tex.wrapT = T.RepeatWrapping;
      maps[name] = tex;
    }),
  ]);
  maps.cloth = fabric();
  maps.camo = fabric(true);
  // SkeletonUtils.clone shares geometry. Build each alternate index buffer only once.
  const coarse = new Map();
  person.scene.traverse((mesh) => {
    const fine = mesh.geometry;
    if (!fine?.userData.farIndices) return;
    const reduced = new T.BufferGeometry();
    for (const [key, attr] of Object.entries(fine.attributes)) reduced.setAttribute(key, attr);
    reduced.setIndex(fine.userData.farIndices);
    delete fine.userData.farIndices;
    coarse.set(fine, reduced);
  });
  // Share each adjusted face across all wearers, including both LODs.
  const faces = new Map();
  function face(role, source) {
    if (faces.has(role)) return faces.get(role);
    const geometry = source.clone(),
      { position: p, color: c } = geometry.attributes;
    const jaw = { Rescuer: 1.13, Patrol: 1.17, Mechanic: 1.04, Fitter: 0.945, Station: 1 }[role];
    const armed = role === 'Rescuer' || role === 'Patrol';
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i),
        y = p.getY(i),
        z = p.getZ(i);
      const lower = 1 - T.MathUtils.smoothstep(y, 1.599, 1.718);
      p.setX(i, x * T.MathUtils.lerp(1, jaw, lower));
      if (role === 'Fitter' && y < 1.662 && z < -0.074) {
        const beard = T.MathUtils.smoothstep(Math.abs(x) * 0.67 + 1.62 - y, -0.005, 0.037);
        const shade = 1 - beard * (0.59 + 0.072 * Math.sin(547 * x + 69 * y));
        c.setXYZ(i, c.getX(i) * shade, c.getY(i) * 0.93 * shade, c.getZ(i) * 0.85 * shade);
      }
      if (armed) {
        p.setY(i, y - 0.006 * lower);
        if (y < 1.658 && z < -0.08) {
          const shade =
            1 -
            (0.16 + 0.055 * Math.sin(693 * x) * Math.sin(981 * y)) *
              (1 - T.MathUtils.smoothstep(y, 1.605, 1.658));
          c.setXYZ(i, c.getX(i) * shade, c.getY(i) * shade * 0.96, c.getZ(i) * shade * 0.94);
        }
      }
    }
    geometry.computeVertexNormals();
    const far = new T.BufferGeometry();
    for (const [key, attr] of Object.entries(geometry.attributes)) far.setAttribute(key, attr);
    far.setIndex(coarse.get(source).index);
    coarse.set(geometry, far);
    faces.set(role, geometry);
    return geometry;
  }
  return { person, maps, coarse, face, compact: patrolBatch() };
}
function actor(scene, { person, maps, coarse, face, compact }, x, z, role, outfit, cast) {
  const root = clone(person.scene),
    mixer = new T.AnimationMixer(root);
  // Patrols use procedural poses after the initial idle. Avoid creating a
  // full set of track bindings for every extra guard on the loading screen.
  const clips = {};
  for (const c of person.animations) {
    if (role !== 'Patrol' || c.name === 'Idle') clips[c.name] = mixer.clipAction(c);
  }
  const materials = {};
  const levels = [];
  let rig;
  const armed = role === 'Rescuer' || role === 'Patrol';
  const worker = role === 'Mechanic' || role === 'Fitter';
  // Discard other outfits before creating materials, shadow and LOD state.
  const keep = new Set(['Skin', 'Jacket', 'Kit', role]);
  if (worker) keep.add('Station');
  if (armed) keep.add('Rifle');
  if (role === 'Rescuer') keep.add('Pack');
  const unused = [];
  root.traverse((m) => {
    if (m.isMesh && !keep.has(m.material.name)) unused.push(m);
  });
  for (const m of unused) m.removeFromParent();

  root.traverse((m) => {
    if (!m.isMesh) return;
    // The exported outfits all use the same bind pose. SkeletonUtils clones
    // one skeleton per material, which would upload the same palette up to
    // six times per person and frame.
    if (m.isSkinnedMesh) {
      rig ??= m.skeleton;
      if (
        m.skeleton !== rig &&
        m.skeleton.bones.length === rig.bones.length &&
        rig.bones.every(
          (b, i) =>
            b === m.skeleton.bones[i] && rig.boneInverses[i].equals(m.skeleton.boneInverses[i]),
        )
      )
        m.skeleton = rig;
    }
    // Three caches a skinned mesh's sphere from the first pose. The rifle
    // can move over a metre between a slung, standing and prone frame.
    m.boundingSphere = new T.Sphere(new T.Vector3(0, 0.94, 0), 1.83);
    m.castShadow = m.receiveShadow = true;
    const name = m.material.name,
      mat = (materials[name] = m.material = m.material.clone());
    if (name === 'Skin' && !cast) m.geometry = face(role, m.geometry);
    if (coarse.has(m.geometry)) {
      const fine = m.geometry,
        far = coarse.get(fine);
      levels.push({ mesh: m, fine, far });
      // Both levels use the very same vertices. The sun only needs the
      // silhouette, even when the camera is close to a buckle or a glove.
      const fullIndex = fine.index;
      m.onBeforeShadow = () => {
        if (m.geometry === fine) fine.index = far.index;
      };
      m.onAfterShadow = () => {
        fine.index = fullIndex;
      };
    }
    if (name === 'Skin') {
      mat.map = maps.skin;
      mat.color.set(
        role === 'Mechanic'
          ? 0xe4bda3
          : role === 'Rescuer'
            ? 0xdbb8a0
            : role === 'Patrol'
              ? 0xe1b499
              : 0xd8a181,
      );
      mat.roughness = 0.65;
      mat.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
          #include <color_fragment>
          float warmth=smoothstep(.12,.56,diffuseColor.r);
          diffuseColor.rgb*=mix(vec3(.87,.85,.83),vec3(1.,1.05,1.09),warmth);
        `,
        );
      };
    }
    if (['Jacket', 'Kit', 'Pack'].includes(name)) {
      mat.map = maps.cloth;
      mat.normalMap = maps.fabric_pattern_07_nor_gl;
      mat.normalScale.setScalar(name === 'Pack' ? 0.82 : 0.61);
      mat.roughness = name === 'Pack' ? 0.73 : 0.86;
    }
    if (name === 'Jacket' || name === 'Kit' || name === 'Pack') {
      mat.roughnessMap = maps.cloth;
    }
    if (name === 'Rifle') {
      mat.envMap = maps.reflection;
      mat.envMapIntensity = 1.19;
      mat.metalness = 0.61;
      mat.roughness = 0.43;
      mat.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
          #include <color_fragment>
          vec2 metalUv=vRoughnessMapUv;
          float wear=texture2D(roughnessMap,metalUv*vec2(1.8,8.)).r;
          diffuseColor.rgb *= .75+.31*wear;
          diffuseColor.rgb += vec3(.032,.029,.023)*smoothstep(.945,.995,wear);
        `,
        );
      };
      mat.roughnessMap = maps.cloth;
    }
    if (name === role || name === 'Station') {
      mat.map = maps.cloth;
      mat.roughness = 0.7;
      if (armed) {
        mat.envMap = maps.reflection;
        mat.envMapIntensity = 0.48;
        mat.normalMap = maps.fabric_pattern_07_nor_gl;
        mat.normalScale.setScalar(0.26);
        if (name === 'Rescuer') {
          // Isolate the curved lenses in bind space, keeping one skinned draw.
          mat.onBeforeCompile = (shader) => {
            shader.vertexShader =
              'varying float lens;\n' +
              shader.vertexShader.replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>
              lens = step(1.668,position.y)*step(position.y,1.714)*step(position.z,-.126);`,
              );
            shader.fragmentShader =
              'varying float lens;\n' +
              shader.fragmentShader
                .replace(
                  '#include <roughnessmap_fragment>',
                  `#include <roughnessmap_fragment>
              roughnessFactor=mix(roughnessFactor,.13,lens);`,
                )
                .replace(
                  '#include <metalnessmap_fragment>',
                  `#include <metalnessmap_fragment>
              metalnessFactor=.57*lens;`,
                );
          };
        }
      }
    }
  });
  if (cast) dressCast(root, levels, cast);
  if (outfit) materials.Jacket.color.set(outfit);
  root.position.set(x, 0, z);
  scene.add(root);
  let current;
  function animate(name, dt, rate = 1, instant = false) {
    const next = clips[name];
    if (current !== next || instant) {
      if (instant) mixer.stopAllAction();
      else if (current) current.fadeOut(0.155);
      next.reset().play();
      if (current && !instant) next.fadeIn(0.155);
      current = next;
    }
    current.timeScale = rate;
    mixer.update(dt);
  }
  animate('Idle', 0);
  if (!armed) {
    // Relax the thumb and fingers of unarmed workers in the bind pose.
    for (const k of ['L', 'R']) {
      root.getObjectByName(k + 'Thumb').rotation.y = k === 'L' ? 0.33 : -0.39;
      root
        .getObjectByName(k + 'Index')
        .rotation.set(0, k === 'L' ? 0 : -0.32, k === 'L' ? -0.6 : 0);
      root
        .getObjectByName(k + 'Fingers')
        .rotation.set(0, k === 'L' ? 0 : -0.48, k === 'L' ? -0.54 : 0);
    }
  }
  let near, casts, distant;
  function preparePatrol() {
    distant = (cast === 'chief' ? patrolBatch() : compact)(levels);
    distant.visible = false;
    root.add(distant);
    return uniformTint(distant, levels);
  }
  function detail(distance, fast, focus = 0) {
    // Hysteresis avoids popping repeatedly when the player stops on a boundary.
    const threshold = fast && focus < 0.1 ? (near ? 8 : 6.8) : (near ? 11 : 9);
    const close = distance < threshold * (1 + 1.45 * focus);
    const shadow = !fast && close && distance < 11;
    if (near !== close) {
      near = close;
      if (distant) distant.visible = !close;
      for (const { mesh, fine, far } of levels) {
        // Patrols already have a separate combined mesh for the distance.
        // Leave the prewarmed full-detail buffers bound while it is active.
        if (distant) mesh.visible = close;
        else mesh.geometry = close ? fine : far;
      }
    }
    if (casts === shadow) return;
    casts = shadow;
    root.traverse((m) => {
      if (m.isMesh) m.castShadow = casts;
    });
  }
  return {
    root,
    animate,
    preparePatrol,
    levels,
    materials,
    detail,
    get castsShadow() {
      return root.visible && casts;
    },
  };
}
export async function makeWorld(layout, plan) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: false });
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.07;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    renderer.shadowMap.needsUpdate = true;
    fieldReady = lensReady = false;
    lens.release();
    requestAnimationFrame(() => warmField());
  });
  document.body.prepend(renderer.domElement);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(51, 1, 0.045, 190);
  let fast = false;
  const budget = frameBudget();
  const lens = flightLens(renderer);
  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    const ratio =
      budget.scale *
      Math.min(
        devicePixelRatio,
        2,
        Math.sqrt((fast ? 315000 : 1450000) / (innerWidth * innerHeight)),
      );
    const canvas = renderer.domElement;
    if (
      canvas.width === Math.floor(innerWidth * ratio) &&
      canvas.height === Math.floor(innerHeight * ratio) &&
      renderer.getPixelRatio() === ratio &&
      canvas.style.width === innerWidth + 'px' &&
      canvas.style.height === innerHeight + 'px'
    )
      return false;
    renderer.setDrawingBufferSize(innerWidth, innerHeight, ratio);
    renderer.domElement.style.width = innerWidth + 'px';
    renderer.domElement.style.height = innerHeight + 'px';
    return true;
  }
  resize();
  const assets = await resources();
  const { maps } = assets;
  // Filter one small copy of the existing panorama for polished surfaces.
  // Reusing the original 2K sky directly would allocate a large specular atlas.
  const panorama = document.createElement('canvas');
  panorama.width = 512;
  panorama.height = 256;
  panorama.getContext('2d').drawImage(maps.goegap.image, 0, 0, 512, 256);
  maps.reflection = new T.CanvasTexture(panorama);
  maps.reflection.colorSpace = T.SRGBColorSpace;
  maps.reflection.mapping = T.EquirectangularReflectionMapping;
  scene.fog = new T.FogExp2(0xf0dfce, 0.0145);
  const detail = { value: true };
  const sky = new T.Mesh(
    new T.SphereGeometry(130, 48, 24),
    new T.ShaderMaterial({
      uniforms: {
        panorama: { value: maps.goegap },
        storm: { value: 0 },
        cargo: { value: false },
        detail,
      },
      vertexShader:
        'varying vec2 tex; varying vec3 vd; void main(){vd=mat3(modelMatrix)*position;tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform bool detail, cargo;
varying vec3 vd;
float grain(vec2 p){
  vec3 t = fract(vec3(p.xyx) * vec3(.1031,.1030,.0973));
  t+=dot(t,t.yzx+33.33);
  return fract((t.x+t.y)*t.z);
}
float cloud(vec2 p){
  vec2 u=fract(p),i=floor(p); u=u*u*(3.-2.*u);
  return mix(mix(grain(i),grain(i+vec2(1.,0.)),u.x),mix(grain(i+vec2(0.,1.)),grain(i+vec2(1.,1.)),u.x),u.y);
}
vec3 aridSky(vec3 d,vec3 old){
  float up=max(.0,d.y);
  vec2 uv=d.xz*1.54/(up+.06);
  uv.x+=uv.y*.37;
  float f=cloud(uv)*.57+cloud(uv*2.2)*.43;
  if (detail) f=.76*f+cloud(uv*5.)*.145+cloud(uv*12.)*.07+cloud(uv*32.)*.025;
  float facing=clamp(dot(d,normalize(vec3(34.,18.,-21.))),0.,1.);
  float haze=1.-smoothstep(.0,.59,up);
  vec3 sky=mix(vec3(.063,.211,.373),vec3(.87,.702,.525),haze*haze);
  sky=mix(sky,vec3(1.,.917,.781),.66*smoothstep(.42,.76,f)*smoothstep(.07,.36,up));
  sky=mix(sky,old,.24);
  sky+=vec3(.71,.43,.21)*pow(facing,12.);
  sky+=vec3(.63,.46,.29)*pow(facing,160.)+vec3(.94,.82,.69)*smoothstep(.99984,.99996,facing);
  return sky;
}

uniform sampler2D panorama;
    uniform float storm;
    varying vec2 tex;
    void main(){
      vec3 sky=texture2D(panorama,tex).rgb;
      float mist=1.-smoothstep(.475,.65,tex.y);
      sky=mix(sky,vec3(.86,.73,.61),.24*mist);
      if(cargo) sky=aridSky(normalize(vd),sky);
      else sky=mix(sky,vec3(.64,.77,.95),.19);
      gl_FragColor=vec4(mix(sky,vec3(.84,.54,.27),storm),1.);
      #include <colorspace_fragment>
    }`,
      side: T.BackSide,
      depthWrite: false,
    }),
  );
  // Draw after opaque geometry so the depth test can reject covered sky pixels.
  sky.renderOrder = 5;
  sky.scale.set(-1, 0.677, 1);
  sky.rotation.y = Math.PI + 0.377;
  scene.add(sky);
  const sun = new T.DirectionalLight(0xffe5c4, 4.37);
  sun.position.set(33, 18.5, 21.5);
  Object.assign(sun.shadow.camera, {
    left: -25,
    right: 25,
    bottom: -26,
    top: 26,
    near: 1,
    far: 85,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(1536, 1536);
  sun.shadow.bias = -0.00025;
  sun.shadow.normalBias = 0.018;
  sun.castShadow = true;
  const ambient = new T.HemisphereLight(0xb5d5ff, 0xe7c9ac, 1.95);
  scene.add(sun, ambient);
  const classic = new T.Group();
  scene.add(classic);
  const { lights, recording } = station(classic, maps, layout);
  const hero = actor(scene, assets, 0, 16, 'Rescuer');
  // One soft reflected key above the rescue area. No extra shadow map.
  const lamp = new T.PointLight(0xffdfae, 18, 10, 2);
  lamp.position.set(0, 4.33, -28.4);
  lamp.visible = false;
  scene.add(lamp);
  const edge = new T.DirectionalLight(0xffecd8, 0.84);
  edge.position.set(-18, 11, 29);
  edge.visible = false;
  scene.add(edge);

  const motion = fieldMotion(hero.root),
    chase = chaseCamera(plan?.blocks ?? []);
  const carry = hero.root.getObjectByName('Carry'),
    slung = carry.position.clone(),
    slingRotation = carry.quaternion.clone(),
    drawRotation = new T.Quaternion();
  // Retain one transparent draw per character. The broad body shadow and
  // two smaller contacts use the posed ankle heights, even with cached sun.
  const patch = new T.PlaneGeometry(1.92, 1.8).rotateX(-Math.PI / 2);
  function feet(actor) {
    const left = actor.root.getObjectByName('LFoot'),
      right = actor.root.getObjectByName('RFoot');
    const uniforms = { left: { value: new T.Vector3() }, right: { value: new T.Vector3() } };
    const mat = new T.ShaderMaterial({
      uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: `
        varying vec2 v,ground;
        void main(){
          v=uv;
          vec4 world=modelMatrix*vec4(position,1.);
          ground=world.xz;
          gl_Position=projectionMatrix*viewMatrix*world;
        }`,
      fragmentShader: `
        varying vec2 v,ground; uniform vec3 left,right;
        float sole(vec3 foot) {
          float gap=max(0.,foot.y-.11);
          return (1.-smoothstep(.04,.196+gap,length(ground-foot.xz)))*(1.-smoothstep(.0,.16,gap));
        }
        void main(){
          float ambient=.64*(1.-.74*smoothstep(.11,.46,min(left.y,right.y)))*(1.-smoothstep(.0,.33,length((v-.5)*vec2(1.,1.14))));
          float boot=max(sole(left),sole(right));
          gl_FragColor=vec4(.024,.018,.015,ambient+(1.-ambient)*.85*boot);
        }`,
    });
    const plane = new T.Mesh(patch, mat);
    plane.onBeforeRender = () => {
      uniforms.left.value.setFromMatrixPosition(left.matrixWorld);
      uniforms.right.value.setFromMatrixPosition(right.matrixWorld);
    };
    return plane;
  }
  const contact = feet(hero);
  scene.add(contact);
  const crew = [
    [-1.6, -11, 0x476878],
    [-2.6, -11, 0xb57650],
    [10, -2, 0x8e5e3c],
  ].map(([x, z, c], i) => {
    const a = actor(
      scene,
      assets,
      x,
      z,
      ['Mechanic', 'Fitter', 'Station'][i],
      c,
      i === 0 ? 'engineer' : null,
    );
    a.head = a.root.getObjectByName('Head');
    a.baseHead = a.head.quaternion.clone();
    a.uniformColor = c;
    a.kitColor = a.materials.Kit.color.clone();
    a.contact = feet(a);
    scene.add(a.contact);
    if (i < 2) {
      a.workwear = a.root.getObjectByName(i === 0 ? 'Mechanic' : 'Fitter');
      a.stationCap = a.root.getObjectByName('Station');
      a.workwear.visible = false;
    }
    a.root.rotation.y = Math.PI;
    a.root.scale.setScalar([0.96, 1.018, 0.93][i]);
    a.root.visible = false;
    return a;
  });
  // Mark the sleeves in bind space so the identifying bands follow skinning
  // and LOD changes without adding meshes, bones or extra shadow draws.
  for (const wearer of [hero, ...crew.slice(0, 2)]) {
    const jacket = wearer.materials.Jacket;
    const cargo = sky.material.uniforms.cargo;
    jacket.onBeforeCompile = (shader) => {
      shader.uniforms.inYard = cargo;
      shader.uniforms.playerSleeve = { value: wearer === hero };
      shader.vertexShader =
        'varying vec2 sleeve;\n' +
        shader.vertexShader.replace(
          '#include <begin_vertex>',
          `
        #include <begin_vertex>
        sleeve=position.xy;
      `,
        );
      shader.fragmentShader =
        'varying vec2 sleeve; uniform bool inYard,playerSleeve;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `
        #include <color_fragment>
        if(inYard){
          float side = step(.17,playerSleeve ? sleeve.x : abs(sleeve.x));
          float h=abs(sleeve.y-1.274);
          float stripe=side*(1.-smoothstep(.024,.03,h));
          float seam = (1.-smoothstep(.0006,.0019,abs(h-.021)))*(1.-smoothstep(.001,.005,fwidth(h)));
          vec3 tape=playerSleeve?vec3(.91,.39,.06):vec3(.95,.93,.61);
          float crease=texture2D(map,vMapUv*1.79).g;
          diffuseColor.rgb=mix(diffuseColor.rgb,tape*(.69+.39*crease-.35*seam),.92*stripe);
        }
      `,
        );
    };
  }
  let hands,
    depot,
    watch,
    combat,
    freightEffects,
    yardMode = false,
    storm = false,
    reduced = false,
    replays = true;
  let fieldReady = false,
    lensReady = false;
  function warmField() {
    const warmLens = yardMode && !fast && !reduced && replays;
    if (!warmLens) lens.release();
    const fresh = warmLens && lens.prepare();
    if (!yardMode || (fieldReady && (!fresh || lensReady))) return;

    // Some mobile drivers defer linking, vertex uploads and texture creation
    // until a program is drawn. Do the first draws under the briefing, before
    // mission time starts. Neither the simulation nor the player camera moves.
    const view = new T.PerspectiveCamera(65, camera.aspect, camera.near, camera.far);
    view.position.set(0, 1.48, 36);
    if (fieldReady) {
      const roots = [depot, hands.root, hero.root, sky, contact, motes, crew[0].root, crew[1].root];
      lens.compileLater(view, scene, roots, () => warmDraw(view, true));
      return;
    }
    warmDraw(view, fresh);
  }
  function warmDraw(view, includeLens) {
    const previous = renderer.getViewport(new T.Vector4());
    // The first tracking shot also needs the skinned shadow variants. Always
    // invalidate this atlas afterwards, since the warmup shows hidden actors.
    renderer.shadowMap.needsUpdate = true;
    const hidden = [],
      culled = [];
    for (const group of [depot, hands.root, hero.root, crew[0].root, crew[1].root]) {
      group.traverse((part) => {
        if (!part.visible) {
          hidden.push(part);
          part.visible = true;
        }
        if (part.frustumCulled && (part.isMesh || part.isSprite)) {
          culled.push(part);
          part.frustumCulled = false;
        }
      });
    }
    try {
      renderer.setViewport(0, 0, 2, 2);
      if (!fieldReady) renderer.render(scene, view);
      if (includeLens && !lensReady) {
        lens.warm(view, scene, fieldReady);
        lensReady = true;
      }
    } finally {
      renderer.setViewport(previous);
      for (const part of hidden) part.visible = false;
      for (const part of culled) part.frustumCulled = true;
      renderer.shadowMap.needsUpdate = true;
    }
    fieldReady = true;
  }
  addEventListener('resize', () => {
    if (resize()) warmField();
  });
  function field(active) {
    if (active && !depot) {
      hands = firstPerson(scene, maps, hero.root);
      depot = new T.Group();
      scene.add(depot);
      const pickup = yard(depot, maps, plan, detail);
      // Create the reserve models and aircraft before warmField. They stay
      // outside the mission's target list until the bridge reports touchdown.
      watch = Array.from({ length: plan.maxGuards ?? plan.patrols }, (_, index) => {
        const a = actor(
          depot,
          assets,
          0,
          0,
          'Patrol',
          0x8c4936,
          index === plan.chief ? 'chief' : null,
        );
        a.contact = feet(a);
        depot.add(a.contact);
        equipGuard(a);
        a.tint = a.preparePatrol();
        if (index >= plan.patrols) a.root.visible = a.contact.visible = false;
        return a;
      });
      combat = yardActors(depot, watch, crew, pickup, plan, carry, maps.reflection);
      watch[plan.chief]?.root.getObjectByName('HeavyHelmet')?.removeFromParent();
      freightEffects = demolition(depot, plan, maps, combat, renderer, lamp);
      shareLighting(scene);
    }
    if (!active) freightEffects?.clear();
    yardMode = active;
    sky.material.uniforms.cargo.value = active;
    for (const [i, a] of crew.entries()) {
      if (a.workwear) {
        a.workwear.visible = active;
        a.stationCap.visible = !active && i !== 0;
      }
      a.materials.Jacket.color.set(active ? (i === 0 ? 0x3786a5 : 0xe49248) : a.uniformColor);
      a.materials.Kit.color.copy(a.kitColor);
      if (active) a.materials.Kit.color.set(0xb0bdc6);
    }
    motion.reset();
    camera.userData.obstructed = false;
    hero.materials.Jacket.map = active ? maps.camo : maps.cloth;
    classic.visible = !active;
    if (depot) depot.visible = active;
    if (!active) {
      [
        [-1.6, -11],
        [-2.6, -11],
        [10, -2],
      ].forEach(([x, z], i) => {
        const a = crew[i];
        a.root.position.set(x, 0, z);
        a.root.rotation.y = Math.PI;
        a.motion = null;
      });
    }
    const span = active ? 52 : 25;
    Object.assign(sun.shadow.camera, {
      left: -span,
      right: span,
      top: span + 1,
      bottom: -span - 1,
      far: active ? 153 : 85,
    });
    if (active) sun.position.set(34, 17.9, -21).multiplyScalar(1.8);
    else sun.position.set(33, 18.5, 21.5);
    setLighting();
    sun.shadow.camera.updateProjectionMatrix();
    renderer.shadowMap.needsUpdate = true;
    warmField();
    return combat;
  }
  // Cache the static shadow map in performance mode. Exclude moving subjects
  // and the collectible so they cannot leave stale silhouettes behind.
  function quality(enabled) {
    if (enabled === fast) return;
    fast = enabled;
    budget.reset();
    detail.value = !fast;
    setLighting();
    recording.castShadow = !fast;
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
    const resolution = fast ? 1024 : 1536;
    sun.shadow.mapSize.set(resolution, resolution);
    renderer.shadowMap.needsUpdate = true;
    resize();
    warmField();
  }
  function equip({ blue, night }) {
    hero.materials.Jacket.color.set(blue ? 0x457a97 : yardMode ? 0x6b8479 : 0x536352);
    hero.materials.Pack.color.set(night ? 0x7693cc : 0xe2eddf);
    hero.materials.Rifle.color.set(night ? 0x8caeff : 0xdbe0dc);
  }
  const dustBuffer = new T.BufferGeometry();
  const dust = new Float32Array(1300 * 3);
  for (let i = 0; i < dust.length; i += 3) {
    dust[i] = Math.random() * 85 - 50;
    dust[i + 1] = Math.random() * 6;
    dust[i + 2] = Math.random() * 49 - 24;
  }
  dustBuffer.setAttribute('position', new T.BufferAttribute(dust, 3));
  const motes = new T.Points(
    dustBuffer,
    new T.PointsMaterial({
      color: 0xffe0a1,
      size: 0.044,
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    }),
  );
  scene.add(motes);
  motes.visible = false;
  function setLighting() {
    scene.fog.color.set(storm ? 0xedc48d : yardMode ? 0xead5b8 : 0xf0dfce);
    scene.fog.density = storm ? 0.032 : yardMode ? 0.0097 : 0.0145;
    sun.intensity = storm ? 2.4 : yardMode ? 5.42 : 4.37;
    sun.color.set(yardMode ? 0xffdaa3 : 0xffe5c4);
    renderer.toneMappingExposure = yardMode ? 1.06 : 1.07;
    ambient.color.set(yardMode ? 0xb6d9ff : 0xb5d5ff);
    ambient.groundColor.set(yardMode ? 0xc9a684 : 0xe7c9ac);
    ambient.intensity = yardMode ? (fast ? 2.27 : 1.86) : 1.95;
    lamp.visible = edge.visible = yardMode;
    lamp.intensity = fast ? 0 : 18;
    edge.color.set(0xe3f2ff);
    edge.intensity = fast ? 0 : storm ? 0.54 : 1.31;
  }
  function weather(sand, still, replayEnabled = true) {
    storm = sand;
    const changed = reduced !== still || replays !== replayEnabled;
    reduced = still;
    replays = replayEnabled;
    if (changed) warmField();
    sky.material.uniforms.storm.value = sand ? 0.68 : 0;
    setLighting();
    motes.visible = sand && !still;
  }
  const projected = new T.Vector3(),
    pos = new T.Vector3(),
    aim = new T.Vector3();
  let lastX = 0,
    lastZ = 16,
    phase = 0;
  let road;
  function render({
    journey,
    x,
    z,
    yaw,
    pitch,
    pose,
    walking,
    dt,
    focus,
    vault,
    menu,
    gear,
    vaultOffset = 0,
    signal = 0,
    stance = pose,
    eye,
    reload = 0,
    weapon = 0,
    swap = 0,
    first = false,
    blood = true,
    prepareThrow = 0,
    throwTime = -1,
  }, displayInterval = 0) {
    // Only live animation frames have display timing. Resizes, preview
    // poses and fixed-step snapshots cannot measure device headroom.
    z += vaultOffset;
    if (!menu && !camera.userData.replay && !(yardMode && combat.flying) && budget.sample(displayInterval))
      resize();
    if (journey && !gear) {
      if (!road) {
        const region = new T.Scene();
        const driver = actor(region, assets, 0, 0, 'Rescuer');
        driver.materials.Jacket.map = maps.camo;
        const shadow = feet(driver);
        region.add(shadow);
        driver.contact = shadow;
        const makePassengers = () =>
          ['Mechanic', 'Fitter'].map((role, i) => {
            const a = actor(
              region,
              assets,
              0,
              0,
              role,
              i ? 0xe49248 : 0x3786a5,
              i ? null : 'engineer',
            );
            a.root.getObjectByName('Station').visible = false;
            a.root.scale.setScalar(i ? 1.018 : 0.96);
            a.materials.Kit.color.set(0xb0bdc6);
            a.contact = feet(a);
            region.add(a.contact);
            return a;
          });
        road = highway(renderer, region, maps, driver, shadow, makePassengers);
      }
      for (const part of ['Jacket', 'Pack', 'Rifle'])
        road.materials[part].color.copy(hero.materials[part].color);
      road.draw(journey, camera, dt, menu, reduced, fast || budget.cacheShadows, storm);
      return;
    }
    const subjective = yardMode && first && !menu && !gear && !camera.userData.preview;
    const economical = fast || budget.cacheShadows;
    detail.value = !economical;
    const compact = yardMode && weapon === 1;
    const release =
      throwTime < 0 || throwTime > 0.45 ? 0 : 1 - T.MathUtils.smoothstep(throwTime, 0.05, 0.45);
    const readyHand = reload || swap || focus || reduced ? 0 : prepareThrow;
    const kick = yardMode ? combat.kick * (1 - 0.28 * stance) : 0;
    const rack = compact && reload ? T.MathUtils.clamp(1 - reload / 1.1, 0, 1) : 0;
    const bolt = compact
      ? 0.048 *
        (T.MathUtils.smoothstep(rack, 0.68, 0.769) -
          T.MathUtils.smoothstep(rack, 0.799, 0.883) +
          (reduced ? 0 : combat.bolt))
      : 0;
    if (yardMode && !menu) {
      focus = T.MathUtils.smoothstep(focus, 0, 1);
      if (!reduced) pitch += kick * 0.012;
    }
    const h = yardMode ? (eye ?? [1.48, 0.99, 0.39][pose]) : [1.38, 0.99, 0.39][pose],
      s = Math.sin(yaw),
      c = Math.cos(yaw);
    const dx = x - lastX,
      dz = z - lastZ,
      speed = dt ? Math.hypot(dx, dz) / dt : 0;
    lastX = x;
    lastZ = z;
    const moving = walking && speed > 0.12 && !menu;
    const face = moving && !yardMode ? Math.atan2(-dx, -dz) : -yaw;
    const angle = face - hero.root.rotation.y;
    const turn = Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - Math.exp(-dt * 13));
    if (!yardMode || !combat.flying)
      hero.root.rotation.y += T.MathUtils.clamp(turn, -dt * 11, dt * 11);
    const shift = yardMode ? bodyOffset(plan.blocks, x, z, hero.root.rotation.y, stance) : 0;
    hero.root.position.set(
      x - Math.sin(hero.root.rotation.y) * shift,
      vault,
      z - Math.cos(hero.root.rotation.y) * shift,
    );
    hero.root.visible = yardMode && combat.flying ? combat.showMuzzle && !reduced : focus < 0.58;
    contact.position.set(hero.root.position.x, 0.011, hero.root.position.z);
    contact.visible = hero.root.visible && vault < 0.15;
    contact.scale.z = yardMode ? 1 + 2 * Math.max(0, stance - 1) : pose === 2 ? 3 : 1;
    contact.rotation.y = hero.root.rotation.y;
    if (yardMode && !menu) {
      const reach = (compact ? 0.78 : 0.92) / Math.hypot(1, pitch);
      const blocked =
        clearance(plan.blocks, x, h, z, s * reach, pitch * reach, -c * reach, 0.04) < 1;
      camera.userData.obstructed = blocked;
      if (!combat.flying)
        motion.pose(
          dt,
          stance,
          dx,
          dz,
          moving,
          pitch,
          signal,
          reload,
          blocked,
          kick,
          focus,
          0,
          0,
          0,
          compact,
          swap,
          0,
          Math.max(readyHand, release),
        );
    } else {
      const clip = menu
        ? 'Idle'
        : vault
          ? 'Vault'
          : focus
            ? 'Aim'
            : moving
              ? [speed < 2.9 ? 'Walk' : 'Run', 'Sneak', 'Crawl'][pose]
              : ['Idle', 'Crouch', 'Prone'][pose];
      hero.animate(
        clip,
        dt,
        moving ? Math.max(0.48, speed / (clip === 'Walk' ? 1.85 : [5.25, 3, 1.95][pose])) : 1,
        menu && !dt,
      );
      // Sweep the rifle around the outside of the shoulder during the optical transition.
      const draw = T.MathUtils.smoothstep(focus, 0, 0.58);
      carry.position.copy(slung);
      carry.position.x += 0.095 * draw - 0.424 * Math.sin(draw * Math.PI);
      carry.position.z -= 0.823 * draw;
      carry.position.y += 0.113 * draw;
      carry.quaternion.copy(slingRotation).slerp(drawRotation, draw);
    }
    phase += dt * 5;
    if (motes.visible) motes.position.x = phase % 22;
    if (yardMode) {
      const close = chase(pos, aim, x, h, z, yaw, pitch, focus, dt, menu);
      if (subjective) {
        pos.set(x, h, z);
        aim.set(x + s * 24, h + pitch * 24, z - c * 24);
        hero.root.visible = combat.showMuzzle && !reduced && !camera.userData.firstMuzzle;
        contact.visible = false;
      }
      camera.userData.aimDistance = pos.distanceTo(aim);
      // A prone model has more depth than a standing one.
      if (close || (!focus && pos.distanceToSquared(hero.root.position) < 1.28))
        hero.root.visible = contact.visible = false;
    } else {
      const distance = 3.42 * (1 - focus),
        lateral = 1.24 * (1 - focus);
      let zoom = 1;
      // Clamp the chase camera to the first obstruction behind the player.
      for (let t = 0.08; t <= 1; t += 0.05) {
        const xx = x + (-s * distance + c * lateral) * t,
          zz = z + (c * distance + s * lateral) * t;
        if (
          layout.some(
            ([a, b, w, d], i) =>
              (i === 1 || i === 2 || i === 3 || i > 11 || (i >= 6 && i <= 10)) &&
              Math.abs(xx - a) < w / 2 + 0.1 &&
              Math.abs(zz - b) < d / 2 + 0.1,
          )
        ) {
          zoom = t - 0.06;
          break;
        }
      }
      pos.set(
        x + (-s * distance + c * lateral) * zoom,
        h + ((pose === 2 ? 0.27 : 0.78) - pitch * 2) * (1 - focus) * zoom + vault * 0.5,
        z + (c * distance + s * lateral) * zoom,
      );
      aim.set(
        x + s * 6,
        h - (pose === 2 ? 0.18 : 0.64) * (1 - focus) + pitch * 6 + vault * 0.5,
        z - c * 6,
      );
    }
    if (menu) {
      pos.set(1.52, 1.48, 17.34);
      aim.set(-0.39, 1.25, 16.55);
      hero.root.rotation.y = 0.62;
    }
    if (gear) {
      const center = x - 0.55 * camera.aspect;
      pos.set(center, 1.13, z + 2.25);
      aim.set(center, 0.9, z);
      hero.root.rotation.y = gear === 'front' ? Math.PI - 0.2 : -0.91;
      contact.rotation.y = hero.root.rotation.y;
    }
    if (camera.userData.replay) {
      pos.set(-4 - 2 * camera.userData.replay, 2.9, -7.4);
      aim.set(-10, 1.7, -14);
    }
    if (camera.userData.photo) {
      pos.set(2.63, 1.4, 11.19);
      aim.set(0.4, 1.04, 16.51);
      hero.root.rotation.y = -0.6;
    }
    if (camera.userData.preview) {
      if (yardMode) {
        pos.set(-15, 14, 32);
        aim.set(-6.7, 1.9, -5);
        hero.root.rotation.y = -yaw;
        motion.reset();
      } else {
        pos.set(-7.5, 6.3, 15);
        aim.set(-5, 3, -6);
      }
      hero.root.visible = contact.visible = false;
    }
    const cinemaFov = yardMode ? combat.cinematic(pos, aim, reduced) : undefined;
    camera.position.copy(pos);
    camera.lookAt(aim);
    if (yardMode && !reduced && !menu && !combat.flying && combat.roll) camera.rotateZ(combat.roll);
    const wide = subjective ? 65 : 54;
    camera.fov = cinemaFov ?? wide - focus * (wide - (compact ? 38 : 23));
    camera.updateProjectionMatrix();
    if (yardMode) {
      camera.updateMatrixWorld();
      combat.draw(dt, pos, economical, focus, reduced, blood, camera);
    }
    hero.detail(0, economical);
    for (const a of crew) {
      a.contact.visible = a.root.visible;
      if (!a.root.visible) continue;
      a.detail(a.root.position.distanceTo(pos), economical);
      a.contact.position.copy(a.root.position);
      a.contact.position.y += 0.011;
      a.head.quaternion.copy(a.baseHead);
      a.animate(
        a.motion || 'Idle',
        yardMode && combat.tracking ? 0 : dt,
        yardMode ? (a.rate ?? 1) : 1,
      );
      a.baseHead.copy(a.head.quaternion);
      if (yardMode && a.nod) a.head.rotation.x += a.nod;
      if (yardMode) a.react?.(combat.tracking ? 0 : dt);
    }
    if (hands)
      hands.draw(
        camera,
        subjective,
        yardMode && combat.flying,
        combat.showMuzzle,
        dt,
        moving ? Math.hypot(dx, dz) : 0,
        stance,
        reload,
        yardMode ? combat.shoulder * (1 - 0.28 * stance) : 0,
        focus,
        reduced,
        yaw,
        camera.userData.obstructed,
        compact,
        swap,
        bolt,
        readyHand,
        reduced || reload || swap || focus ? 0 : release,
        throwTime < 0,
      );
    sky.position.copy(pos);
    sky.position.y -= 3;
    // When looking through the optic with no nearby dynamic casters, the
    // whole static shadow atlas is valid until someone moves into range.
    const dynamic =
      !economical &&
      (hero.root.visible ||
        (yardMode && (watch.some((a) => a.castsShadow) || crew.some((a) => a.castsShadow))));
    if (renderer.shadowMap.autoUpdate !== dynamic) {
      renderer.shadowMap.autoUpdate = dynamic;
      renderer.shadowMap.needsUpdate = true;
    }
    const depth = yardMode && !economical && !reduced ? combat.depth : 0;
    const weatherFog = scene.fog;
    if (yardMode) scene.fog = freightEffects.draw(dt, camera, economical, reduced) ?? weatherFog;
    if (fast) lamp.intensity = 0;
    if (!lens.render(scene, camera, depth, dt, lensReady)) renderer.render(scene, camera);
    scene.fog = weatherFog;
  }
  function project(x, y, z) {
    const p = projected.set(x, y, z).project(camera);
    return [((p.x + 1) * innerWidth) / 2, ((1 - p.y) * innerHeight) / 2, p.z < 1 && p.z > 0];
  }
  let show;
  function portrait(state) {
    show ??= roster(
      renderer,
      [hero, watch[0], ...crew.slice(0, 2), watch[plan.chief]],
      assets.person.animations.find((c) => c.name === 'Idle'),
    );
    show(state);
  }
  return {
    portrait,
    render,
    project,
    crew,
    equip,
    scene,
    lights,
    recording,
    camera,
    weather,
    quality,
    field,
  };
}
