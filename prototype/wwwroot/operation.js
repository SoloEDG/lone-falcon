import { decodeFrame } from './combat-frame.js';
import { assignmentInfo } from './assignment.js';
import { fieldCache } from './field-cache.js';
import { waypoint, heading, teammateTag } from './wayfinding.js';
import { decoy } from './lure.js';
import { coverSet, smokeControl } from './ordnance.js';
import {
  cue,
  gunshot,
  cancelMagazine,
  magazine,
  signal,
  flyover,
  shoulder,
  fieldSound,
} from './sound.js';

const degrees = 180 / Math.PI;
const angle = (x) => Math.atan2(Math.sin(x), Math.cos(x));
export function mapGraphic(canvas, blocks, span, goal, spawn) {
  const ctx = canvas.getContext('2d');
  const w = canvas.width,
    h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.scale(h / span, h / span);
  ctx.fillStyle = '#d1d6c955';
  for (const [x, z, dx, dz] of blocks) ctx.fillRect(x - dx / 2, z - dz / 2, dx, dz);
  ctx.strokeStyle = '#f1e8dabb';
  ctx.setLineDash([span / 25, span / 35]);
  ctx.lineWidth = span / 68;
  ctx.beginPath();
  ctx.moveTo(0, spawn);
  ctx.lineTo(0, goal);
  ctx.stroke();
  for (const [z, color] of [
    [goal, '#ffcc61'],
    [spawn, '#85efcf'],
  ]) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, z, span / 21, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function makeOperation({
  frame: f,
  world,
  plan,
  settings,
  invoke,
  el,
  label,
  tip,
  map,
  finish,
  cut,
}) {
  const task = assignmentInfo(plan);
  const cache = fieldCache(world.scene, plan, task.title);
  let tracking = false;
  const bait = decoy(world, f, plan.blocks, settings, el, tip);
  const screen = smokeControl(f, plan, settings, el, tip);
  const cover = coverSet(plan.blocks);
  const context = map.getContext('2d');
  const base = document.createElement('canvas');
  base.width = 200;
  base.height = 262;
  function rebuildMap() {
    mapGraphic(base, plan.blocks, 90, plan.rescue, plan.exit);
    const ctx = base.getContext('2d');
    ctx.fillStyle = '#ff7155';
    for (const [x, z, , , , kind] of plan.blocks) {
      if (kind !== 8) continue;
      ctx.beginPath();
      ctx.arc(100 + (x * 262) / 90, 131 + (z * 262) / 90, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  rebuildMap();
  const icons = el('enemyMarks');
  for (let i = 0; i < plan.maxGuards + 2; i++) {
    const marker = document.createElement('i');
    marker.hidden = true;
    if (i >= plan.maxGuards) marker.className = 'follow';
    icons.append(marker);
  }
  let view,
    actors,
    lock = -1,
    mapAge = 1,
    damage = 0,
    confirmed = 0,
    callTime = 0;
  let sightKick = 0,
    buffer = 0,
    blockedRetry = 0;
  const guardBuffers = [[], []];
  // Bursts may have multiple projectiles in flight. A distant hit must not
  // cancel or announce the next impact before the tracer reaches it.
  const contacts = [];
  function confirm(delay, kill, sound) {
    contacts.push({ delay, kill, sound });
  }
  const read = (dt) => decodeFrame(invoke('YardFrame', dt), guardBuffers[(buffer ^= 1)]);
  function init() {
    actors = world.field(true);
    view = read(0);
    actors.sync(view, f);
    cache.update(f, view);
    Object.assign(f, {
      x: 0,
      z: 36,
      pose: 0,
      stance: 0,
      eye: 1.48,
      reload: 0,
      weapon: view.weapon,
      swap: view.swap,
      yaw: 0,
      pitch: 0,
      focus: 0,
      walking: false,
      throwTime: -1,
      prepareThrow: 0,
    });
  }
  function targetPoint() {
    if (tracking && !view.collected) return { ...plan.site, name: task.zone };
    return waypoint(plan, f.x, f.z, view.phase === 'Escort');
  }
  function direction(p) {
    const dx = p.x - f.x,
      dz = p.z - f.z;
    return { yaw: Math.atan2(dx, -dz), distance: Math.hypot(dx, dz) };
  }
  function orient() {
    lock = -1;
    const target = targetPoint();
    f.yaw = Math.atan2(target.x - f.x, f.z - target.z);
    f.pitch = 0;
  }
  function lure() {
    if (!view.lure || f.focus || view.swap) return;
    screen.cancel(actors);
    bait.select((p) => {
      if (!invoke('YardLure', p.x, p.z)) return false;
      view = read(0);
      return true;
    });
  }
  function smoke() {
    if (!view.smoke || f.focus || view.swap) return;
    bait.cancel();
    screen.select(actors, (p) => {
      if (!invoke('YardSmoke', p.x, p.z)) return false;
      view = read(0);
      actors.sync(view, f);
      return true;
    });
  }
  function cancelThrow() {
    bait.cancel();
    screen.cancel(actors);
  }
  const sight = () => cover.underSight(world.camera.matrixWorld.elements, view);
  function scope(assist) {
    cancelThrow();
    lock = -1;
    if (!assist || sight() >= 0) return;
    const eye = view.eye;
    let best = 0.32;
    view.guards.forEach((p, i) => {
      if (!p.seen) return;
      const { yaw, distance } = direction(p);
      const pitch = (1.3 - eye) / Math.max(0.4, distance);
      const weight = Math.hypot(angle(yaw - f.yaw), pitch - f.pitch) + distance * 0.0026;
      if (weight < best) {
        lock = i;
        best = weight;
      }
    });
    if (lock !== -1) {
      const { yaw, distance } = direction(view.guards[lock]);
      f.yaw = yaw;
      f.pitch = (1.3 - eye) / Math.max(0.4, distance);
    }
  }
  function tick(dt, scoped) {
    const prev = view;
    view = read(dt);
    bait.tick(dt);
    screen.tick(dt, prev, view, actors);
    cache.update(f, view);
    flyover(settings.sound, view.dropTime);
    callTime = Math.max(0, callTime - dt);
    if (view.chiefRunning && !prev.chiefRunning) tip('首领正逃向西侧装甲车');
    if (view.chiefEscaped && !prev.chiefEscaped) tip('首领已上车 · 返程注意追兵');
    if (f.crossCountry && view.chiefDown && !prev.chiefDown) tip('首领已倒下 · 返程追兵减少');
    if (view.calls > prev.calls) {
      callTime = 1.65;
      signal(settings.sound, f, plan.blocks, view.guards[view.caller], true);
    }
    if (view.enemyShots > prev.enemyShots)
      gunshot(settings.sound, f, plan.blocks, view.guards[view.attacker]);
    if (view.chaseTime >= 0 && prev.chaseTime < 0)
      signal(settings.sound, f, plan.blocks, { x: view.chaseX, z: view.chaseZ }, true);
    if (view.weapon !== prev.weapon) shoulder(settings.sound, true);
    if (prev.swap && view.reload) magazine(settings.sound, view.weapon === 1);
    f.weapon = view.weapon;
    f.swap = view.swap;
    blockedRetry = Math.max(0, blockedRetry - dt);
    sightKick = Math.max(0, sightKick - dt * 22);
    f.stance = view.stance;
    f.eye = view.eye;
    f.reload = view.reload;
    if (scoped && lock !== -1) {
      const a = direction(prev.guards[lock]),
        p = view.guards[lock],
        b = direction(p);
      if (!p.seen || Math.abs(angle(f.yaw - a.yaw)) > 0.046 || Math.abs(f.pitch) > 0.32) lock = -1;
      else f.yaw += angle(b.yaw - a.yaw);
    }
    f.signal = Math.max(0, (f.signal || 0) - dt / 0.72);
    actors.sync(view, f);
    mapAge += dt;
    damage = Math.max(0, damage - dt);
    confirmed = Math.max(0, confirmed - dt);
    for (let i = contacts.length - 1; i >= 0; i--) {
      const contact = contacts[i];
      contact.delay -= dt;
      if (contact.delay > 0) continue;
      confirmed = 0.25;
      el('hit').classList.toggle('kill', contact.kill);
      if (contact.sound) cue('impact', settings.sound);
      contacts.splice(i, 1);
    }
    if (view.enemyShots > prev.enemyShots) {
      el('incoming').classList.toggle('absorbed', view.plates < prev.plates);
      damage = 0.58;
      const attacker = view.guards[view.attacker];
      el('incoming').firstElementChild.style.transform =
        'rotate(' + angle(direction(attacker).yaw - f.yaw) + 'rad)';
      actors.retaliate();
      cue('impact', settings.sound);
    }
    if (view.phase === 'Failed') finish(false, view);
  }
  function interact() {
    cancelThrow();
    if (view.atTask && invoke('YardCollect')) {
      view = read(0);
      tracking = false;
      cache.update(f, view);
      cue('clear', settings.sound);
      tip(plan.task === 0 && !view.jammed ? '电台已关闭，空援已在途中' : task.complete);
      return;
    }
    if (!invoke('YardInteract')) return;
    tracking = false;
    view = read(0);
    actors.sync(view, f);
    cue('clear', settings.sound);
    if (view.phase === 'Safe' || view.phase === 'Extracting') return finish(true, view);
    f.signal = 1;
    lock = -1;
    tip('两人已回应，点任务区转向');
  }
  function switchGun(slot) {
    if (!invoke('YardSwitch', slot)) return false;
    cancelMagazine();
    cancelThrow();
    lock = -1;
    f.signal = blockedRetry = 0;
    view = read(0);
    f.swap = view.swap;
    f.reload = 0;
    actors.sync(view, f);
    shoulder(settings.sound, false);
    return true;
  }
  function reload() {
    cancelThrow();
    if (view.swap || view.reload || view.ammo === (view.weapon ? plan.compact : plan.capacity))
      return;
    invoke('YardReload');
    view = read(0);
    if (view.reload) magazine(settings.sound, view.weapon === 1);
  }
  function fire() {
    cancelThrow();
    if (view.swap || view.reload) return;
    if (!view.ammo) return reload();
    if (!view.ready) return;
    const m = world.camera.matrixWorld.elements;
    const muzzle = world.camera.userData.firstMuzzle ?? actors.muzzle;
    const shot = JSON.parse(
      invoke(
        'YardShot',
        m[12],
        m[13],
        m[14],
        -m[8],
        -m[9],
        -m[10],
        world.camera.userData.aimDistance,
        muzzle.x,
        muzzle.y,
        muzzle.z,
      ),
    );
    const { result } = shot;
    if (result === -2) {
      blockedRetry = 0.18;
      tip('前方有遮挡，移动或起身后再射击');
      return;
    }
    if (result < 0) return;
    // Schedule confirmed fire before updating the actors or rebuilding cover.
    gunshot(settings.sound, f, plan.blocks);
    f.signal = 0;
    view = read(0);
    actors.sync(view, f);
    if (shot.prop >= 0) {
      const [x, z, , , h, kind] = cover.props[shot.prop];
      const blast = kind === 8;
      const broken = cover.removeBroken(view.props);
      const origin = { x, z, height: h * 0.6 };
      if (!view.props[shot.prop]) rebuildMap();
      fieldSound(
        settings.sound,
        f,
        plan.blocks,
        origin,
        blast ? 'blast' : broken ? 'crack' : 'chip',
        shot.duration,
      );
      if (blast && broken)
        fieldSound(settings.sound, f, plan.blocks, origin, 'crack', shot.duration + 0.12);
      if (blast) {
        if (shot.blastHits.length) confirm(shot.duration, !!shot.blast.length, false);
        if (shot.damage > 0) {
          damage = 0.72;
          el('incoming').classList.remove('absorbed');
          el('incoming').firstElementChild.style.transform =
            'rotate(' + angle(direction(origin).yaw - f.yaw) + 'rad)';
        }
        lock = -1;
        if (shot.blast.length) tip('爆炸击倒 ×' + shot.blast.length);
        else if (shot.damage > 0) tip('距离太近，受到爆炸伤害');
        else if (broken) tip('爆炸摧毁掩体 ×' + broken);
      } else if (broken) tip('木箱已击碎');
    }
    if (view.weapon) {
      sightKick = 2.7;
      const climb = (f.focus ? 0.004 : 0.008) / (1 + view.stance * 0.4);
      f.pitch = Math.min(0.6, f.pitch + climb);
    }
    const replay = result === 3 && settings.replay > 0;
    actors.shot(shot, replay);
    if (result > 0) {
      confirm(replay ? 0 : shot.duration, result >= 2, !replay);
      if (result >= 2) lock = -1;
      if (!replay) tip(['', '命中', '警卫倒下', '头部命中'][result]);
    }
    if (view.ammo === 0) reload();
    if (replay) cut();
  }
  function drawMap(full = false) {
    const ctx = full ? el('overview').getContext('2d') : context;
    ctx.save();
    if (full) ctx.scale(3, 3);
    ctx.clearRect(0, 0, 200, 262);
    ctx.drawImage(base, 0, 0);
    ctx.save();
    ctx.translate(100, 131);
    ctx.scale(262 / 90, 262 / 90);
    if (full) {
      ctx.save();
      ctx.strokeStyle = '#82f2d8';
      ctx.lineWidth = 0.64;
      ctx.setLineDash([1.44, 0.94]);
      ctx.beginPath();
      for (const [x, z] of [
        [0, 35],
        [0, 39],
        [-29.5, 39],
        [-29.5, -39],
        [-4, -39],
        [-4, -30],
        [0, plan.rescue],
      ])
        ctx.lineTo(x, z);
      ctx.stroke();
      ctx.restore();
    }
    if (!view.collected) {
      ctx.save();
      ctx.translate(plan.site.x, plan.site.z);
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#092d32';
      ctx.strokeStyle = '#6fffe8';
      ctx.lineWidth = tracking ? 1.3 : 0.85;
      ctx.fillRect(-2, -2, 4, 4);
      ctx.strokeRect(-2, -2, 4, 4);
      ctx.restore();
    }
    if (view.dropTime >= 0 && view.dropTime < 9.5) {
      ctx.lineWidth = 1;
      ctx.strokeStyle = '#ff6944';
      ctx.fillStyle = '#ff4e174d';
      ctx.beginPath();
      ctx.arc(view.dropX, view.dropZ, 4.3, 0, 2 * Math.PI);
      ctx.fill();
      ctx.stroke();
    }
    bait.onMap(ctx);
    screen.map(ctx, view);
    for (const p of view.guards) {
      if (!p.alive) continue;
      ctx.save();
      ctx.translate(p.x, p.z);
      ctx.rotate(p.yaw);
      if (p === view.guards[plan.chief]) {
        ctx.strokeStyle = '#ffcb68';
        ctx.lineWidth = 0.83;
        ctx.beginPath();
        ctx.arc(0, 0, 4.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (p.search && !p.sees) {
        ctx.strokeStyle = p.support ? '#ffc265' : '#fbce9199';
        ctx.lineWidth = 0.52;
        ctx.beginPath();
        ctx.arc(0, 0, 3.85, 0, 2 * Math.PI);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(0, -4.1);
      ctx.lineTo(2.25, 1.95);
      ctx.lineTo(0, 1.1);
      ctx.lineTo(-2.25, 1.95);
      ctx.closePath();
      ctx.lineWidth = 0.46;
      ctx.strokeStyle = '#341e13';
      ctx.stroke();
      ctx.fillStyle =
        p.pursuit || p.alert >= 0.8
          ? '#ff5536'
          : ['#ffae69', '#ffe163', '#e9aaff', '#f1f3f6'][p.role];
      ctx.fill();
      ctx.restore();
    }
    for (const p of view.crew) {
      ctx.fillStyle = '#6bfed6';
      ctx.beginPath();
      ctx.arc(p.x, p.z, 1.55, 0, Math.PI * 2);
      ctx.fill();
    }
    if (view.chaseTime >= 0 && view.chaseTime < plan.chaseWarning) {
      ctx.strokeStyle = '#ff6547';
      ctx.lineWidth = 0.86;
      ctx.beginPath();
      ctx.arc(view.chaseX, view.chaseZ, 3.8, 0, 2 * Math.PI);
      ctx.stroke();
    }
    if (full) {
      ctx.font = 'bold 3.5px system-ui';
      for (const [txt, x, z] of [
        ['03 号仓', 3, plan.rescue + 1],
        ['检修门', -19, -33],
        ['南门', 3, 38],
        ['宿舍', -22, 24],
        ['货箱区', 14, 13],
      ]) {
        ctx.fillStyle = '#0c151ae0';
        ctx.fillRect(x - 0.8, z - 3.4, ctx.measureText(txt).width + 1.6, 4.6);
        ctx.fillStyle = '#fff2d1';
        ctx.fillText(txt, x, z);
      }
    }
    ctx.translate(f.x, f.z);
    ctx.rotate(f.yaw);
    ctx.beginPath();
    ctx.moveTo(0, -4.3);
    ctx.lineTo(3, 3);
    ctx.lineTo(0, 1.6);
    ctx.lineTo(-3, 3);
    ctx.closePath();
    ctx.lineWidth = 0.62;
    ctx.strokeStyle = '#12232b';
    ctx.stroke();
    ctx.fillStyle = 'white';
    ctx.fill();
    ctx.restore();
    ctx.restore();
  }
  function arrow(bearing) {
    return ['↑', '↗', '→', '↘', '↓', '↙', '←', '↖'][(Math.round(bearing / 45) + 8) % 8];
  }
  function ui(scoped) {
    const escort = view.phase === 'Escort';
    const target = targetPoint();
    const nav = direction(target);
    const d = Math.round(nav.distance);
    const bearing = angle(nav.yaw - f.yaw) * degrees;
    const side = arrow(bearing);
    el('lure').hidden = scoped || !!f.focus || !!view.swap || !view.lure;
    el('smoke').hidden = scoped || !!f.focus || !!view.swap || !view.smoke;
    if (!el('lure').classList.contains('primed'))
      label(el('lureText'), view.lures > 1 ? '诱饵 ×' + view.lures : '诱饵');
    let threat, investigating, report, flank, sniper, tail;
    for (const p of view.guards) {
      if (!p.alive) continue;
      if (p.aim > 0) sniper = p;
      if (p.pursuit && (!tail || direction(p).distance < direction(tail).distance)) tail = p;
      if (p.flank && direction(p).distance < 32) flank = p;
      if (p.sees && (!threat || p.alert > threat.alert)) threat = p;
      else if (p.support) report = p;
      else if (p.search && !investigating && direction(p).distance < 24) investigating = p;
    }
    const warning = el('warning');
    const source = sniper || threat || flank || report || investigating;
    warning.hidden = !source;
    if (source) {
      const exposed = threat?.alert >= 1;
      const from = arrow(angle(direction(source).yaw - f.yaw) * degrees);
      warning.classList.toggle('exposed', exposed);
      const state = sniper
        ? '狙击锁定 ' + Math.round(100 * sniper.aim) + '%'
        : exposed
          ? flank
            ? '已暴露 · 注意包抄'
            : ['已暴露　避开视线', '突击兵接近', '狙击手警戒', '重装兵压制'][source.role]
          : source.flank
            ? '侧翼包抄'
            : callTime > 0 && report
              ? '警卫呼援'
              : threat
                ? '警戒  ' + Math.min(99, Math.round(threat.alert * 100)) + '%'
                : report
                  ? '支援接近'
                  : '警卫搜索中';
      label(warning, from + '  ' + state);
    }
    if (scoped && view.weapon) {
      const lift = settings.still ? 0 : sightKick;
      el('hood').style.transform = 'translateY(' + (-lift).toFixed(1) + 'px)';
    }
    const hud = el('hud');
    hud.classList.toggle('aiming', scoped);
    hud.classList.toggle('danger', !warning.hidden);
    hud.classList.toggle('helping', !!view.interact || !!view.atTask);
    const drop = view.dropTime;
    const air = el('air');
    const chase = view.chaseTime;
    const chasing = chase >= 0 && (chase < plan.chaseWarning || tail);
    air.hidden = !chasing && (drop < 0 || drop >= 10.5);
    if (chasing) {
      const dir = arrow(
        angle(direction(tail || { x: view.chaseX, z: view.chaseZ }).yaw - f.yaw) * degrees,
      );
      label(
        air,
        dir +
          (tail
            ? ' 追兵 ×' + view.pursuers + ' · ' + Math.round(direction(tail).distance) + ' m'
            : ' 追兵接近 · ' + Math.ceil(plan.chaseWarning - chase) + 's'),
      );
      air.style.setProperty(
        '--remaining',
        Math.max(0, 100 - Math.floor((100 * chase) / plan.chaseWarning)) + '%',
      );
    } else if (!air.hidden) {
      const bearing = arrow(
        angle(direction({ x: view.dropX, z: view.dropZ }).yaw - f.yaw) * degrees,
      );
      label(
        air,
        bearing + (drop < 8.5 ? ' 增援落地 · ' + Math.ceil(8.5 - drop) + 's' : ' 增援到场 ×2'),
      );
      air.style.setProperty('--remaining', Math.max(0, 100 - Math.floor((100 * drop) / 8.5)) + '%');
    }
    const compass = heading(f.yaw);
    if (!scoped && warning.hidden) {
      label(el('bearing'), compass.cardinal + '　' + String(compass.deg).padStart(3, '0') + '°');
      if (!settings.still) el('ticks').style.backgroundPositionX = -(compass.deg % 5) * 2 + 'px';
    }
    let route = side + ' ' + target.name + '  ' + d + ' m';
    let order = '营救林澜和维修员';
    if (escort) {
      const lag = view.crew.findIndex((p) => direction(p).distance > 6);
      const following = view.crew.filter((p) => direction(p).distance <= 6).length;
      const waiting = view.crew.findIndex((p) => !p.ready);
      order = '护送两名人质 · ' + following + '/2';
      if (view.exit) {
        route = '南门 · 到车 ' + view.arrived + '/2';
        order = scoped ? '收镜后撤离' : f.crossCountry ? '全员到齐 · 上车返程' : '两人已到齐';
      }
      if (lag !== -1 || (view.exit && waiting !== -1)) {
        const i = lag !== -1 ? lag : waiting;
        const p = direction(view.crew[i]);
        const who = i + 1 + '号' + (i === 0 ? '蓝衣' : '橙衣');
        order =
          lag !== -1
            ? who +
              '落后 ' +
              arrow(angle(p.yaw - f.yaw) * degrees) +
              ' ' +
              Math.round(p.distance) +
              ' m'
            : who + '正在靠近';
      }
    } else if (view.interact) {
      route = '03 号仓';
      order = scoped ? '收镜后解救' : '解救两名人质';
    }
    if (tracking && !view.interact) order = '◇ ' + task.title + ' +' + plan.bonus;
    if (view.atTask) {
      route = task.title + ' +' + plan.bonus;
      order = scoped
        ? '收镜后互动'
        : plan.task === 0 && view.dropTime >= 0
          ? '空援已在途中'
          : task.effect;
    }
    label(el('route'), scoped && (view.interact || view.atTask) ? order : route);
    label(el('order'), order);
    label(el('scopeText'), scoped ? '收镜' : '开镜');
    label(el('life'), String(Math.ceil(view.hp)));
    label(
      el('status'),
      [f.walking ? (f.running ? '跑步' : '步行') : '站立', '蹲姿', '俯卧'][f.pose] +
        (view.plates ? ' · 甲' + view.plates : view.hidden && warning.hidden ? ' · 隐蔽' : ''),
    );
    const health = el('health');
    health.style.width = view.hp + '%';
    health.style.background = view.hp < 36 ? '#ff805d' : '';
    el('incoming').hidden = !damage;
    el('hit').classList.toggle('confirmed', confirmed > 0);
    if (confirmed > 0) {
      const bloom = settings.still ? 0 : (confirmed * 4) ** 3;
      el('hit').style.transform =
        'translate(-50%, -50%) scale(' + (1 + 0.49 * bloom).toFixed(2) + ')';
    }
    label(
      el('ammo'),
      view.reload ? view.reload.toFixed(1) + 's' : String(view.ammo).padStart(2, '0'),
    );
    const compact = view.weapon === 1;
    hud.classList.toggle('compact', compact);
    label(el('mag'), view.reload ? '' : '/ ' + (compact ? plan.compact : plan.capacity));
    label(el('gunName'), view.swap ? '换枪中' : compact ? '夜枭 · 连发' : '孤隼 · 单发');
    const swap = el('weapon');
    if (swap.classList.contains('switching') !== !!view.swap) {
      swap.classList.toggle('switching', !!view.swap);
      el('fire').setAttribute('aria-disabled', String(!!view.swap));
    }
    label(el('reserve'), (compact ? '孤隼' : '夜枭') + ' ' + view.otherAmmo);
    if (view.swap)
      swap.style.setProperty(
        '--equip',
        (100 - (100 * view.swap) / plan.switchTime).toFixed(1) + '%',
      );
    label(el('reloadText'), view.reload ? '换弹中' : '换弹');
    el('action').hidden = !!(scoped || f.focus || !(view.interact || view.atTask));
    label(
      el('actionText'),
      view.atTask ? task.verb : escort ? (f.crossCountry ? '上车撤离' : '撤离') : '解救',
    );
    el('scopeview').hidden = !scoped;
    el('crosshair').hidden = scoped;
    const blocked = world.camera.userData.obstructed;
    const material = el('material');
    const prop = blocked || screen.aiming || el('lure').classList.contains('primed') ? -1 : sight();
    material.hidden = prop < 0;
    if (prop >= 0) {
      const [x, z, , , , kind] = cover.props[prop];
      const close = kind === 8 && Math.hypot(x - f.x, z - f.z) < plan.blastRadius;
      material.classList.toggle('close', close);
      material.classList.toggle('drum', kind === 8);
      label(
        material,
        close ? '危险 · 后退' : kind === 8 ? '油桶 · 可引爆' : '木箱 · ' + view.props[prop] + '/3',
      );
    }
    el('blocked').hidden = !blocked;
    el('fire').classList.toggle('blocked', blocked);
    el('crosshair').classList.toggle('blocked', blocked);
    el('pose').hidden = !!(scoped || f.focus);
    el('stick').hidden = false;
    el('match').hidden = true;
    map.hidden = scoped;
    // Labels follow the camera every frame. The small route map can reuse
    // its previous drawing until the next 50 ms update.
    if (!scoped && mapAge >= 0.05) {
      drawMap();
      mapAge = 0;
    }
    const fontSize = Math.max(12, Math.min(19, innerHeight * 0.0295));
    let prior = null;
    for (let i = 0; i < icons.children.length; i++) {
      const friend = i >= plan.maxGuards;
      const p = friend ? view.crew[i - plan.maxGuards] : view.guards[i];
      const marker = icons.children[i];
      if (!p) {
        marker.hidden = true;
        continue;
      }
      if (
        friend
          ? scoped || !p.seen || (!escort && direction(p).distance > 10)
          : !p.seen || direction(p).distance > 47
      ) {
        marker.hidden = true;
        continue;
      }
      let [x, y, ok] = world.project(p.x, friend && !escort ? 1.58 : 2.12, p.z);
      if (friend) {
        [x, y] = teammateTag(x, y, i - plan.maxGuards, innerWidth, innerHeight, fontSize);
        if (
          prior &&
          Math.abs(x - prior.x) < fontSize * 1.75 &&
          Math.abs(y - prior.y) < fontSize * 1.75
        )
          y = prior.y - fontSize * 1.8;
      }
      marker.hidden = !ok || x < 16 || x > innerWidth - 16 || y < 32 || y > innerHeight * 0.87;
      if (friend && !marker.hidden) prior = { x, y };
      if (!marker.hidden) {
        marker.style.left = x + 'px';
        marker.style.top = y + 'px';
        if (!friend) {
          marker.style.color =
            p.pursuit || p.alert >= 1
              ? '#ff7654'
              : ['#ff895f', '#ffe163', '#e5a4ff', '#e6eef2'][p.role];
          marker.classList.toggle('special', (scoped && p.role !== 0) || i === plan.chief);
        }
        label(
          marker,
          friend
            ? p.ready
              ? '✓'
              : String(i - plan.maxGuards + 1)
            : i === plan.chief
              ? '首领'
              : scoped && p.role
                ? ['', '突击', '狙击', '重装'][p.role]
                : p.pursuit
                  ? '追'
                  : p.alert >= 1
                    ? '!'
                    : p.search
                      ? '?'
                      : '',
        );
      }
    }
  }
  return {
    init,
    lure,
    smoke,
    cancelThrow,
    tick,
    interact,
    scope,
    orient,
    fire,
    switchGun,
    sustain() {
      if (view.weapon === 1 && view.ready && !blockedRetry) fire();
    },
    reload,
    ui,
    assignment: () => ({ collected: view.collected, tracking, airborne: view.dropTime >= 0 }),
    track(value) {
      tracking = value && !view.collected;
    },
    hide: cache.hide,
    overview: () => drawMap(true),
    advance(t) {
      if (actors.replay(t)) cue('impact', settings.sound);
    },
    stop: () => actors.stop(),
  };
}
