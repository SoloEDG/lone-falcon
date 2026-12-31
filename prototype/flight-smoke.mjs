import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';

// Sample the APK's actual rig, interop and replay at fixed clock values. A
// second world keeps the test independent from input timing in yard-smoke.
export async function flightSmoke(page) {
  const report = await page.evaluate(async () => {
    const { makeWorld } = await import('./world.js');
    const { Vector3 } = await import('./three.js');
    const { impactAt } = await import('./flight.js');
    const read = (name, ...args) => JSON.parse(DotNet.invokeMethod('FalconTrial', name, ...args));
    const plan = read('YardLayout');
    const world = await makeWorld(read('Layout'), plan);
    const actors = world.field(true);
    const state = read('YardView', 0);
    const target = state.guards[0];
    const f = {
      x: 0,
      z: 36,
      pose: 0,
      yaw: Math.atan2(target.x, 36 - target.z),
      pitch: 0.21 / Math.hypot(target.x, 36 - target.z),
      walking: false,
      dt: 1 / 60,
      focus: 1,
      vault: 0,
      menu: false,
    };
    actors.sync(state, f);
    for (let i = 0; i < 36; i++) world.render(f);
    const origin = actors.muzzle.clone();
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
      ...origin.toArray(),
    );
    const frozen = read('YardView', 0);
    actors.sync(frozen, f);
    actors.shot(path, true);
    const round = world.scene.getObjectByName('Flight');
    const spray = world.scene.getObjectByName('HitSpray');
    const guard = world.scene.getObjectByName('Patrol').parent;
    const at = (name) => guard.getObjectByName(name).getWorldPosition(new Vector3());
    let contacts = 0;
    const samples = [],
      frames = {};
    for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      if (actors.replay(impactAt * t)) contacts++;
      world.render(f);
      const axis = new Vector3(0, 1, 0).applyQuaternion(round.quaternion);
      samples.push({
        point: round.position.toArray(),
        slope: axis.y,
        visible: round.visible,
        fov: world.camera.fov,
        depth: actors.depth,
      });
      if (t === 0.5 || t === 1)
        frames[t === 1 ? 'impact' : 'flight'] = document
          .querySelector('body > canvas')
          .toDataURL()
          .split(',')[1];
    }
    const initial = at('Head'),
      trackingEnd = world.camera.position.clone();
    const position = () => guard.getWorldPosition(new Vector3());
    const start = position();
    let minKnee = Infinity,
      apex = 0;
    const burst = [];
    for (let i = 1; i <= 25; i++) {
      if (actors.replay(impactAt + ((1 - impactAt) * i) / 25)) contacts++;
      f.blood = i !== 4;
      world.render(f);
      if ([3, 4, 5, 25].includes(i)) burst.push(spray.visible ? spray.count : 0);
      apex = Math.max(apex, position().y);
      minKnee = Math.min(minKnee, at('LShin').y, at('RShin').y);
    }
    const travel = start.distanceTo(position());
    const landed = position().y;
    const drop = initial.y - at('Head').y;
    const drift = trackingEnd.distanceTo(world.camera.position);
    world.weather(false, true);
    actors.replay(0.3);
    world.render(f);
    const locked = world.camera.position.clone();
    actors.replay(0.63);
    world.render(f);
    actors.replay(impactAt + 0.03);
    world.render(f);
    const reduced =
      !round.visible && !spray.visible && locked.distanceTo(world.camera.position) < 0.0001;
    actors.stop();
    world.render(f);
    return {
      samples,
      contacts,
      burst,
      apex,
      travel,
      landed,
      minKnee,
      drop,
      drift,
      distance: origin.distanceTo(new Vector3(...path.origin)),
      reduced,
      frames,
      result: path.result,
      duration: path.duration,
      gravity: plan.gravity,
      stopped: !round.visible && !actors.flying,
      frozen: JSON.stringify(frozen) === JSON.stringify(read('YardView', 0)),
    };
  });
  for (const [name, base64] of Object.entries(report.frames))
    writeFileSync('artifacts/' + name + '.png', Buffer.from(base64, 'base64'));
  delete report.frames;
  console.log('Optical flight', JSON.stringify(report));
  assert.equal(report.result, 3);
  assert.ok(report.stopped && report.frozen && report.reduced);
  assert.ok(report.distance < 1e-6);
  assert.equal(report.contacts, 1);
  assert.deepEqual(report.burst, [36, 0, 36, 0]);
  assert.ok(report.apex > 0.36 && report.landed < 0.001);
  assert.ok(report.travel > 1.75 && report.travel <= 2.04);
  assert.ok(report.minKnee > 0.121 && report.drop > 0.38 && report.drift > 0.18);
  assert.ok(report.samples[0].fov > report.samples[2].fov && report.samples[4].depth > 1.5);
  const { samples, gravity, duration } = report;
  const rise = samples[2].point[1] - (samples[0].point[1] + samples[4].point[1]) / 2;
  assert.ok(Math.abs(rise - (gravity * duration * duration) / 8) < 1e-6);
  for (let i = 0; i < 4; i++) {
    assert.ok(samples[i].visible);
    assert.ok(samples[i].slope > samples[i + 1].slope);
  }
  assert.equal(samples[4].visible, false);
}
