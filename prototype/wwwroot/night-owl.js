import * as T from './three.js';

// Machined graphite, teal polymer guards and a short integral suppressor.
// The same three batches are mounted in the view rig and on the Carry bone.
export const owlMuzzle = -0.402;
export function nightOwl(view, metal, batch, hero) {
  const body = new T.Group();
  body.name = 'NightOwl';
  view.add(body);
  const { box: b, shaft: c, add, finish } = batch(body, metal, 'OwlReceiver');
  const gunmetal = 0x39464c,
    shadow = 0x111b1e,
    carbon = 0x253035,
    wear = 0x819297,
    teal = 0x0c817e,
    aqua = 0x2bd1b6,
    pale = 0xb7ded0,
    brass = 0xffaf44;
  // Skeleton stock, twin guide rails and a rubber cheek pad.
  for (const side of [-1, 1]) {
    c(wear, 0.205, 0.106, 0.009, -0.027, side * 0.024);
    c(carbon, 0.205, 0.094, 0.01, 0.014, side * 0.024);
  }
  b(shadow, 0, -0.02, 0.264, 0.071, 0.112, 0.031, 0.009);
  b(gunmetal, 0, 0.016, 0.219, 0.074, 0.032, 0.102, 0.008);
  b(teal, 0, 0.015, 0.19, 0.077, 0.04, 0.021, 0.007);
  b(shadow, 0, -0.074, 0.101, 0.054, 0.133, 0.065, 0.009, -0.15);
  b(gunmetal, 0, -0.061, 0.04, 0.014, 0.013, 0.092);
  b(carbon, 0, -0.061, 0.03, 0.011, 0.04, 0.009, 0.001, -0.28);
  // Split receiver and selector. Raised side plates leave the bolt race open.
  b(carbon, 0, 0.002, 0.012, 0.084, 0.081, 0.328, 0.012);
  b(shadow, 0, -0.024, -0.043, 0.075, 0.056, 0.214, 0.009);
  b(gunmetal, 0, 0.032, 0.018, 0.081, 0.034, 0.302, 0.007);
  b(teal, 0, 0.021, 0.133, 0.085, 0.05, 0.038, 0.007);
  b(carbon, 0, 0.04, 0.091, 0.073, 0.025, 0.106, 0.006);
  b(teal, 0, 0.049, 0.103, 0.042, 0.009, 0.086, 0.004);
  b(shadow, 0, 0.053, 0.109, 0.021, 0.004, 0.068);
  for (const s of [-1, 1]) {
    b(shadow, 0.043 * s, 0.008, 0.023, 0.005, 0.031, 0.14, 0.002);
    b(teal, 0.044 * s, -0.016, 0.041, 0.006, 0.012, 0.175, 0.002);
    b(aqua, 0.047 * s, -0.016, 0.11, 0.002, 0.009, 0.032);
    b(gunmetal, 0.044 * s, -0.035, 0.088, 0.005, 0.025, 0.036, 0.002);
    for (let j = 0; j < 3; j++)
      b(j === 1 ? brass : wear, 0.047 * s, -0.035, 0.078 + j * 0.009, 0.002, 0.01, 0.004, 0, -0.3);
    for (const z of [-0.085, 0.123, 0.158]) {
      add(
        new T.CylinderGeometry(0.004, 0.004, 0.009, 8),
        wear,
        s * 0.041,
        0.016,
        z,
        0,
        0,
        Math.PI / 2,
      );
      b(shadow, s * 0.046, 0.016, z, 0.002, 0.0017, 0.006, 0, 0.62);
    }
  }
  // Open reflex sight with a folded protector, zeroing dial and luminous bars.
  b(shadow, 0, 0.048, -0.067, 0.062, 0.018, 0.166, 0.004);
  for (let i = 0; i < 10; i++)
    b(i === 9 ? wear : gunmetal, 0, 0.058, -0.139 + 0.015 * i, 0.066, 0.009, 0.009);
  b(carbon, 0, 0.06, -0.015, 0.075, 0.023, 0.087, 0.004);
  b(teal, 0, 0.071, -0.003, 0.066, 0.006, 0.054);
  for (const s of [-1, 1]) {
    b(gunmetal, 0.036 * s, 0.094, -0.033, 0.009, 0.052, 0.023, 0.003);
    b(shadow, 0.036 * s, 0.094, -0.022, 0.008, 0.047, 0.003);
    b(aqua, 0.036 * s, 0.089, -0.02, 0.004, 0.016, 0.002);
    b(carbon, 0.028 * s, 0.12, -0.033, 0.01, 0.026, 0.023, 0.002, 0, s * 0.71);
    b(wear, 0.03 * s, 0.119, -0.02, 0.006, 0.013, 0.002, 0, s * 0.71);
  }
  b(carbon, 0, 0.128, -0.033, 0.047, 0.009, 0.023, 0.003);
  b(brass, 0, 0.076, -0.041, 0.004, 0.008, 0.005);
  add(
    new T.CylinderGeometry(0.012, 0.012, 0.011, 12),
    carbon,
    -0.041,
    0.069,
    0.004,
    0,
    0,
    Math.PI / 2,
  );
  // Vented composite handguard over a steel barrel.
  c(shadow, -0.179, 0.109, 0.034);
  b(teal, 0, -0.004, -0.143, 0.079, 0.078, 0.135, 0.013);
  b(carbon, 0, 0.031, -0.158, 0.065, 0.019, 0.081, 0.004);
  for (let j = 0; j < 4; j++) {
    b(shadow, 0, 0.041, -0.183 + j * 0.016, 0.044, 0.003, 0.01);
    for (const s of [-1, 1])
      b(shadow, s * 0.039, 0.009, -0.185 + j * 0.024, 0.004, 0.022, 0.012, 0.001, -0.39);
  }
  b(carbon, 0, -0.039, -0.142, 0.068, 0.022, 0.128, 0.004);
  b(shadow, 0, -0.056, -0.187, 0.054, 0.037, 0.023, 0.005, 0.26);
  c(gunmetal, -0.227, 0.055, 0.028);
  c(wear, -0.238, 0.014, 0.032);
  c(shadow, -0.315, 0.154, 0.037);
  c(carbon, -0.327, 0.117, 0.0378);
  for (let j = 0; j < 12; j++) {
    const a = (Math.PI * j) / 6;
    b(gunmetal, 0.037 * Math.cos(a), 0.037 * Math.sin(a), -0.329, 0.003, 0.006, 0.075, 0, a);
  }
  for (const [z, r, tint, len] of [
    [-0.248, 0.039, teal, 0.015],
    [-0.259, 0.039, aqua, 0.004],
    [-0.283, 0.0385, wear, 0.003],
    [-0.374, 0.0385, teal, 0.008],
    [-0.391, 0.038, gunmetal, 0.015],
    [-0.399, 0.032, shadow, 0.005],
    [-0.401, 0.013, 0x070b0c, 0.002],
  ])
    c(tint, z, len, r);
  finish();
  const slider = batch(body, metal, 'OwlBolt');
  for (const side of [-1, 1]) {
    slider.box(wear, side * 0.046, 0.008, 0.003, 0.004, 0.017, 0.087);
    slider.box(shadow, side * 0.048, 0.008, 0.008, 0.002, 0.01, 0.041);
    slider.box(brass, side * 0.05, 0.008, 0.019, 0.002, 0.009, 0.016);
  }
  slider.box(gunmetal, -0.055, 0.009, -0.033, 0.03, 0.019, 0.018, 0.003);
  slider.box(shadow, -0.071, 0.01, -0.033, 0.016, 0.025, 0.025, 0.003);
  const bolt = slider.finish();
  const clip = batch(body, metal, 'OwlMagazine');
  clip.box(gunmetal, 0, -0.115, -0.036, 0.052, 0.172, 0.06, 0.006, 0.061);
  clip.box(shadow, 0, -0.196, -0.041, 0.063, 0.028, 0.072, 0.005, 0.061);
  clip.box(teal, 0, -0.182, -0.04, 0.057, 0.014, 0.069, 0.003, 0.061);
  for (let i = 0; i < 5; i++)
    clip.box(i === 3 ? brass : carbon, -0.026, -0.086 - 0.017 * i, -0.04, 0.003, 0.008, 0.034);
  const mag = clip.finish();

  const carry = hero.getObjectByName('Carry');
  let longGun;
  hero.traverse((part) => {
    if (part.material?.name === 'Rifle') longGun = part;
  });
  const world = body.clone();
  world.name = 'OwlCarry';
  const finishWorld = metal.clone();
  for (const part of world.children) {
    part.material = finishWorld;
    part.castShadow = part.receiveShadow = true;
  }
  carry.add(world);
  const magazine = world.getObjectByName('OwlMagazine');
  const bone = hero.getObjectByName('Magazine');
  const slide = world.getObjectByName('OwlBolt');
  const barrel = carry.userData.muzzle;
  carry.userData = { ...carry.userData };
  const short = [0, 0, owlMuzzle];
  world.visible = body.visible = false;
  return {
    body,
    bolt,
    mag,
    select(compact, action) {
      world.visible = compact;
      longGun.visible = !compact;
      carry.userData.muzzle = compact ? short : barrel;
      if (compact) {
        magazine.position.copy(bone.position);
        slide.position.z = action;
      }
    },
  };
}
