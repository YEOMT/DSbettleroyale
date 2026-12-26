import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, destroyWorld } from '../../packages/engine/src/index.js';
import { createPractice } from '../../packages/engine/src/practice/index.js';

const right = { x: 1, y: 0 }, back = { x: -1, y: 0 }, down = { x: 0, y: 1 };
const near = (a, b) => assert.ok(Math.abs(a - b) < .001, a + ' vs ' + b);
function room(t, n, mode, seed) {
  const arena = createPractice('emoji-' + String(n).padStart(3, '0'), mode, seed);
  t.after(() => arena.dispose());
  const w = arena.world, g = w.game, [self, enemy, second, third] = g.participants;
  const run = (ticks, input) => {
    for (let frame = 0; frame < ticks; frame++) {
      if (input && !(frame % 4)) arena.input(input);
      arena.step();
    }
  };
  const command = data => assert.ok(arena.command(data).accepted);
  const skill = (args = {}) => command({ kind: 'skill', ...args });
  const recast = (args = {}) => skill({ castId: w.BRRework.wirePlayer(self, g).recast.id, ...args });
  return { arena, w, g, self, enemy, second, third, run, command, skill, recast };
}

for (const id of [4, 38]) test('P04 ' + id + ' direct kill preserves recast through actual respawn, never granted on a miss', t => {
  const { arena, self, enemy, second, skill, recast, run } = room(t, id);
  skill({ aimPower: id === 4 ? .35 : .53 });
  run(2);
  assert.ok(!enemy.alive && self.kills === 1 && self.rw.recast);
  const oldId = self.rw.recast.ctx.castId;
  run(90);
  assert.equal(arena.world.byId.get('enemy1').lifeSeq, 1);
  assert.equal(self.rw.recast.ctx.castId, oldId);
  const aim = second.pos.sub(self.pos);
  recast({ aim: aim.norm(), aimPower: (aim.mag() / (id === 4 ? 680 : 520) - .18) / .82 });
  run(2);
  assert.ok(second.hp < second.maxHp && second.alive && !self.rw.recast && self.cooldown > 0);
  const miss = room(t, id);
  miss.skill({ aim: back });
  miss.run(5);
  assert.ok(!miss.self.rw.recast && miss.self.cooldown > 0 && miss.enemy.alive);
});

test('P04 131 exactly three aimed volleys, 132 live steer and restoration of controls', t => {
  const q = room(t, 131);
  const shots = () => q.arena.view().events.filter(e => e.type === 'SHOT_SPAWN' && e.data.kind === 'projectile').map(e => e.data);
  q.skill(); q.run(32);
  const first = shots();
  assert.ok(first.length === 5 && first.every(s => s.dx > 0) && q.self.rw.recast.left === 2);
  q.recast({ aim: down }); q.run(32);
  const next = shots();
  assert.ok(next.length === 5 && next.every(s => s.dy > 0) && q.self.rw.recast.left === 1);
  q.recast({ aim: back }); q.run(32);
  const last = shots();
  assert.ok(last.length === 5 && last.every(s => s.dx < 0) && !q.self.rw.recast && q.self.cooldown > 0);
  const beam = room(t, 132);
  beam.skill(); beam.run(10);
  const channel = beam.arena.view().self.rw.channel;
  assert.ok(beam.enemy.hp < beam.enemy.maxHp && channel.dx > .9);
  beam.run(15, { move: right, aim: down, steer: { castId: channel.id } });
  const changed = beam.arena.view().self.rw;
  assert.ok(changed.channel.dy > .2 && changed.locks.move && changed.locks.attack && beam.self.pos.x === 0);
  beam.run(135);
  assert.ok(!beam.self.rw.channel);
  beam.command({ kind: 'attack' }); beam.run(12, { move: right });
  assert.ok(beam.self.pos.x > 1 && beam.self.firedAttackSeq);
});

test('P04 147 return, blocked path, wrong cast id and elapsed window', t => {
  for (const mode of ['return', 'blocked', 'expired']) {
    const a = room(t, 147);
    a.skill(); a.run(25);
    const x = a.self.pos.x;
    assert.ok(x > 150 && a.self.rw.recast);
    a.skill({ castId: 'not-current' }); a.run(1);
    near(a.self.pos.x, x);
    if (mode === 'blocked') {
      a.g.walls.push(Object.assign(new a.w.Wall(100, 0, 20, 300), { spinSpeed: 0 }));
    }
    if (mode === 'expired') a.run(180);
    else { a.recast(); a.run(1); }
    assert.ok(!a.self.rw.recast && a.self.cooldown > 0);
    near(a.self.pos.x, mode === 'return' ? 0 : x);
  }
});

