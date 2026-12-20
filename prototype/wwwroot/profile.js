// Isolated APK trial storage. The WeChat implementation uses a different adapter and namespace.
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
function validate(p) {
  check(p.schema === 1 && Number.isSafeInteger(p.rev) && p.rev >= 0);
  check(Number.isSafeInteger(p.balance) && p.balance >= 0 && [1, 2, 3].includes(p.level));
  check(
    typeof p.active === 'string' &&
      Array.isArray(p.owned) &&
      p.owned.every((k) => k === 'blue' || k === 'night'),
  );
  for (const k of ['blue', 'night']) check(typeof p[k] === 'boolean' && (!p[k] || p.owned.includes(k)));
  check(Number.isInteger(p.best) && p.best >= 0 && p.best <= 100);
  check(
    p.photo === null ||
      ([2, 3].includes(p.photo.people) && Number.isSafeInteger(p.fastest) && p.fastest >= 0),
  );
  return p;
}
function read(storage) {
  const records = slots
    .map((key) => storage.getItem(key))
    .filter((x) => x !== null)
    .map((raw) => {
      const { text, sum } = JSON.parse(raw);
      check(checksum(text) === sum);
      return validate(JSON.parse(text));
    });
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
      } else if (action === 'quit' || action === 'finish') {
        check(p.active && id === p.active);
        p.active = '';
        if (action === 'finish') {
          const { bounty, points, time, people } = award;
          check(bounty >= 1000 && bounty <= 2500 && points >= 50 && points <= 100);
          p.balance += bounty;
          p.best = Math.max(p.best, points);
          p.fastest = Math.min(p.fastest ?? time, time);
          if (!p.photo || p.photo.people <= people)
            p.photo = { people, blue: p.blue, night: p.night, sand: !!award.sand };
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
