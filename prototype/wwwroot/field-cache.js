import * as T from './three.js';
import { RoundedBoxGeometry } from './addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from './addons/utils/BufferGeometryUtils.js';

// Stack the stamped shell, catches, painted bands and electronics in one
// vertex-coloured mesh. The beacon uses one small atlas and the depth buffer.
export function fieldCache(scene, plan, title) {
  const group = new T.Group();
  group.name = 'FieldCache';
  group.visible = false;
  group.position.set(plan.site.x, 0, plan.site.z);
  scene.add(group);
  const pieces = [];
  const box = (x, y, z, w, h, d, tint) => {
    const bevel = Math.min(w, h, d) > 0.05;
    const g = (
      bevel ? new RoundedBoxGeometry(w, h, d, 1, 0.016) : new T.BoxGeometry(w, h, d).toNonIndexed()
    ).translate(x, y, z);
    const a = new Float32Array(g.attributes.position.count * 3);
    const c = new T.Color(tint);
    for (let i = 0; i < a.length; i += 3) c.toArray(a, i);
    g.setAttribute('color', new T.BufferAttribute(a, 3));
    pieces.push(g);
  };
  const accent = 0x38dec0;
  box(0, 0.032, 0, 1, 0.064, 0.67, 0x232923);
  box(0, 0.25, 0, 1.04, 0.41, 0.7, 0x495843);
  box(0, 0.455, 0, 1.09, 0.07, 0.75, 0x171e1d);
  box(0, 0.54, 0, 1.08, 0.108, 0.74, 0x697059);
  for (const side of [-1, 1]) {
    for (const x of [-0.44, 0.44]) {
      box(x, 0.295, side * 0.36, 0.12, 0.56, 0.072, 0x303931);
      box(x, 0.45, side * 0.405, 0.07, 0.15, 0.05, 0xb5b09c);
    }
    box(0, 0.32, side * 0.355, 0.39, 0.035, 0.024, accent);
    for (const x of [-0.44, 0.44]) {
      box(x, 0.45, side * 0.431, 0.049, 0.044, 0.007, 0x282f2e);
      box(x, 0.15, side * 0.398, 0.032, 0.022, 0.008, 0x929581);
      box(x, 0.585, side * 0.31, 0.14, 0.057, 0.165, 0x383f39);
      box(x, 0.619, side * 0.31, 0.038, 0.014, 0.04, 0xadad94);
    }
    for (const x of [-0.32, -0.275, -0.23, 0.23, 0.275, 0.32])
      box(x, 0.216, side * 0.35, 0.024, 0.28, 0.02, 0x384334);
    for (const x of [-0.36, 0.36]) box(x, 0.603, 0, 0.012, 0.026, 0.66, 0xd8a44e);
    for (const z of [-0.19, -0.1, 0, 0.1, 0.19])
      box(side * 0.45, 0.601, z, 0.096, 0.02, 0.034, 0x3e483a);
    box(0, 0.44, side * 0.37, 0.25, 0.04, 0.06, 0x161d19);
    box(side * 0.29, 0.6, 0, 0.082, 0.026, 0.67, 0x272d24);
    box(side * 0.535, 0.31, 0, 0.07, 0.12, 0.26, 0x1d2723);
  }
  box(0, 0.6, 0, 0.44, 0.023, 0.32, 0x293430);
  if (plan.task === 0) {
    box(0, 0.715, 0, 0.56, 0.23, 0.42, 0x343a38);
    box(0, 0.73, 0.215, 0.28, 0.076, 0.02, accent);
    box(-0.21, 1.25, -0.1, 0.022, 0.9, 0.022, 0x111917);
    box(-0.21, 1.71, -0.1, 0.044, 0.06, 0.044, 0xff9225);
  } else if (plan.task === 1) {
    for (const y of [0.65, 0.74]) box(0, y, 0, 0.41, 0.08, 0.51, 0x232c29);
    for (const y of [0.655, 0.743])
      for (const x of [-0.126, 0.126]) {
        box(x, y, 0, 0.048, 0.083, 0.53, 0x65694e);
        box(x, y + 0.044, 0.145, 0.069, 0.015, 0.066, 0xbba773);
      }
    box(0, 0.785, 0, 0.11, 0.016, 0.39, accent);
  } else {
    for (const x of [-0.12, 0.12]) {
      box(x, 0.67, 0, 0.2, 0.11, 0.22, 0xb9822d);
      box(x, 0.73, 0, 0.16, 0.03, 0.18, 0x191f1c);
      box(x, 0.75, 0, 0.09, 0.012, 0.045, accent);
    }
  }
  const paint = document.createElement('canvas');
  paint.width = paint.height = 128;
  const paintCtx = paint.getContext('2d');
  paintCtx.fillStyle = '#f9f9f9';
  paintCtx.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 1500; i++) {
    paintCtx.fillStyle = i % 7 ? '#00000024' : '#55555550';
    paintCtx.fillRect((i * 47.18) % 128, (i * 39.343) % 128, i % 9 ? 1 : 6, 1);
  }
  const paintMap = new T.CanvasTexture(paint);
  paintMap.colorSpace = T.SRGBColorSpace;
  const body = new T.Mesh(
    mergeGeometries(pieces),
    new T.MeshStandardMaterial({ map: paintMap, vertexColors: true, roughness: 0.72 }),
  );
  group.add(body);
  const stamp = document.createElement('canvas');
  stamp.width = 256;
  stamp.height = 96;
  const ink = stamp.getContext('2d');
  ink.fillStyle = '#222d29';
  ink.fillRect(0, 0, 256, 96);
  ink.fillStyle = '#f9f0cf';
  ink.font = 'bold 52px monospace';
  ink.fillText('LF / 0' + (plan.task + 1), 15, 53);
  for (let x = 17; x < 240; x += 7) ink.fillRect(x, 65, 1 + (x % 5), 21);
  const tagMap = new T.CanvasTexture(stamp);
  tagMap.colorSpace = T.SRGBColorSpace;
  const tag = new T.Mesh(
    new T.PlaneGeometry(0.36, 0.135),
    new T.MeshBasicMaterial({ map: tagMap }),
  );
  tag.position.set(0, 0.206, 0.357);
  group.add(tag);
  const ao = document.createElement('canvas');
  ao.width = ao.height = 64;
  const pen = ao.getContext('2d');
  const fade = pen.createRadialGradient(32, 32, 13, 32, 32, 32);
  fade.addColorStop(0, 'rgba(16,12,9,.75)');
  fade.addColorStop(1, 'rgba(16,12,9,0)');
  pen.fillStyle = fade;
  pen.fillRect(0, 0, 64, 64);
  const contact = new T.Mesh(
    new T.PlaneGeometry(2.05, 1.5),
    new T.MeshBasicMaterial({
      map: new T.CanvasTexture(ao),
      transparent: true,
      depthWrite: false,
    }),
  );
  contact.rotation.x = -Math.PI / 2;
  contact.position.set(0.05, 0.035, 0.04);
  group.add(contact);
  for (const piece of pieces) piece.dispose();
  const art = document.createElement('canvas');
  art.width = 384;
  art.height = 128;
  const ctx = art.getContext('2d');
  ctx.fillStyle = '#08201edb';
  ctx.fillRect(16, 4, 352, 80);
  ctx.fillStyle = '#63ffe2';
  ctx.fillRect(16, 4, 7, 80);
  ctx.beginPath();
  ctx.moveTo(163, 94);
  ctx.lineTo(221, 94);
  ctx.lineTo(192, 124);
  ctx.fill();
  ctx.font = 'bold 50px system-ui';
  ctx.textAlign = 'center';
  ctx.fillText(title, 192, 61);
  const texture = new T.CanvasTexture(art);
  texture.colorSpace = T.SRGBColorSpace;
  const beacon = new T.Sprite(
    new T.SpriteMaterial({ map: texture, depthWrite: false, toneMapped: false }),
  );
  beacon.position.y = 2.07;
  beacon.scale.set(2.64, 0.88, 1);
  group.add(beacon);
  function update(frame, view) {
    group.visible = !view.collected && view.phase !== 'Safe';
    const distance = Math.hypot(frame.x - plan.site.x, frame.z - plan.site.z);
    beacon.visible = distance < 29 && distance > 2.45 && !frame.focus;
    const size = T.MathUtils.clamp(0.16 * distance, 1.35, 3.6);
    beacon.scale.set(size, size / 3, 1);
  }
  return {
    update,
    hide() {
      group.visible = false;
    },
  };
}
