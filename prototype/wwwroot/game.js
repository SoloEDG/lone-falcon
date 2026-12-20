import { cue } from './sound.js';
import { openTrial, price } from './profile.js';
import { makeWorld } from './world.js';
const el = (id) => document.getElementById(id);
const invoke = (name, ...args) => DotNet.invokeMethod('FalconTrial', name, ...args);
const blocks = JSON.parse(invoke('Layout'));
const world = await makeWorld(blocks);
const frame = {
  x: 0,
  z: 16,
  pose: 0,
  yaw: 0,
  pitch: 0,
  dt: 0,
  walking: false,
  focus: 0,
  vault: 0,
  menu: true,
};
let mode = 'menu',
  last = performance.now(),
  vaultLeft = 0,
  nearWall = false,
  tipUntil = 0;
let look,
  stick,
  hold,
  dx = 0,
  dy = 0;
const keys = new Set();
function reset() {
  recordPress = null;
  press = null;
  look = stick = hold = null;
  dx = dy = 0;
  keys.clear();
  el('stick').firstElementChild.style.transform = '';
}
function modal(title, copy, buttons) {
  stopTime();
  reset();
  mode = 'modal';
  frame.dt = 0;
  world.render(frame);
  el('hud').hidden = true;
  el('sheet').hidden = false;
  el('sheet').classList.toggle('brief', title === '末班车');
  el('title').textContent = title;
  el('copy').textContent = copy;
  el('choices').replaceChildren();
  for (const [label, fn] of buttons) {
    const btn = document.createElement('button');
    btn.textContent = label;
    btn.onclick = fn;
    el('choices').append(btn);
  }
}
function play() {
  reset();
  mode = 'play';
  frame.menu = false;
  el('hud').hidden = false;
  el('sheet').hidden = true;
  last = performance.now();
  startTime = last;
}
function tip(t) {
  el('hint').textContent = t;
  tipUntil = performance.now() + 2200;
}
function pause() {
  if (mode === 'replay') finishReplay();
  if (mode === 'play') pauseMenu();
}
function pauseMenu() {
  modal('行动暂停', '继续后重新操作摇杆和视角。', [
    ['继续行动', play],
    qualityButton(pauseMenu),
    ['放弃行动', abandon],
  ]);
}
window.suspendGame = pause;
addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pause();
});
addEventListener('resize', reset);
el('pause').onclick = pause;
function step(mx = 0, mz = 0, held = -1) {
  const [x, z, pose, wall] = JSON.parse(invoke('Step', mx, mz, held));
  if (held >= 0 && frame.pose === 2 && pose === 2 && held < 450) tip('空间不足，请先离开低廊');
  Object.assign(frame, { x, z, pose });
  nearWall = !!wall;
}
function action() {
  if (scoped || frame.focus) return;
  if (vaultLeft || mode !== 'play') return;
  const next = nearby();
  if (next === '对话')
    return modal(
      '候车厅',
      '工程师　“站台断电了。到后窗开镜，按照目标图案依次接通两段信号，我们就能上车。”',
      [
        [
          '前往后窗',
          () => {
            command('meet');
            play();
            tip('靠近窗边，开镜并滑动视角对准图案');
          },
        ],
      ],
    );
  if (next === '接应')
    return modal('名单外的人', '“谢天谢地，你听到敲击声了！我以为车已经走了。”', [
      [
        '一起上车',
        () => {
          command('third');
          play();
        },
      ],
    ]);
  if (next === '发车') return depart();
  if (nearWall && !vaultLeft) {
    const from = frame.z;
    step(0, 0, -2);
    frame.vaultDistance = from - frame.z;
    vaultLeft = 0.42;
    cue('vault', settings.sound);
    reset();
  }
}
el('action').onclick = action;
function dragStick(e) {
  const r = el('stick').getBoundingClientRect();
  const a = ((e.clientX - r.x) / r.width) * 2 - 1,
    b = ((e.clientY - r.y) / r.height) * 2 - 1,
    n = Math.max(1, Math.hypot(a, b));
  dx = a / n;
  dy = -b / n;
  el('stick').firstElementChild.style.transform = 'translate(' + dx * 62 + '%,' + -dy * 62 + '%)';
}
el('hud').onpointerdown = (e) => {
  if (mode !== 'play' || vaultLeft) return;
  const id = e.pointerId;
  if (e.target.closest('#stick') && stick == null) {
    stick = id;
    dragStick(e);
  } else if (e.target.id === 'pose' && !hold) hold = { id, t: performance.now() };
  else if (e.target === el('hud') && !look) look = { id, x: e.clientX, y: e.clientY };
  else return;
  e.target.setPointerCapture(id);
};
addEventListener('pointermove', (e) => {
  if (stick === e.pointerId) dragStick(e);
  if (look?.id === e.pointerId) {
    const gain = (frame.focus ? 0.49 : 2.1) / innerHeight;
    frame.yaw += (e.clientX - look.x) * gain;
    frame.pitch = Math.max(-0.43, Math.min(0.6, frame.pitch - (e.clientY - look.y) * gain));
    look.x = e.clientX;
    look.y = e.clientY;
  }
});
function release(e) {
  if (e.pointerId === stick) {
    stick = null;
    dx = dy = 0;
    el('stick').firstElementChild.style.transform = '';
  }
  if (e.pointerId === look?.id) look = null;
  if (e.pointerId === hold?.id) {
    if (
      e.type === 'pointerup' &&
      !vaultLeft &&
      document.elementFromPoint(e.clientX, e.clientY) === el('pose')
    )
      step(0, 0, performance.now() - hold.t);
    hold = null;
  }
}
addEventListener('pointercancel', release);
addEventListener('pointerup', release);
addEventListener('keydown', (e) => {
  if (mode !== 'play' || e.repeat) return;
  keys.add(e.code);
  if (e.code === 'Escape') pause();
  if (e.code === 'KeyF') toggleScope();
  if (scoped || frame.focus) return;
  if (e.code === 'KeyE') action();
  if (!vaultLeft && ['KeyC', 'KeyZ'].includes(e.code)) step(0, 0, e.code === 'KeyC' ? 0 : 450);
});
addEventListener('keyup', (e) => keys.delete(e.code));
function move(dt) {
  frame.focus = Math.min(1, Math.max(0, frame.focus + (scoped ? dt / 0.3 : -dt / 0.22)));
  if (scoped || frame.focus) {
    frame.walking = false;
    return;
  }
  vaultLeft = Math.max(0, vaultLeft - dt);
  frame.vaultOffset = ((frame.vaultDistance || 0) * vaultLeft) / 0.42;
  frame.vault = 0.86 * Math.sin((Math.PI * vaultLeft) / 0.42);
  if (hold && performance.now() - hold.t >= 450) {
    step(0, 0, 450);
    hold = null;
  }
  const a = dx + keys.has('KeyD') - keys.has('KeyA'),
    b = dy + keys.has('KeyW') - keys.has('KeyS');
  const speed = ([5.25, 3, 1.95][frame.pose] * dt) / Math.max(1, Math.hypot(a, b));
  const s = Math.sin(frame.yaw),
    c = Math.cos(frame.yaw);
  frame.walking = !!(a || b) && !vaultLeft;
  if (frame.walking) step((a * c + b * s) * speed, (a * s - b * c) * speed);
}
function marks(points) {
  const target = el('markers');
  while (target.children.length > points.length) target.lastChild.remove();
  points.forEach(([label, x, y, z], i) => {
    const m = target.children[i] ?? target.appendChild(document.createElement('div'));
    m.className = 'tag';
    m.textContent = label;
    const [a, b, ok] = world.project(x, y, z);
    m.hidden = !ok || a < 45 || a > innerWidth - 45 || b < 40 || b > innerHeight * 0.8;
    m.style.left = a + 'px';
    m.style.top = b + 'px';
  });
}
let previousStep = 0;
function draw(now) {
  if (now - last < (mode === 'modal' ? 200 : 30)) {
    requestAnimationFrame(draw);
    return;
  }
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  frame.dt = dt;
  if (mode === 'play') {
    move(dt);
    if (frame.walking && now - previousStep > [310, 460, 540][frame.pose]) {
      cue('step', settings.sound);
      previousStep = now;
    }
  }
  if (now > tipUntil) el('hint').textContent = '';
  world.camera.userData.replay =
    mode === 'replay'
      ? (settings.still ? 0.7 : 1) *
        Math.max(0.001, settings.still ? 1 : (now - replayStart) / settings.replay)
      : 0;
  if (mode !== 'modal' || !el('sheet').classList.contains('brief')) world.render(frame);
  if (mode === 'play') {
    el('pose').textContent = ['蹲下', '站立', '起身'][frame.pose];
    challengeUI(now);
    missionUI(now);
  }
  requestAnimationFrame(draw);
}
const glyph = { O: '○', A: '∩', '~': '∿' };
let scoped = false,
  stage,
  errors,
  patterns,
  target,
  press,
  aimed = -1,
  replayTimer;
