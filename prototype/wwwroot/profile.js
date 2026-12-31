// Isolated APK trial storage. The WeChat implementation uses a different adapter and namespace.
import { honours } from './tactics.js';
export const price = { lv2: 800, lv3: 1600, blue: 1500, night: 2000 };
const slots = ['lf.apk.a', 'lf.apk.b'];
function check(condition) {
  if (!condition) throw Error('测试档案校验失败');
}
function checksum(text) {
  let value = 2166136261;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619);
  return value >>> 0;
}
// Only frozen results cross the south gate. Never persist moving actors or
// a payable award, which the domain computes once after the return journey.
function checkGate(g) {
  const count = (n, max = 2147483647) => Number.isSafeInteger(n) && n >= 0 && n <= max;
  check(count(g.assignment, 26) && typeof g.sand === 'boolean' && count(g.seed, 0xffffffff));
  check(count(g.time) && count(g.failedShots));
  const { outbound: road, view } = g;
  check(count(road.hp, 100) && road.hp > 0 && count(road.tires, 100));
  check(count(road.shots) && count(road.kills) && count(road.destroyed));
  check(view.arrived === 2 && Number.isFinite(view.chaseTime) && Number.isFinite(view.dropTime));
  for (const key of ['chiefDown', 'collected', 'jammed', 'detected', 'wounded'])
    check(count(view[key], 1));
  for (const key of ['shots', 'kills', 'heads', 'blastKills', 'calls', 'switches'])
    check(count(view[key]));
}
function validate(p) {
  check(p.schema === 1 && Number.isSafeInteger(p.rev) && p.rev >= 0);
  check(Number.isSafeInteger(p.balance) && p.balance >= 0 && [1, 2, 3].includes(p.level));
  check(
    typeof p.active === 'string' &&
      Array.isArray(p.owned) &&
      p.owned.every((k) => k === 'blue' || k === 'night'),
  );
  for (const k of ['blue', 'night'])
    check(typeof p[k] === 'boolean' && (!p[k] || p.owned.includes(k)));
  check(Number.isInteger(p.best) && p.best >= 0 && p.best <= 100);
  if (p.yard !== undefined) {
    check(Number.isInteger(p.yard.best) && p.yard.best >= 60 && p.yard.best <= 100);
    check(Number.isSafeInteger(p.yard.fastest) && p.yard.fastest >= 0);
    check(Number.isSafeInteger(p.yard.clears) && p.yard.clears > 0);
    const earned = p.yard.honours;
    if (earned !== undefined)
      check(
        Array.isArray(earned) &&
          new Set(earned).size === earned.length &&
          earned.every((id) => honours.some((h) => h.id === id)),
      );
  }
  check(
    p.photo === null ||
      ([2, 3].includes(p.photo.people) && Number.isSafeInteger(p.fastest) && p.fastest >= 0),
  );
  if (p.gate !== undefined) {
    check(!!p.active);
    checkGate(p.gate);
  }
  return p;
}
function decode(raw) {
  const { text, sum } = JSON.parse(raw);
  check(typeof text === 'string' && checksum(text) === sum);
  return validate(JSON.parse(text));
}

// Preview only. A future save format or two valid but conflicting revisions
// must never be repaired by guessing which wallet to keep.
export function recoveryOption(storage) {
  const raw = slots.map((k) => storage.getItem(k));
  const missing = raw.includes(null);
  let good = -1,
    data;
  for (let i = 0; i < slots.length; i++) {
    let parsed;
    try {
      const envelope = JSON.parse(raw[i]);
      if (envelope?.schema !== undefined && envelope.schema !== 1) return null;
      const header = JSON.parse(envelope.text);
      if (header?.schema !== undefined && header.schema !== 1) return null;
      parsed = decode(raw[i]);
    } catch {
      continue;
    }
    if (good !== -1 || parsed.rev % 2 !== i) return null;
    good = i;
    data = parsed;
  }
  if (good === -1 || (missing && data.rev === 1)) return null;
  return {
    missing,
    balance: data.balance,
    level: data.level,
    clears: data.yard?.clears ?? 0,
    active: !!data.active,
    restore() {
      check(slots.every((k, i) => storage.getItem(k) === raw[i]));
      const text = JSON.stringify(validate({ ...data, rev: data.rev + 1 }));
      const replacement = JSON.stringify({ text, sum: checksum(text) });
      // Keep the verified slot intact even if a write runs out of space.
      storage.setItem(slots[1 - good], replacement);
      check(JSON.stringify(read(storage)) === text);
    },
  };
}

function read(storage) {
  const records = [];
  for (const [i, key] of slots.entries()) {
    const raw = storage.getItem(key);
    if (raw === null) continue;
    const data = decode(raw);
    check(data.rev > 0 && data.rev % 2 === i);
    records.push(data);
  }
  // Revision one is the only legal unpaired record in a new installation.
  if (records.length === 1) check(records[0].rev === 1);
  if (records.length === 2) check(Math.abs(records[0].rev - records[1].rev) === 1);
  return (
    records.sort((a, b) => b.rev - a.rev)[0] ?? {
      schema: 1,
      rev: 0,
      active: '',
      balance: 0,
      level: 1,
      blue: false,
      night: false,
      owned: [],
      photo: null,
      best: 0,
      fastest: null,
    }
  );
}
export function openTrial(storage) {
  let data = read(storage);
  return {
    get data() {
      return data;
    },
    commit(action, id, award) {
      check(JSON.stringify(read(storage)) === JSON.stringify(data));
      const p = { ...data, rev: data.rev + 1 };
      if (action === 'begin') {
        check(!p.active && id);
        p.active = id;
      } else if (action === 'gate') {
        check(p.active && id === p.active);
        checkGate(award);
        p.gate = JSON.parse(JSON.stringify(award));
      } else if (action === 'quit' || action === 'finish') {
        check(p.active && id === p.active);
        p.active = '';
        delete p.gate;
        if (action === 'finish') {
          const { bounty, points, time, people } = award;
          check(bounty >= 1000 && bounty <= 2500 && points >= 50 && points <= 100);
          p.balance += bounty;
          if (award.mission === 'yard') {
            check(people === 2);
            const earned = new Set([...(p.yard?.honours ?? []), ...(award.honours ?? [])]);
            p.yard = {
              ...(earned.size ? { honours: [...earned] } : {}),
              best: Math.max(p.yard?.best ?? 0, points),
              fastest: Math.min(p.yard?.fastest ?? time, time),
              clears: (p.yard?.clears ?? 0) + 1,
            };
          } else {
            p.best = Math.max(p.best, points);
            p.fastest = Math.min(p.fastest ?? time, time);
            if (!p.photo || p.photo.people <= people)
              p.photo = { people, blue: p.blue, night: p.night, sand: !!award.sand };
          }
        }
      } else {
        check(!p.active);
        if (action === 'buy') {
          check(p.balance >= price[id] && !p.owned.includes(id));
          if (id === 'lv2' || id === 'lv3') {
            check(id === 'lv' + (p.level + 1));
            p.level++;
          } else p.owned = [...p.owned, id];
          p.balance -= price[id];
        } else {
          check(action === 'wear' && p.owned.includes(id));
          p[id] = !p[id];
        }
      }
      const text = JSON.stringify(validate(p));
      const raw = JSON.stringify({ text, sum: checksum(text) });
      const key = slots[p.rev % 2];
      storage.setItem(key, raw);
      check(storage.getItem(key) === raw);
      data = p;
    },
  };
}
