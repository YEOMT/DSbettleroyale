// Appendix A. Only layout and coaching copy live here. Names, stats, skill
// rules and eligibility come from the active engine/content manifest.
export const presets = new Map([
  ['emoji-000', ['RANGE', '멀리 쏴서 발밑을 불태워 봐.']],
  ['emoji-001', ['RANGE', '더미의 발밑을 찍고 착지를 봐.']],
  ['emoji-002', ['RANGE', '멀리 있는 더미를 끌고 와 봐.']],
  ['emoji-003', ['RANGE', '멀리 조준하고 끝까지 지켜봐.']],
  ['emoji-004', ['EXEC', '체력이 낮은 적을 잡고 다음 적에게 뛰어 봐.']],
  ['emoji-006', ['LANE', '돌진 뒤 회전의 마지막 한 방을 노려 봐.']],
  ['emoji-007', ['CLUSTER', '여럿이 모인 곳에 폭발을 터뜨려 봐.']],
  ['emoji-008', ['NEAR', '은신한 뒤 첫 평타를 맞혀 봐.']],
  ['emoji-010', ['CLUSTER', '더미 사이에 중력장을 깔아 봐.']],
  ['emoji-012', ['RANGE', '더미 옆에 포탑을 세워 봐.']],
  ['emoji-013', ['WOUND', '잃은 체력을 근접 혈격으로 되찾아 봐.']],
  ['emoji-014', ['CLUSTER', '독구름의 가장자리가 어디까지 가는지 봐.']],
  ['emoji-019', ['LANE', '일렬의 더미를 뚫고 달려 봐.']],
  ['emoji-020', ['CLUSTER', '한가운데로 대시해 두 번 터뜨려 봐.']],
  ['emoji-022', ['RANGE', '던진 뒤 옆으로 움직여 돌아올 때도 맞혀 봐.']],
  ['emoji-037', ['WOUND', '체력바가 몇 번 차오르는지 봐.']],
  ['emoji-085', ['MOVE', '움직이는 표적 쪽으로 마안을 날려 봐.']],
  ['emoji-098', ['CLEANSE', '다친 아군 옆에서 상태 이상을 풀어 줘.']],
  ['emoji-110', ['LANE', '맨 앞의 적에게 들이받아 봐.']],
  ['emoji-131', ['LANE', '방향을 바꿔 세 차례 가위를 던져 봐.']],
  ['emoji-132', ['MOVE', '광선을 쏘면서 적을 따라 조준해 봐.']],
  ['emoji-140', ['FAN', '부채꼴 안에 여럿을 넣어 봐.']],
  ['emoji-141', ['SHOT', '탄을 피해 순간이동하고 분신을 살펴봐.']],
  ['emoji-143', ['NEAR', '적에게 접근한 다음 원형 벽을 확인해 봐.']],
  ['emoji-152', ['CLUSTER', '누르고 있다가 중간에 손을 떼 봐.']],
  ['emoji-154', ['MOVE', '움직임을 멈춘 적에게 평타를 써 봐.']],
  ['emoji-155', ['LANE', '짧게 누를 때와 끝까지 모았을 때를 비교해 봐.']],
  ['emoji-023', ['LANE', '두 적을 일렬로 놓고 앞쪽을 저격해 봐.']],
  ['emoji-024', ['CLUSTER', '회오리로 흩어진 적을 모아 봐.']],
  ['emoji-025', ['WALL', '등 뒤가 벽인 적을 날려 봐.']],
  ['emoji-026', ['CLUSTER', '적 사이에서 주변을 얼려 봐.']],
  ['emoji-027', ['LANE', '첫 돌진이 끝나면 방향을 틀어 한 번 더!']],
  ['emoji-028', ['SHOT', '날아오는 탄을 몸으로 받아 봐.']],
  ['emoji-029', ['WALL', '짧은 벽 너머에 착지해 봐.']],
  ['emoji-030', ['FAN', '세 갈래 촉수로 더미를 한꺼번에 잡아 봐.']],
  ['emoji-031', ['LANE', '더미를 지나가며 흔적을 남겨 봐.']],
  ['emoji-033', ['LANE', '더미를 밀고 앞으로 나가 봐.']],
  ['emoji-034', ['LANE', '일렬의 적을 볼링핀처럼 쳐 봐.']],
  ['emoji-035', ['NEAR', '발동하고 평타를 연달아 맞혀 봐.']],
  ['emoji-036', ['PAIR', '먼저 평타로 표식을 남기고 박쥐를 보내 봐.']],
  ['emoji-063', ['NEAR', '가까이 붙어서 한 번 쏴 봐.']],
  ['emoji-066', ['FAN', '옆으로 움직여 돌아오는 길을 겹쳐 봐.']],
  ['emoji-087', ['RANGE', '화살을 맞힌 뒤 평타 세 번을 노려 봐.']],
  ['emoji-099', ['MEDIC', '체력이 가장 적게 남은 아군을 찾아 봐.']],
  ['emoji-101', ['HASTE', '움직이는 아군의 속도와 쿨타임을 봐.']],
  ['emoji-133', ['LANE', '여러 적을 베며 보호막을 쌓아 봐.']],
  ['emoji-114', ['NEAR', '적 하나를 밀어내고 방어 상태를 봐.']],
  ['emoji-139', ['WOUND', '다친 상태에서 서서히 회복해 봐.']],
  ['emoji-142', ['WALL', '적이나 벽을 맞혀 내 몸을 당겨 봐.']],
  ['emoji-144', ['CROSS', '적이 지나갈 길목에 버섯을 심어 봐.']],
  ['emoji-145', ['MOVE', '스킬 전후의 이동과 평타 간격을 비교해 봐.']],
  ['emoji-146', ['WOUND', '회복한 다음 첫 평타를 맞혀 봐.']],
  ['emoji-153', ['SHOT', '날아오는 탄과 나 사이에 장막을 세워 봐.']],
  ['emoji-156', ['NEAR', '표식을 붙이고 다시 눌러 기폭해 봐.']],
  ['emoji-157', ['NEAR', '강화 중 공격 범위와 내 체력을 살펴봐.']],
  ['emoji-158', ['LANE', '더미 세 명을 일렬로 베어 봐.']],
  ['emoji-038', ['EXEC', '약해진 적을 마무리하고 다시 뛰어 봐.']],
  ['emoji-039', ['RANGE', '폭탄이 날아갈 때 스킬을 다시 눌러 봐.']],
  ['emoji-040', ['NEAR', '적을 향해 돌진해 봐.']],
  ['emoji-041', ['FAN', '여러 적에게 독침을 흩뿌려 봐.']],
  ['emoji-042', ['NEAR', '같은 적을 세 번 때린 뒤 스킬로 멈춰 봐.']],
  ['emoji-043', ['WALL', '먼저 적에게, 다음엔 벽에 부딪혀 봐.']],
  ['emoji-044', ['MOVE', '움직이는 적 앞에 빙판을 깔아 봐.']],
  ['emoji-045', ['BANK', '벽을 맞힌 뒤 빨라지는 공을 봐.']],
  ['emoji-047', ['LANE', '첫 더미를 멀리 날려 봐.']],
  ['emoji-070', ['LANE', '가운데를 노리고 평타 세 발을 이어 봐.']],
  ['emoji-072', ['RANGE', '종점에 멈춘 탄을 직접 터뜨려 봐.']],
  ['emoji-089', ['RANGE', '공을 맞히고 돌아올 때 버튼을 봐.']],
  ['emoji-102', ['GUARD', '적의 탄이 닿기 전에 아군을 감싸 줘.']],
  ['emoji-112', ['CLUSTER', '적들 틈에서 한꺼번에 밀쳐 봐.']],
  ['emoji-137', ['LANE', '적들을 일렬로 관통해 봐.']],
  ['emoji-147', ['WALL', '돌진한 다음 한 번 더 눌러 돌아와 봐.']],
  ['emoji-151', ['MOVE', '걷는 더미가 빨간불에 걸리게 해 봐.']],
  ['emoji-074', ['MOVE', '걷는 적의 앞쪽으로 조준해 봐.']],
  ['emoji-075', ['CLUSTER', '가운데 적에게 사과를 던져 봐.']],
  ['emoji-077', ['RANGE', '돌아오는 길에도 맞게 움직여 봐.']],
  ['emoji-092', ['SHOT', '탄이 닿기 직전 스킬을 써 봐.']],
  ['emoji-094', ['CLUSTER', '색깔마다 어떤 효과가 나는지 봐.']],
  ['emoji-105', ['CHEER', '응원하기 전후 아군의 연사 간격을 봐.']],
  ['emoji-113', ['CLUSTER', '회전하며 더미 사이를 지나가 봐.']],
  ['emoji-121', ['FAN', '적을 앞에 두고 한 번에 쓸어 봐.']],
  ['emoji-122', ['RANGE', '던진 뒤 가시가 사라질 때까지 지켜봐.']],
  ['emoji-126', ['CROSS', '적이 걸어갈 길에 압정을 뿌려 봐.']],
  ['emoji-127', ['NEAR', '몸을 부딪친 뒤 평타로 한 번 더 밀어 봐.']],
  ['emoji-128', ['LANE', '적을 통과해 먹물 자국을 남겨 봐.']],
  ['emoji-148', ['SHOT', '보호막을 두르고 첫 평타를 노려 봐.']],
  ['emoji-052', ['SHOT', '탄이 닿기 전 벽돌로 버텨 봐.']],
  ['emoji-054', ['WALL', '벽 앞에서 미끄러지는 거리를 봐.']],
  ['emoji-056', ['MOVE', '움직이는 적에게 방울을 띄워 봐.']],
  ['emoji-149', ['MOVE', '움직이는 더미를 따라 달려 봐.']],
  ['emoji-150', ['WALL', '벽 쪽으로 짧게 대시해 봐.']],
]);

