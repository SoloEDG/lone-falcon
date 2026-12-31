// A session remembers only the previous draw. Each of the three independent
// choices avoids its last value, even when the player retries immediately.
export function drawAssignment(last, rng = Math.random) {
  const fresh = !Number.isInteger(last) || last < 0 || last >= 27;
  let code = 0;
  for (const weight of [1, 3, 9]) {
    const previous = Math.floor(last / weight) % 3;
    const pick = fresh ? Math.floor(rng() * 3) : (previous + 1 + Math.floor(rng() * 2)) % 3;
    code += weight * pick;
  }
  return code;
}

export function assignmentInfo(plan) {
  const zone = plan.site.x > 0 ? '东侧货柜' : plan.site.z > 20 ? '宿舍南墙' : '西侧货道';
  const bay = plan.rescue < -31 ? '北区' : plan.rescue > -29 ? '南区' : '中区';
  const [title, verb, effect, complete] = [
    ['切断电台', '断电', '暴露前完成可阻止空援', '电台已关闭，敌方无法调动空援'],
    ['领取护甲', '穿戴', '抵挡两次回击', '护甲已装备，可抵挡两次回击'],
    ['补充诱饵', '补给', '多获得一枚声诱饵', '声诱饵 +1'],
  ][plan.task];
  return { zone, bay, title, verb, effect, complete };
}
