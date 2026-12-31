// Clip the full eye-to-camera segment against each padded building. Unlike
// sampling at fixed distances this also catches corners and thin signs.
export function clearance(blocks, x, y, z, dx, dy, dz, pad = 0.16, hit = null) {
  let limit = 1;
  for (const block of blocks) {
    const [bx, bz, w, d, h] = block;
    let lo = 0,
      hi = limit;
    if (
      Math.min(x, x + dx) > bx + w / 2 + pad ||
      Math.max(x, x + dx) < bx - w / 2 - pad ||
      Math.min(z, z + dz) > bz + d / 2 + pad ||
      Math.max(z, z + dz) < bz - d / 2 - pad ||
      Math.min(y, y + dy) > h + pad
    )
      continue;
    if (dx !== 0) {
      const t = (bx - x) / dx,
        r = (w / 2 + pad) / Math.abs(dx);
      lo = Math.max(lo, t - r);
      hi = Math.min(hi, t + r);
    }
    if (dz !== 0) {
      const t = (bz - z) / dz,
        r = (d / 2 + pad) / Math.abs(dz);
      lo = Math.max(lo, t - r);
      hi = Math.min(hi, t + r);
    }
    if (dy > 0) hi = Math.min(hi, (h + pad - y) / dy);
    if (dy < 0) lo = Math.max(lo, (h + pad - y) / dy);
    // Match the circular drum footprint used by the game's shot solver.
    // A ray crossing only a corner of its bounding box misses the barrel.
    if (lo <= hi && block[5] === 8) {
      const a = dx * dx + dz * dz;
      const b = (x - bx) * dx + (z - bz) * dz;
      const c = (x - bx) ** 2 + (z - bz) ** 2 - (w / 2 + pad) ** 2;
      if (a < 1e-12) {
        if (c > 0) continue;
      } else {
        const disc = b * b - a * c;
        if (disc < 0) continue;
        const root = Math.sqrt(disc);
        lo = Math.max(lo, (-b - root) / a);
        hi = Math.min(hi, (-b + root) / a);
      }
    }
    if (lo <= hi) {
      limit = lo;
      if (hit) hit.block = block;
    }
  }
  return limit;
}

// Space for the body is measured along its current facing. A change of
// stance can shift the hips, never the input position or the camera ray.
export function bodyOffset(blocks, x, z, rotation, stance) {
  const down = Math.max(0, stance - 1);
  if (!down) return 0;
  const dx = -Math.sin(rotation),
    dz = -Math.cos(rotation);
  const head = 0.2 + 0.6 * down,
    boots = 0.23 + 0.72 * down;
  const front = clearance(blocks, x, 0.34, z, dx * 1.9, 0, dz * 1.9, 0.14) * 1.9;
  const back = clearance(blocks, x, 0.2, z, -dx * 1.9, 0, -dz * 1.9, 0.14) * 1.9;
  if (front < head) return -Math.min(head - front, Math.max(0, back - boots));
  if (back < boots) return Math.min(boots - back, front - head);
  return 0;
}

// Use metres rather than a percentage when the scope shortens the boom.
// Pull in immediately, damp only the return so the lens never leaves cover.
export function chaseCamera(blocks) {
  let distance = 4.5,
    close = false;
  return function update(pos, aim, x, h, z, yaw, pitch, focus, dt, snap) {
    const s = Math.sin(yaw),
      c = Math.cos(yaw);
    const dx = -3.98 * s + 1.32 * c,
      dz = 3.98 * c + 1.32 * s,
      dy = 0.58 - pitch * 1.15;
    const length = Math.hypot(dx, dy, dz);
    const max = length * clearance(blocks, x, h, z, dx, dy, dz, 0.2);
    distance =
      snap || max < distance ? max : distance + (max - distance) * (1 - Math.exp(-dt * 10));
    const zoom = Math.min(1 - focus, distance / length);
    pos.set(x + dx * zoom, Math.max(0.28, h + dy * zoom), z + dz * zoom);
    aim.set(x + s * 24, h + pitch * 24, z - c * 24);
    close = distance < (close ? 1.42 : 1.14);
    return close;
  };
}