const inZone = () => Math.abs(frame.x) <= 2.5 && frame.z <= -13;
function select(id = -1, prev = 0) {
  const row = invoke('Select', id, prev).split(',');
  stage = +row[0];
  errors = +row[1];
  patterns = row[2];
  target = row[3];
}
function checkpoint() {
  select(-2);
  command('read');
  step();
  frame.pitch = 0.07;
  frame.yaw = 0;
  play();
}
function toggleScope() {
  if (vaultLeft || mode !== 'play') return;
  reset();
  scoped = !scoped;
  cue('scope', settings.sound);
  if (scoped && inZone() && state === 'Challenge') {
    if (frame.pose !== 0) step(0, 0, 0);
    frame.yaw = Math.atan2(-frame.x, 31 + frame.z);
    frame.pitch = 0.07;
  }
}
el('scope').onclick = toggleScope;
el('action').onpointerdown = (e) => {
  if (!scoped && nearby() === '长按录音') {
    recordPress = { id: e.pointerId, start: performance.now() };
    e.target.setPointerCapture(e.pointerId);
    return;
  }
  if (!scoped || mode !== 'play' || frame.focus !== 1 || aimed < 0 || press) return;
  press = { id: e.pointerId, stage, slot: aimed };
  e.target.setPointerCapture(e.pointerId);
};
el('action').onpointermove = (e) => {
  if (
    recordPress?.id === e.pointerId &&
    document.elementFromPoint(e.clientX, e.clientY) !== el('action')
  )
    recordPress = null;
  if (press?.id === e.pointerId && document.elementFromPoint(e.clientX, e.clientY) !== el('action'))
    press = null;
};
el('action').onpointercancel = () => {
  press = recordPress = null;
};
el('action').onpointerup = (e) => {
  if (recordPress?.id === e.pointerId) recordPress = null;
  if (press?.id !== e.pointerId) return;
  const saved = press;
  press = null;
  if (
    !inZone() ||
    !scoped ||
    mode !== 'play' ||
    document.elementFromPoint(e.clientX, e.clientY) !== el('action')
  )
    return;
  select(saved.slot, saved.stage);
  command('read');
  cue(stage !== saved.stage ? 'clear' : 'wrong', settings.sound);
  if (stage === 3) {
    stopTime();
    replayStart = performance.now();
    reset();
    scoped = false;
    frame.focus = 0;
    mode = 'replay';
    el('hud').hidden = true;
    el('replay').hidden = false;
    replayTimer = setTimeout(finishReplay, settings.replay);
  } else if (errors === 3) {
    scoped = false;
    frame.focus = 0;
    modal('信号中断', '本轮累计三次错误。返回窗边，从第一段重试。', [['重试', checkpoint]]);
  } else tip(stage !== saved.stage ? '第一段完成，继续匹配' : '图案不符　' + errors + ' / 3');
};
function finishReplay() {
  if (mode !== 'replay') return;
  clearTimeout(replayTimer);
  el('replay').hidden = true;
  frame.yaw = Math.PI;
  frame.pitch = 0;
  play();
  cue('knock', settings.sound);
  tip('修理铺传来敲击声……');
}
el('skip').onclick = finishReplay;
function challengeUI(now) {
  const active = state === 'Challenge' && scoped && frame.focus === 1 && inZone() && stage <= 2;
  el('scope').textContent = scoped ? '收镜' : '开镜';
  el('scopeview').hidden = !scoped;
  el('stick').hidden = el('pose').hidden = scoped || frame.focus > 0;
  el('action').hidden = !(active || (!scoped && !frame.focus && nearWall && !vaultLeft));
  el('action').textContent = scoped ? '确认' : '翻越';
  el('match').hidden = !active;
  const box = el('targets');
  aimed = -1;
  if (!active) {
    box.replaceChildren();
    return;
  }
  const label = stage + ' / 2　目标 <strong>' + glyph[target] + '</strong> 失误 ' + errors + ' / 3';
  if (el('match').innerHTML !== label) el('match').innerHTML = label;
  while (box.children.length > patterns.length) box.lastChild.remove();
  for (let i = 0; i < patterns.length; i++) {
    const x =
      (i - (patterns.length - 1) / 2) * 2.05 +
      (stage === 2 && !settings.still ? 0.38 * Math.sin(now / 920 + i) : 0);
    const [a, b, ok] = world.project(x, 2.5, -31);
    const node = box.children[i] ?? box.appendChild(document.createElement('div'));
    const lit = ok && Math.hypot(a - innerWidth / 2, b - innerHeight / 2) <= innerHeight * 0.061;
    node.textContent = glyph[patterns[i]];
    node.className = lit ? 'slot lit' : 'slot';
    node.hidden = !ok;
    node.style.left = a + 'px';
    node.style.top = b + 'px';
    if (lit) aimed = i;
  }
}
let state,
  recorded,
  third,
  recordPress,
  replayStart,
  startTime,
  elapsed = 0;
