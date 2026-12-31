import { clearance } from './chase.js';
import { lurePoint } from './tactics.js';
import { fieldSound } from './sound.js';

// The bridge keeps stable slots. Camera, cover, sound, and throwable previews
// share the same live block list, even across a multi-object blast.
export function coverSet(blocks) {
  const props = blocks.filter((b) => b[5] === 3 || b[5] === 8);
  const pick = {};
  return {
    props,
    removeBroken(health) {
      let count = 0;
      for (let i = 0; i < props.length; i++) {
        if (health[i]) continue;
        const j = blocks.indexOf(props[i]);
        if (j < 0) continue;
        blocks.splice(j, 1);
        if (props[i][5] === 3) count++;
      }
      return count;
    },
    underSight(m, view) {
      const x = m[12],
        z = m[14],
        dx = -m[8] * 42,
        dz = -m[10] * 42;
      pick.block = null;
      const t = clearance(blocks, x, m[13], z, dx, -m[9] * 42, dz, 0, pick);
      if (!pick.block || (pick.block[5] !== 3 && pick.block[5] !== 8)) return -1;
      if (view.smokeRadius > 0) {
        const cx = view.smokeX - x,
          cz = view.smokeZ - z;
        const u = Math.max(0, Math.min(t, (cx * dx + cz * dz) / (dx * dx + dz * dz || 1)));
        if ((cx - dx * u) ** 2 + (cz - dz * u) ** 2 < view.smokeRadius ** 2) return -1;
      }
      return props.indexOf(pick.block);
    },
  };
}

export function smokeControl(f, plan, settings, el, tip) {
  const button = el('smoke'),
    text = el('smokeText');
  let primed = false;
  function cancel(actors) {
    if (!primed) return;
    primed = false;
    actors.smokeAim(null);
    button.classList.remove('primed');
    text.textContent = '烟雾';
  }
  function select(actors, release) {
    const p = lurePoint(f, plan.blocks);
    actors.smokeAim(p, f);
    if (!primed) {
      primed = true;
      button.classList.add('primed');
      text.textContent = '投出';
      tip('下滑缩短距离，再点投出。开镜取消');
    } else if (!p || !release(p)) {
      tip('前方受阻，换个方向');
    } else {
      cancel(actors);
      f.throwTime = 0;
      tip('烟雾能遮挡视线，子弹仍能穿过');
    }
  }
  function tick(dt, prev, view, actors) {
    if (primed) actors.smokeAim(lurePoint(f, plan.blocks), f);
    f.prepareThrow = Math.max(0, Math.min(1, (f.prepareThrow || 0) + (primed ? 6 : -5) * dt));
    if (f.throwTime >= 0) f.throwTime += dt;
    if (prev.smokeTime < 0.52 && view.smokeTime >= 0.52)
      fieldSound(
        settings.sound,
        f,
        plan.blocks,
        { x: view.smokeX, z: view.smokeZ, height: 0.15 },
        'vent',
      );
  }
  function map(ctx, view) {
    if (view.smokeRadius <= 0) return;
    ctx.beginPath();
    ctx.arc(view.smokeX, view.smokeZ, view.smokeRadius, 0, Math.PI * 2);
    ctx.fillStyle = '#c6e5f18c';
    ctx.strokeStyle = '#effaff';
    ctx.lineWidth = 0.42;
    ctx.fill();
    ctx.stroke();
  }
  return {
    select,
    cancel,
    tick,
    map,
    get aiming() {
      return primed;
    },
  };
}
