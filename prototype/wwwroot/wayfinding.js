// North follows -Z. Select the next visible section of the service lane,
// keeping face-target and the displayed arrow pointed at the same place.
export function waypoint(plan, x, z, escort) {
  if (!escort) {
    if (x < -27 && z > -37.7) return { name: '检修道', x: -29.5, z: -39 };
    if (z < -37 && x < -5.4) return { name: '检修门', x: -3.9, z: -39 };
    if (z < -36.35 && x >= -5.4 && x < -2.15) return { name: '检修门', x: -3.9, z: -32 };
    return { name: '03 号仓', x: 0, z: plan.rescue };
  }
  if (z < -37.25 && x < -2 && x >= -27.8) return { name: '西侧检修道', x: -29.5, z: -39 };
  if (x < -27 && z < 37.36) return { name: '西侧出口', x: -29.5, z: 39 };
  if (z >= 37.36 && x < -9) return { name: '南门', x: 0, z: 39 };
  return { name: '南门', x: 0, z: plan.exit };
}

export function heading(yaw) {
  const deg = ((Math.round((yaw * 180) / Math.PI) % 360) + 360) % 360;
  const index = Math.round(deg / 45);
  return { deg, cardinal: ['北', '东北', '东', '东南', '南', '西南', '西', '西北', '北'][index] };
}

// Preserve an empty circle around the reticle. Move tags outwards rather
// than letting two friendly identifiers sit on top of the aim point.
export function teammateTag(x, y, index, width, height, scale) {
  const size = scale * 1.5;
  const cx = width / 2,
    cy = height / 2;
  const radius = Math.max(28, height * 0.072);
  if (Math.hypot(x - cx, y - cy) < radius + size) {
    const sign = x === cx ? (index === 0 ? -1 : 1) : Math.sign(x - cx);
    x = cx + sign * (radius + size * 0.6);
  }
  return [x, y];
}

export function elapsedLabel(ms) {
  const tenths = Math.round(ms / 100);
  const two = (n) => String(n).padStart(2, '0');
  return (
    two(Math.floor(tenths / 600)) + ':' + two(Math.floor(tenths / 10) % 60) + '.' + (tenths % 10)
  );
}
