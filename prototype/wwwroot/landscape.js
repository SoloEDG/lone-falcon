// Keep a single running scene across orientation changes. A rotated browsing
// context also rotates browser hit-testing, pointer capture and the joystick.
export function landscape() {
  if (window !== window.top) return false;
  const native = ['appassets.androidplatform.net', 'falcon.invalid'].includes(location.hostname);
  const portrait = () => innerWidth < innerHeight;
  if (native || (!portrait() && navigator.maxTouchPoints === 0)) {
    const notice = document.createElement('div');
    notice.id = 'rotateNotice';
    notice.textContent = '请横放设备，或将窗口调整为横向';
    document.body.append(notice);
    const update = () => {
      notice.hidden = !portrait();
      if (!notice.hidden) window.suspendGame?.();
    };
    addEventListener('resize', update);
    update();
    return false;
  }

  const frame = document.createElement('iframe');
  frame.id = 'landscape';
  frame.title = document.title;
  frame.allow = 'autoplay; fullscreen';
  const url = new URL(location.href);
  url.searchParams.set('landscape', '1');
  const shell = document.createElement('div');
  shell.id = 'gameScreen';
  document.body.append(shell);
  const cover = document.querySelector('#sheet');
  const enter = document.createElement('button');
  enter.id = 'enterLandscape';
  enter.textContent = '横屏进入　→';
  document.querySelector('#copy').textContent = '横放手机即可游玩，支持竖屏锁定';
  document.querySelector('#choices').append(enter);
  document.body.classList.add('mobileShell');
  const bounds = () => {
    const w = shell.clientWidth, h = shell.clientHeight;
    if (!w || !h) return;
    const width = Math.max(w, h), height = Math.min(w, h);
    // Letterbox only squarer devices. Short browser windows keep the same
    // physical controls and receive a larger CSS coordinate space.
    const usableH = Math.min(height, Math.floor(width * 0.75));
    const scale = Math.min(1, width / 568, usableH / 320);
    frame.style.width = Math.ceil(width / scale) + 'px';
    frame.style.height = Math.ceil(usableH / scale) + 'px';
    frame.style.transform =
      'translate(-50%, -50%) rotate(' + (h > w ? 90 : 0) + 'deg) scale(' + scale + ')';
    if (w > h) cover.hidden = true;
  };
  window.suspendGame = () => frame.contentWindow?.suspendGame?.();
  addEventListener('resize', bounds);
  document.addEventListener('fullscreenchange', bounds);
  new ResizeObserver(bounds).observe(shell);
  enter.onclick = async () => {
    cover.hidden = true;
    bounds();
    try {
      if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen();
        await screen.orientation?.lock?.('landscape');
      }
    } catch {
      // ArkWeb browser builds can provide fullscreen without orientation lock.
    } finally {
      bounds();
    }
  };
  frame.src = url.href;
  shell.append(frame);
  bounds();
  return true;
}
