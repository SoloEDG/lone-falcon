import assert from 'node:assert/strict';

// Freeze the actual APK mission at spawn. Count work rather than benchmarking
// wall time: a busy test host should not change which patrols the game draws.
export async function crowdSmoke(page) {
  const report = await page.evaluate(async () => {
    const { makeWorld } = await import('./world.js');
    const read = (name, ...args) => JSON.parse(DotNet.invokeMethod('FalconTrial', name, ...args));
    const plan = read('YardLayout');
    const state = read('YardView', 0);
    const world = await makeWorld(read('Layout'), plan);
    const actors = world.field(true);
    const frame = {
      x: 0,
      z: 36,
      eye: state.eye,
      yaw: 0,
      pitch: 0,
      pose: 0,
      vault: 0,
      focus: 0,
      first: true,
      walking: false,
      menu: false,
      dt: 1 / 60,
    };
    actors.sync(state, frame);
    const rigs = [];
    world.scene.traverse((mesh) => {
      if (mesh.name !== 'DistantPatrol') return;
      const root = mesh.parent;
      const id = state.guards.findIndex((g) => g.x === root.position.x && g.z === root.position.z);
      if (id < 0 && !root.visible) return; // Prewarmed reserves are not yet active.
      const rig = { root, id, mesh, hips: root.getObjectByName('Hips'), draws: [] };
      rigs.push(rig);
      root.traverse((part) => {
        if (part.isSkinnedMesh) part.onBeforeRender = () => rig.draws.push(part);
      });
    });
    let renderer;
    world.scene.onBeforeRender = (r) => {
      renderer = r;
    };
    function sample(yaw, focus) {
      Object.assign(frame, { yaw, focus });
      for (const rig of rigs) rig.draws.length = 0;
      world.render(frame);
      const visible = rigs.filter((r) => r.root.visible).map((r) => r.id);
      const far = [],
        near = [];
      for (const { draws, mesh, root, id } of rigs) {
        if (root.visible !== draws.length > 0)
          throw Error('Expected exactly one active patrol LOD at guard ' + id);
        if (!draws.length) continue;
        if (new Set(draws).size !== draws.length || (draws.includes(mesh) && draws.length !== 1))
          throw Error('Duplicate draw or simultaneous patrol LODs at guard ' + id);
        (draws.includes(mesh) ? far : near).push(id);
      }
      // Draw exactly the same pose again, restoring only culled bodies. The
      // same shadow atlas and camera isolate false-positive occlusion.
      const gl = renderer.getContext();
      const { drawingBufferWidth: w, drawingBufferHeight: h } = gl;
      const pixels = () => {
        const buffer = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buffer);
        return new Uint32Array(buffer.buffer);
      };
      const original = pixels();
      const calls = renderer.info.render.calls;
      const hidden = rigs.filter((r) => !r.root.visible);
      const shadows = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      for (const r of hidden) r.root.visible = true;
      renderer.render(world.scene, world.camera);
      const forcedCalls = renderer.info.render.calls;
      for (const r of hidden) r.root.visible = false;
      renderer.shadowMap.autoUpdate = shadows;
      const all = pixels();
      if (gl.getError() !== gl.NO_ERROR) throw Error('WebGL error during patrol comparison');
      if (!original.every((color, i) => color === all[i]))
        throw Error('Guard missing from visible pixels');
      // Idle sway makes the hips a stable indication of pose updates. Keep
      // fine motion at the front, stagger distant solves and skip hidden ones.
      const updates = Array(rigs.length).fill(0);
      for (let i = 0; i < 6; i++) {
        const y = rigs.map((r) => r.hips.position.y);
        world.render(frame);
        rigs.forEach((r, j) => {
          if (r.hips.position.y !== y[j]) updates[r.id]++;
        });
      }
      return { visible, far, near, calls, forcedCalls, updates };
    }
    const first = state.guards[0];
    const layouts = [];
    for (const fast of [false, true]) {
      world.quality(fast);
      const street = sample(0, 0);
      const zoom = sample(Math.atan2(first.x, frame.z - first.z), 1);
      const rear = sample(Math.PI, 0);
      const back = sample(0, 0);
      layouts.push({ fast, street, zoom, rear, back });
    }
    const patrols = rigs.filter((r) => r.id !== plan.chief);
    const chief = rigs.find((r) => r.id === plan.chief);
    return {
      patrols: plan.patrols,
      chiefUnique: !!chief && patrols.every((r) => r.mesh.geometry !== chief.mesh.geometry),
      shared: new Set(patrols.map((r) => r.mesh.geometry)).size,
      ids: rigs.map((r) => r.id).sort((a, b) => a - b),
      geometry: new Set(rigs.map((r) => r.mesh.geometry)).size,
      skeletons: new Set(rigs.map((r) => r.mesh.skeleton)).size,
      layouts,
    };
  });
  console.log('Seven patrols', JSON.stringify(report));
  assert.equal(report.patrols, 7);
  assert.deepEqual(report.ids, [0, 1, 2, 3, 4, 5, 6]);
  // The commander has his own silhouette, while the other six rigs must
  // still share one buffer. Check both identities, not just the count.
  assert.ok(report.chiefUnique);
  assert.equal(report.shared, 1);
  assert.equal(report.geometry, 2);
  assert.equal(report.skeletons, 7);
  for (const { street, zoom, rear, back } of report.layouts) {
    assert.ok(street.far.includes(0) && street.forcedCalls > street.calls);
    assert.ok(street.updates.some((n) => n > 0 && n < 6));
    assert.ok(zoom.near.includes(0) && !zoom.far.includes(0));
    assert.equal(zoom.updates[0], 6);
    assert.deepEqual(rear.visible, []);
    assert.deepEqual(rear.near.concat(rear.far), []);
    assert.ok(rear.updates.every((n) => n === 0));
    assert.deepEqual(back.visible, street.visible);
    assert.deepEqual(back.far, street.far);
    assert.deepEqual(back.near, street.near);
  }
}