export const modes = ['recommended', 'static', 'patrol', 'shot', 'melee'];

export function targets(preset, mode) {
  const count = { CLUSTER: 3, LANE: 3, FAN: 3, EXEC: 2, PAIR: 2 }[preset] || 1;
  const support = { MEDIC: 2, CLEANSE: 1, GUARD: 2, CHEER: 1, HASTE: 1 }[preset] || 0;
  const entries = [];
  for (let n = 1; n <= count; n++) {
    const pattern = n > 1 ? 'static' : mode !== 'recommended' ? mode :
      ({ MOVE: 'patrol', CROSS: 'patrol', SHOT: 'shot', GUARD: 'shot' }[preset] || 'static');
    entries.push({
      id: 'enemy' + n, name: { patrol: '이동', shot: '사격', melee: '근접', static: '표적' }[pattern] + (count > 1 ? ' ' + n : ''),
      pattern, team: 2, abilityId: pattern === 'melee' ? 'emoji-042' : 'emoji-052'
    });
  }
  for (let n = 1; n <= support; n++) entries.push({
    id: 'ally' + n, name: '아군 ' + n, team: 1, abilityId: 'emoji-099',
    pattern: ['CHEER', 'HASTE'].includes(preset) ? 'assist' : 'static'
  });
  return entries;
}

