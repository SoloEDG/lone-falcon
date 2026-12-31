import { roadX, bypassX, roadHalf, solids } from './frontier-route.js';
import { range } from './convoy.js';

const area = (z) =>
  z > 494
    ? '补给营地'
    : z > 342
      ? '赤岩峡谷'
      : z > 194
        ? '风电中继站'
        : z > 111
          ? '河湾大桥'
          : '货场检查站';

function navigation(map, j) {
  const p = map.getContext('2d');
  const zoom = j.riding ? 2.26 : 3.3;
  const heading = j.returning ? -1 : 1,
    scale = heading * zoom;
  const upper = j.z - (j.returning ? 88 : 174) / zoom,
    lower = j.z + (j.returning ? 174 : 88) / zoom;
  p.setTransform(scale, 0, 0, scale, 100 - j.x * scale, 174 - j.z * scale);
  p.fillStyle = '#0b1e28';
  p.fillRect(j.x - 52, upper - 2, 104, lower - upper + 4);
  p.beginPath();
  for (let z = upper; z <= lower + 1; z += 1) p.lineTo(roadX(z) - roadHalf(z), z);
  for (let z = lower + 1; z >= upper; z -= 1) p.lineTo(roadX(z) + roadHalf(z), z);
  p.fillStyle = '#455456';
  p.fill();
  p.fillStyle = '#a69976';
  for (const { x, z, w, d } of solids)
    if (z > upper - d && z < lower + d) p.fillRect(x - w / 2, z - d / 2, w, d);
  p.beginPath();
  for (let z = upper; z < lower + 2; z += 1) p.lineTo(roadX(z), z);
  p.strokeStyle = '#1d3036';
  p.lineWidth = 11;
  p.stroke();
  p.strokeStyle = '#f4bf5d';
  p.lineWidth = 0.97;
  p.setLineDash([4, 2]);
  p.stroke();
  p.setLineDash([]);
  if (upper < 354 && lower > 230) {
    p.beginPath();
    for (let z = 230; z <= 354; z += 2) p.lineTo(bypassX(z), z);
    p.strokeStyle = j.bypass ? '#62efde' : '#a1c9bc';
    p.lineWidth = j.bypass ? 2.6 : 1.45;
    p.stroke();
  }
  for (const a of j.battle.actors) {
    if (!a.active || !a.alive || a.mode === 'peel') continue;
    p.beginPath();
    p.arc(a.x, a.z, a.kind === 'truck' ? 2.65 : 1.7, 0, Math.PI * 2);
    p.fillStyle = a.kind === 'barrel' ? '#ffc455' : '#ff5947';
    p.fill();
    p.strokeStyle = '#551a18';
    p.lineWidth = 0.56;
    p.stroke();
  }
  if (!j.riding) {
    p.fillStyle = '#8ce7d2';
    p.fillRect(j.car.x - 1.9, j.car.z - 2.9, 3.8, 5.8);
  }
  const t = j.target;
  p.fillStyle = '#ffbf52';
  p.beginPath();
  p.arc(t.x, Math.min(lower - 5, Math.max(upper + 5, t.z)), 4, 0, Math.PI * 2);
  p.fill();
  p.setTransform(1, 0, 0, 1, 100, 174);
  p.rotate(j.yaw + (j.returning ? Math.PI : 0));
  p.beginPath();
  p.moveTo(0, -17);
  p.lineTo(12, 12);
  p.lineTo(0, 6);
  p.lineTo(-12, 12);
  p.closePath();
  p.lineWidth = 3;
  p.strokeStyle = '#0c1c22';
  p.stroke();
  p.fillStyle = '#edfffc';
  p.fill();
  p.resetTransform();
}