test('P04 152 channel ticks only during hold, 155 short/full charge, release, cancel and stale input', t => {
  const channel = room(t, 152);
  channel.skill({ skillPhase: 'PRESS' }); channel.run(5, { skillHeld: true });
  const initial = channel.arena.view().self.rw.hold.range;
  channel.run(65, { skillHeld: true });
  assert.ok(channel.arena.view().self.rw.hold.range > initial);
  const hp = channel.enemy.hp;
  near(hp, channel.enemy.maxHp - 24);
  channel.skill({ skillPhase: 'RELEASE' }); channel.run(130);
  assert.ok(!channel.self.rw.held360 && !channel.arena.view().self.rw.locks.move);
  near(channel.enemy.hp, hp);
  function charge(frames, phase) {
    const a = room(t, 155);
    a.skill({ skillPhase: 'PRESS' }); a.run(frames, { skillHeld: true });
    const shape = a.arena.view().self.rw.hold;
    assert.equal(a.enemy.hp, a.enemy.maxHp);
    if (phase) a.skill({ skillPhase: phase });
    a.run(21);
    assert.ok(!a.self.rw.held360);
    return { ...shape, damage: a.enemy.maxHp - a.enemy.hp };
  }
  const short = charge(4, 'RELEASE'), full = charge(121, 'RELEASE');
  assert.ok(short.damage > 0 && full.damage > short.damage && full.range > short.range && full.width > short.width);
  assert.equal(charge(45, 'CANCEL').damage, 0);
  assert.equal(charge(8, null).damage, 0);
});

test('P04 154 freeze stays private, 156 waits for second input and uses the actual marked life', t => {
  const a = room(t, 154), b = room(t, 154);
  a.skill(); a.run(1);
  const y = a.enemy.pos.y;
  a.command({ kind: 'attack' });
  a.run(60, { move: down }); b.run(61);
  assert.ok(a.enemy.hp < a.enemy.maxHp && a.self.pos.y > 0);
  assert.ok(a.arena.view().actors[1].rw.frozen && a.enemy.pos.y === y && b.enemy.pos.y !== y);
  a.run(80);
  assert.ok(!a.g.timeStop360 && a.enemy.pos.y !== y);
  const bomb = room(t, 156);
  bomb.skill(); bomb.run(200);
  assert.ok(bomb.arena.view().self.rw.recast.indefinite && bomb.enemy.hp === bomb.enemy.maxHp);
  bomb.recast(); bomb.run(180);
  assert.equal(bomb.enemy.hp, bomb.enemy.maxHp);
  bomb.run(1);
  const hp = bomb.enemy.hp;
  assert.ok(hp < bomb.enemy.maxHp && !bomb.self.rw.recast);
  bomb.run(90); assert.equal(bomb.enemy.hp, hp);
  const orphan = room(t, 156);
  orphan.skill(); orphan.run(1); orphan.recast(); orphan.run(3);
  orphan.enemy.takeDamage(1000, orphan.self);
  orphan.run(240);
  const next = orphan.w.byId.get('enemy1');
  assert.ok(next.lifeSeq === 1 && next.hp === next.maxHp && !orphan.self.rw.mark360 && !next.rw.bombMark360);
});

test('P05 025 wall bonus once, 045 reflected speed on a real wall only', t => {
  const heavy = room(t, 25), open = room(t, 25);
  open.g.walls.length = 0;
  for (const a of [heavy, open]) { a.skill(); a.run(120); }
  const wallHits = x => x.arena.view().events.filter(ev => ev.data?.style === 'heavy-wall');
  assert.equal(wallHits(heavy).length, 1);
  assert.equal(wallHits(open).length, 0);
  assert.ok(heavy.enemy.hp < open.enemy.hp && open.enemy.hp < open.enemy.maxHp);
  const tennis = room(t, 45);
  tennis.skill({ aim: { x: 1, y: -.65 } }); tennis.run(3);
  const ball = tennis.g.rw.entities.find(x => x.kind === 'projectile');
  const speed = ball.speed;
  tennis.run(16);
  near(ball.speed, speed * 1.45);
  assert.ok(ball.dir.y > 0 && ball.tennisAccelerated);
  tennis.run(15);
  assert.ok(tennis.enemy.hp < tennis.enemy.maxHp);
});