const stopTime = () => {
  if (startTime !== undefined) elapsed += performance.now() - startTime;
  startTime = undefined;
};
function command(cmd) {
  const info = invoke('Command', cmd).split(',');
  state = info[0];
  recorded = info[1] === '1';
  third = info[2] === '1';
  world.crew[0].root.visible = world.crew[1].root.visible = state === 'Explore';
  world.crew[2].root.visible = state === 'Return' && !third;
  world.recording.visible = !recorded && state !== 'Challenge';
  world.lights.forEach((lamp, i) => lamp.material.color.set(stage > i + 1 ? 0xffdc6a : 0x334a54));
}
function abandon() {
  modal('放弃行动？', '本次进度将丢失。', [
    ['返回', play],
    [
      '确定放弃',
      () => {
        if (save('quit', runId)) {
          command('quit');
          location.reload();
        }
      },
    ],
  ]);
}
function depart() {
  command('depart');
  const count = third ? 3 : 2;
  const note = recorded ? '已带回录音' : '未取回录音';
  modal(
    '确认发车？',
    count + ' 人已上车　·　' + note + (third ? '' : '\n修理铺还有未确认的动静。'),
    [
      [
        '确认发车',
        () => {
          command('confirm');
          settle(count, note);
        },
      ],
      [
        '继续调查',
        () => {
          command('cancel');
          play();
        },
      ],
    ],
  );
}
function nearby() {
  const near = (x, z, r) => Math.hypot(frame.x - x, frame.z - z) <= r;
  if (state === 'Explore' && near(-1.6, -11, 3.1)) return '对话';
  if (state === 'Return' && !third && near(10, -2, 2.6) && frame.z > -4) return '接应';
  if (state !== 'Challenge' && !recorded && near(9, 1, 2.4)) return '长按录音';
  if (state === 'Return' && near(-8, -12, 3.1) && frame.x < -5) return '发车';
  return nearWall ? '翻越' : '';
}
const map = document.createElement('canvas');
map.id = 'map';
map.width = map.height = 200;
el('hud').append(map);
const pen = map.getContext('2d');
function plot(points) {
  pen.clearRect(0, 0, 200, 200);
  pen.save();
  pen.translate(100, 100);
  pen.scale(5, 5);
  pen.fillStyle = '#afc0c783';
  for (const [x, z, w, d] of [...blocks, [-5, 7, 5, 0.5], [5, 7, 5, 3]])
    pen.fillRect(x - w / 2, z - d / 2, w, d);
  for (const [, x, , z] of points) {
    pen.fillStyle = '#ffc052';
    pen.beginPath();
    pen.arc(x, z, 1.24, 0, Math.PI * 2);
    pen.fill();
  }
  pen.translate(frame.x, frame.z);
  pen.rotate(frame.yaw);
  pen.fillStyle = 'white';
  pen.beginPath();
  pen.moveTo(0, -2.3);
  pen.lineTo(-1.6, 1.6);
  pen.lineTo(0, 0.86);
  pen.lineTo(1.6, 1.6);
  pen.fill();
  pen.restore();
}
function missionUI(now) {
  map.hidden = scoped;
  const points = [];
  let text = '';
  if (state === 'Explore') {
    text = '前往候车厅，与工程师对话';
    if (frame.z > 9) points.push(['主街 · 翻越', -5, 1.7, 7], ['修理巷 · 俯卧', 5, 2, 7]);
    else points.push(['候车厅', -1.6, 2.35, -11]);
  } else if (state === 'Challenge') {
    text = inZone() ? '开镜，滑动对准目标图案' : '前往候车厅后窗';
    points.push(['后窗 · 开镜', 0, 2.2, -15]);
  } else if (state === 'Return') {
    text = third ? '3 人已上车　·　前往站台' : '2 人已上车　·　可调查敲击声';
    points.push(['站台 · 发车', -8, 2.1, -12]);
    if (!third) points.push(['修理铺 · 敲击声', 10, 2.3, -2]);
  }
  if (!recorded && state !== 'Challenge' && frame.z < 9) points.push(['录音', 9, 1.6, 1]);
  el('task').textContent = text + (recorded ? '　✓ 录音' : '');
  marks(scoped ? [] : points);
  if (!scoped) plot(points);
  if (frame.focus || scoped) return;
  const verb = nearby();
  el('action').hidden = !verb || vaultLeft > 0;
  el('action').textContent = verb;
  if (verb !== '长按录音') recordPress = null;
  if (recordPress) {
    const progress = Math.max(0, now - recordPress.start) / [0, 1200, 800, 500][profile.data.level];
    el('action').textContent = Math.floor(progress * 100) + '%';
    if (progress >= 1) {
      command('record');
      recordPress = null;
      tip('录音　“名单漏了一个人，他还在车站附近。”');
    }
  }
}
select();
command('read');
let profile,
  sand = false;
