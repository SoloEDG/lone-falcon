// Offline capability check only. Neither the exporter nor this fixture ships in the APK.
import assert from 'node:assert/strict';
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel: 'chrome', args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  const root = new URL('./node_modules/three/', import.meta.url);
  const modules = new Set([
    'build/three.module.js',
    'examples/jsm/exporters/GLTFExporter.js',
    'examples/jsm/loaders/GLTFLoader.js',
    'examples/jsm/utils/TextureUtils.js',
    'examples/jsm/utils/BufferGeometryUtils.js',
  ]);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.host !== 'appassets.androidplatform.net') return route.abort();
    const name = url.pathname.slice(1);
    if (!name) return route.fulfill({
      contentType: 'text/html',
      body: '<script type="importmap">{"imports":{"three":"/build/three.module.js"}}</script>',
    });
    if (!modules.has(name)) return route.abort();
    return route.fulfill({ contentType: 'text/javascript', path: new URL(name, root).pathname });
  });
  await page.goto('https://appassets.androidplatform.net/');
  const result = await page.evaluate(async () => {
    const T = await import('three');
    const { GLTFExporter } = await import('/examples/jsm/exporters/GLTFExporter.js');
    const { GLTFLoader } = await import('/examples/jsm/loaders/GLTFLoader.js');
    const g = new T.PlaneGeometry(1, 1);
    g.setAttribute('skinIndex', new T.Uint16BufferAttribute(new Uint16Array(16), 4));
    g.setAttribute('skinWeight', new T.Float32BufferAttribute([1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0], 4));
    const tex = new T.DataTexture(new Uint8Array([173, 120, 70, 255]), 1, 1);
    tex.colorSpace = T.SRGBColorSpace;
    tex.needsUpdate = true;
    const sample = new T.SkinnedMesh(g, new T.MeshStandardMaterial({
      map: tex, metalness: 0.25, roughness: 0.75,
    }));
    const joint = new T.Bone();
    joint.name = 'Pivot';
    sample.add(joint);
    sample.bind(new T.Skeleton([joint]));
    const clip = new T.AnimationClip('Move', 1, [
      new T.VectorKeyframeTrack('Pivot.position', [0, 1], [0, 0, 0, 0.5, 0, 0]),
    ]);
    const glb = await new GLTFExporter().parseAsync(sample, { binary: true, animations: [clip] });
    const { scene, animations } = await new GLTFLoader().parseAsync(glb, '');
    const mesh = scene.getObjectByProperty('isSkinnedMesh', true);
    const mixer = new T.AnimationMixer(scene);
    mixer.clipAction(animations[0]).play();
    mixer.update(0.5);
    const renderer = new T.WebGLRenderer();
    renderer.setSize(16, 16);
    scene.add(new T.AmbientLight(0xffffff, 3));
    const camera = new T.PerspectiveCamera(45, 1, 0.1, 10);
    camera.position.z = 2;
    renderer.render(scene, camera);
    const pixel = new Uint8Array(4);
    const gl = renderer.getContext();
    gl.readPixels(8, 8, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
    const report = { revision: T.REVISION, bones: mesh.skeleton.bones.length, clips: animations.length,
      x: mesh.skeleton.bones[0].position.x, texture: mesh.material.map.image.width,
      roughness: mesh.material.roughness, metalness: mesh.material.metalness,
      rendered: pixel[0] > pixel[1] && pixel[1] > pixel[2] && pixel[2] > 0, error: gl.getError() };
    renderer.dispose();
    return report;
  });
  assert.deepEqual(result, { revision: '165', bones: 1, clips: 1, x: 0.25, texture: 1,
    roughness: 0.75, metalness: 0.25, rendered: true, error: 0 });
  console.log('Offline GLB round trip OK', result);
} finally {
  await browser.close();
}
