// C# sends a flat row of seven integers per actor for simulation frames.
// Alternate two actor buffers so scoped tracking can compare consecutive poses.
export function decodeFrame(raw, reuse = []) {
  const state = JSON.parse(raw);
  const rows = state.guards;
  let count = 0;
  for (let i = 0; i < rows.length; i += 7) {
    const g = (reuse[count++] ??= {});
    g.x = rows[i] / 1000;
    g.z = rows[i + 1] / 1000;
    g.yaw = rows[i + 2] / 1000;
    g.alert = rows[i + 3] / 1000;
    g.aim = rows[i + 4] / 1000;
    g.role = rows[i + 5];
    const flags = rows[i + 6];
    g.walk = flags & 1;
    g.alive = (flags >> 1) & 1;
    g.seen = (flags >> 2) & 1;
    g.search = (flags >> 3) & 1;
    g.sees = (flags >> 4) & 1;
    g.support = (flags >> 5) & 1;
    g.flank = (flags >> 6) & 1;
    g.cover = (flags >> 7) & 1;
    g.pursuit = (flags >> 8) & 1;
  }
  reuse.length = count;
  state.guards = reuse;
  return state;
}
