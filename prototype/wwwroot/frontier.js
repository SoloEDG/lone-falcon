import * as T from './three.js';
import { terrain } from './frontier-terrain.js';
import { kit } from './frontier-kit.js';
import { landmarks } from './frontier-landmarks.js';
import { crossing } from './frontier-crossing.js';

export function createFrontier(scene, maps = {}) {
  const root = new T.Group();
  root.name = 'Red Canyon Highway';
  const previousFog = scene.fog,
    previousBackground = scene.background;
  const time = { value: 0 },
    owned = [],
    rotors = [];
  const ground = terrain(root, maps, owned, time);
  const tools = kit(root, maps, owned);
  landmarks(tools, ground, rotors);
  crossing(tools, ground);
  tools.build();
  const key = new T.DirectionalLight(0xffddac, 3.38);
  key.position.set(42, 50, -27.5);
  const hemi = new T.HemisphereLight(0xc1ddff, 0xf0b47d, 2.06);
  root.add(key, hemi);
  scene.add(root);
  scene.background = new T.Color(ground.air);
  scene.fog = new T.FogExp2(ground.air, 0.0098);
  const sky = ground.sky;
  function update(x, z, dt = 0, still = false) {
    sky.position.set(x, 0, z);
    if (still) return;
    time.value += dt;
    for (const turbine of rotors) turbine.rotation.z += dt * 0.54;
  }
  update(0, 540);
  function dispose() {
    const geos = new Set(),
      materials = new Set();
    root.traverse((part) => {
      if (part.geometry) geos.add(part.geometry);
      if (part.material) materials.add(part.material);
    });
    for (const asset of [...geos, ...materials, ...owned]) asset.dispose();
    root.removeFromParent();
    scene.fog = previousFog;
    scene.background = previousBackground;
  }
  return { update, dispose };
}
