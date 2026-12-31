import assert from 'node:assert/strict';
import test from 'node:test';
import { convoy } from '../prototype/wwwroot/convoy.js';
import { roadCombat } from '../prototype/wwwroot/road-combat.js';
import { roadX } from '../prototype/wwwroot/frontier-route.js';

function trip(seed, returning = false, chiefAlive = false) {
  const j = convoy(returning);
  j.battle = roadCombat(j, {
    seed,
    returning,
    chiefAlive,
    hp: returning ? 75 : 100,
    tires: returning ? 85 : 100,
  });
  if (j.loading) j.use();
  return j;
}

test('seeded outbound encounters vary, stay clear of the relay and use independent slots', () => {
  const totals = new Set(),
    titles = new Set();
  for (let seed = 0; seed < 48; seed++) {
    const b = trip(seed).battle;
    const replay = trip(seed).battle;
    totals.add(b.total);
    assert.deepEqual(b.actors, replay.actors);
    for (const a of b.actors) {
      titles.add(a.title);
      assert.notEqual(a, replay.actors[a.id]);
      assert.ok(Math.abs(a.z - 290) > 60);
      assert.ok(Math.abs(a.x - roadX(a.z)) < 5);
    }
  }
  assert.deepEqual(totals, new Set([1, 2, 3]));
  assert.deepEqual(titles, new Set(['桥头封锁', '峡谷伏击', '武装车队']));
});

test('ramming breaks a barrier once, costs tires and speed, and a single repair restores both meters', () => {
  const j = trip(7),
    b = j.battle,
    wall = b.actors.find((a) => a.kind === 'barrier');
  j.use();
  j.x = j.car.x = wall.x;
  j.z = j.car.z = wall.z + 2;
  j.car.speed = 18;
  b.advance(1 / 60);
  assert.ok(!wall.alive && b.hp < 100 && b.tires < 100 && b.speedFactor < 1);
  assert.ok(j.car.speed < 18);
  assert.equal(b.events.filter((e) => e.type === 'ram').length, 1);
  const hp = b.hp;
  b.advance(0.1);
  assert.equal(b.hp, hp);
  assert.equal(b.repair(), true);
  assert.equal(b.hp, 100);
  assert.equal(b.tires, 100);
  assert.equal(b.repair(), false);
});

test('the parked vehicle covers both directions on foot, then an aimed shot ignites the drum', () => {
  const j = trip(7),
    b = j.battle,
    drum = b.actors.find((a) => a.kind === 'barrel');
  j.x = drum.x;
  j.z = drum.z + 30;
  j.yaw = 0;
  Object.assign(j.car, { x: j.x, z: j.z - 3 });
  b.advance(2, true);
  assert.equal(b.shots, 0);
  assert.equal(b.health, 100);
  assert.equal(b.target, null);
  j.car.x += 8;
  j.yaw = Math.PI;
  b.advance(0.1, true);
  assert.equal(b.shots, 0);
  j.yaw = 0;
  b.advance(1 / 60, true);
  assert.equal(b.shots, 1);
  assert.equal(b.kills, 1);
  assert.ok(!drum.alive);
  const shot = b.events.find((e) => e.type === 'shot');
  assert.equal(shot.target, drum.id);
  assert.equal(shot.y, 1.38);
  assert.equal(shot.tx, drum.x);
  for (const type of ['blast', 'hit', 'kill', 'break'])
    assert.ok(b.events.some((e) => e.type === type));
  b.advance(0, true);
  assert.equal(shot.age, 0);
  b.advance(3);
  assert.ok(b.events.every((e) => e.age <= 1.2 && e.id > shot.id));
  assert.ok(b.health < 100 && b.hp === 100);
  assert.ok(b.wounded);
  assert.equal(b.repair(), true);
  assert.equal(b.health, 100);
  assert.ok(b.wounded, 'repair should not grant the no-injury bonus');
  assert.equal(drum.active, false);
  assert.equal(b.kills, 1);
});

test('guards warn before firing and restart their aim after the player hides', () => {
  const j = trip(7),
    b = j.battle,
    drum = b.actors.find((a) => a.kind === 'barrel');
  j.x = drum.x;
  j.z = drum.z + 25;
  b.advance(0.94);
  assert.ok(b.actors.some((a) => a.aim > 0.4));
  assert.equal(b.health, 100);
  Object.assign(j.car, { x: j.x, z: j.z - 3 });
  b.advance(1);
  assert.ok(b.actors.every((a) => a.aim === 0));
  j.car.x += 8;
  b.advance(0.6);
  assert.equal(b.health, 100);
  b.advance(0.4);
  assert.ok(b.health < 100);
  assert.equal(b.events.filter((e) => e.type === 'shot' && e.target === -1).length, 1);
});

