import {LEGENDARY} from '../../../content/src/legendary-config.js';

const rule = LEGENDARY.giant;

// The life-scoped potion is separate from the permanent GIANT augment.
export function giantEffect(p) {
  const effect = p.legendary;
  return effect?.kind === 'giant' && effect.phase === 'active' &&
    effect.life === p.lifeSeq && effect.normalRadius > 0 ? effect : null;
}

export function normalRadius(p) {
  return giantEffect(p)?.normalRadius ?? p.radius;
}

// Legacy hazards test the centre for ordinary actors. A giant's enlarged
// hurt circle must be hittable at the edge without changing other kits.
export function giantHurtRadius(p) {
  return giantEffect(p) ? p.radius : 0;
}

export function canGrow(r, g, p) {
  // Movement uses the outer arena, never the shrinking damage ring.
  const pad = rule.radius + 4;
  const fits = r.brArenaRect(g) ? r.brArenaContains(g, p.pos, pad)
    : p.pos.dist(g.center) <= g.worldRadius - pad;
  return fits && !g.checkWallCollision(p.pos, rule.radius);
}

function updateSearchBounds(r, g) {
  let largest = 38;
  for (const p of g.participants) if (p.alive) largest = Math.max(largest, p.radius);
  g.maxBodyRadius = largest;
  g.farmPickupSearchRadius = Math.max(100, largest + r.BR_COLLECTIBLE_RULES.pickupExtra);
}

function changeBody(r, g, p, radius, maxHp) {
  const fraction = p.alive ? Math.min(1, Math.max(0, p.hp / p.maxHp)) : 0;
  p.radius = radius;
  p.maxHp = maxHp;
  p.hp = maxHp * fraction;
  updateSearchBounds(r, g);
}

export function startGiant(r, g, p) {
  const effect = p.legendary;
  effect.normalRadius = p.radius;
  effect.normalMaxHp = p.maxHp;
  changeBody(r, g, p, rule.radius, Math.max(rule.hp, p.maxHp));
}

export function endGiant(r, g, p) {
  const effect = giantEffect(p);
  if (!effect) return;
  changeBody(r, g, p, effect.normalRadius, effect.normalMaxHp);
  if (p.rw?.shields.length) limitShields(p);
}

export function limitShields(p) {
  const s = p.rw;
  let excess = Math.max(0, s.shields.reduce((n, a) => n + a.amount, 0) - p.maxHp * .60);
  for (const a of s.shields) {
    const take = Math.min(excess, a.amount);
    a.amount -= take;
    excess -= take;
    if (excess <= 0) break;
  }
  s.shields = s.shields.filter(a => a.amount > 0);
  return s.shields.reduce((n, a) => n + a.amount, 0);
}

// Reach includes the short step. The strike and guide each deduct that same
// step once, after the kit's own range multiplier. WIDE adds only its delta.
export function basicReach(radius, bonus, mods, giant) {
  const wide = Number(mods.basicRange || 1);
  return giant ? radius + 2 * bonus + (giant.normalRadius + bonus) * (wide - 1)
    : (radius + bonus) * wide;
}

export function basicSizeScale(mods, giant) {
  return Number(mods.basicSize || 1) + (giant ? 1 : 0);
}

// Keep the entire enlarged projectile in the transform's clear body circle
// at birth. This also protects multi-shot side muzzles near thin barriers.
export function basicMuzzle(radius, size, giant) {
  return giant ? Math.max(0, Math.min(radius * .7, radius - size)) : radius * .7;
}

// Read the next basic's transient corrections without consuming a charge,
// advancing the combo or mutating the cached progression modifiers.
export function giantPreview(r, p) {
  const giant = giantEffect(p);
  if (!giant) return null;
  const state = p.rw?.rework360, tick = r.game.frame;
  const hammer = state?.hammer?.count === 2 && state.hammer.end > tick;
  const rangeScale = p.rw?.gates360?.end > tick ? 2 : hammer ? 1.35 : 1;
  const sizeScale = state?.crayon === 2 ? 1.5 : 1;
  const haste = r.brCooldownRate(p, 'attack');
  return {normalRadius: giant.normalRadius, rangeScale, sizeScale, haste};
}
