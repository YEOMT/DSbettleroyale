import {
  applyCommand, assembleWorld, createParticipant, createRuleContext, destroyWorld,
  FIXED_DT_MS, getStaticState, getVisibleState, stepWorld
} from '../index.js';
import { modes, place, presets, targets } from './presets.js';

const RIGHT = { x: 1, y: 0 }, STILL = { x: 0, y: 0 };
const RESPAWN = 90;
const vector = (v, fallback) => Number.isFinite(v?.x) && Number.isFinite(v?.y) ? { x: v.x, y: v.y } : fallback;
const power = v => Number.isFinite(v) ? Math.max(.18, Math.min(1, v)) : 1;
const shield = p => p.rw?.shields.reduce((sum, s) => sum + s.amount, 0) || 0;

function startLife(entry, p, frame) {
  entry.fire = frame + (entry.pattern === 'assist' ? 12 : 60);
  entry.walk = frame + (entry.cross ? 42 : 0);
  entry.sign = 1;
  entry.warning = '';
  entry.alternate = false;
  entry.hp = p.hp;
  entry.shield = 0;
}

function release(world) {
  destroyWorld(world);
  const g = world.game;
  g.refreshAliveCache();
  g.rebuildSpatialGrid();
  g.spatialGrid.clear();
  for (const key of ['bodyMovedParticipants', 'swings', 'studentFx', 'retiredShots', 'pendingDashContacts']) g[key].length = 0;
}

function submit(world, actor, command, seq) {
  return applyCommand(world, {
    ...command, seq, playerId: actor.remoteId, lifeSeq: actor.lifeSeq,
    clientTick: world.game.frame
  });
}

// Targets never write their own transforms, cooldowns or damage. A blocked or
// mistimed action is simply missed, as it would be for a real participant.
function drive(world, p, entry, preset, nextSeq) {
  const { pattern } = entry;
  if (pattern === 'static' || !p.alive) return;
  const g = world.game, now = g.frame;
  if (world.BRRework.isTimeFrozen(g, p)) { entry.fire++; entry.walk++; return; }
  const assist = pattern === 'assist';
  const guard = preset === 'GUARD' && !assist;
  const target = assist ? world.byId.get('enemy1') : guard ?
    world.byId.get(entry.alternate ? 'ally2' : 'ally1') : world.byId.get('self');
  const aim = target.pos.sub(p.pos).norm();
  let move = STILL;
  if (pattern === 'patrol' || (assist && preset === 'HASTE')) {
    const span = entry.cross ? 154 : assist ? 85 : 125;
    const end = (entry.cross ? 0 : entry.y) + span * entry.sign;
    if ((end - p.pos.y) * entry.sign <= 3) {
      entry.sign *= -1;
      entry.walk = now + 32;
    }
    if (now >= entry.walk) move = new world.Vec2(entry.x - p.pos.x, end - p.pos.y).norm();
  } else if (pattern === 'melee' && p.pos.dist(target.pos) > p.radius + target.radius + 12) move = aim;
  submit(world, p, { type: 'INPUT', move, aim }, nextSeq());
  if (pattern === 'patrol') return;
  const ready = p.basicCooldown <= 1 && now >= entry.fire;
  entry.warning = !assist && !ready && now >= entry.fire - 42 ? pattern : '';
  if (ready && target.alive) {
    submit(world, p, { type: 'ACTION', kind: 'attack', aim }, nextSeq());
    if (guard) entry.alternate = !entry.alternate;
    entry.fire = now + (assist ? 1 : 120);
  }
}

function respawn(world, entries, i) {
  const g = world.game, entry = entries[i], old = g.participants[i];
  const p = createParticipant(world, entry, i);
  p.lifeSeq = old.lifeSeq + 1;
  world.brProgression.init(p);
  p.pos = g.findSafePointNear(new world.Vec2(entry.x, entry.y), 350, p.radius + 4, g.aliveRealPlayers)
    || g.findSafeMapPoint(400, 1000, p.radius + 8);
  p.lastPos = new world.Vec2(p.pos.x, p.pos.y);
  world.byId.set(p.remoteId, p);
  g.participants[i] = p;
  delete world.session.inputs[p.remoteId];
  world.inputPending.delete(p.remoteId);
  world.actionPending.delete(p.remoteId);
  world.lastInputAt.delete(p.remoteId);
  g.refreshAliveCache();
  g.rebuildSpatialGrid();
  startLife(entry, p, g.frame);
}

