import { portraitDetail } from './cast-detail.js';
import * as T from './three.js';
import { engineer, chief } from './cast-face.js';

const smooth = T.MathUtils.smoothstep;

// Match the unmodified GLB before either ordinary worker or patrol face
// edits. Both LODs use these positions and the original UVs and skin weights.
function portrait(g, boss) {
  const p = g.attributes.position,
    c = g.attributes.color;
  const data = atob(boss ? chief : engineer);
  const delta = (k) => ((data.charCodeAt(k) << 24) >> 24) / 4000;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i) + delta(3 * i);
    let y = p.getY(i) + delta(3 * i + 1);
    let z = p.getZ(i) + delta(3 * i + 2);
    if (boss) {
      const ear = smooth(Math.abs(x), 0.072, 0.089) * smooth(z, -0.066, -0.026);
      x *= 1.065 + 0.152 * (1 - smooth(y, 1.628, 1.73)) + 0.128 * ear;
      y += (y - 1.68) * 0.158 * ear;
      z -= 0.012 * ear;
    }
    const u = Math.abs(x);
    const lip = 1 - smooth(Math.hypot(u * 0.364, y - 1.626), 0.006, 0.011);
    const cheek = 1 - smooth(Math.hypot(u - 0.049, y - 1.667), 0.005, 0.03);
    const front = 1 - smooth(z, -0.128, -0.09);
    if (!boss) {
      const soften = front * (1 - smooth(y, 1.66, 1.69));
      const luma = T.MathUtils.lerp(c.getX(i), 0.95, 0.83 * soften);
      c.setXYZ(
        i,
        luma * (1 + 0.09 * cheek),
        luma * (1 - 0.27 * lip * front - 0.12 * cheek),
        luma * (1 - 0.165 * lip * front - 0.08 * cheek),
      );
      x *= 1 - 0.09 * (1 - smooth(y, 1.603, 1.668));
      if (z < -0.105) {
        const smile =
          (1 - smooth(Math.abs(y - 1.625), 0.007, 0.018)) *
          smooth(u, 0.006, 0.025) *
          (1 - smooth(u, 0.026, 0.042));
        y += 0.0037 * smile;
        z += 0.0018 * (1 - smooth(Math.hypot(u, y - 1.657), 0.008, 0.023));
      }
    } else {
      const beard = 1 - smooth(y - 0.32 * u, 1.597, 1.619);
      const beardShade = 1 - 0.49 * beard * (1 - smooth(z, -0.09, -0.054));
      const stubble =
        beardShade *
        (1 - 0.44 * (1 - smooth(Math.hypot(u * 0.27, y - 1.639), 0.004, 0.01)) * front);
      const luma = stubble * c.getX(i);
      c.setXYZ(i, luma, luma * 0.97, luma * 0.95);
    }
    p.setXYZ(i, x, y, z);
  }
}

function cut(g, skin, boss, kit) {
  const { position: p, skinIndex: b, color: c } = g.attributes;
  const names = skin.skeleton.bones.map((b) => b.name);
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const bone = names[b.getX(i)];
    if (bone === 'Chest' && kit) {
      const s = boss ? 1.1 : 0.79;
      const collar = 1 - 0.79 * smooth(y, 1.582, 1.592);
      x *= s * collar;
      z *= s * collar;
      y = 1.526 + (y - 1.54) * (boss ? 0.83 : 0.86);
      c.setXYZ(
        i,
        c.getX(i) * (boss ? 0.35 : 1.34),
        c.getY(i) * (boss ? 0.54 : 0.56),
        c.getZ(i) * (boss ? 0.85 : 1.12),
      );
    } else if (bone === 'Chest' || bone === 'Hips') {
      const waist = 1 - smooth(Math.abs(y - 1.095), 0.01, 0.33);
      const hem = kit ? 0 : 1 - smooth(y, 0.89, 1.035);
      x *= boss ? 1.09 + 0.14 * waist : 0.92 - 0.1 * waist + 0.135 * hem;
      z *= boss ? 1.02 + 0.086 * waist + 0.065 * hem : 0.962 - 0.064 * waist + 0.14 * hem;
    } else if (/Arm|Elbow|Thigh|Shin/.test(bone)) {
      const leg = /Thigh|Shin/.test(bone);
      const center = (leg ? 0.11 : 0.251 - 0.046 * smooth(y, 1.23, 1.45)) * Math.sign(x);
      const scale = boss ? 1.13 : leg ? 0.93 : 0.81;
      x = center + (x - center) * scale;
      z *= scale;
    }
    p.setXYZ(i, x, y, z);
  }
}

// Run once per featured character. Remove only rigid headgear and the old
// eye and hair inserts from the shared Kit, keeping their harnesses and gloves.
export function dressCast(root, levels, role) {
  const boss = role === 'chief';
  const skin = root.getObjectByName('Skin');
  const head = skin.skeleton.bones.indexOf(root.getObjectByName('Head'));
  for (const part of levels) {
    const { mesh } = part;
    if (!['Skin', 'Kit', 'Patrol', 'Mechanic', 'Jacket'].includes(mesh.name)) continue;
    const fine = part.fine.clone(),
      far = new T.BufferGeometry();
    const { skinIndex: b } = fine.attributes;
    const indices = (g) =>
      mesh.name === 'Skin' ? g.index.array : g.index.array.filter((i) => b.getX(i) !== head);
    fine.setIndex(new T.BufferAttribute(indices(part.fine), 1));
    if (mesh.name === 'Skin') {
      portrait(fine, boss);
      mesh.material.color.set(boss ? 0xedbda4 : 0xffdfd2);
    } else cut(fine, skin, boss, mesh.name === 'Kit');
    fine.computeVertexNormals();
    for (const [name, attr] of Object.entries(fine.attributes)) far.setAttribute(name, attr);
    far.setIndex(new T.BufferAttribute(indices(part.far), 1));
    mesh.geometry = part.fine = fine;
    part.far = far;
    const full = fine.index;
    mesh.onBeforeShadow = () => {
      if (mesh.geometry === fine) fine.index = far.index;
    };
    mesh.onAfterShadow = () => {
      fine.index = full;
    };
  }
  portraitDetail(root, levels, boss);
}
