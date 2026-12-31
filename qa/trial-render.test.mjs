import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bakeGround, groundSpan } from '../prototype/wwwroot/ground.js';

test('contact lighting follows the layout including off-centre and asymmetric Z positions', () => {
  const size = 320;
  const at = (pixels, x, z) => {
    const col = Math.floor((x / groundSpan + 0.5) * size);
    const row = Math.floor((z / groundSpan + 0.5) * size);
    return pixels[row * size + col];
  };
  const ground = bakeGround([[-6, 12, 3, 1]], size);
  assert.equal(ground.length, size * size);
  assert.ok(at(ground, -6, 12) < at(ground, -6, 12.7));
  assert.ok(at(ground, -6, 12.7) < at(ground, -6, 14));
  assert.equal(at(ground, -6, -12), 255);
  assert.equal(at(ground, 0, 16), 255);
  assert.ok(at(ground, 9, 1) < at(ground, 7, 1));
  assert.ok(at(ground, 0, -12) < at(ground, 0, -5));
});

test('the packaged rig has reduced triangle sets referencing the original skinned vertices', () => {
  const file = readFileSync(new URL('../prototype/wwwroot/art/rescuer.glb', import.meta.url));
  const glb = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)));
  for (const name of ['Skin', 'Jacket', 'Kit']) {
    const node = glb.nodes.find((n) => n.name === name);
    const [mesh] = glb.meshes[node.mesh].primitives;
    const indices = mesh.extras.farIndices;
    assert.ok(indices.length > 0 && indices.length < glb.accessors[mesh.indices].count);
    assert.equal(indices.length % 3, 0);
    const count = glb.accessors[mesh.attributes.POSITION].count;
    assert.ok(indices.every((i) => Number.isInteger(i) && i >= 0 && i < count));
  }
});

test('each glove is bound to an articulated wrist, and the magazine can leave the receiver', () => {
  const file = readFileSync(new URL('../prototype/wwwroot/art/rescuer.glb', import.meta.url));
  const glb = JSON.parse(file.toString('utf8', 20, 20 + file.readUInt32LE(12)));
  const node = (name) => glb.nodes.find((n) => n.name === name);
  const children = (name) => node(name).children.map((i) => glb.nodes[i].name);
  const bindings = (name) => {
    const mesh = node(name);
    const skin = glb.skins[mesh.skin];
    const attrs = glb.meshes[mesh.mesh].primitives[0].attributes;
    const joints = glb.accessors[attrs.JOINTS_0],
      weights = glb.accessors[attrs.WEIGHTS_0];
    const base = 28 + file.readUInt32LE(12);
    const offset = (accessor, i, bytes) => {
      const view = glb.bufferViews[accessor.bufferView];
      return (
        base +
        (view.byteOffset ?? 0) +
        (accessor.byteOffset ?? 0) +
        i * (view.byteStride ?? 4 * bytes)
      );
    };
    assert.equal(joints.componentType, 5123);
    assert.equal(weights.componentType, 5126);
    const used = new Set();
    for (let i = 0; i < joints.count; i++) {
      for (let j = 0; j < 4; j++) {
        if (file.readFloatLE(offset(weights, i, 4) + j * 4) <= 0) continue;
        const bone = file.readUInt16LE(offset(joints, i, 2) + j * 2);
        used.add(glb.nodes[skin.joints[bone]].name);
      }
    }
    return used;
  };
  const gloves = bindings('Kit');
  for (const k of ['L', 'R']) {
    assert.ok(children(k + 'Elbow').includes(k + 'Wrist'));
    assert.equal(node(k + 'Wrist').extras.grip.length, 3);
    for (const finger of ['Thumb', 'Index', 'Fingers']) {
      assert.ok(children(k + 'Wrist').includes(k + finger));
      assert.ok(gloves.has(k + finger));
    }
    assert.ok(gloves.has(k + 'Wrist'));
  }
  assert.ok(children('Carry').includes('Magazine'));
  assert.deepEqual(bindings('Rifle'), new Set(['Carry', 'Magazine']));
  assert.ok(bindings('Pack').has('Load'));
  for (const name of ['Rescuer', 'Patrol', 'Mechanic', 'Fitter']) {
    const outfit = bindings(name);
    assert.ok(outfit.has('Head') && outfit.has('Chest'), name);
  }
  const clips = glb.animations.map((c) => c.name);
  assert.ok(clips.includes('WatchDoor') && clips.includes('Shield'));
});