export function createPractice(abilityId, mode = 'recommended', seed = 1) {
  if (!presets.has(abilityId)) throw Error('INVALID_ABILITY');
  if (!modes.includes(mode)) throw Error('INVALID_PRACTICE_MODE');
  const [preset, hint] = presets.get(abilityId);
  const entries = [{ id: 'self', name: '나', abilityId, team: 1 }, ...targets(preset, mode)];
  entries[1].cross = preset === 'CROSS';
  const events = [];
  let world, layout, seq = 0;
  const nextSeq = () => ++seq;
  function emit(event) {
    if (event.type === 'TRACE') return;
    if (events.length >= 160) events.shift();
    events.push(event);
  }
  function initialize(previous) {
    const tick = previous?.game.frame || 0;
    const lives = previous?.game.participants.map(p => p.lifeSeq + 1);
    const eventSequence = previous?.eventSequence || 0;
    if (previous) release(previous);
    events.length = 0;
    const room = createRuleContext({
      mode: 'team', mapIndex: 0, matchId: 'practice', seed: String(seed),
      gauntletEnabled: false, legendaryEnabled: false, quizBank: [], eventSink: emit
    });
    room.practice = true;
    world = assembleWorld(room, entries, emit);
    world.timeMs = tick * FIXED_DT_MS;
    world.game.frame = tick;
    world.eventSequence = eventSequence;
    for (const [i, p] of world.game.participants.entries()) {
      if (lives) { p.lifeSeq = lives[i]; world.brProgression.init(p); }
    }
    place(world, entries, preset);
    for (const [i, p] of world.game.participants.entries()) startLife(entries[i], p, tick);
    layout = getStaticState(world);
  }
  initialize();
  function act(data) {
    const p = world.byId.get('self');
    if (!p?.alive) return { accepted: false, reason: 'INACTIVE' };
    return submit(world, p, data, nextSeq());
  }
  return {
    get world() { return world; },
    input({ move, aim, aimPower, skillHeld, steer } = {}) {
      return act({ type: 'INPUT', move: vector(move, STILL), aim: vector(aim, RIGHT), aimPower: power(aimPower),
        skillHeld: skillHeld === true, steer: typeof steer?.castId === 'string' ? { castId: steer.castId } : undefined });
    },
    command({ kind, aim, rawAim, aimPower, assist, castId, skillPhase } = {}) {
      if (kind !== 'attack' && kind !== 'skill') return { accepted: false, reason: 'INVALID_ACTION' };
      const help = ['tap', 'drag'].includes(assist?.mode) ? { mode: assist.mode, id: assist.id, life: assist.life } : undefined;
      return act({ type: 'ACTION', kind, aim: vector(aim, RIGHT), rawAim: vector(rawAim),
        assist: help, aimPower: power(aimPower), castId: typeof castId === 'string' ? castId : '', skillPhase });
    },
    step() {
      const g = world.game;
      for (let i = 1; i < entries.length; i++) drive(world, g.participants[i], entries[i], preset, nextSeq);
      stepWorld(world);
      for (const [i, p] of g.participants.entries()) {
        const entry = entries[i], current = shield(p);
        if (p.hp !== entry.hp || current !== entry.shield) {
          emit({ type: 'PRACTICE_CHANGE', serverTick: g.frame, eventId: 'practice:' + (++world.eventSequence),
            data: { targetId: p.remoteId, lifeSeq: p.lifeSeq, x: p.pos.x, y: p.pos.y, hp: p.hp - entry.hp, shield: current - entry.shield } });
          entry.hp = p.hp;
          entry.shield = current;
        }
        if (p.alive || g.frame - p.deathFrame < RESPAWN) continue;
        if (!i) { initialize(world); return; }
        respawn(world, entries, i);
      }
    },
    view() {
      const state = getVisibleState(world, 'self');
      for (const a of state.actors) {
        a.shield = a.rw.shield;
        const entry = entries.find(e => e.id === a.id);
        if (entry?.warning && a.alive) a.warning = entry.warning;
      }
      return { ...state, static: layout, events: events.splice(0), matchId: world.matchId, preset, hint,
        patrol: entries[1].pattern === 'patrol' && entries[1].cross ? { x: entries[1].x, y: -154, dx: 0, dy: 308 } : undefined };
    },
    dispose() { release(world); events.length = 0; }
  };
}
