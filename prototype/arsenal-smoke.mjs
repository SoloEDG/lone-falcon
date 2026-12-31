import assert from 'node:assert/strict';

// Use the packaged world and fixed mission snapshots. Verify the visible
// weapon, the world attachment and the ballistic origin together.
export async function arsenalSmoke(page) {
  const report = await page.evaluate(async () => {
    const { makeWorld } = await import('./world.js');
    const read = (name, ...args) => JSON.parse(DotNet.invokeMethod('FalconTrial', name, ...args));
    const world = await makeWorld(read('Layout'), read('YardLayout'));
    const actors = world.field(true);
    const s = read('YardView', 0);
    const f = {
      x: 0,
      z: 36,
      eye: s.eye,
      yaw: 0,
      pitch: 0,
      pose: 0,
      vault: 0,
      focus: 0,
      first: true,
      walking: false,
      menu: false,
      dt: 1 / 60,
      weapon: 0,
      swap: 0,
      reload: 0,
    };
    const root = world.scene.getObjectByName('FirstPerson');
    const rifle = root.getObjectByName('Falcon07').parent,
      owl = root.getObjectByName('NightOwl');
    const carry = world.scene.getObjectByName('OwlCarry');
    const bolt = owl.getObjectByName('OwlBolt'),
      mag = owl.getObjectByName('OwlMagazine');
    const rigs = [];
    world.scene.traverse((o) => {
      if (o.name === 'DistantPatrol') rigs.push(o.parent);
    });
    let renderer;
    world.scene.onBeforeRender = (r) => {
      renderer = r;
    };
    const check = (ok, message) => {
      if (!ok) throw Error(message);
    };
    const render = (changes = {}) => {
      Object.assign(f, changes);
      Object.assign(s, { swap: f.swap, reload: f.reload, weapon: f.weapon });
      actors.sync(s, f);
      world.render(f);
      if (!f.focus && f.first)
        check(
          owl.visible === !!f.weapon && rifle.visible !== owl.visible,
          'Incorrect first-person model',
        );
      check(carry.visible === !!f.weapon, 'Incorrect shoulder model');
      check(!renderer.getContext().getError(), 'WebGL failure');
    };
    render();
    const gl = renderer.getContext(),
      created = [],
      restore = [];
    for (const key of [
      'createShader',
      'linkProgram',
      'createBuffer',
      'createVertexArray',
      'createTexture',
    ]) {
      const prev = gl[key];
      gl[key] = (...args) => {
        created.push(key);
        return prev.apply(gl, args);
      };
      restore.push(() => {
        gl[key] = prev;
      });
    }
    try {
      const camera = world.camera;
      const reach = () => camera.position.distanceTo(camera.userData.firstMuzzle);
      const long = reach();
      render({ focus: 1 });
      check(camera.fov === 23, 'Changed rifle scope');
      render({ focus: 0, swap: 0.281 });
      const before = owl.parent.position.clone();
      render({ weapon: 1, swap: 0.279 });
      check(
        before.y < -0.37 && before.distanceTo(owl.parent.position) < 0.065,
        'Visible model pop',
      );
      render({ swap: 0 });
      const short = reach();
      check(short < long - 0.12 && short > 0.65, 'Wrong compact muzzle');
      render({ focus: 1 });
      check(camera.fov === 38, 'Wrong compact scope');
      render({ focus: 0, first: false });
      check(
        !root.visible && carry.visible && carry.parent.userData.muzzle[2] > -0.5,
        'Incorrect third-person muzzle',
      );
      render({ first: true, reload: 0.55 });
      check(
        mag.position.y < -0.16 && carry.getObjectByName('OwlMagazine').position.y < -0.12,
        'Magazine still seated',
      );
      render({ reload: 0.24 });
      check(bolt.position.z > 0.033, 'No charging stroke');
      render({ reload: 0 });
      check(mag.position.y === 0 && bolt.position.z === 0, 'Not in battery');
      const shot = {
        origin: camera.userData.firstMuzzle.toArray(),
        velocity: [0, 0, -150],
        speed: 150,
        duration: 0.25,
        surface: 1,
      };
      actors.shot(shot, false);
      render();
      check(bolt.position.z > 0.015, 'No cycling action');
      for (let j = 0; j < 7; j++) render();
      actors.shot(shot, false);
      render();
      let trails = 0;
      world.scene.traverseVisible((o) => {
        if (o.material?.uniforms?.gain) trails++;
      });
      check(trails >= 2, 'Automatic fire overwrote a live trajectory');
      actors.stop();
      // Bring all four types up close, then move the marksman beyond LOD.
      s.guards.forEach((p, i) =>
        Object.assign(p, {
          x: (i - 1.5) * 1.31,
          z: i < 4 ? 31 : 44,
          yaw: Math.PI,
          seen: 1,
          sees: 1,
          role: i % 4,
          aim: 0,
          walk: 0,
        }),
      );
      render();
      const has = (i, name) => rigs[i].getObjectByName(name).visible;
      check(
        !has(0, 'AssaultRig') &&
          has(1, 'AssaultRig') &&
          has(2, 'SniperOptic') &&
          has(3, 'HeavyHelmet'),
        'Wrong outfit',
      );
      const glint = rigs[2].getObjectByName('SniperGlint');
      check(!glint.visible, 'Spurious scope warning');
      s.guards[2].aim = 0.6;
      render();
      check(glint.visible && glint.material.depthTest, 'No line-of-sight warning');
      s.guards[2].z = 12;
      render();
      check(glint.visible && has(2, 'DistantPatrol'), 'Lost distant scope warning');
      s.guards[2].sees = 0;
      render();
      check(!glint.visible, 'Warning through cover');
      render({ weapon: 0 });
      check(!carry.visible && Math.abs(long - reach()) < 0.02, 'Weapon did not reset');
      return { long, short, trails, created };
    } finally {
      restore.forEach((reset) => reset());
    }
  });
  console.log('Arsenal rendering', JSON.stringify(report));
  assert.deepEqual(report.created, []);
}