test('P05 092 front, back and melee contacts, 153 projectile traversing the back face', t => {
  for (const mode of ['shot', 'melee']) for (const aim of [right, back]) {
    const a = room(t, 92, mode);
    a.run(35);
    assert.equal(a.arena.view().actors[1].warning, mode);
    a.skill({ aim }); a.run(90);
    assert.equal(a.enemy.hp < a.enemy.maxHp, aim === right);
    const feedback = a.arena.view().events.filter(e => e.data?.style === 'pan-contact');
    assert.equal(feedback.length, aim === right ? 1 : 0);
    assert.equal(a.self.hp < a.self.maxHp, mode === 'melee' || aim === back);
  }
  for (const reverse of [false, true]) {
    const a = room(t, 153);
    a.skill(); a.run(1);
    if (reverse) {
      // Move the shooter behind the actual surface and the student beyond it.
      a.enemy.pos.x = -120;
      a.self.pos.x = 280;
    }
    a.run(125);
    assert.equal(a.enemy.hp < a.enemy.maxHp, !reverse);
    assert.equal(a.self.hp < a.self.maxHp, reverse);
  }
});

test('P05 126 pins and 144 mushroom consume on armed contact, 151 reads voluntary movement', t => {
  for (const n of [126, 144, 151]) {
    for (const mode of ['recommended', 'static']) {
      const a = room(t, n, mode);
      a.skill(); a.run(15);
      assert.equal(a.enemy.hp, a.enemy.maxHp);
      if (n === 151) {
        a.run(24);
        assert.equal(a.arena.view().actors[1].rw.slow < 1, mode === 'recommended');
        continue;
      }
      const kind = n === 126 ? 'pin-trap' : 'mushroom';
      const count = () => a.g.rw.entities.filter(x => x.kind === kind).length;
      const before = count();
      assert.equal(before, n === 126 ? 3 : 1);
      a.run(155);
      assert.equal(count(), before - Number(mode === 'recommended'));
      assert.equal(a.enemy.hp < a.enemy.maxHp, mode === 'recommended');
      if (n === 144) assert.equal(a.g.rw.entities.some(x => x.kind === 'poison'), mode === 'recommended');
      a.run(215);
      assert.equal(count(), before - Number(mode === 'recommended'));
    }
  }
});

test('P06 five team presets restore, cleanse, protect and change live allied fire cadence', t => {
  for (const n of [98, 99, 101, 102, 105]) {
    const a = room(t, n);
    const { self, enemy, second: ally, third } = a;
    assert.ok(ally.team === self.team && enemy.team !== self.team);
    const hp = ally.hp, own = self.hp, other = third?.hp;
    if (n === 98) assert.ok(a.arena.view().actors[2].rw.slow < 1);
    if (n === 99) assert.ok(ally.stunned > 0 && hp / ally.maxHp < other / third.maxHp);
    a.skill(); a.run(2);
    if (n === 98) assert.ok(ally.hp > hp && a.arena.view().actors[2].rw.slow === 1);
    if (n === 99) assert.ok(self.hp > own && ally.hp > hp && ally.stunned <= 3 && third.hp === other);
    if (n === 102) {
      const amount = () => a.arena.view().actors[2].rw.shield;
      const full = amount();
      assert.ok(full > 0 && third.rw.shields.length && !self.rw.shields.length);
      a.run(105);
      assert.ok(amount() < full && amount() > 0 && hp === ally.hp);
      a.run(110); assert.equal(amount(), 0);
    }
    if (n === 101 || n === 105) {
      const normal = room(t, n);
      const rate = actor => a.w.BRRework.cooldownRate(actor, 'skill');
      assert.equal(rate(ally) > 1, n === 101);
      // Compare on the first walking leg, before either target pauses.
      a.run(10); normal.run(12);
      if (n === 101) assert.ok(ally.pos.y > normal.second.pos.y);
      a.run(166); normal.run(166);
      const fires = probe => probe.arena.view().events.filter(x => x.type === 'SHOT_SPAWN' && x.data.owner === 'ally1').map(x => x.serverTick);
      const accelerated = fires(a), ordinary = fires(normal);
      assert.ok(accelerated.length >= 2 && ordinary.length >= 2);
      assert.ok(accelerated[1] - accelerated[0] < ordinary[1] - ordinary[0]);
      a.run(6);
      near(rate(ally), 1); near(a.w.BRRework.cooldownRate(ally, 'attack'), 1);
    }
  }
});