export function expedition({ el, label, frame, map, tip, reset, enter, relay }) {
  let lastMap = -1,
    lastBattle,
    lastDestroyed = 0,
    clearUntil = 0;
  const pedals = new Map();
  const controls = ['brake', 'throttle', 'roadShoot'];
  function press() {
    const j = frame.journey;
    if (!j || j.loading || j.battle.failed) return;
    if (!j.battle.target) tip('未锁定 · 靠近目标后可开火');
    else j.battle.press();
  }
  function transfer(pointer, id) {
    const old = pedals.get(pointer);
    if (old === id) return;
    if (id === undefined) pedals.delete(pointer);
    else pedals.set(pointer, id);
    if (old && ![...pedals.values()].includes(old)) el(old).classList.remove('pressed');
    if (id) el(id).classList.add('pressed');
    if (id === 'roadShoot') press();
  }
  for (const id of controls) {
    const pedal = el(id);
    pedal.onpointerdown = (e) => {
      const j = frame.journey;
      if (!j || j.loading || e.button !== 0 || (!j.riding && id !== 'roadShoot')) return;
      e.preventDefault();
      pedal.setPointerCapture(e.pointerId);
      transfer(e.pointerId, id);
    };
    pedal.onpointermove = (e) => {
      if (!pedals.has(e.pointerId)) return;
      // Keep capture across the gap, but release the old action immediately.
      const next = document.elementFromPoint(e.clientX, e.clientY)?.closest('button')?.id;
      transfer(e.pointerId, controls.includes(next) ? next : null);
    };
    pedal.onlostpointercapture =
      pedal.onpointercancel =
      pedal.onpointerup =
        (e) => transfer(e.pointerId, undefined);
  }
  function clear() {
    pedals.clear();
    for (const id of controls) el(id).classList.remove('pressed');
  }
  function assist() {
    const j = frame.journey;
    if (!j?.riding || j.loading) return;
    j.assist = !j.assist;
    draw(performance.now());
    tip(
      j.assist ? '保持油门，车辆会沿公路转向并在目标前减速' : '手动驾驶 · 摇杆左右转向，向后倒车',
    );
  }
  el('pilot').onclick = assist;
  function branch() {
    const j = frame.journey;
    if (!j?.canBranch) return;
    j.bypass = !j.bypass;
    j.assist = true;
    tip(j.bypass ? '已选风电便道 · 保持油门可甩开追兵' : '已选主路 · 注意追兵');
  }
  function rear() {
    const j = frame.journey;
    if (!j?.riding || j.loading) return;
    j.rear = !j.rear;
    j.orbit = j.pitch = 0;
  }
  el('branch').onclick = branch;
  el('rear').onclick = rear;
  function advance(dt, a, b, keys) {
    const j = frame.journey;
    let fire = keys.has('KeyF'),
      brake = keys.has('Space');
    for (const id of pedals.values()) {
      if (id === 'throttle') b = 1;
      if (id === 'brake') brake = true;
      if (id === 'roadShoot') fire = true;
    }
    // Let one thumb switch from the gas to the turret at cruising speed.
    if (fire && j.riding && j.assist && j.car.speed > 2 && !b && !brake) b = 1;
    j.advance(dt, a, b, brake, fire);
  }
  function use() {
    const j = frame.journey;
    const command = j.use();
    if (!command) return;
    reset();
    if (command === '进货场') return enter();
    if (command === '驾驶')
      tip(j.assist ? '按住油门起步 · 行驶中按住开火可保持车速' : '摇杆转向 · 向后倒车');
    if (command === '取情报') return relay();
    if (command === '无空位') tip('车门被挡住了，请换个位置停车');
    lastMap = -1;
    draw(performance.now());
  }
  function draw(now) {
    const j = frame.journey;
    const { riding, car, intel, target, action } = j;
    const dist = Math.round(range(j, target));
    const speed = Math.round(Math.abs(car.speed) * 3.6);
    const { battle, returning, loading } = j;
    label(el('sector'), (returning ? '04' : intel ? '02' : '01') + ' / 04　' + area(j.z));
    const leg = returning
      ? j.detour
        ? '风电便道'
        : '护送两人回营'
      : intel
        ? '进入赤峡货场'
        : riding && dist < 12
          ? '停车下车取情报'
          : dist < 12
            ? '靠近终端取情报'
            : '前往风电中继站';
    label(
      el('leg'),
      ((returning ? j.z > target.z + 6 : j.z < target.z - 6) ? '回头 · ' : '') +
        leg +
        '　' +
        dist +
        ' m',
    );
    label(
      el('velocity'),
      riding
        ? String(speed).padStart(2, '0')
        : Math.hypot(j.walkX, j.walkZ) > 3
          ? '跑步'
          : Math.hypot(j.walkX, j.walkZ) > 0.15
            ? '步行'
            : '待命',
    );
    label(el('gearLabel'), riding ? (car.speed < -0.1 ? 'R' : 'D') + '  km/h' : 'R–06');
    el('progress').style.width =
      Math.max(0, Math.min(100, (100 * (returning ? j.z - 22 : 540 - j.z)) / 518)).toFixed(1) + '%';
    el('action').hidden = !action;
    label(el('actionText'), action);
    el('throttle').hidden =
      el('brake').hidden =
      el('pilot').hidden =
      el('rear').hidden =
        !riding || loading;
    el('roadShoot').hidden =
      el('stick').hidden =
      el('dashboard').hidden =
      el('trip').hidden =
      map.hidden =
        loading;
    el('seating').hidden = !loading;
    if (loading)
      label(
        el('passengers'),
        j.boarding < 3.8
          ? '林澜和同伴正在上车'
          : battle.chiefAlive
            ? '全员就位 · 首领派出追兵'
            : '全员就位 · 返回补给营地',
      );
    el('branch').hidden = !j.canBranch;
    if (j.canBranch) label(el('branch'), j.bypass ? '✓ 便道  /  切回主路' : '↖ 走便道甩敌');
    label(el('rear'), j.rear ? '前视' : '后视');
    if (el('rear').getAttribute('aria-pressed') !== String(j.rear))
      el('rear').setAttribute('aria-pressed', String(j.rear));
    const status = el('integrity');
    label(
      status,
      riding ? '车体 ' + battle.hp + '　轮胎 ' + battle.tires : '生命 ' + battle.health,
    );
    status.classList.toggle('critical', (riding ? battle.hp : battle.health) < 40);
    const t = battle.target;
    const notice = el('roadAlert');
    const threat = battle.threat;
    if (lastBattle !== battle) {
      lastBattle = battle;
      lastDestroyed = battle.destroyed;
      clearUntil = 0;
    }
    if (battle.destroyed > lastDestroyed) {
      lastDestroyed = battle.destroyed;
      clearUntil = now + 1050;
    }
    const angle = t ? battle.gunYaw - j.yaw - (riding ? j.orbit : 0) : 0;
    const side = Math.sin(angle);
    const bearing =
      Math.abs(side) > 0.72 ? (side > 0 ? '右侧' : '左侧') : Math.cos(angle) > 0 ? '前方' : '后方';
    const offscreen = t && !j.locked;
    const cleared = j.detour && battle.escaped;
    notice.hidden = loading || !(threat || cleared || now < clearUntil);
    notice.classList.toggle('clear', !threat);
    if (!notice.hidden)
      label(
        notice,
        threat
          ? battle.wave +
              '/' +
              battle.total +
              '　' +
              threat +
              '  ' +
              Math.round(battle.distance) +
              ' m' +
              (offscreen ? ' · ' + bearing : '')
          : cleared
            ? '追兵已甩开'
            : '已击毁敌车  × ' + battle.destroyed,
      );
    const aim = el('roadAim');
    aim.hidden = !t || !j.locked || loading;
    if (!aim.hidden) {
      aim.style.left = 50 + j.lockX * 50 + '%';
      aim.style.top = 50 - j.lockY * 50 + '%';
      aim.classList.toggle('struck', !(t.contactDelay > 0) && t.hit > 0.4);
      aim.firstElementChild.style.width = (100 * t.hp) / t.maxHp + '%';
    }
    el('roadShoot').classList.toggle('ready', !!t);
    el('roadImpact').style.opacity = String(battle.damage);
    el('dashboard').classList.toggle('onFoot', !riding);
    const guide = el('pilot');
    label(guide, j.assist ? '辅助转向' : '手动转向');
    if (guide.getAttribute('aria-pressed') !== String(j.assist))
      guide.setAttribute('aria-pressed', String(j.assist));
    const mark = el('roadMark');
    mark.hidden = loading || !j.visible || !!t;
    if (j.visible) {
      label(
        mark,
        j.markerCar ? '越野车' : returning ? '补给营地' : intel ? '货场南门' : '情报终端',
      );
      mark.style.left = 50 + j.markerX * 50 + '%';
      mark.style.top = 50 - j.markerY * 50 + '%';
    }
    if (lastMap < 0 || now - lastMap >= 60) {
      navigation(map, j);
      lastMap = now;
    }
  }
  function overview(canvas) {
    const j = frame.journey;
    const ctx = canvas.getContext('2d');
    ctx.save();
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    const x = (world) => 218 + world * 6;
    const y = (z) => 40 + z * 1.29;
    function line(route, start, end, color, width) {
      ctx.beginPath();
      for (let z = start; z <= end; z++) ctx.lineTo(x(route(z)), y(z));
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.stroke();
    }
    function dot(a, color, radius) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x(a.x), y(a.z), radius, 0, 2 * Math.PI);
      ctx.fill();
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#10252b';
      ctx.stroke();
    }
    line(roadX, 22, 540, '#50666c', 32);
    line(roadX, 22, 540, '#ffbe5e', 6);
    line(bypassX, 230, 354, j.bypass ? '#66ffdd' : '#99b6b3', 9);
    ctx.font = 'bold 32px system-ui';
    ctx.textBaseline = 'middle';
    for (const [z, label] of [
      [22, '货场南门'],
      [155, '河湾大桥'],
      [290, '风电中继站'],
      [412, '赤岩峡谷'],
      [540, '补给营地'],
    ]) {
      dot({ x: roadX(z), z }, '#ffbf55', 12);
      ctx.fillStyle = '#f7f4e9';
      ctx.fillText(label, 384, y(z));
    }
    for (const a of j.battle.actors)
      if (a.active && a.alive && a.mode !== 'peel') dot(a, '#ff5947', 9);
    dot(j, '#56ffdb', 19);
    ctx.restore();
  }
  return { clear, advance, draw, use, assist, branch, rear, overview, press };
}
