import assert from 'node:assert/strict';
import test from 'node:test';
import { manifest } from '../../packages/content/src/manifest.js';
import { createPractice } from '../../packages/engine/src/practice/index.js';
import { presets } from '../../packages/engine/src/practice/presets.js';

const right = { x: 1, y: 0 };
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-5, x + ' vs ' + y);
const numbers = values => values.map(x => Number(x.toFixed(2))).join('/');

test('P03 exactly 91 active IDs, no aliases, no assignments from the caller', () => {
  assert.equal(presets.size, 91);
  assert.deepEqual([...presets.keys()].sort(), manifest.roster.map(m => m.id).sort());
  assert.equal(new Set([...presets.values()].map(([key]) => key)).size, 18);
  for (const id of ['emoji-048', 'emoji-999', '', 'toString']) assert.throws(() => createPractice(id), /INVALID_ABILITY/);
  assert.throws(() => createPractice('emoji-025', 'bot'), /INVALID_PRACTICE_MODE/);
});

// Drive the real controls with the same fixed step as the Worker. The basic
// probe uses the fixed variant so the aim and hit do not depend on patrol phase.
function basic(id) {
  const a = createPractice(id, 'static');
  const w = a.world, [p, e] = w.game.participants;
  const walk = move => { a.input({ move }); a.step(); };
  if (id === 'emoji-029') { // Take the path around the physical wall.
    for (let i = 0; i < 170; i++) walk(i < 68 ? { x: 0, y: 1 } : right);
  }
  if (w.brRunBasicProfile(p.ability).close) {
    for (let i = 0; i < 180 && p.pos.dist(e.pos) > p.radius + e.radius + 28; i++) walk(e.pos.sub(p.pos).norm());
  }
  const aim = e.pos.sub(p.pos).norm();
  a.input({ aim });
  assert.ok(a.command({ kind: 'attack', aim }).accepted);
  for (let i = 0; i < 155 && !p.damageDealt; i++) a.step();
  assert.ok(p.firedAttackSeq && p.damageDealt > 0 && e.hp < e.maxHp, 'basic must deal actual damage to the intended dummy');
  const damage = p.damageDealt;
  a.dispose();
  assert.ok(w.disposed && !w.byId.size && !w.game.participants.length);
  return damage;
}