test('P07 over a minute, repeated lives without XP, drops, stale commands, DOT, marks or endgame', t => {
  const { self, arena, g, w, run } = room(t, 87);
  for (let i = 0; i < 12; i++) {
    const e = w.byId.get('enemy1'), R = w.BRRework;
    const cast = R.context(self, g, right);
    R.mark(cast, e); R.dot(cast, e, { kind: 'bleed', duration: 600, damage: 10 });
    e.takeDamage(e.maxHp * 2, self);
    run(89);
    assert.equal(w.byId.get('enemy1').alive, false);
    run(1);
    const next = w.byId.get('enemy1');
    assert.ok(next !== e && next.lifeSeq === i + 1 && next.alive);
    run(225);
    assert.ok(!next.rw.marks.length && !next.rw.dots.length && next.hp === next.maxHp && !self.rw.markedTarget);
    assert.ok(!w.finished && !g.isGameOver && !g.finalPhase && !g.ring && !g.soloSupplies && !g.supplyDrop && !g.classroomAnnouncements);
    assert.ok(!g.farmBoxes.length && !g.xpBundles.length && !g.deadParticipants.length);
    assert.ok(self.run.level === 1 && !self.run.xp && !self.run.offer && !self.run.pending);
    assert.ok(g.rw.events.length <= 160 && arena.view().events.length <= 160);
  }
  assert.ok(g.frame >= 3600 && self.kills === 12 && w.byId.size === 2);
});

test('P07 Fallout death only once then a clean reset, no stale movement, queued attacks or summons', t => {
  const a = room(t, 7);
  a.arena.input({ move: down });
  a.run(18);
  assert.ok(a.self.inputNeutral && a.self.pos.y > 0);
  a.self.takeDamage(10000, a.enemy);
  const hp = a.enemy.hp;
  assert.ok(hp < a.enemy.maxHp);
  a.self.takeDamage(10000, a.enemy);
  a.run(88);
  near(a.enemy.hp, hp);
  assert.equal(a.arena.command({ kind: 'skill' }).accepted, false);
  a.run(3);
  assert.ok(a.w.disposed && a.arena.world !== a.w);
  const reset = a.arena.view();
  assert.equal(reset.self.hp, reset.self.maxHp);
  assert.equal(reset.self.lifeSeq, 1);
  assert.ok(!reset.shots.length && reset.actors.every(p => p.alive && !p.cooldown));
  const turret = room(t, 12);
  turret.skill(); turret.run(180);
  assert.ok(turret.g.rw.entities.some(e => e.kind === 'turret') && turret.enemy.hp < turret.enemy.maxHp);
  turret.arena.dispose();
  assert.ok(!turret.g.rw && !turret.w.inputPending.size);
});

test('Real 042, 070 and 087 basic chains, and fixed-seed 023, 074 and 137 criticals', t => {
  for (const id of [42, 70, 87]) {
    const a = room(t, id, 'static');
    if (id !== 42) { a.skill(); a.run(15); }
    const damage = [];
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 80 && a.self.basicCooldown > 0; j++) a.run(1);
      const before = a.enemy.hp;
      a.command({ kind: 'attack' }); a.run(30);
      damage.push(before - a.enemy.hp);
      assert.equal(a.enemy.stunned, 0);
      if (id === 87) assert.equal(a.enemy.rw.marks[0]?.charges || 0, 2 - i);
    }
    assert.ok(damage[0] > 0);
    near(damage[0], damage[1]);
    near(damage[2], id === 42 ? damage[0] * 1.6 : id === 70 ? damage[0] + 20 : damage[0]);
  }
  for (const [id, criticalSeed] of [[23, 2], [74, 6], [137, 5]]) {
    const damage = [1, criticalSeed].map(seed => {
      const a = room(t, id, 'static', seed);
      a.skill(); a.run(60);
      return a.enemy.maxHp - a.enemy.hp;
    });
    assert.ok(damage[0] > 0);
    near(damage[0] * 2, damage[1]);
  }
});

test('Practice cannot be enabled in a live createWorld configuration', () => {
  for (const drawRule of ['f-only', 's-only']) {
    assert.throws(() => createWorld(undefined, { mode: 'solo', practice: true, drawRule }, 'regular', [
      { id: 'a', name: 'A', abilityId: 'emoji-042' }
    ]), /INVALID_DRAW_ASSIGNMENT/);
  }
  const live = createWorld(undefined, { mode: 'solo', practice: true }, 'regular', [
    { id: 'a', name: 'A', abilityId: 'emoji-042' }, { id: 'b', name: 'B', abilityId: 'emoji-098' }
  ]);
  assert.ok(!live.practice && !live.game.practice && live.game.ring && live.game.farmBoxes.length);
  destroyWorld(live);
});
