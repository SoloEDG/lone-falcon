import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';

// Route real shots through the package's C# bridge, then sample deterministic
// render instants without waiting on Chrome's display clock or device speed.
export async function demolitionSmoke(page) {
  const { report, frames } = await page.evaluate(async () => {
    const { makeWorld } = await import('./world.js');
    const { coverSet } = await import('./ordnance.js');
    const invoke = (name, ...values) => DotNet.invokeMethod('FalconTrial', name, ...values);
    const read = (...args) => JSON.parse(invoke(...args));
    const plan = read('YardLayout');
    const world = await makeWorld(read('Layout'), plan);
    const cover = coverSet(plan.blocks);
    const actors = world.field(true);
    const initial = read('YardView', 0);
    const f = {
      x: 0,
      z: 36,
      eye: initial.eye,
      pose: 0,
      pitch: -0.09,
      yaw: 0.55,
      first: true,
      focus: 0,
      dt: 1 / 30,
      walking: false,
      menu: false,
      vault: 0,
      weapon: 0,
      swap: 0,
    };
    const report = {},
      frames = {};
    const get = (name) => world.scene.getObjectByName(name);
    const check = (ok, why) => {
      if (!ok) throw Error(why);
    };
    const boxes = get('CargoCases'),
      barrels = get('FuelDrums'),
      arcs = get('SmokeArc'),
      clouds = get('Billows');
    let state = initial,
      renderer,
      drawnFog;
    world.scene.onBeforeRender = (r) => {
      renderer = r;
      drawnFog = world.scene.fog;
    };
    const draw = (steps = 1) => {
      actors.sync(state, f);
      for (let i = 0; i < steps; i++) world.render(f);
      check(!renderer.getContext().getError(), 'WebGL error');
    };
    const capture = (key) => {
      frames[key] = renderer.domElement.toDataURL('image/jpeg', 0.957).split(',')[1];
    };
    // Measure the actual quads submitted by the packaged renderer. Transform
    // opposite corners using the billboard shader's camera-facing basis.
    const corner = world.camera.position.clone();
    const centre = corner.clone();
    function screenCoverage() {
      const camera = world.camera;
      const m = clouds.instanceMatrix.array;
      let area = 0;
      const clamp = (v) => Math.min(1, Math.max(0, 0.5 + v * 0.5));
      for (let i = 0; i < 16 * clouds.count; i += 16) {
        centre.fromArray(m, i + 12).applyMatrix4(camera.matrixWorldInverse);
        corner
          .set(centre.x - m[i] / 2, centre.y - m[i + 1] / 2, centre.z)
          .applyMatrix4(camera.projectionMatrix);
        const x = clamp(corner.x),
          y = clamp(corner.y);
        corner
          .set(centre.x + m[i] / 2, centre.y + m[i + 1] / 2, centre.z)
          .applyMatrix4(camera.projectionMatrix);
        area += (clamp(corner.x) - x) * (clamp(corner.y) - y);
      }
      return area;
    }
    const ambientFog = world.scene.fog;
    function enterSmoke(limit) {
      let peak = 0;
      for (const focus of [0, 1]) {
        f.focus = focus;
        for (const z of [36, 34, 32, 31, 30, 29, 28, 27, 26, 25, 24, 21]) {
          f.z = z;
          draw();
          peak = Math.max(peak, screenCoverage());
          if (z === 26) check(drawnFog !== ambientFog, 'Camera clear in dense smoke');
          if (z === 21) check(drawnFog === ambientFog, 'Fog remained after walking out');
          check(world.scene.fog === ambientFog, 'Smoke altered the persistent weather');
        }
      }
      check(peak > 0.5 && peak <= limit + 0.0001, 'Smoke exceeded fill limit ' + peak);
      f.z = 36;
      f.focus = 0;
      draw();
      return peak;
    }
    draw();
    check(boxes.count === 7 && barrels.count === 6, 'Freight batches');
    capture('freight');
    const gl = renderer.getContext(),
      created = [],
      restore = [];
    for (const key of [
      'linkProgram',
      'createShader',
      'createBuffer',
      'createTexture',
      'createVertexArray',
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
    const near = (kind) => cover.props.findIndex((b) => b[5] === kind && b[1] > 28);
    const box = near(3),
      drum = near(8);
    const shoot = (id, shift = 0) => {
      const [x, z, , , h] = cover.props[id];
      const dx = x + shift - f.x,
        dz = f.z - z;
      f.yaw = Math.atan2(dx, dz);
      f.pitch = (h * 0.58 - f.eye) / Math.hypot(dx, dz);
      draw();
      const m = world.camera.matrixWorld.elements;
      const path = read(
        'YardShot',
        m[12],
        m[13],
        m[14],
        -m[8],
        -m[9],
        -m[10],
        world.camera.userData.aimDistance,
        ...world.camera.userData.firstMuzzle.toArray(),
      );
      check(path.prop === id, 'Expected prop ' + id + ' received ' + JSON.stringify(path));
      state = read('YardView', 0);
      actors.sync(state, f);
      cover.removeBroken(state.props);
      actors.shot(path, false);
      return path;
    };
    function wait() {
      for (let t = 0; !state.ready && t < 26; t++) state = read('YardView', 0.05);
      draw(14);
    }
    try {
      shoot(box, -0.129);
      draw(5);
      check(state.props[box] === 2 && get('WoodFractures').count === 1, 'First wood impact');
      wait();
      shoot(box, 0.31);
      draw(5);
      check(state.props[box] === 1 && get('WoodFractures').count === 2, 'Second wood impact');
      f.focus = 1;
      draw();
      capture('punctures');
      f.focus = 0;
      wait();
      const shot = shoot(drum);
      f.dt = shot.duration * 0.5;
      draw();
      check(barrels.count === 6, 'Drum vanished before contact');
      f.dt = 1 / 30;
      draw(5);
      check(
        barrels.count === 5 && boxes.count === 6 && !get('WoodFractures').visible,
        'Blast did not remove crate and drum',
      );
      check(
        get('HotStreaks').visible && get('Fragments').visible && clouds.visible,
        'Missing debris',
      );
      capture('detonation');
      report.flameArea = screenCoverage();
      check(report.flameArea > 0 && report.flameArea <= 3.1501, 'Blast exceeded fill limit');
      report.fireLayers = clouds.count;
      draw(9);
      capture('combustion');
      draw(22);
      capture('dust');
      draw(76);
      check(
        !clouds.visible && !get('HotStreaks').visible && get('BlastScars').count === 1,
        'Scorch or effect lifetime',
      );
      capture('scorch');
      f.yaw = 0;
      f.pitch = -0.12;
      const goal = { x: 0, z: 26 };
      actors.smokeAim(goal, f);
      draw();
      check(arcs.visible && get('SmokeLanding').visible, 'No throw preview');
      capture('smoke-aim');
      actors.smokeAim(null);
      check(!arcs.visible && !get('SmokeLanding').visible, 'Stale preview');
      check(invoke('YardSmoke', goal.x, goal.z), 'Smoke was rejected');
      state = read('YardView', 0);
      draw();
      check(get('SmokeCanister').visible && !clouds.visible, 'Invalid release');
      for (let j = 0; j < 5; j++) state = read('YardView', 0.05);
      draw();
      const can = get('SmokeCanister');
      const u = state.smokeTime / 0.52;
      const handY = Math.max(0.23, f.eye - 0.45);
      const height = handY * (1 - u) + 0.1 * u + 1.326 * u * (1 - u);
      check(Math.abs(height - can.position.y) < 0.002, 'Trajectory mismatch');
      for (let j = 0; j < 65 && state.smokeTime < 1.81; j++) state = read('YardView', 0.05);
      draw();
      capture('smoke-screen');
      check(clouds.visible && state.smokeRadius === 4.5, 'Missing screen');
      report.smokeLayers = clouds.count;
      const saved = clouds.instanceMatrix.array.slice();
      draw(2);
      check(
        saved.every((v, i) => v === clouds.instanceMatrix.array[i]),
        'Smoke changed during paused mission',
      );
      report.peakSmoke = enterSmoke(3.15);
      report.created = created;
    } finally {
      restore.forEach((fn) => fn());
    }
    world.quality(true);
    draw();
    report.fastLayers = clouds.count;
    check(report.fastLayers < report.smokeLayers, 'Fast mode still renders all billows');
    report.peakFast = enterSmoke(1.96);
    state = { ...state, smokeTime: plan.smokeDuration, smokeRadius: 0 };
    draw();
    check(!clouds.visible && !get('SmokeCanister').visible, 'Lingering smoke');
    state = initial;
    draw();
    check(
      boxes.count === 7 &&
        barrels.count === 6 &&
        !get('BlastScars').visible &&
        !get('Fragments').visible,
      'Retry left debris',
    );
    return { report, frames };
  });
  for (const [name, b64] of Object.entries(frames))
    writeFileSync('artifacts/' + name + '.jpg', Buffer.from(b64, 'base64'));
  console.log('Freight, blast and smoke', JSON.stringify(report));
  assert.deepEqual(report.created, []);
}

// The opening patrol is in the blast radius before it takes its first step.
// Check the live skinned rig at launch, touchdown and rest in game metres.
export async function blastFallSmoke(page) {
  const result = await page.evaluate(async () => {
    const { makeWorld } = await import('./world.js');
    const { coverSet } = await import('./ordnance.js');
    const read = (method, ...args) =>
      JSON.parse(DotNet.invokeMethod('FalconTrial', method, ...args));
    const plan = read('YardLayout'),
      cover = coverSet(plan.blocks);
    const world = await makeWorld(read('Layout'), plan);
    const actors = world.field(true);
    const start = read('YardView', 0);
    const [x, z] = cover.props.find((p) => p[5] === 8 && p[0] < 0 && p[1] > 10);
    const f = {
      x: 0,
      z: 36,
      eye: start.eye,
      pose: 0,
      first: true,
      stance: 0,
      weapon: 0,
      walking: false,
      vault: 0,
      menu: false,
      dt: 1 / 60,
      focus: 0,
      yaw: Math.atan2(x, 36 - z),
      pitch: (0.64 - start.eye) / Math.hypot(x, 36 - z),
    };
    actors.sync(start, f);
    world.render(f);
    const guard = start.guards[0];
    let root;
    world.scene.traverse((o) => {
      if (
        o.name === 'DistantPatrol' &&
        o.parent.position.x === guard.x &&
        o.parent.position.z === guard.z
      )
        root = o.parent;
    });
    const [head, hips, ankle] = ['Head', 'Hips', 'LFoot'].map((name) => root.getObjectByName(name));
    const m = world.camera.matrixWorld.elements;
    const path = read(
      'YardShot',
      m[12],
      m[13],
      m[14],
      -m[8],
      -m[9],
      -m[10],
      world.camera.userData.aimDistance,
      ...world.camera.userData.firstMuzzle.toArray(),
    );
    const state = read('YardView', 0);
    actors.sync(state, f);
    cover.removeBroken(state.props);
    actors.shot(path, false);
    const heights = [];
    for (let i = 0; i < 125; i++) {
      world.render(f);
      if (i % 6 === 0 && root.visible)
        heights.push([head, hips, ankle].map((b) => b.matrixWorld.elements[13]));
    }
    const hidden = !root.visible;
    actors.sync(start, f);
    world.render(f);
    return { deaths: path.blast, heights, hidden, reset: head.matrixWorld.elements[13] };
  });
  assert.ok(result.deaths.includes(0));
  const peak = Math.max(...result.heights.map((h) => h[1]));
  const resting = result.heights.slice(-5);
  assert.ok(peak > 1.21);
  assert.ok(
    resting.length === 5 && resting.every((h) => Math.min(...h) >= 0 && Math.max(...h) < 0.6),
    JSON.stringify(resting),
  );
  assert.ok(result.hidden && result.reset > 1.45);
  console.log('Blast knockdown, shoulder landing and reset', {
    peak,
    resting,
    reset: result.reset,
  });
}