test('a full-throttle outbound route without firing survives at low and high refresh rates', () => {
  for (const seed of [1, 2, 7, 8, 30])
    for (const fps of [10, 60, 120]) {
      const j = trip(seed);
      assert.equal(j.use(), '驾驶');
      for (const stop of [290, 22]) {
        for (let i = 0; i < 19 * fps; i++) j.advance(1 / fps, 0, 1);
        assert.ok(!j.battle.failed && Math.abs(j.z - stop) < 0.3);
        if (stop === 290) {
          assert.equal(j.use(), '下车');
          assert.equal(j.use(), '取情报');
          assert.equal(j.battle.hp, 100);
          assert.equal(j.use(), '驾驶');
        }
      }
      assert.equal(j.battle.shots, 0);
      assert.equal(j.battle.wave, j.battle.total);
      assert.equal(j.action, '进货场');
    }
});

function chase(chief, detour, fire, fps = 30) {
  const j = trip(2, true, chief),
    b = j.battle;
  const modes = new Set();
  for (let i = 0; i < 35 * fps && !j.arrived && !b.failed; i++) {
    if (j.canBranch) j.bypass = detour;
    j.advance(1 / fps, 0, 1, false, fire === 'hold' || (fire === 'burst' && j.z > 77 && j.z < 130));
    const live = b.actors.filter((a) => a.active && a.alive);
    for (const a of live) {
      modes.add(a.mode);
      if (detour && j.z > 230 && j.z < 324) {
        assert.ok(Math.hypot(a.x - j.x, a.z - j.z) > 2.1, 'a truck cut through the east fork');
        for (const other of live)
          if (other !== a)
            assert.ok(Math.hypot(a.x - other.x, a.z - other.z) > 2.1, 'trucks crossed at the fork');
      }
    }
  }
  return { b, modes, arrived: j.arrived };
}

test('pursuers close, flank and intercept, the surviving chief brings extra armor and a fourth truck', () => {
  const normal = chase(false, false, false),
    hard = chase(true, false, false);
  for (const mode of ['pursuit', 'flank', 'cut', 'peel']) assert.ok(normal.modes.has(mode));
  assert.equal(normal.b.total, 3);
  assert.equal(hard.b.total, 4);
  assert.ok(normal.b.actors[0].maxHp < hard.b.actors[0].maxHp);
  assert.ok(normal.arrived && normal.b.hp < 35);
  assert.equal(hard.b.failed, true);
  assert.equal(hard.b.repair(), false);
  const position = hard.b.actors[0].z;
  hard.b.advance(1, true);
  assert.equal(hard.b.actors[0].z, position);
  assert.equal(hard.b.shots, 0);
});

test('the bypass sheds one pursuer, a burst can save the main route, sustained return fire destroys all four', () => {
  for (const fps of [10, 30, 90]) {
    const bypass = chase(true, true, false, fps);
    const burst = chase(true, false, 'burst', fps);
    const hold = chase(true, false, 'hold', fps);
    assert.ok(bypass.arrived && burst.arrived && hold.arrived);
    assert.equal(bypass.b.escaped, 1);
    assert.equal(bypass.b.shots, 0);
    assert.equal(burst.b.destroyed, 1);
    assert.equal(hold.b.destroyed, 4);
    assert.ok(hold.b.hp > burst.b.hp);
    assert.ok(hold.b.actors.every((a) => !a.alive && a.hp === 0));
  }
});

test('boarding and the skip action both hand off a parked, undamaged convoy', () => {
  for (const skip of [true, false]) {
    const j = convoy(true);
    j.battle = roadCombat(j, { seed: 12, chiefAlive: true });
    j.advance(2, 0, 1, false, true);
    assert.ok(j.loading);
    assert.equal(j.action, '跳过');
    if (skip) j.use();
    else j.advance(2.8, 0, 1, false, true);
    assert.equal(j.loading, false);
    assert.equal(j.car.speed, 0);
    assert.equal(j.battle.wave, 0);
    assert.equal(j.battle.shots, 0);
    assert.equal(j.battle.hp, 100);
    assert.equal(j.z, 22);
    j.advance(0.12, 0, 1);
    assert.ok(j.car.speed > 0);
  }
});

test('even a last-second turn onto the signed bypass passes the relay without trapping the car', () => {
  for (const fps of [10, 24, 30, 60, 90, 120]) {
    for (const point of [131, 218, 249, 256]) {
      const j = trip(2, true, true);
      for (let i = 0; i < 40 * fps && !j.arrived && !j.battle.failed; i++) {
        if (j.canBranch && j.z >= point) j.bypass = true;
        j.advance(1 / fps, 0, 1);
      }
      assert.equal(j.battle.escaped, 1);
      assert.ok(j.arrived && j.battle.hp > 0);
    }
  }
});
