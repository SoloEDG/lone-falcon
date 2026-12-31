import assert from 'node:assert/strict';

// Drive only the renderer from copies of the bridge snapshot. This lets the
// test sample both corridors, including 1 ms before the handover, regardless
// of the desktop GPU's frame rate. --drop covers the running mission.
export async function airliftSmoke(page) {
  const report = await page.evaluate(async () => {
    const { makeWorld } = await import('./world.js');
    const read = (name, ...args) => JSON.parse(DotNet.invokeMethod('FalconTrial', name, ...args));
    const plan = read('YardLayout');
    const initial = read('YardView', 0);
    const world = await makeWorld(read('Layout'), plan);
    const actors = world.field(true);
    const frame = {
      x: 0,
      z: 36,
      eye: initial.eye,
      yaw: 0,
      pitch: 0.18,
      pose: 0,
      vault: 0,
      focus: 0,
      first: true,
      walking: false,
      menu: false,
      dt: 1 / 60,
    };
    let renderer;
    world.scene.onBeforeRender = (r) => {
      renderer = r;
    };
    actors.sync(initial, frame);
    world.render(frame);
    const rigs = [];
    world.scene.traverse((o) => {
      if (o.name === 'DistantPatrol') rigs.push(o.parent);
    });
    const reserves = rigs.slice(plan.patrols, plan.patrols + 2);
    const pursuit = rigs.slice(plan.patrols + 2);
    const lift = world.scene.getObjectByName('Airlift');
    const ropes = lift.getObjectByName('DropRopes');
    const dust = lift.getObjectByName('RotorWash');
    const rotor = lift.getObjectByName('MainRotor').parent;
    const hull = lift.getObjectByName('Transport');
    const door = lift.getObjectByName('SlidingDoor');
    const check = (ok, message) => {
      if (!ok) throw Error(message);
    };
    check(
      initial.guards.length === 7 && rigs.length === plan.maxGuards && reserves.length === 2,
      'Wrong reserve count',
    );
    check(!lift.visible && reserves.every((o) => !o.visible), 'Premature deployment');
    let draws = 0;
    lift.traverse((o) => {
      if (o.isMesh) o.onBeforeRender = () => draws++;
    });
    const gl = renderer.getContext();
    const results = [];
    for (const z of [10, -10]) {
      world.quality(z < 0);
      frame.z = z + 26;
      actors.sync(initial, frame);
      world.render(frame);
      const created = [];
      const restore = [];
      // Hover and insertion must reuse resources uploaded under the briefing.
      for (const key of [
        'linkProgram',
        'createShader',
        'createBuffer',
        'createTexture',
        'createVertexArray',
      ]) {
        const original = gl[key];
        gl[key] = (...args) => {
          created.push(key);
          return original.apply(gl, args);
        };
        restore.push(() => {
          gl[key] = original;
        });
      }
      const state = {
        ...initial,
        dropZ: z,
        dropX: 0,
        leftZ: z - 1.2,
        rightZ: z + 0.9,
        guards: [...initial.guards],
      };
      function draw(t) {
        draws = 0;
        state.dropTime = t;
        actors.sync(state, frame);
        world.render(frame);
        check(
          pursuit.every((o) => !o.visible),
          'Pursuit entered the drop',
        );
        check(gl.getError() === gl.NO_ERROR, 'WebGL error at ' + t);
        return reserves.map((o) => o.position.clone());
      }
      try {
        draw(2.5);
        check(
          lift.visible && !ropes.visible && !door.position.z && hull.position.y > 10,
          'Approach',
        );
        const start = draw(6.22);
        check(
          ropes.visible && door.position.z < -1.5 && reserves.every((o) => o.visible),
          'Failed to deploy',
        );
        const mid = draw(7.26);
        const cost = draws;
        check(cost >= 10 && cost <= 14 && dust.visible, 'Unexpected aircraft draw count ' + cost);
        const blade = rotor.rotation.y;
        const paused = draw(7.26);
        check(
          mid.every((v, i) => v.equals(paused[i])) && blade === rotor.rotation.y,
          'Moved while paused',
        );
        const end = draw(8.499);
        check(
          start.every((v, i) => v.y > 5 && mid[i].y < v.y && mid[i].y > 2 && end[i].y < 0.01),
          'Invalid descent',
        );
        check(state.guards.length === 7, 'Rider entered the active target list early');
        for (const side of [-1, 1]) {
          state.guards.push({
            ...initial.guards[0],
            role: side < 0 ? 1 : 3,
            x: side * 1.45,
            z: side < 0 ? state.leftZ : state.rightZ,
            yaw: z > 0 ? side * 0.15 : Math.PI - side * 0.15,
            walk: 0,
            seen: 1,
          });
        }
        const landed = draw(8.5);
        const drift = Math.max(...landed.map((v, i) => v.distanceTo(end[i])));
        check(drift < 0.001 && reserves.every((o) => o.visible), 'Discontinuous landing ' + drift);
        draw(10);
        check(lift.visible && hull.position.y > 12 && !ropes.visible, 'Departure');
        draw(12);
        check(
          !lift.visible && draws === 0 && reserves.every((o) => o.visible),
          'Invalid departure cleanup',
        );
        actors.sync(initial, frame);
        world.render(frame);
        check(!lift.visible && reserves.every((o) => !o.visible), 'Riders left behind after retry');
        results.push({ z, draws: cost, drift, created, puffs: dust.count });
      } finally {
        restore.forEach((fn) => fn());
      }
    }
    return results;
  });
  console.log('Airlift rendering', JSON.stringify(report));
  for (const { created } of report) assert.deepEqual(created, []);
  assert.ok(report[1].puffs < report[0].puffs);
}
