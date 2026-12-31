import { drawAssignment, assignmentInfo } from './assignment.js';
import { earnedHonours, honours } from './tactics.js';
import { inspectCharacters } from './roster.js';
import { elapsedLabel } from './wayfinding.js';
import {
  cue,
  outputDelay,
  prepareAudio,
  preloadReports,
  shoulder,
  stopReports,
  stopRotor,
} from './sound.js';
import { openTrial, price, recoveryOption } from './profile.js';
import { makeWorld } from './world.js';
import { advanceYard } from './frame-budget.js';
import { makeOperation, mapGraphic } from './operation.js';
import { roadCombat } from './road-combat.js';
import { convoy } from './convoy.js';
import { expedition } from './expedition.js';
import { actionTouches, stickVector, locomotion } from './controls.js';
const el = (id) => document.getElementById(id);
// Keep unchanged HUD text in place, especially on slower WebViews.
function label(node, text) {
  if (node.textContent !== text) node.textContent = text;
}
const invoke = (name, ...args) => DotNet.invokeMethod('FalconTrial', name, ...args);
const blocks = JSON.parse(invoke('Layout'));
// These hints must never interrupt a committed run. History state survives
// reload in a restricted WebView without writing to the persistent wallet.
const session = {
  getItem(key) {
    try {
      if (Object.hasOwn(history.state?.hints ?? {}, key)) return history.state.hints[key];
      return sessionStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key, value) {
    try {
      if (!Object.hasOwn(history.state?.hints ?? {}, key)) {
        if (value == null) sessionStorage.removeItem(key);
        else sessionStorage.setItem(key, value);
        return;
      }
    } catch {
      // Fall through to tab history if session storage is unavailable.
    }
    try {
      const hints = { ...history.state?.hints, [key]: value };
      history.replaceState({ ...history.state, hints }, '');
    } catch {
      // The game remains playable even without reload hints.
    }
  },
};
let initial;
try {
  initial = openTrial(localStorage);
} catch {
  // Show the normal recovery screen once the renderer is ready.
}
const assignment =
  initial?.data.gate?.assignment ?? drawAssignment(Number(session.getItem('lf.assignment') ?? -1));
const plan = JSON.parse(invoke('YardBrief', assignment));
const task = assignmentInfo(plan);
void preloadReports();
const world = await makeWorld(blocks, plan);
let tactical = session.getItem('lf.map') !== 'station';
let crossCountry = session.getItem('lf.map') === 'highway';
const frame = {
  journey: null,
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
const actions = actionTouches(
  el('hud'),
  () => tactical && mode === 'play',
  () => frame.weapon === 1 && !frame.swap,
);
function cancelPose() {
  hold = null;
  el('pose').classList.remove('holding');
}
function reset() {
  actions.clear();
  road.clear();
  cancelPose();
  recordPress = null;
  press = null;
  look = stick = null;
  dx = dy = 0;
  keys.clear();
  el('stick').firstElementChild.style.transform = '';
}
function modal(title, copy, buttons) {
  stopTime();
  reset();
  mode = 'modal';
  stopReports();
  operation.cancelThrow();
  frame.dt = 0;
  world.render(frame);
  el('hud').hidden = true;
  el('sheet').hidden = false;
  el('sheet').classList.remove('brief', 'selecting', 'config', 'result');
  el('outcome').hidden = true;
  label(el('brand'), 'LONE FALCON');
  el('locations').hidden = el('kind').hidden = el('record').hidden = true;
  el('overview').hidden = true;
  el('honours').hidden = el('medalList').hidden = true;
  el('sheet').classList.remove('overview', 'collection');
  el('title').textContent = title;
  const warn = unsavedPreferences && (title === '行动设置' || title === '行动暂停');
  el('copy').toggleAttribute('data-unsaved', warn);
  el('copy').textContent = warn
    ? '设置仅本次生效 · 请检查存储空间' + (title === '行动暂停' ? '\n' + copy : '')
    : copy;
  el('choices').replaceChildren();
  for (const [label, fn] of buttons) {
    const btn = document.createElement('button');
    btn.textContent = label;
    btn.onclick = fn;
    el('choices').append(btn);
  }
}
function play() {
  // Creating the device audio context on the first footstep or shot can
  // stall the main thread. Do it in the entry gesture, before starting time.
  prepareAudio(settings.sound);
  reset();
  mode = 'play';
  const deploying = frame.menu;
  frame.menu = false;
  world.camera.userData.preview = false;
  el('overview').hidden = true;
  el('hud').hidden = false;
  el('sheet').hidden = true;
  // A tap can arrive before the first animation frame. Replace the overhead
  // briefing camera and slung weapon before accepting a gameplay shot.
  if (deploying) {
    frame.dt = 0;
    world.render(frame);
  }
  last = performance.now();
  startTime = last;
}
function tip(t) {
  el('hint').textContent = t;
  tipUntil = performance.now() + 2200;
}
function pause() {
  if (mode === 'replay') finishReplay();
  if (!el('overview').hidden) return pauseMenu();
  if (mode === 'play') pauseMenu();
}
function showMap() {
  if (frame.journey || !tactical) {
    const j = frame.journey;
    modal(
      j ? '公路路线' : '车站地图',
      j
        ? el('sector').textContent +
            '\n' +
            el('leg').textContent +
            '\n\n青色标记当前位置，红点为已出现的敌人。\n过桥后可沿风电便道甩开追兵。'
        : el('objective').innerText + '\n\n白色箭头是你的位置，黄点为任务目标。',
      [
        ['继续行动', play],
        ['返回暂停页', pauseMenu],
      ],
    );
    el('sheet').classList.add('overview');
    const canvas = el('overview');
    canvas.hidden = false;
    if (j) road.overview(canvas);
    else {
      const ctx = canvas.getContext('2d');
      ctx.resetTransform();
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(map, 0, 93, 600, 600);
    }
    return;
  }
  const { collected, tracking, airborne } = operation.assignment();
  modal(
    '行动地图',
    '黄点为 03 号仓' +
      task.bay +
      '，绿线往检修门。\n橙色为巡逻，黄为突击，紫为狙击。\n白色为重装，金圈为首领，红点为油桶。\n' +
      (collected ? '支线完成　' : '◇ 支线　') +
      task.zone +
      ' · ' +
      task.title +
      '\n' +
      (collected
        ? '成功撤离额外获得 ' + plan.bonus + ' 赏金'
        : airborne && plan.task === 0
          ? '空援已出发，仍可获取赏金'
          : task.effect + '，撤离 +' + plan.bonus),
    [
      ['继续行动', play],
      ...(!collected
        ? [
            [
              tracking ? '追踪主线' : '追踪支线',
              () => {
                operation.track(!tracking);
                play();
                tip(tracking ? '已切回营救路线' : '已标记' + task.zone + '，点任务区转向');
              },
            ],
          ]
        : []),
      ['返回暂停页', pauseMenu],
    ],
  );
  el('sheet').classList.add('overview');
  el('overview').hidden = false;
  operation.overview();
}
function pauseMenu() {
  modal(
    '行动暂停',
    frame.journey
      ? '按住油门，左右转向，后拉倒车。按住开火自动锁敌。\n' +
          (frame.journey.returning
            ? '带两名乘员回营地。过桥后可选便道甩开追兵。\n按后视查看追车。轮胎受损会降低车速。'
            : '撞开木栏或提前引爆油桶。停车下车也能射击。\n风电站取情报、修车，再去货场营救。')
      : tactical
        ? (settings.left ? '右' : '左') +
          '侧摇杆轻推走、推满跑。短按蹲，长按趴。\n夜枭可连射。打碎木箱，离开油桶再引爆。\n点烟雾选落点，再点投出。开镜取消。'
        : '继续后重新操作摇杆和视角。',
    [
      ['继续行动', play],
      ...(frame.journey
        ? [
            [
              '车辆回正',
              () => {
                if (frame.journey.loading) frame.journey.use();
                frame.journey.recover();
                play();
                tip('已回到车辆所在路段');
              },
            ],
            ['操作设置', () => configure(pauseMenu)],
          ]
        : tactical
          ? [
              ['行动地图', showMap],
              ['操作设置', () => configure(pauseMenu)],
            ]
          : []),
      qualityButton(pauseMenu),
      ['放弃行动', abandon],
    ],
  );
}
window.suspendGame = pause;
addEventListener('blur', pause);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    pause();
    stopReports();
  }
});
addEventListener('resize', () => {
  reset();
  // Resizing clears the WebGL buffer. Menus normally only draw on entry.
  if (mode === 'modal' && el('roster').hidden) world.render(frame);
});
el('pause').onclick = pause;
function step(mx = 0, mz = 0, held = -1) {
  const [x, z, pose, wall] = JSON.parse(invoke(tactical ? 'YardMove' : 'Step', mx, mz, held));
  if (!tactical && held >= 0 && frame.pose === 2 && pose === 2 && held < 450)
    tip('空间不足，请先离开低廊');
  Object.assign(frame, { x, z, pose });
  nearWall = !!wall;
}
function action() {
  if (scoped || frame.focus) return;
  if (vaultLeft || mode !== 'play') return;
  if (frame.journey) return road.use();
  if (tactical) return operation.interact();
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
    b = ((e.clientY - r.y) / r.height) * 2 - 1;
  [dx, dy] = stickVector(a, -b, dx !== 0 || dy !== 0);
  el('stick').firstElementChild.style.transform = 'translate(' + dx * 62 + '%,' + -dy * 62 + '%)';
}
el('hud').onpointerdown = (e) => {
  if (mode !== 'play' || vaultLeft) return;
  const id = e.pointerId;
  if (e.target.closest('#stick') && stick == null) {
    stick = id;
    dragStick(e);
  } else if (e.target.id === 'pose' && !hold) {
    hold = { id, t: performance.now() };
    e.target.classList.add('holding');
  } else if (e.target === el('hud') && !look) look = { id, x: e.clientX, y: e.clientY };
  else return;
  e.target.setPointerCapture(id);
};
addEventListener('pointermove', (e) => {
  if (stick === e.pointerId) dragStick(e);
  if (hold?.id === e.pointerId && document.elementFromPoint(e.clientX, e.clientY) !== el('pose'))
    cancelPose();
  if (look?.id === e.pointerId) {
    const gain = ((frame.focus ? 0.49 : 2.1) * (tactical ? settings.gain : 1)) / innerHeight;
    const turn = (e.clientX - look.x) * gain,
      tilt = (look.y - e.clientY) * gain;
    if (frame.journey) frame.journey.look(turn, tilt);
    else {
      frame.yaw += turn;
      frame.pitch = Math.max(-0.43, Math.min(0.6, frame.pitch + tilt));
    }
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
    cancelPose();
  }
}
addEventListener('pointercancel', release);
addEventListener('pointerup', release);
addEventListener('lostpointercapture', release);
addEventListener('keydown', (e) => {
  if (mode !== 'play') return;
  if (e.repeat) {
    if (e.code === 'Space') e.preventDefault();
    return;
  }
  keys.add(e.code);
  if (e.code === 'Escape') return pause();
  if (frame.journey) {
    if (e.code === 'Space') e.preventDefault();
    if (e.code === 'KeyE') action();
    if (e.code === 'KeyV') road.assist();
    if (e.code === 'KeyB') road.branch();
    if (e.code === 'KeyQ') road.rear();
    if (e.code === 'KeyM') showMap();
    if (e.code === 'KeyF') road.press();
    return;
  }
  if (e.code === 'KeyF') toggleScope();
  if (tactical && e.code === 'KeyV') switchView();
  if (tactical && ['KeyQ', 'Digit1', 'Digit2'].includes(e.code))
    changeGun(e.code === 'KeyQ' ? 1 - frame.weapon : e.code === 'Digit2' ? 1 : 0);
  if (e.code === 'KeyM') showMap();
  if (tactical && e.code === 'Space') {
    e.preventDefault();
    if (frame.swap) keys.delete('Space');
    else operation.fire();
  }
  if (tactical && e.code === 'KeyR') operation.reload();
  if (scoped || frame.focus) return;
  if (tactical && e.code === 'KeyG') operation.lure();
  if (tactical && e.code === 'KeyH') operation.smoke();
  if (e.code === 'KeyE') action();
  if (!vaultLeft && ['KeyC', 'KeyZ'].includes(e.code)) step(0, 0, e.code === 'KeyC' ? 0 : 450);
});
addEventListener('keyup', (e) => keys.delete(e.code));
function move(dt) {
  frame.focus = Math.min(1, Math.max(0, frame.focus + (scoped ? dt / 0.3 : -dt / 0.22)));
  if (!tactical && (scoped || frame.focus)) {
    frame.walking = false;
    return;
  }
  vaultLeft = Math.max(0, vaultLeft - dt);
  frame.vaultOffset = ((frame.vaultDistance || 0) * vaultLeft) / 0.42;
  frame.vault = 0.86 * Math.sin((Math.PI * vaultLeft) / 0.42);
  if (hold && performance.now() - hold.t >= 450) {
    step(0, 0, 450);
    cancelPose();
  }
  const [a, b] = locomotion(dx, dy, keys);
  const magnitude = Math.hypot(a, b);
  const pace =
    tactical && magnitude
      ? 1 - (0.28 * Math.abs(a)) / magnitude - (0.17 * Math.max(0, -b)) / magnitude
      : 1;
  const speed =
    (pace * [5.25, 3, 1.95][frame.pose] * dt * (1 - 0.66 * frame.focus)) /
    Math.max(1, Math.hypot(a, b));
  const s = Math.sin(frame.yaw),
    c = Math.cos(frame.yaw);
  frame.walking = !!(a || b) && !vaultLeft;
  frame.running = !frame.pose && speed * magnitude > dt * 3;
  if (frame.walking) {
    const x = frame.x,
      z = frame.z;
    step((a * c + b * s) * speed, (a * s - b * c) * speed);
    frame.walking = x !== frame.x || z !== frame.z;
  }
}
function marks(points) {
  const target = el('markers');
  while (target.children.length > points.length) target.lastChild.remove();
  points.forEach(([name, x, y, z], i) => {
    const m = target.children[i] ?? target.appendChild(document.createElement('div'));
    if (!m.className) m.className = 'tag';
    label(m, name);
    const [a, b, ok] = world.project(x, y, z);
    m.hidden = !ok || a < 45 || a > innerWidth - 45 || b < 40 || b > innerHeight * 0.8;
    m.style.left = a + 'px';
    m.style.top = b + 'px';
  });
}
let previousStep = 0,
  walked = 0;
function yardTick(dt) {
  move(dt);
  operation.tick(dt, scoped);
  return mode === 'play';
}
function draw(now) {
  // Follow the display clock during play. Menu screens draw on entry/resize.
  if (mode === 'modal' || now <= last) {
    requestAnimationFrame(draw);
    return;
  }
  const elapsed = (now - last) / 1000;
  last = now;
  frame.dt = Math.min(0.1, elapsed);
  if (mode === 'play') {
    const px = frame.x,
      pz = frame.z;
    if (frame.journey) {
      const [a, b] = frame.journey.riding
        ? [dx + keys.has('KeyD') - keys.has('KeyA'), dy + keys.has('KeyW') - keys.has('KeyS')]
        : locomotion(dx, dy, keys);
      frame.dt = Math.min(0.25, elapsed);
      road.advance(frame.dt, a, b, keys);
      const j = frame.journey;
      if (j.battle.failed) roadFailure(j);
      else if (j.arrived) extraction(j);
    } else if (tactical) {
      frame.dt = advanceYard(elapsed, yardTick);
      walked = frame.walking ? walked + Math.hypot(frame.x - px, frame.z - pz) : 0;
    } else move(frame.dt);
    if (
      frame.walking &&
      (tactical
        ? walked >= [1.14, 0.78, 0.62][frame.pose]
        : now - previousStep > [310, 460, 540][frame.pose])
    ) {
      walked = 0;
      cue('step', settings.sound);
      previousStep = now;
    }
  }
  if (tipUntil && now > tipUntil) {
    el('hint').textContent = '';
    tipUntil = 0;
  }
  if (tactical && mode === 'replay')
    operation.advance(Math.max(0, Math.min(1, (now - replayStart) / replayDuration)));
  world.camera.userData.replay =
    mode === 'replay' && !tactical
      ? (settings.still ? 0.7 : 1) *
        Math.max(0.001, settings.still ? 1 : (now - replayStart) / settings.replay)
      : 0;
  if (mode !== 'modal') world.render(frame, mode === 'play' ? elapsed : 0);
  // Use this frame's camera/muzzle for continuous fire. Never accumulate
  // rounds over a long frame or advance combat during a replay.
  if (mode === 'play' && tactical && !frame.journey && (actions.firing || keys.has('Space')))
    operation.sustain();
  if (mode === 'play') {
    label(el('poseText'), ['蹲下', '站立', '起身'][frame.pose]);
    if (frame.journey) road.draw(now);
    else if (tactical) operation.ui(scoped);
    else {
      challengeUI(now);
      missionUI(now);
    }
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
  replayTimer,
  replayDuration,
  afterBoarding;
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
  if (vaultLeft || mode !== 'play' || (tactical && frame.swap)) return;
  if (!tactical) reset();
  scoped = !scoped;
  if (tactical) shoulder(settings.sound, scoped);
  else cue('scope', settings.sound);
  if (tactical) {
    cancelPose();
    operation.scope(scoped && settings.assist);
    return;
  }
  if (scoped && inZone() && state === 'Challenge') {
    if (frame.pose !== 0) step(0, 0, 0);
    frame.yaw = Math.atan2(-frame.x, 31 + frame.z);
    frame.pitch = 0.07;
  }
}
el('scope').onclick = toggleScope;
el('action').onpointerdown = (e) => {
  if (tactical) return;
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
  if (stage === 3) {
    startReplay();
  } else if (errors === 3) {
    scoped = false;
    frame.focus = 0;
    modal('信号中断', '本轮累计三次错误。返回窗边，从第一段重试。', [['重试', checkpoint]]);
  } else tip(stage !== saved.stage ? '第一段完成，继续匹配' : '图案不符　' + errors + ' / 3');
  cue(stage !== saved.stage ? 'clear' : 'wrong', settings.sound);
};
function startReplay(boarded) {
  stopTime();
  stopRotor();
  afterBoarding = boarded;
  replayDuration = boarded ? 3600 : settings.replay;
  replayStart = performance.now();
  reset();
  if (!tactical) {
    scoped = false;
    frame.focus = 0;
  }
  frame.walking = false;
  mode = 'replay';
  el('hud').hidden = true;
  label(
    el('replayText'),
    boarded
      ? '南门接应　/　维修员登车'
      : tactical
        ? '头部命中　/　慢动作回放'
        : '站台供电恢复　·　救援车已抵达',
  );
  el('replay').hidden = false;
  replayTimer = setTimeout(finishReplay, replayDuration);
}
function finishReplay() {
  if (mode !== 'replay') return;
  clearTimeout(replayTimer);
  el('replay').hidden = true;
  if (afterBoarding) {
    const show = afterBoarding;
    afterBoarding = null;
    operation.advance(1);
    operation.stop();
    show();
    cue('hatch', settings.sound);
    return;
  }
  if (tactical) {
    operation.stop();
    // Restore the actual optic pose before re-enabling input. Otherwise a
    // fast second tap can still read the last cinematic camera transform.
    frame.dt = 0;
    world.render(frame);
    play();
    return;
  }
  frame.yaw = Math.PI;
  frame.pitch = 0;
  play();
  cue('knock', settings.sound);
  tip('修理铺传来敲击声……');
}
el('skip').onclick = finishReplay;
function challengeUI(now) {
  const active = state === 'Challenge' && scoped && frame.focus === 1 && inZone() && stage <= 2;
  label(el('scopeText'), scoped ? '收镜' : '开镜');
  el('scopeview').hidden = !scoped;
  el('stick').hidden = el('pose').hidden = scoped || frame.focus > 0;
  if (scoped || frame.focus) {
    el('action').hidden = !active;
    if (active) label(el('actionText'), '确认');
  }
  el('match').hidden = !active;
  const box = el('targets');
  aimed = -1;
  if (!active) {
    if (box.firstChild) box.replaceChildren();
    return;
  }
  const prompt =
    stage + ' / 2　目标 <strong>' + glyph[target] + '</strong> 失误 ' + errors + ' / 3';
  if (el('match').innerHTML !== prompt) el('match').innerHTML = prompt;
  while (box.children.length > patterns.length) box.lastChild.remove();
  for (let i = 0; i < patterns.length; i++) {
    const x =
      (i - (patterns.length - 1) / 2) * 2.05 +
      (stage === 2 && !settings.still ? 0.38 * Math.sin(now / 920 + i) : 0);
    const [a, b, ok] = world.project(x, 2.5, -31);
    const node = box.children[i] ?? box.appendChild(document.createElement('div'));
    const lit = ok && Math.hypot(a - innerWidth / 2, b - innerHeight / 2) <= innerHeight * 0.061;
    label(node, glyph[patterns[i]]);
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
  world.lights.forEach((lamp, i) => {
    const on = stage > i + 1;
    lamp.material.color.set(on ? 0xffdc6a : 0x334a54);
    lamp.material.emissive.set(on ? 0xff9e26 : 0x000000);
  });
}
function abandon() {
  modal('放弃行动？', '本次进度将丢失。', [
    ['返回', play],
    [
      '确定放弃',
      () => {
        if (save('quit', runId)) {
          if (!tactical) command('quit');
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
map.setAttribute('aria-label', '行动地图');
map.onclick = () => {
  if (mode === 'play') showMap();
};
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
    if (frame.z > 9) points.push(['主街 · 翻越', -5, 1.7, 7], ['修理巷 · 俯卧', 4.45, 2, 7]);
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
  label(el('task'), text + (recorded ? '　✓ 录音' : ''));
  marks(scoped ? [] : points);
  if (!scoped) plot(points);
  if (frame.focus || scoped) return;
  const verb = nearby();
  el('action').hidden = !verb || vaultLeft > 0;
  if (verb !== '长按录音') recordPress = null;
  if (!recordPress) label(el('actionText'), verb);
  if (recordPress) {
    const progress = Math.max(0, now - recordPress.start) / [0, 1200, 800, 500][profile.data.level];
    el('actionText').textContent = Math.floor(progress * 100) + '%';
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
const settings = {
  fast: false,
  sound: true,
  still: false,
  left: false,
  replay: 2400,
  assist: true,
  gain: 1,
  large: false,
  first: true,
  blood: true,
};
const operation = makeOperation({
  frame,
  world,
  plan,
  settings,
  invoke,
  el,
  label,
  tip,
  map,
  finish: (success, view) => {
    if (success && crossCountry) {
      stopTime();
      evacuees = view;
      returnSeed = Math.floor(Math.random() * 4294967296);
      if (saveGate()) startEscape();
    } else rescueResult(success, view);
  },
  cut: startReplay,
});
const road = expedition({ el, label, frame, map, tip, reset, enter: enterYard, relay: dispatch });
function dispatch() {
  const chooseKit = (armour) => {
    frame.journey.armour = armour;
    play();
    road.draw(last);
    tip((armour ? '护甲已装车' : '诱饵已装车') + ' · 车辆已修复');
  };
  modal(
    '中继站来讯',
    '林澜　“我们被关在 03 号仓' +
      task.bay +
      '。首领穿着重甲，小心他的巡逻队。”\n\n车辆已修复，南门已解锁。选一件补给。',
    [
      ['轻型护甲 · 抵挡一次', () => chooseKit(true)],
      ['备用诱饵 · 增加一枚', () => chooseKit(false)],
    ],
  );
}
el('lure').onclick = () => {
  if (mode === 'play' && tactical && !scoped) operation.lure();
};
el('smoke').onclick = () => {
  if (mode === 'play' && tactical && !scoped) operation.smoke();
};
function changeGun(slot) {
  if (mode !== 'play' || !tactical || !operation.switchGun(slot)) return;
  scoped = false;
  keys.delete('Space');
  actions.clear(true);
}
el('weapon').onclick = () => changeGun(1 - frame.weapon);
el('fire').onclick = () => {
  if (mode === 'play' && tactical) operation.fire();
};
function switchView() {
  if (!tactical || mode !== 'play') return;
  settings.first = !settings.first;
  savePreferences(() => {
    frame.dt = 0;
    world.render(frame);
    tip(settings.first ? '第一人称' : '第三人称');
  });
}
el('viewpoint').onclick = switchView;
el('direction').onclick = () => {
  if (mode === 'play' && tactical) operation.orient();
};
el('reload').onclick = () => {
  if (mode === 'play' && tactical) operation.reload();
};
mapGraphic(el('freight').querySelector('canvas'), plan.blocks, 90, plan.rescue, plan.exit);
mapGraphic(el('station').querySelector('canvas'), blocks, 40, -12, 16);
el('freight').onclick = () => choose(true);
el('station').onclick = () => choose(false);
el('highway').onclick = () => choose(true, true);
function choose(next, drive = false) {
  crossCountry = drive;
  tactical = next;
  session.setItem('lf.map', drive ? 'highway' : next ? 'yard' : 'station');
  briefing();
}
function setRoad(active) {
  el('hud').classList.toggle('road', active);
  el('roadPanel').hidden = !active;
  el('combat').hidden = active || !tactical;
}
let outbound,
  evacuees,
  failedShots = 0,
  returnSeed;
function saveGate() {
  const { shots, kills, destroyed, hp, tires } = outbound;
  const view = {};
  for (const k of [
    'arrived',
    'chiefDown',
    'collected',
    'jammed',
    'detected',
    'wounded',
    'shots',
    'kills',
    'heads',
    'blastKills',
    'calls',
    'switches',
    'dropTime',
    'chaseTime',
  ])
    view[k] = evacuees[k];
  return save('gate', runId, {
    assignment,
    sand,
    time: Math.floor(elapsed),
    failedShots,
    seed: returnSeed,
    outbound: { shots, kills, destroyed, hp, tires },
    view,
  });
}
function resumeGate() {
  const gate = profile.data.gate;
  const v = gate.view;
  if (!invoke('YardResumeDrive', !!v.detected, !!v.wounded, !!v.collected, !!v.chiefDown, v.shots))
    return failure();
  runId = profile.data.active;
  crossCountry = tactical = true;
  sand = gate.sand;
  applySettings();
  prepare();
  elapsed = gate.time;
  evacuees = v;
  outbound = gate.outbound;
  failedShots = gate.failedShots;
  returnSeed = gate.seed;
  startEscape(true);
}
function driveOut() {
  const j = convoy();
  j.battle = roadCombat(j);
  return j;
}
function enterYard() {
  if (!invoke('YardRelaySupply', frame.journey.armour, frame.journey.battle.wounded)) return;
  outbound = frame.journey.battle;
  frame.journey = null;
  setRoad(false);
  operation.init();
  frame.dt = 0;
  world.render(frame);
  operation.ui(false);
  last = performance.now();
  tip('03 / 04　营救两人 · 击败首领可减少追兵');
}
function startEscape(retry = false) {
  stopTime();
  stopRotor();
  reset();
  const j = convoy(true);
  j.battle = roadCombat(j, {
    returning: true,
    seed: returnSeed,
    chiefAlive: !evacuees.chiefDown,
    hp: Math.max(75, outbound.hp),
    tires: Math.max(85, outbound.tires),
  });
  if (retry) j.use(); // Boarding already played on the first attempt.
  frame.journey = j;
  Object.assign(frame, { dt: 0, walking: false, focus: 0 });
  scoped = false;
  el('hud').classList.remove('danger', 'helping', 'aiming');
  el('scopeview').hidden = true;
  el('stick').hidden = false;
  map.hidden = false;
  el('hint').textContent = '';
  tipUntil = 0;
  setRoad(true);
  world.render(frame);
  road.draw(performance.now());
  play();
  if (retry) tip('返程重试 · 搭载两人返回营地');
}
function roadFailure(j) {
  stopTime();
  const fail = j.riding ? '车辆损毁' : '队员倒下';
  if (j.returning) {
    failedShots += j.battle.shots;
    if (!saveGate()) return;
    modal(
      fail,
      '林澜和同伴尚未抵达营地。可从货场南门重试。\n时间和开火记录保留，回营后统一结算。',
      [
        ['重试返程', () => startEscape(true)],
        [
          '结束行动',
          () => {
            invoke('YardCompleteDrive', false, failedShots);
            if (save('quit', runId)) location.reload();
          },
        ],
      ],
    );
  } else if (save('quit', runId)) {
    modal(
      fail,
      '未能抵达货场。遇到伏击时，保持车速并按住开火。\n在风电中继站取情报时会修复车辆。',
      [
        ['重新行动', retryRun],
        ['回基地', () => location.reload()],
      ],
    );
  }
}
function extraction(j) {
  const shots = outbound.shots + failedShots + j.battle.shots;
  if (!invoke('YardCompleteDrive', true, shots)) return;
  rescueResult(true, {
    ...evacuees,
    phase: 'Safe',
    shots: evacuees.shots + shots,
    roadShots: shots,
    roadKills: outbound.kills + j.battle.kills,
    destroyed: outbound.destroyed + j.battle.destroyed,
    escaped: j.battle.escaped,
  });
}
function prepare() {
  frame.crossCountry = crossCountry;
  frame.journey = crossCountry ? driveOut() : null;
  setRoad(crossCountry);
  el('hud').classList.toggle('yard', tactical);
  label(el('district'), tactical ? '赤峡货场　/　断线营救' : '黄沙车站　/　末班车');
  map.height = tactical ? 262 : 200;
  if (tactical) operation.init();
  else {
    operation.hide();
    world.field(false);
    command('read');
    step();
  }
  world.equip(profile.data);
}
function begin() {
  if (!save('begin', runId)) return;
  if (tactical) session.setItem('lf.assignment', String(assignment));
  play();
  if (frame.journey) {
    road.draw(last);
    tip('靠近越野车点驾驶 · 轻推走，推满跑');
  } else if (tactical) {
    operation.ui(false);
    if (!session.getItem('lf.blastTutorial')) {
      tip('右前方红桶可引爆，木箱可击碎');
      session.setItem('lf.blastTutorial', '1');
    }
  }
}
function retryRun() {
  session.setItem('lf.repeat', sand ? 'sand' : 'clear');
  location.reload();
}
function rescueResult(success, v) {
  stopTime();
  const time = Math.floor(elapsed);
  const [points, rank, bounty] = invoke('YardResult', time).split(',');
  scoped = false;
  frame.focus = 0;
  const buttons = [
    ['重新行动', retryRun],
    ['回基地', () => location.reload()],
  ];
  if (!success) {
    if (save('quit', runId)) {
      modal(
        '行动失败',
        '生命耗尽，未能完成撤离。\n利用掩体脱离视线，五秒未受伤会恢复生命。\n本局未发放赏金。',
        buttons,
      );
      cue('wrong', settings.sound);
    }
    return;
  }
  const earned = earnedHonours(v, time);
  const newHonours = honours.filter(
    (h) => earned.includes(h.id) && !profile.data.yard?.honours?.includes(h.id),
  );
  if (
    !save('finish', runId, {
      mission: 'yard',
      points: +points,
      bounty: +bounty,
      time,
      people: 2,
      honours: earned,
    })
  )
    return;
  const report = () => {
    const exposure = !v.detected ? '未被发现 +15' : '曾被发现';
    const health = v.wounded ? '曾受伤' : '无伤 +10';
    const shots = v.shots ? '开火 ' + v.shots + ' 次' : '零开火 +5';
    const detail = [
      ...(crossCountry
        ? [
            (v.chiefDown ? '首领已击败　赏金 +' + plan.chiefBonus : '首领增派了追兵') +
              '　/　摧毁敌车 ' +
              v.destroyed +
              '　甩开 ' +
              v.escaped,
            '公路开火 ' + v.roadShots + ' 次　/　公路击倒 ' + v.roadKills + ' 人',
          ]
        : []),
      '两名人质安全撤离 +60　/　' +
        (time / 1000).toFixed(1) +
        ' 秒' +
        (time <= 240000 ? ' +10' : ''),
      exposure + '　' + health + '　' + shots,
      '击倒 ' +
        v.kills +
        '　头部命中 ' +
        v.heads +
        (v.blastKills ? '　爆炸击倒 ' + v.blastKills : '　敌方呼援 ' + v.calls + ' 次'),
      (v.chaseTime >= 0 ? '撤离途中遭遇追击' : '未触发地面追击') +
        '　/　切枪 ' +
        v.switches +
        ' 次',
      '支线　' +
        task.title +
        (v.collected ? '　赏金 +' + plan.bonus : '　未完成') +
        (v.jammed ? '　/　空援已阻断' : v.dropTime >= 8.5 ? '　/　增援已落地' : ''),
      ...(earned.length
        ? [
            '本局勋章　' +
              honours
                .filter((h) => earned.includes(h.id))
                .map((h) => h.name)
                .join('　'),
          ]
        : []),
      rank + ' 级　' + points + ' 分　/　赏金 +' + bounty + '　/　余额 ' + profile.data.balance,
    ].join('\n');
    // Both views use the same settled result. Neither mutates the wallet.
    function summary() {
      modal('营救成功', '', [
        buttons[0],
        ['查看明细', () => modal('行动明细', detail, [['返回战报', summary]])],
        buttons[1],
      ]);
      el('sheet').classList.add('result');
      label(el('brand'), crossCountry ? '绝命追逐　/　返回营地' : '赤峡货场　/　断线营救');
      el('outcome').hidden = false;
      const arrival = el('outcome').querySelector('.arrival');
      arrival.lastChild.textContent = crossCountry ? '林澜和同伴已返回营地' : '维修员已安全撤离';
      label(el('rank'), rank);
      label(el('points'), points);
      label(el('duration'), elapsedLabel(time));
      label(el('reward'), '+' + Number(bounty).toLocaleString('zh-CN'));
      const badges = el('bonuses');
      badges.replaceChildren();
      for (const h of newHonours) {
        const badge = document.createElement('span');
        badge.className = 'unlocked';
        badge.textContent = h.name;
        badges.append(badge);
      }
      for (const [earned, value] of [
        [crossCountry && v.chiefDown, '击败首领 +' + plan.chiefBonus],
        [crossCountry && v.destroyed, '击毁敌车 ' + v.destroyed],
        [v.collected, task.title + ' +' + plan.bonus],
        [!v.detected, '未被发现'],
        [!v.wounded, '无伤'],
        [v.shots === 0, '零开火'],
        [time <= 240000, '限时完成'],
      ]) {
        if (!earned || badges.childElementCount === 3) continue;
        const badge = document.createElement('span');
        badge.textContent = value;
        badges.append(badge);
      }
      if (!badges.childElementCount)
        label(badges, '击倒 ' + v.kills + '　/　开火 ' + v.shots + ' 次');
    }
    summary();
    cue('win', settings.sound);
  };
  if (crossCountry) report();
  else startReplay(report);
}
function applySettings() {
  frame.first = settings.first;
  frame.blood = settings.blood;
  label(el('viewLabel'), settings.first ? '第一人称' : '第三人称');
  el('hud').classList.toggle('first', settings.first);
  el('hud').classList.toggle('left', settings.left);
  el('hud').classList.toggle('large', settings.large);
  world.weather(sand, settings.still, settings.replay > 0);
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
let unsavedPreferences = false;
function savePreferences(back) {
  try {
    localStorage.setItem('lf.apk.preferences', JSON.stringify(settings));
    unsavedPreferences = false;
  } catch {
    unsavedPreferences = true;
  }
  applySettings();
  back();
  if (unsavedPreferences && mode === 'play') tip('设置仅本次生效');
}
function configure(back = briefing) {
  const refresh = () => configure(back);
  const toggle = (k) => {
    if (k === 'replay') settings.replay = { 2400: 600, 600: 0, 0: 2400 }[settings.replay];
    else if (k === 'gain')
      settings.gain = settings.gain === 1 ? 1.3 : settings.gain === 1.3 ? 0.72 : 1;
    else settings[k] = !settings[k];
    savePreferences(refresh);
  };
  const delay = settings.sound ? outputDelay() : 0;
  const info =
    delay >= 150
      ? '音频输出延迟约 ' + delay + ' 毫秒，可尝试手机外放或有线耳机。'
      : '低动态模式减少粒子、镜头晃动和图案移动。回放时长可单独设置。';
  modal('行动设置', info, [
    [back === pauseMenu ? '返回暂停页' : '返回简报', back],
    qualityButton(refresh),
    ['音效 · ' + (settings.sound ? '开' : '关'), () => toggle('sound')],
    ['低动态 · ' + (settings.still ? '开' : '关'), () => toggle('still')],
    [settings.left ? '左手布局' : '右手布局', () => toggle('left')],
    ['回放 · ' + { 0: '关闭', 600: '简短', 2400: '完整' }[settings.replay], () => toggle('replay')],
    ...(tactical
      ? [
          [
            '转向 · ' + (settings.gain === 1 ? '标准' : settings.gain > 1 ? '灵敏' : '平缓'),
            () => toggle('gain'),
          ],
          ['辅助瞄准 · ' + (settings.assist ? '开' : '关'), () => toggle('assist')],
          ['按键 · ' + (settings.large ? '加大' : '标准'), () => toggle('large')],
          ['视角 · ' + (settings.first ? '第一人称' : '第三人称'), () => toggle('first')],
          ['血花 · ' + (settings.blood ? '开' : '关'), () => toggle('blood')],
        ]
      : []),
  ]);
  el('copy').toggleAttribute('data-output-delay', delay >= 150);
  el('sheet').classList.add('config');
}
let runId = Array.from(crypto.getRandomValues(new Uint32Array(4)), (x) =>
  x.toString(16).padStart(8, '0'),
).join('');
function failure(retry = false) {
  let option;
  try {
    option = recoveryOption(localStorage);
  } catch {
    /* Storage unavailable. */
  }
  if (option) {
    const summary =
      '备份余额 ' +
      option.balance +
      '　/　终端 Lv.' +
      option.level +
      '　/　通关 ' +
      option.clears +
      ' 次' +
      (option.active ? '　·　有未结算行动' : '');
    return modal(
      retry ? '恢复未完成' : option.missing ? '缺少一份记录' : '一份记录损坏',
      summary +
        '\n恢复会用备份补齐记录，最近一次变更可能丢失。\n' +
        (retry ? '请检查可用空间，再重新读取。' : '原有备份会保留。'),
      [
        ['重新读取', () => location.reload()],
        [
          '恢复这份备份',
          () => {
            try {
              option.restore();
              location.reload();
            } catch {
              failure(true);
            }
          },
        ],
      ],
    );
  }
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
  frame.gear = null;
  world.field(false);
  world.camera.userData.preview = false;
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
      ['重新行动', retryRun],
      ['回基地', () => location.reload()],
    ],
  );
  cue('win', settings.sound);
}
el('honours').onclick = () => {
  const earned = profile.data.yard?.honours ?? [];
  modal('行动勋章', '在赤峡货场达成条件，护送两名维修员撤离后解锁。', [['返回简报', briefing]]);
  el('sheet').classList.add('collection');
  const list = el('medalList');
  list.hidden = false;
  honours.forEach((h, i) => {
    const card = list.children[i];
    const won = earned.includes(h.id);
    card.classList.toggle('earned', won);
    card.replaceChildren(card.firstElementChild);
    for (const [tag, value] of [
      ['strong', h.name],
      ['span', h.goal],
      ['small', won ? '已获得' : '待挑战'],
    ]) {
      const node = document.createElement(tag);
      node.textContent = value;
      card.append(node);
    }
  });
};
function briefing() {
  const p = profile.data;
  frame.gear = null;
  prepare();
  world.camera.userData.preview = true;
  modal(
    crossCountry ? '绝命追逐' : tactical ? '断线营救' : '末班车',
    crossCountry
      ? '突破公路伏击，在风电站取回情报。\n救出林澜和同伴，驾车甩开追兵返回营地。'
      : tactical
        ? '前往 03 号仓' +
          task.bay +
          '，护送两人回南门。\n◇ 支线　' +
          task.zone +
          ' · ' +
          task.title +
          '　+' +
          plan.bonus
        : '前往候车厅，帮助工程师接通信号。\n赶在末班车开走前，调查修理铺的敲击声。',
    [
      [crossCountry ? '驾车出发　→' : tactical ? '开始营救　→' : '开始行动　→', begin],
      ['整备　/　' + p.balance, () => shop()],
      ['设置', () => configure()],
      ...(p.best || p.yard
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
  el('sheet').classList.add('selecting');
  el('locations').hidden = el('kind').hidden = el('record').hidden = false;
  label(el('chapter'), crossCountry ? '行动 02' : tactical ? '行动 01' : '训练');
  label(
    el('missionType'),
    crossCountry ? '赤峡公路　/　跨区营救' : tactical ? '营救任务' : '信号挑战',
  );
  const [, kit, settingsButton, weatherButton] = el('choices').children;
  const icons = el('brief-icons').content.children;
  kit.prepend(icons[0].cloneNode(true));
  settingsButton.classList.add('preferences');
  settingsButton.setAttribute('aria-label', '设置');
  settingsButton.prepend(icons[1].cloneNode(true));
  weatherButton?.classList.add('weather');
  el('honours').hidden = !tactical;
  el('honours').classList.toggle('inset', !!weatherButton);
  label(el('tally'), (p.yard?.honours?.length ?? 0) + ' / ' + honours.length);
  label(
    el('record'),
    crossCountry
      ? '往返 1.04 km　 /　 伏击　›　营救　›　追逐'
      : tactical
        ? p.yard
          ? '已完成 ' +
            p.yard.clears +
            ' 次　·　最高 ' +
            p.yard.best +
            ' 分　·　最快 ' +
            (p.yard.fastest / 1000).toFixed(1) +
            ' 秒'
          : String(plan.patrols).padStart(2, '0') + ' 名守卫　 /　 暴露后增援 2 人'
        : p.best
          ? '最高 ' + p.best + ' 分　·　最快 ' + (p.fastest / 1000).toFixed(1) + ' 秒'
          : '双路线　 /　 两种结局　 /　 隐藏录音',
  );
  el('freight').setAttribute('aria-pressed', String(tactical && !crossCountry));
  el('highway').setAttribute('aria-pressed', String(crossCountry));
  el('station').setAttribute('aria-pressed', String(!tactical));
}
function dress(person, back) {
  world.camera.userData.preview = false;
  frame.gear = back ? 'back' : 'front';
  world.equip(person);
}
function tryOn(key, name, back = key === 'night') {
  const p = profile.data;
  const cost = price[key];
  dress({ ...p, [key]: true }, back);
  const actions = [
    ['返回整备', () => shop()],
    [back ? '看正面' : '看背面', () => tryOn(key, name, !back)],
  ];
  if (p.balance >= cost)
    actions.push([
      '确认购买 · ' + cost,
      () => {
        if (save('buy', key)) shop('已解锁 ' + name + '，点击穿戴即可使用。', key);
      },
    ]);
  modal(
    '试穿 · ' + name,
    (key === 'night' ? '背包与枪身涂装' : '雾蓝色作战服') +
      '　/　仅改变外观\n余额 ' +
      p.balance +
      (p.balance >= cost
        ? '　/　购买后剩余 ' + (p.balance - cost)
        : '　/　还差 ' + (cost - p.balance) + ' 赏金'),
    actions,
  );
}
function shop(message = '', view = 'blue') {
  const p = profile.data;
  dress(p, view === 'night');
  const list = [];
  function item(key, name) {
    const owned = p.owned.includes(key);
    list.push([
      owned
        ? (p[key] ? '卸下' : '穿戴') + name
        : (key.startsWith('lv') ? '' : '试穿') + name + ' · ' + price[key],
      () => {
        if (!owned && !key.startsWith('lv')) return tryOn(key, name);
        if (!owned && p.balance < price[key])
          return shop('还差 ' + (price[key] - p.balance) + ' 赏金');
        if (save(owned ? 'wear' : 'buy', key)) shop(owned ? '已更换整备' : '调查终端已升级', key);
      },
    ]);
  }
  list.push(['返回简报', briefing]);
  if (tactical)
    list.push([
      '人物近览',
      () => {
        el('sheet').hidden = true;
        inspectCharacters(world.portrait, () => shop('', view));
      },
    ]);
  if (p.level < 3) item('lv' + (p.level + 1), tactical ? '车站录音升级' : '升级终端');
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
      '　 /　车站训练 · 调查终端 Lv.' +
      p.level +
      '　 /　录音 ' +
      [0, 1.2, 0.8, 0.5][p.level] +
      ' 秒\n' +
      (message || '升级仅缩短车站录音时间。外观可先试穿。'),
    list,
  );
}
try {
  profile = initial ?? openTrial(localStorage);
  initial = null;
  try {
    const prefs = JSON.parse(localStorage.getItem('lf.apk.preferences'));
    if (prefs) {
      for (const key of ['sound', 'still', 'left', 'fast', 'assist', 'large', 'first', 'blood'])
        if (typeof prefs[key] === 'boolean') settings[key] = prefs[key];
      if ([0.72, 1, 1.3].includes(prefs.gain)) settings.gain = prefs.gain;
      if ([0, 600, 2400].includes(prefs.replay)) settings.replay = prefs.replay;
    }
  } catch {
    /* A malformed UI preference never blocks access to the trial profile. */
  }
  applySettings();
  if (profile.data.gate) {
    const gate = profile.data.gate;
    modal(
      '继续护送',
      '两人已抵达货场南门。返程用时和开火记录保留到上一次存档。\n' +
        '已用时 ' +
        elapsedLabel(gate.time) +
        '　·　回营后结算赏金。',
      [
        ['从南门继续', resumeGate],
        [
          '放弃本局',
          () =>
            modal('放弃返程？', '当前检查点将清除，本局不发放赏金。', [
              ['返回', () => location.reload()],
              [
                '确定放弃',
                () => {
                  if (save('quit', profile.data.active)) location.reload();
                },
              ],
            ]),
        ],
      ],
    );
  } else if (profile.data.active)
    modal('上局已中断', '该局尚未结算，已到账的赏金会保留。', [
      [
        '返回简报',
        () => {
          if (save('quit', profile.data.active)) briefing();
        },
      ],
    ]);
  else {
    const retry = session.getItem('lf.repeat');
    if (retry) {
      session.setItem('lf.repeat', null);
      sand = retry === 'sand' && !!(profile.data.best || profile.data.yard);
      applySettings();
      prepare();
      begin();
    } else briefing();
  }
} catch {
  failure();
}
requestAnimationFrame(draw);