function skill(m, n) {
  const a = createPractice(m.id), w = a.world, g = w.game;
  const [p, e, b, c] = g.participants;
  const before = a.view();
  assert.ok(before.hint && before.self.aimProfiles.skill && before.self.aimProfiles.attack);
  assert.ok(g.participants.length >= 2 && g.participants.length <= 4);
  for (const x of g.participants) for (const y of g.participants) {
    if (x !== y) assert.ok(x.pos.dist(y.pos) >= x.radius + y.radius, 'unintended initial contact');
  }
  for (const k of ['maxHp', 'radius', 'speed', 'damageMult']) assert.equal(p[k], m[k], k);
  assert.equal(p.run.level, 1);
  assert.equal(p.modeHpMultiplier, 1);
  assert.equal(p.run.xp, 0);
  assert.equal(p.skillUsesLeft, -1);
  assert.equal(p.cooldown, 0);
  const events = [], output = w.eventSink;
  w.eventSink = event => { events.push(event); output(event); };
  const hp = g.participants.map(q => q.hp), start = e.pos.x;
  const cast = (opts = {}) => assert.ok(a.command({ kind: 'skill', ...opts }).accepted);
  const hold = n === 152 || n === 155;
  if (n === 92) for (let i = 0; i < 36; i++) a.step();
  if (n === 36) {
    a.command({ kind: 'attack' });
    for (let i = 0; i < 30; i++) a.step();
    assert.equal(p.rw.markedTarget.p, e);
  }
  const prior = p.damageDealt;
  const target = [1, 4, 10, 14, 29, 39].includes(n);
  const aimPower = n === 38 ? .53 : target ? (p.pos.dist(e.pos) / w.BRRework.defs[m.id].skill.range - .18) / .82 : 1;
  cast({ aim: n === 45 ? { x: 1, y: -.65 } : right, aimPower, skillPhase: hold ? 'PRESS' : undefined });
  let stun = 0, slow = false, mark = 0, maxShield = 0, minHp = p.hp, recast = false, guard = 0;
  const buffs = new Set(), kinds = new Set(), loss = [], origin = e.pos.x;
  for (let i = 0; i < 220; i++) {
    if (hold && i < 85 && i % 4 === 0) a.input({ skillHeld: true });
    if (hold && i === 85) cast({ skillPhase: 'RELEASE' });
    if (n === 156 && i === 5) cast({ castId: a.view().self.rw.recast.id });
    const priorHp = e.hp;
    a.step();
    if (e.hp < priorHp) loss.push(i);
    stun = Math.max(stun, e.stunned);
    minHp = Math.min(minHp, p.hp);
    mark = Math.max(mark, e.rw?.marks[0]?.charges || 0);
    for (const row of p.rw?.buffs || []) buffs.add(row.kind);
    for (const row of g.rw?.entities || []) kinds.add(row.kind);
    if (e.rw?.buffs.some(x => x.kind === 'slow')) slow = true;
    if (p.rw?.recast) recast = true;
    maxShield = Math.max(maxShield, p.rw?.shields[0]?.amount || 0);
    if (p.teamGuardFrames > 0) guard = Math.max(guard, p.teamGuardStrength);
    if (n === 92 && i === 120) assert.equal(p.hp, hp[0], 'first shot parried');
    if (i === 3) {
      if (n === 98) assert.equal(b.rw.buffs.some(x => x.kind === 'slow'), false);
      if (n === 99) assert.equal(b.stunned, 0);
      if (n === 101 || n === 105) {
        assert.ok(w.BRRework.cooldownRate(b, 'attack') > 1);
        assert.equal(w.BRRework.cooldownRate(b, 'skill') > 1, n === 101);
      }
      if (n === 102) assert.ok(b.rw.shields.length && c.rw.shields.length && !p.rw.shields.length);
    }
    if ([8, 35, 146, 148].includes(n) && i === 6) assert.ok(a.command({ kind: 'attack' }).accepted);
    if (n === 52 && i === 110) assert.equal(p.hp, hp[0]);
    if (n === 154 && i === 65) assert.equal(a.view().actors[1].rw.frozen, true);
  }
  assert.ok(p.firedSkillSeq, 'skill input not executed');
  const shots = events.filter(ev => ev.type === 'SHOT_SPAWN' && ev.data.owner === 'self' && ev.data.kind === 'projectile' && ev.data.actionKind !== 'attack');
  const hit = p.damageDealt - prior;
  if (![37, 52, 54, 70, 98, 99, 101, 102, 105, 139, 141, 142, 145, 147, 149, 150, 151, 154, 157].includes(n)) {
    assert.ok(hit > 0, 'no attributable skill/follow-up damage');
  }
  if ([1, 2, 24, 26, 30, 40, 42, 56, 85, 94, 110, 112, 114, 133, 148].includes(n)) assert.ok(stun, 'no stun');
  if ([0, 19, 34, 47, 113, 140, 142, 150].includes(n)) assert.equal(stun, 0);
  if ([0, 6, 7, 10, 14, 22, 31, 41, 77, 94, 113, 122, 128, 132, 144, 152].includes(n)) assert.ok(loss.length >= 2, 'expected multiple impacts or DoT');
  if ([19, 26, 30, 34, 41, 112, 121, 133, 137, 152, 155, 158].includes(n)) assert.ok([e, b, c].every(q => q.hp < q.maxHp), 'expected three targets');
  if ([23, 47, 110].includes(n)) assert.ok(e.hp < hp[1] && b.hp === hp[2] && c.hp === hp[3], 'first target only');
  if ([4, 27, 38, 39, 72, 131, 147, 156].includes(n)) assert.ok(recast);
  if ([4, 38].includes(n)) assert.ok(!e.alive && p.kills === 1 && w.byId.get('enemy1').lifeSeq === 1);
  if ([44, 94, 151].includes(n)) assert.ok(slow);
  if ([28, 92, 153].includes(n)) assert.ok(events.some(v => v.type === 'SHOT_TURN' && v.data.returned));
  if (n === 92) assert.ok(p.hp < hp[0], 'second shot after parry must hit');
  if (n === 28 || n === 153) assert.equal(p.hp, hp[0]);
  if ([37, 139, 146].includes(n)) assert.ok(p.hp > hp[0] && p.hp <= p.maxHp);
  if ([54, 142, 147, 150].includes(n)) assert.ok(p.pos.x > 40 && e.hp === hp[1] && e.pos.x === start);
  if ([145, 149, 157].includes(n)) assert.ok(buffs.has('moveHaste'));
  if ([35, 70, 145, 148, 157].includes(n)) assert.ok(buffs.has('basicHaste'));
  if (n === 110) assert.ok(buffs.has('damageReduction'));
  if (n === 112 || n === 114) near(guard, .2);
  for (const [ability, kind] of [[6,'orbit'], [12,'turret'], [14,'poison'], [45,'projectile'], [126,'pin-trap'], [132,'beam'], [141,'decoy'], [142,'grapple'], [143,'ring-wall'], [144,'mushroom'], [153,'mirror']]) {
    if (n === ability) assert.ok(kinds.has(kind), kind);
  }
  const counts = { 3:14, 20:12, 23:1, 24:3, 36:3, 41:5, 63:5, 66:2, 74:1, 75:9, 85:4, 94:4, 131:5, 140:12, 158:1 };
  if (n in counts) assert.equal(shots.length, counts[n], 'skill projectile count');
  if (n === 2) assert.ok(e.pos.x < origin);
  if (n === 8) assert.ok(buffs.has('ghost') && buffs.has('ambush') && !p.invisible && p.rw.lastBasic.mult > 1);
  if (n === 13) { near(minHp, hp[0] * .85); near(p.hp - minHp, Math.min(hit * .4, p.maxHp * .25)); }
  if (n === 25) assert.equal(events.filter(ev => ev.data?.style === 'heavy-wall').length, 1);
  if (n === 29) assert.ok(p.pos.x > g.walls[0].x);
  if (n === 33 || n === 47) assert.ok(e.pos.x > start + 50);
  if (n === 35) assert.ok(buffs.has('chainsaw') && loss.length > 1);
  if (n === 36) assert.equal(b.hp, hp[2]);
  if (n === 52) assert.ok(p.hp < hp[0], 'must take damage again after expiry');
  if (n === 87) assert.equal(mark, 3);
  if (n === 89) assert.ok(p.cooldown < p.skillCooldownMax / 2 && loss.length === 1);
  if (n === 98 || n === 99) assert.ok(b.hp > hp[2] && e.hp === hp[1]);
  if (n === 99) assert.ok(p.hp > hp[0] && c.hp === hp[3]);
  if (n === 101 || n === 105) assert.ok(b.damageDealt && e.hp < hp[1]);
  if (n === 127) assert.ok(buffs.has('rollerKick'));
  if (n === 133) assert.equal(maxShield, 66);
  if (n === 141) assert.ok(p.pos.x > 100 && !p.invisible && p.kills === 0);
  if (n === 146) assert.ok(p.rw.lastBasic.mult > 1);
  if (n === 148) assert.ok(maxShield > 0);
  if (n === 154) assert.ok(!g.timeStop360 && e.pos.y !== 0);
  if (n === 156) assert.deepEqual(loss, [185]);
  if (n === 157) near(p.hp / p.maxHp, .64);
  const result = [before.preset, Number(hit.toFixed(2)), numbers(g.participants.map((q, i) => q.hp - hp[i])), Math.round(p.pos.x), stun, maxShield, shots.length];
  a.dispose();
  assert.ok(w.disposed && !w.actionPending.size && !g.projectiles.length && !g.rw);
  const reset = createPractice(m.id);
  assert.deepEqual(reset.view(), before);
  reset.dispose();
  return result;
}

for (const m of manifest.roster) test('P03 ' + m.id + ' basic, actual effect, disposal and fresh state', () => {
  const hit = basic(m.id);
  const data = skill(m, Number(m.id.slice(-3)));
  if (process.env.DSBR_PRACTICE_REPORT) console.log('P03DATA', JSON.stringify([m.id, Number(hit.toFixed(2)), ...data]));
});
