// Private load-process IPC. The normal production server has no fixture routes.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {getStaticState} from '../../packages/engine/src/index.js';
import {giveLegendary} from '../../packages/engine/src/combat/legendary.js';
import {LEGENDARY} from '../../packages/content/src/legendary-config.js';

const digest=data=>createHash('sha256').update(JSON.stringify(data)).digest('hex');
let prior;
export function stability362(app,room,m){
 const w=room.world;
 if(m.type==='stability362-teams'){
  assert.equal(room.phase,'DRAFT');
  if(room.config.mode==='team-capture')room.students().forEach((member,i)=>member.team=i%room.config.teamCount+1);
  return true;
 }
 if(m.type==='stability362-start'){
  assert.ok(w && !w.finished);
  const roster=[...w.byId.values()];
  const reset=roster.every(p=>!p.combatBuff&&!p.legendary&&!p.firedLegendarySeq&&!p.pendingAttack&&!p.pendingSkill&&
   p.run.level===1&&!p.run.choices&&!(p.firedAttackSeq||p.firedSkillSeq));
  assert.ok(reset,'no inherited move, equipment, growth or attacks');
  prior=w;
  const map=getStaticState(w);
  return {reset,map:map.mapName,seed:room.matchId,hash:digest([map.mapName,map.walls,map.smokes,
   roster.map(p=>[p.ability.id,p.pos.x,p.pos.y,p.team])]),enabled:room.gauntletEnabled};
 }
 if(m.type==='stability362-equip'){
  assert.equal(room.config.mode,'solo');
  const wearer=w.game.participants[1];
  // Measure the cost of a worn glove, without conflating it with travel to
  // a random drop. The separate opportunity test plays through the real wave.
  if(room.gauntletEnabled)assert.ok(giveLegendary(w,w.game,wearer,'gauntlet'));
  return {charges:wearer.legendary?LEGENDARY.gauntlet.charges:0,instanceId:wearer.legendary?.id};
 }
 if(m.type==='stability362-charges'){
  const p=w.game.participants[1];
  return {charges:p.legendary?.charges??null,executed:p.firedLegendarySeq||0};
 }
 if(m.type==='stability362-clean'){
  assert.equal(room.phase,'LOBBY');
  const clean={world:!w&&prior.disposed,slot:!prior.game.combatSupply,
   roster:prior.byId.size,moves:prior.inputPending.size,actions:prior.actionPending.size,
   events:prior.events.length,students:room.students().length,connected:room.students().filter(p=>p.connected).length,
   drafts:room.students().filter(p=>p.draft).length};
  prior=null;
  return clean;
 }
 throw Error('UNKNOWN_FIXTURE');
}
