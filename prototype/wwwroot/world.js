import * as T from './three.js';
import { GLTFLoader } from './addons/loaders/GLTFLoader.js';
import { clone } from './addons/utils/SkeletonUtils.js';
import { station } from './station.js';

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
  return { person, maps };
}
function actor(scene, person, maps, x, z, outfit) {
  const root = clone(person.scene),
    mixer = new T.AnimationMixer(root);
  const clips = Object.fromEntries(person.animations.map((c) => [c.name, mixer.clipAction(c)]));
  const materials = {};
  root.traverse((m) => {
    if (!m.isMesh) return;
    m.castShadow = m.receiveShadow = true;
    const name = m.material.name,
      mat = (materials[name] = m.material = m.material.clone());
    if (name === 'Skin') {
      mat.map = maps.skin;
      mat.color.set(outfit ? 0xc89c82 : 0xb58a72);
    }
    if (['Jacket', 'Kit', 'Pack'].includes(name)) {
      mat.normalMap = maps.fabric_pattern_07_nor_gl;
      mat.normalScale.setScalar(0.54);
      mat.map = maps.cracked_concrete_wall;
      mat.color.multiplyScalar(1.38);
    }
    if (outfit && ['Pack', 'Rifle'].includes(name)) m.visible = false;
  });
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
  return { root, animate, materials };
}
export async function makeWorld(layout) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: false });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  document.body.prepend(renderer.domElement);
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(51, 1, 0.045, 190);
  let fast = false;
  function resize() {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(
      Math.min(
        devicePixelRatio,
        1.6,
        Math.sqrt((fast ? 315000 : 1450000) / (innerWidth * innerHeight)),
      ),
    );
    renderer.setSize(innerWidth, innerHeight);
  }
  addEventListener('resize', resize);
  resize();
  const { person, maps } = await resources();
  scene.fog = new T.FogExp2(0xead4b7, 0.017);
  const sky = new T.Mesh(
    new T.SphereGeometry(130, 64, 32),
    new T.ShaderMaterial({
      uniforms: { panorama: { value: maps.goegap }, storm: { value: 0 } },
      vertexShader:
        'varying vec2 tex; void main(){tex=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `uniform sampler2D panorama;
    uniform float storm;
    varying vec2 tex;
    void main(){
      vec3 sky=texture2D(panorama,tex).rgb;
      float mist=1.-smoothstep(.475,.65,tex.y);
      sky=mix(sky,vec3(.86,.73,.61),.37*mist);
      gl_FragColor=vec4(mix(sky,vec3(.84,.54,.27),storm),1.);
      #include <colorspace_fragment>
    }`,
      side: T.BackSide,
      depthWrite: false,
    }),
  );
  sky.renderOrder = -5;
  sky.scale.set(-1, 0.92, 1);
  sky.rotation.y = Math.PI + 0.26;
  scene.add(sky);
  const sun = new T.DirectionalLight(0xffead1, 3.05);
  sun.position.set(33, 26, 15);
  Object.assign(sun.shadow.camera, {
    left: -25,
    right: 25,
    bottom: -26,
    top: 26,
    near: 1,
    far: 85,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.00025;
  sun.shadow.normalBias = 0.018;
  sun.castShadow = true;
  scene.add(sun, new T.HemisphereLight(0xe4efff, 0xc89572, 1.78));
  const { lights, recording } = station(scene, maps, layout);
  const hero = actor(scene, person, maps, 0, 16);
  const carry = hero.root.getObjectByName('Carry'),
    slung = carry.position.clone();
  const contact = new T.Mesh(
    new T.PlaneGeometry(1.2, 0.84).rotateX(-Math.PI / 2),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        'varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec2 v; void main(){gl_FragColor=vec4(.095,.058,.032,.62*(1.-smoothstep(.02,.5,length(v-.5))));}',
    }),
  );
  scene.add(contact);
  const crew = [
    [-1.6, -11, 0x476878],
    [-2.6, -11, 0xb57650],
    [10, -2, 0x8e5e3c],
  ].map(([x, z, c], i) => {
    const a = actor(scene, person, maps, x, z, c);
    if (i !== 1) {
      const hat = new T.MeshStandardMaterial({
        color: i === 0 ? 0x4d4e46 : 0xab723a,
        roughness: 0.86,
      });
      const cap = new T.Mesh(
        new T.SphereGeometry(0.105, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.55),
        hat,
      );
      cap.position.set(0, 0.18, 0.002);
      cap.scale.z = 1.18;
      const brim = new T.Mesh(new T.CylinderGeometry(0.104, 0.105, 0.012, 18), hat);
      brim.position.set(0, 0.168, -0.069);
      a.root.getObjectByName('Head').add(cap, brim);
    }
    a.root.rotation.y = Math.PI;
    a.root.scale.setScalar([0.96, 1.018, 0.93][i]);
    a.root.visible = false;
    return a;
  });
  // Cache the static shadow map in performance mode. Exclude moving subjects
  // and the collectible so they cannot leave stale silhouettes behind.
  function quality(enabled) {
    if (enabled === fast) return;
    fast = enabled;
    for (const item of [hero.root, ...crew.map((a) => a.root), recording]) {
      item.traverse((m) => {
        if (m.isMesh) m.castShadow = !fast;
      });
    }
    renderer.shadowMap.autoUpdate = !fast;
    renderer.shadowMap.needsUpdate = true;
    resize();
  }
  function equip({ blue, night }) {
    hero.materials.Jacket.color.set(blue ? 0x457a97 : 0x686952).multiplyScalar(1.34);
    hero.materials.Pack.color.set(night ? 0x586290 : 0xffffff).multiplyScalar(1.34);
    hero.materials.Rifle.color.set(night ? 0x7291cf : 0xffffff);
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
      size: 0.073,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    }),
  );
  scene.add(motes);
  motes.visible = false;
  function weather(sand, still) {
    sky.material.uniforms.storm.value = sand ? 0.79 : 0;
    scene.fog.color.set(sand ? 0xeeb779 : 0xead4b7);
    scene.fog.density = sand ? 0.049 : 0.015;
    sun.intensity = sand ? 1.88 : 3.05;
    motes.visible = sand && !still;
  }
  const pos = new T.Vector3(),
    aim = new T.Vector3();
  let lastX = 0,
    lastZ = 16,
    phase = 0;
  function render({ x, z, yaw, pitch, pose, walking, dt, focus, vault, menu, vaultOffset = 0 }) {
    z += vaultOffset;
    const h = [1.38, 0.99, 0.39][pose],
      s = Math.sin(yaw),
      c = Math.cos(yaw);
    const dx = x - lastX,
      dz = z - lastZ,
      speed = dt ? Math.hypot(dx, dz) / dt : 0;
    lastX = x;
    lastZ = z;
    const moving = walking && speed > 0.12 && !menu;
    const face = moving ? Math.atan2(-dx, -dz) : -yaw;
    const angle = face - hero.root.rotation.y;
    hero.root.rotation.y += Math.atan2(Math.sin(angle), Math.cos(angle)) * (1 - Math.exp(-dt * 13));
    hero.root.position.set(x, vault, z);
    hero.root.visible = focus < 0.58;
    contact.position.set(x, 0.011, z);
    contact.visible = hero.root.visible && vault < 0.15;
    contact.scale.z = pose === 2 ? 3 : 1;
    contact.rotation.y = hero.root.rotation.y;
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
    carry.rotation.set(-Math.PI * 0.5 * draw, 0, 0.206 * draw);
    for (const a of crew) if (a.root.visible) a.animate('Idle', dt);
    phase += dt * 5;
    if (motes.visible) motes.position.x = phase % 22;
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
    if (menu) {
      pos.set(1.52, 1.48, 17.34);
      aim.set(-0.39, 1.25, 16.55);
      hero.root.rotation.y = 0.62;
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
    camera.position.copy(pos);
    camera.lookAt(aim);
    camera.fov = 54 - focus * 31;
    camera.updateProjectionMatrix();
    sky.position.copy(pos);
    sky.position.y -= 3;
    renderer.render(scene, camera);
  }
  function project(x, y, z) {
    const p = new T.Vector3(x, y, z).project(camera);
    return [((p.x + 1) * innerWidth) / 2, ((1 - p.y) * innerHeight) / 2, p.z < 1 && p.z > 0];
  }
  return { render, project, crew, equip, scene, lights, recording, camera, weather, quality };
}