const settings = { fast: false, sound: true, still: false, left: false, replay: 2400 };
function applySettings() {
  el('hud').classList.toggle('left', settings.left);
  world.weather(sand, settings.still);
  world.quality(settings.fast);
}
function qualityButton(back) {
  return [
    '画质 · ' + (settings.fast ? '流畅' : '高清'),
    () => {
      settings.fast = !settings.fast;
      savePreferences(back);
    },
  ];
}
function savePreferences(back) {
  try {
    localStorage.setItem('lf.apk.preferences', JSON.stringify(settings));
  } catch {
    tip('偏好仅本次生效');
  }
  applySettings();
  back();
}
function configure() {
  const toggle = (k) => {
    if (k === 'replay') settings.replay = { 2400: 600, 600: 0, 0: 2400 }[settings.replay];
    else settings[k] = !settings[k];
    savePreferences(configure);
  };
  modal('行动设置', '关键提示始终显示。低动态模式固定图案位置与回放视角。', [
    ['返回简报', briefing],
    qualityButton(configure),
    ['音效 · ' + (settings.sound ? '开' : '关'), () => toggle('sound')],
    ['低动态 · ' + (settings.still ? '开' : '关'), () => toggle('still')],
    [settings.left ? '左手布局' : '右手布局', () => toggle('left')],
    ['回放 · ' + { 0: '关闭', 600: '简短', 2400: '完整' }[settings.replay], () => toggle('replay')],
  ]);
}
const runId = Array.from(crypto.getRandomValues(new Uint32Array(4)), (x) =>
  x.toString(16).padStart(8, '0'),
).join('');
function failure() {
  modal('无法确认进度', '本地读写失败或数据不一致。原有档案已保留，请重读后再继续。', [
    ['重读', () => location.reload()],
  ]);
}
function save(...args) {
  try {
    profile.commit(...args);
    return true;
  } catch {
    failure();
    return false;
  }
}
function photo(person) {
  world.weather(person.sand, settings.still);
  frame.menu = true;
  frame.x = 0;
  frame.z = 16;
  frame.walking = false;
  frame.pose = 0;
  world.camera.userData.photo = true;
  world.equip(person);
  world.crew.forEach(({ root }, i) => {
    root.visible = i < person.people;
    root.position.set(-0.63 * (i + 1), 0, 16 - 0.46 * (i + 1));
    root.rotation.y = -0.6;
  });
}
function settle(count, note) {
  const time = Math.floor(elapsed);
  const [points, rank, bounty, wrong] = invoke('Score', time).split(',');
  if (!save('finish', runId, { points: +points, bounty: +bounty, time, people: count, sand }))
    return;
  cue('win', settings.sound);
  photo({ ...profile.data, people: count, sand });
  const details = [
    '救援 +50',
    third ? '第三人 +15' : '',
    recorded ? '录音 +10' : '',
    time <= 360000 ? '限时 +10' : '',
    wrong === '0' ? '无失误 +10' : '',
    time <= 240000 ? '速通 +5' : '',
  ];
  modal(
    third ? '一个都不少' : '末班车驶离',
    '救回 ' +
      count +
      ' 人　·　' +
      note +
      '　·　' +
      (time / 1000).toFixed(3) +
      ' 秒\n' +
      rank +
      ' 级　' +
      points +
      ' 分　 /　赏金 +' +
      bounty +
      '　 /　余额 ' +
      profile.data.balance +
      '\n' +
      details.filter(Boolean).join('　'),
    [
      [
        '重新行动',
        () => {
          sessionStorage.setItem('lf.repeat', sand ? 'sand' : 'clear');
          location.reload();
        },
      ],
      ['回基地', () => location.reload()],
    ],
  );
}
function briefing() {
  const p = profile.data;
  world.equip(p);
  modal(
    '末班车',
    '黄沙边境　/　营救行动\n风沙将至。接回候车厅的两名工程师，赶上末班车。\n左手移动，右手滑动环顾。长按姿态键可俯卧。\n进度仅保存在本机，清除应用数据后会丢失。',
    [
      [
        '开始行动　→',
        () => {
          if (save('begin', runId)) play();
        },
      ],
      ['整备　/　' + p.balance, () => shop()],
      ['设置', configure],
      ...(p.best
        ? [
            [
              sand ? '风沙' : '晴天',
              () => {
                sand = !sand;
                applySettings();
                briefing();
              },
            ],
          ]
        : []),
    ],
  );
}
function shop(message = '') {
  const p = profile.data;
  world.equip(p);
  const list = [];
  function item(key, name) {
    const owned = p.owned.includes(key);
    list.push([
      owned ? (p[key] ? '卸下' : '穿戴') + name : name + ' · ' + price[key],
      () => {
        if (!owned && p.balance < price[key])
          return shop('还差 ' + (price[key] - p.balance) + ' 赏金');
        if (save(owned ? 'wear' : 'buy', key))
          shop(owned ? '已更换整备' : key.startsWith('lv') ? '调查终端已升级' : '已解锁 ' + name);
      },
    ]);
  }
  list.push(['返回简报', briefing]);
  if (p.level < 3) item('lv' + (p.level + 1), '升级终端');
  item('blue', '雾蓝服');
  item('night', '夜航');
  if (p.photo)
    list.push([
      '荣誉墙',
      () => {
        photo(p.photo);
        modal(
          '荣誉墙',
          '最佳合影　·　救回 ' +
            p.photo.people +
            ' 人\n最高 ' +
            p.best +
            ' 分　/　最快 ' +
            (p.fastest / 1000).toFixed(3) +
            ' 秒',
          [['返回基地', () => location.reload()]],
        );
      },
    ]);
  modal(
    '行动整备',
    '赏金 ' +
      p.balance +
      '　 /　调查终端 Lv.' +
      p.level +
      '　 /　录音 ' +
      [0, 1.2, 0.8, 0.5][p.level] +
      ' 秒\n' +
      (message || '购买外观后可选择穿戴。'),
    list,
  );
}
try {
  profile = openTrial(localStorage);
  try {
    const prefs = JSON.parse(localStorage.getItem('lf.apk.preferences'));
    if (prefs) {
      for (const key of ['sound', 'still', 'left', 'fast'])
        if (typeof prefs[key] === 'boolean') settings[key] = prefs[key];
      if ([0, 600, 2400].includes(prefs.replay)) settings.replay = prefs.replay;
    }
  } catch {
    /* A malformed UI preference never blocks access to the trial profile. */
  }
  applySettings();
  if (profile.data.active)
    modal('上局已中断', '该局尚未结算，已到账的赏金会保留。', [
      [
        '返回简报',
        () => {
          if (save('quit', profile.data.active)) briefing();
        },
      ],
    ]);
  else {
    const retry = sessionStorage.getItem('lf.repeat');
    if (retry) {
      sessionStorage.removeItem('lf.repeat');
      sand = retry === 'sand' && profile.data.best > 0;
      applySettings();
      world.equip(profile.data);
      if (save('begin', runId)) play();
    } else briefing();
  }
} catch {
  failure();
}
requestAnimationFrame(draw);
