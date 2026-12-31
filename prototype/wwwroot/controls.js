// Coordinates are fractions of the stick radius. A smaller stop threshold
// keeps a thumb hovering near the start threshold from toggling movement.
export function stickVector(x, y, active) {
  const r = Math.hypot(x, y);
  if (r <= (active ? 0.08 : 0.12)) return [0, 0];
  const scale = Math.min(1, (r - 0.08) / 0.92) / r;
  return [x * scale, y * scale];
}

// Secondary touch pointers need their own activation. Native clicks remain
// available for keyboard, assistive technology and the training mission.
export function actionTouches(root, enabled, automatic) {
  const selector =
    '#fire,#scope,#action,#pause,#reload,#direction,#map,#viewpoint,#pilot,#branch,#rear,#lure,#smoke,#weapon';
  const fingers = new Map();
  let firing = false;
  function drop(id) {
    const button = fingers.get(id);
    if (!button) return;
    fingers.delete(id);
    button.classList.remove('pressed');
    // Both weapons fire on press. Release only ends the hold. Never
    // synthesize a second shot, even if the weapon changed meanwhile.
    if (button.id === 'fire') {
      firing = false;
      return;
    }
    return button;
  }
  const inside = (button, e) => button.contains(document.elementFromPoint(e.clientX, e.clientY));
  root.addEventListener('pointerdown', (e) => {
    const button = e.target.closest(selector);
    if (!button || !enabled()) return;
    if (button.id === 'fire' && button.getAttribute('aria-disabled') === 'true') return;
    if (e.pointerType !== 'touch' && !(button.id === 'fire' && e.button === 0)) return;
    e.preventDefault();
    if (button.classList.contains('pressed')) return;
    fingers.set(e.pointerId, button);
    button.classList.add('pressed');
    button.setPointerCapture(e.pointerId);
    if (button.id === 'fire') {
      firing = automatic();
      button.click();
    }
  });
  root.addEventListener('pointermove', (e) => {
    const button = fingers.get(e.pointerId);
    if (button && !inside(button, e)) drop(e.pointerId);
  });
  root.addEventListener('pointerup', (e) => {
    const button = drop(e.pointerId);
    if (button && enabled() && inside(button, e)) button.click();
  });
  for (const type of ['pointercancel', 'lostpointercapture'])
    root.addEventListener(type, (e) => drop(e.pointerId));
  root.addEventListener(
    'click',
    (e) => {
      // Discard the browser's later compatibility click, including one after a
      // drag-out. Our synchronous .click() and non-touch input still work.
      if (
        e.isTrusted &&
        e.target.closest(selector) &&
        enabled() &&
        (e.pointerType === 'touch' ||
          e.sourceCapabilities?.firesTouchEvents ||
          (e.detail > 0 && e.target.closest('#fire')))
      )
        e.stopImmediatePropagation();
    },
    true,
  );
  return {
    get firing() {
      return firing;
    },
    clear(onlyFire = false) {
      for (const [id, button] of fingers) if (!onlyFire || button.id === 'fire') drop(id);
    },
  };
}

// Half travel is a measured walk. The outside of the thumbstick blends up
// to full running pace. Keyboard users hold Shift to walk on short approaches.
export function locomotion(x, y, keys) {
  const length = Math.hypot(x, y);
  const k = length <= 0.58 ? 0.4 / 0.58 : (0.4 + (0.6 * (length - 0.58)) / 0.42) / length;
  const a = x * k + keys.has('KeyD') - keys.has('KeyA');
  const b = y * k + keys.has('KeyW') - keys.has('KeyS');
  const scale =
    (keys.has('ShiftLeft') || keys.has('ShiftRight') ? 0.4 : 1) / Math.max(1, Math.hypot(a, b));
  return [a * scale, b * scale];
}