test('yard advances movement and cooldown together across stalls, stopping on mission end', async () => {
  const { advanceYard } = await import('../prototype/wwwroot/frame-budget.js');
  let time = 0,
    steps = 0;
  function advance(dt) {
    assert.ok(dt > 0 && dt <= 0.1);
    steps++;
    time += dt;
    return true;
  }
  assert.equal(advanceYard(0, advance), 0);
  assert.equal(advanceYard(1 / 60, advance), 1 / 60);
  assert.equal(steps, 1);
  time = 0;
  for (let i = 0; i < 2; i++) advanceYard(0.16, advance);
  assert.equal(time, 0.32);
  assert.equal(steps, 5);
  assert.equal(advanceYard(2, advance), 0.25);
  assert.equal(steps, 8);
  assert.equal(
    advanceYard(0.2, () => false),
    0.1,
  );
});

test('rendering budget ignores outliers and restores detail only after sustained headroom', async () => {
  const { frameBudget } = await import('../prototype/wwwroot/frame-budget.js');
  const budget = frameBudget();
  const feed = (n, dt) => {
    for (let i = 0; i < n; i++) budget.sample(dt);
  };
  feed(1, 0.15);
  feed(260, 1 / 60);
  assert.equal(budget.scale, 1);
  feed(160, 1 / 18);
  assert.equal(budget.scale, 0.76);
  feed(240, 1 / 30);
  assert.equal(budget.scale, 0.76);
  feed(190, 1 / 60);
  assert.equal(budget.scale, 0.76);
  feed(1080, 1 / 60);
  assert.equal(budget.scale, 1);
  feed(110, 1 / 15);
  budget.reset();
  assert.equal(budget.scale, 1);
});

test('sustained severe stalls engage the lowest buffer size and cache shadows until recovery', async () => {
  const { frameBudget } = await import('../prototype/wwwroot/frame-budget.js');
  const budget = frameBudget();
  for (const [scale, cached] of [
    [0.88, false],
    [0.76, true],
    [0.56, true],
  ]) {
    for (let i = 0; i < 5; i++) assert.equal(budget.sample(0.1), false);
    assert.ok(budget.sample(0.1));
    assert.equal(budget.scale, scale);
    assert.equal(budget.cacheShadows, cached);
  }
  for (let i = 0; i < 130; i++) budget.sample(1 / 30);
  assert.equal(budget.scale, 0.56);
  for (let i = 0; i < 1100; i++) budget.sample(1 / 60);
  assert.equal(budget.scale, 0.88);
  assert.equal(budget.cacheShadows, false);
  budget.reset();
  assert.equal(budget.scale, 1);
});

test('sustained 35 FPS reduces the 3D budget but a brief dip or a frame cap at 50 does not', async () => {
  const { frameBudget } = await import('../prototype/wwwroot/frame-budget.js');
  const b = frameBudget();
  for (let i = 0; i < 35; i++) b.sample(1 / 35);
  assert.equal(b.scale, 1);
  for (let i = 0; i < 40; i++) b.sample(1 / 35);
  assert.ok(b.scale < 1);
  const reduced = b.scale;
  for (let i = 0; i < 200; i++) b.sample(1 / 50);
  assert.equal(b.scale, reduced);
  b.reset();
  for (let i = 0; i < 250; i++) b.sample(1 / 50);
  assert.equal(b.scale, 1);
});
