import {wallFeedback} from './heavy-feedback.js';

// All clocks here are authoritative simulation frames, including the last
// already accepted punch that may outlive the supply.
import {LEGENDARY} from '../../../content/src/legendary-config.js';
const {windup:WINDUP,travel:TRAVEL,step:STEP,interval:INTERVAL,damage:DAMAGE}=LEGENDARY.gauntlet;
const EPS = 1e-8;

export function hasGauntlet(p, tick) {
  const b = p?.legendary;
  return b?.kind === 'gauntlet' && b.phase === 'active' && p.alive && p.lifeSeq === b.life && (tick < b.end || !!b.punch);
}

export function gauntletState(p, tick) {
  if (!hasGauntlet(p, tick)) return null;
  const {end, charges, ready, shield, punch} = p.legendary;
  const phase = !punch ? 'idle' : tick < punch.start + WINDUP ? 'windup' : 'dash';
  return {end, charges, ready, phase, shield:tick < end ? shield : 0,
    start:punch?.start ?? 0, dx:punch?.dir.x ?? 0, dy:punch?.dir.y ?? 0,
    phaseEnd:punch ? punch.start + WINDUP + (phase === 'dash' ? TRAVEL : 0) : end};
}

// An input queued for one weapon must never fire through the other. Resolve
// discarded sequences without crediting them as executed attacks or skills.
export function discardActions(r, p) {
  r.actionPending?.delete(p.remoteId);
  p.pendingAttack = p.pendingSkill = null;
  const input = r.session.inputs[p.remoteId];
  for (const key of ['Attack', 'Skill']) {
    const seq = Math.max(p['lastRemote'+key] || 0, p['received'+key+'Seq'] || 0);
    p['lastRemote'+key] = seq;
    p['resolved'+key+'Seq'] = Math.max(p['resolved'+key+'Seq'] || 0, seq);
  }
  if (input) {
    input.skillHeld = false;
    input.steer = input.attack = input.skill = null;
  }
}

export function interruptWindup(r, g, p) {
  const R = r.BRRework, s = R.state(p);
  R.cancelHeld360?.(p, g, 'gauntlet');
  R.end(s.channel, 'gauntlet');
  // Stop interruptible windups. A released projectile, trap, zone or mark
  // retains its own lifetime even if its owner picks up a different weapon.
  for (const e of R.world(g).entities) {
    if (e.ctx.owner === p && e.kind === 'scheduled' && e.cancelOnStun) R.end(e, 'gauntlet');
  }
}

export function startGauntlet(r, g, p, dir) {
  const b = p.legendary;
  if (b.charges == null) {
    const existing = r.BRRework.state(p).shields.reduce((sum,x)=>sum+x.amount,0);
    b.shield = Math.max(0, Math.min(LEGENDARY.gauntlet.shield, p.maxHp*.60-existing));
    b.charges = LEGENDARY.gauntlet.charges;
  }
  const ctx = r.BRRework.context(p, g, dir);
  ctx.gauntlet = true;
  ctx.actionKind = 'attack';
  ctx.damageMult = 1;
  ctx.run = {damage:1, wangguiPower:1, control:1, controlTier:0};
  const punch = {start:g.frame, dir, ctx, wall:null,
    contact(game, from, to) { resolvePunch(r, game, p, punch, from, to); }};
  b.punch = punch;
  b.charges--;
  b.ready = g.frame + INTERVAL;
  p.lastAimDir = dir;
  r.brRevealSmoke(p, g, 60, 'attack');
  return true;
}

function finish(r, g, p, punch) {
  const b = p.legendary;
  if (b?.punch !== punch) return;
  b.punch = null;
  if (!b.charges || g.frame >= b.end) p.legendary = null;
}

function interrupted(r, g, p, punch) {
  const s = p.rw;
  return !p.alive || p.legendary?.punch !== punch || p.lifeSeq !== punch.ctx.ownerLifeSeq ||
    p.stunned > 0 || punch.canceled || (s.force && !s.force.dead) ||
    (s.lock?.end > g.frame && (s.lock.move || s.lock.attack)) ||
    (p.warpSeq || 0) !== punch.ctx.warpSeq || !r.BRRework.validContext(punch.ctx);
}