// Coordinates in world units. No AI teleports. Distances leave separate
// hurtboxes even for larger melee fighters or the heavier sparring partner.
export function place(world, entries, preset) {
  const g = world.game;
  g.mapName = '개인 연습장';
  g.worldRadius = g.mapRadius = 2000;
  const [p, enemy] = g.participants;
  const number = Number(p.ability.id.slice(-3));
  const near = Math.ceil(p.radius + enemy.radius + 10);
  const close = world.brRunBasicProfile(p.ability).close;
  const point = (i, x, y = 0) => Object.assign(entries[i], { x, y });
  const wall = (...args) => g.walls.push(Object.assign(new world.Wall(...args), { spinSpeed: 0 }));
  point(0, 0);
  point(1, close ? near : 380);
  switch (preset) {
    case 'RANGE': if (close) point(1, 385); break;
    case 'NEAR': case 'WOUND': point(1, near); break;
    case 'PAIR': point(1, 285); point(2, 285, 185); break;
    case 'EXEC': point(1, 320); point(2, 605, 100); enemy.hp = Math.min(20, enemy.maxHp * .15); break;
    case 'LANE': {
      const start = close ? near : 180;
      const gap = [6, 27, 33].includes(number) ? 96 : 145;
      // A perfectly centred first body pushes the entire line ahead of a
      // piercing dash. Keep targets in the same lane at opposite edges.
      const stagger = [19, 133].includes(number) ? 56 : 0;
      point(1, start); point(2, start + gap, stagger); point(3, start + 2 * gap, -stagger);
      break;
    }
    case 'FAN': {
      const angle = number === 30 ? .28 : number === 121 ? .36 : .24;
      const distance = number === 121 ? 250 : 430;
      point(1, distance);
      for (const sign of [-1, 1]) point(sign === 1 ? 2 : 3, distance * Math.cos(angle), sign * distance * Math.sin(angle));
      break;
    }
    case 'CLUSTER':
      if (number === 94) {
        point(1, 121); point(2, 261, 77); point(3, 260, -75);
      } else if ([10, 14, 75].includes(number)) {
        point(1, 385); point(2, 468, 90); point(3, 545, -94);
      } else {
        point(1, near + 8); point(2, number === 20 ? 245 : -42, -140); point(3, number === 20 ? 230 : -115, 97);
      }
      break;
    case 'WALL':
      if (number === 29) { wall(182, 0, 32, 305); point(1, 438); }
      else if (number === 25) { point(1, near); wall(near + 155, 0, 32, 350); }
      else if (number === 142 || number === 43) { point(1, 298); wall(350, -245, 32, 260); }
      else { point(1, number === 54 ? near : 288, number === 150 ? 222 : 110); wall(number === 147 ? 390 : 144, 0, 30, 130); }
      break;
    case 'BANK': point(1, 495); wall(247, -192, 414, 32); break;
    case 'CROSS': point(1, 318, -154); break;
    case 'MOVE': if (close) point(1, near + 3); break;
    // Leave enough of the *original* shot range to reach the sender again.
    case 'SHOT': point(1, number === 148 ? near : 270); break;
    case 'MEDIC': case 'CLEANSE': case 'GUARD': case 'CHEER': case 'HASTE':
      point(1, 385); point(2, 140, -115);
      if (entries[3]) point(3, 156, 109);
      break;
  }
  if (entries[1].pattern === 'melee') point(1, near);
  for (const [i, actor] of g.participants.entries()) {
    const { x, y } = entries[i];
    actor.pos = new world.Vec2(x, y);
    actor.lastPos = new world.Vec2(x, y);
    if (actor.team === 2) actor.lastAimDir = new world.Vec2(-1, 0);
  }
  if (preset === 'WOUND') p.hp = p.maxHp * .55;
  const [,, a, b] = g.participants;
  if (preset === 'CLEANSE' || preset === 'MEDIC' || preset === 'GUARD') {
    a.hp = a.maxHp * .4;
    if (b) b.hp = b.maxHp * .73;
  }
  if (preset === 'CLEANSE') world.BRRework.applySlow(a, .6, 720, enemy);
  if (preset === 'MEDIC') { a.stunned = 360; p.hp = p.maxHp * .87; }
  g.refreshAliveCache();
  g.rebuildSpatialGrid();
}
