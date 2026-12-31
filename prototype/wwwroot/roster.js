import * as T from './three.js';
import { clone } from './addons/utils/SkeletonUtils.js';
import { rifleMotion } from './field-motion.js';

// This scene shares the live clothing, meshes and renderer. Only the poses
// belong to the viewer, so turning the model cannot move an in-game actor.
export function roster(renderer, actors, idle) {
  const set = new T.Scene();
  const camera = new T.PerspectiveCamera(23, 1, 0.1, 15);
  const fill = new T.HemisphereLight(0xdbeaff, 0xc7aa89, 1.53);
  const key = new T.DirectionalLight(0xffdfb9, 3.2);
  const rim = new T.DirectionalLight(0x9fe4fa, 4.6);
  key.position.set(4, 5, 4);
  rim.position.set(-4, 3, -4);
  set.add(fill, key, rim);
  const backdrop = document.createElement('canvas');
  backdrop.width = 1024;
  backdrop.height = 512;
  const ink = backdrop.getContext('2d');
  const glow = ink.createRadialGradient(667, 217, 0, 667, 217, 552);
  glow.addColorStop(0, '#5c7478');
  glow.addColorStop(0.58, '#243942');
  glow.addColorStop(1, '#0b151c');
  ink.fillStyle = glow;
  ink.fillRect(0, 0, 1024, 512);
  ink.fillStyle = 'rgba(188,226,230,.055)';
  for (let x = 0; x < 1024; x += 48) ink.fillRect(x, 0, 1, 512);
  for (let y = 0; y < 512; y += 48) ink.fillRect(0, y, 1024, 1);
  set.background = new T.CanvasTexture(backdrop);
  set.background.colorSpace = T.SRGBColorSpace;
  const models = [];
  function model(i) {
    const actor = actors[i];
    actor.detail(0, false);
    const root = clone(actor.root);
    root.visible = true;
    root.position.set(0, 0, 0);
    root.rotation.set(0, 0, 0);
    const mixer = new T.AnimationMixer(root);
    mixer.clipAction(idle).play();
    mixer.update(0.1);
    const motion = i < 2 || i === 4 ? rifleMotion(root) : null;
    return { root, motion };
  }
  const spot = new T.Mesh(
    new T.PlaneGeometry(1.18, 0.18),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      vertexShader:
        'varying vec2 v;void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:
        'varying vec2 v;void main(){gl_FragColor=vec4(.02,.04,.05,.9*(1.-smoothstep(.02,.5,length(v-.5))));}',
    }),
  );
  spot.position.z = -0.38;
  set.add(spot);
  let shown;
  return ({ index, yaw, close, reload }) => {
    const { root, motion } = (models[index] ??= model(index));
    if (shown !== root) {
      if (shown) set.remove(shown);
      set.add(root);
      shown = root;
    }
    motion?.hold(index === 0 ? -0.04 : -0.16, 0, 0, 0, reload);
    root.rotation.y = yaw;
    // Off-axis projection keeps a straight-on perspective at every aspect.
    const aspect = innerWidth / innerHeight;
    const height = (close ? Math.max(1.16, 2.39 / aspect) : 2.13) * root.scale.y;
    const offset = motion ? 0.05 * Math.cos(yaw) - 0.246 * Math.sin(yaw) : 0;
    const center = (close ? 1.344 : 0.941) * root.scale.y;
    const distance = height / (2 * Math.tan((camera.fov * Math.PI) / 360));
    camera.position.set(offset, center, distance - (motion ? 0.246 * Math.cos(yaw) : 0));
    camera.setViewOffset(innerWidth, innerHeight, -0.14 * innerWidth, 0, innerWidth, innerHeight);
    spot.position.y = (-0.38 * center) / distance + 0.013;
    spot.visible = !close;
    renderer.render(set, camera);
  };
}

// The turntable is event driven. Only an explicit reload runs a short loop.
export function inspectCharacters(render, back) {
  const panel = document.getElementById('roster');
  const buttons = [...panel.querySelectorAll('[data-actor]')];
  const zoom = panel.querySelector('#magnify'),
    reload = panel.querySelector('#demo');
  const state = { index: 0, yaw: -2.13, close: true, reload: 0 };
  let drag, request;
  const draw = () => render(state);
  function select(index) {
    cancelAnimationFrame(request);
    state.index = index;
    state.yaw = index < 2 ? -2.13 : -2.72;
    state.reload = 0;
    buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)));
    reload.hidden = index === 2 || index === 3;
    draw();
  }
  buttons.forEach((b, i) => (b.onclick = () => select(i)));
  function leave() {
    cancelAnimationFrame(request);
    removeEventListener('resize', draw);
    removeEventListener('keydown', escape);
    panel.hidden = true;
    back();
  }
  function escape(e) {
    if (e.key === 'Escape') leave();
  }
  panel.querySelector('#returnKit').onclick = leave;
  zoom.textContent = '看全身';
  zoom.onclick = () => {
    state.close = !state.close;
    zoom.textContent = state.close ? '看全身' : '看近景';
    draw();
  };
  panel.querySelector('#turn').onclick = () => {
    state.yaw += Math.PI;
    draw();
  };
  reload.onclick = () => {
    cancelAnimationFrame(request);
    const start = performance.now();
    function tick(now) {
      state.reload = Math.max(0, 1.35 - (now - start) / 1000);
      draw();
      if (state.reload > 0) request = requestAnimationFrame(tick);
    }
    request = requestAnimationFrame(tick);
  };
  panel.onpointerdown = (e) => {
    if (drag || e.target.closest('button')) return;
    panel.setPointerCapture(e.pointerId);
    drag = { id: e.pointerId, x: e.clientX, yaw: state.yaw };
  };
  panel.onpointermove = (e) => {
    if (e.pointerId !== drag?.id) return;
    state.yaw = drag.yaw + ((e.clientX - drag.x) * 5.8) / innerHeight;
    draw();
  };
  panel.onlostpointercapture =
    panel.onpointercancel =
    panel.onpointerup =
      (e) => {
        if (e.pointerId === drag?.id) drag = null;
      };
  addEventListener('resize', draw);
  addEventListener('keydown', escape);
  panel.hidden = false;
  select(0);
}