function firstWall(r, g, p, from, to, dir) {
  const walls = r.brHostBodyWalls(g);
  const wall = r.combatTraceWalls(from, to, p.radius, walls);
  // Gauntlet is SOLO-only. Use the same body margin as ordinary dashes.
  const x = from.x - g.center.x, y = from.y - g.center.y;
  const edge = g.worldRadius - p.radius - 4, dot = x * dir.x + y * dir.y;
  const t = Math.max(0, Math.sqrt(Math.max(0, dot * dot + edge * edge - x * x - y * y)) - dot) / STEP;
  if (t > 1 || (wall && wall.t <= t)) return wall;
  return {t, nx:-(x + dir.x * t * STEP)/edge, ny:-(y + dir.y * t * STEP)/edge};
}

export function stepGauntlet(r, g, p) {
  const b = p.legendary, punch = b.punch;
  if (!punch) return false;
  if (interrupted(r, g, p, punch)) {
    finish(r, g, p, punch);
    return false;
  }
  p.vel = new r.Vec2(0, 0);
  p.playerDashContactFrame = g.frame;
  if (g.frame < punch.start + WINDUP) return true;
  const from = p.pos, to = from.add(punch.dir.mult(STEP));
  punch.wall = firstWall(r, g, p, from, to, punch.dir);
  const limit = punch.wall ? Math.max(0, punch.wall.t - EPS) : 1;
  p.pos = from.add(punch.dir.mult(STEP * limit));
  // Compare relative motion on the same full-frame clock as moving targets.
  // The wall TOI truncates the valid contact interval, not target velocities.
  if (g.deferDashContacts) g.pendingDashContacts.push({p, dash:punch, from, to});
  else p.resolvePlayerDashStep(g, punch, from, to);
  return true;
}

function resolvePunch(r, g, p, punch, from, to) {
  if (interrupted(r, g, p, punch)) return finish(r, g, p, punch);
  const {ctx, dir, wall} = punch, R = r.BRRework;
  let target, first;
  for (const q of g.participants) {
    // Spawn protection prevents damage, not physical contact. Skipping this
    // body would let ordinary separation push the dash off its locked axis.
    if (q === p || !q.alive || q.id === 999 || (p.team && p.team === q.team) ||
        q.combatPreviousLife !== q.lifeSeq) continue;
    const h = r.brDashTouchTime(from, to, q, p.radius, true, true);
    if (!h || (wall && h.t >= wall.t - EPS) ||
        (first && (h.t > first.t + EPS || (Math.abs(h.t - first.t) <= EPS && q.id >= target.id)))) continue;
    if (r.combatTraceWalls(h, {x:h.targetX,y:h.targetY}, 0, r.brHostBodyWalls(g))) continue;
    target = q;
    first = h;
  }
  if (target) {
    p.pos = from.add(dir.mult(STEP * Math.max(0, first.t - EPS)));
    if (!R.hostile(ctx, target)) return finish(r, g, p, punch);
    const life = target.lifeSeq;
    const loss = target.takeDamage(DAMAGE, p, false, dir, {
      style:'gauntlet-punch', attackKind:'gauntlet-punch', actionKind:'attack',
      ctx, meleeContact:true, scaled:true, wangguiPower:1, returnSupply:1
    });
    if (loss > 0 && target.alive && target.lifeSeq === life) {
      R.applyStun(ctx, target, LEGENDARY.gauntlet.stun, LEGENDARY.gauntlet.stun);
      R.impulse(ctx, target, dir, LEGENDARY.gauntlet.force, {wallDamage:0});
    }
  } else if (wall) {
    wallFeedback(g, p, {ctx, x:dir.x * STEP, y:dir.y * STEP}, wall);
  } else if (g.frame < punch.start + WINDUP + TRAVEL - 1) return;
  finish(r, g, p, punch);
}
