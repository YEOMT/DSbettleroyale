import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,destroyWorld,getPrivateSelfState} from '../../packages/engine/src/index.js';
import {announcePlayerKill} from '../../packages/engine/src/world/classroom-announcements.js';
import {manifest} from '../../packages/content/src/manifest.js';
import {attachSimulation} from '../../apps/server/src/simulation/runner.js';
import {BattleRewards,KillLedger,totalXP} from '../../apps/client/src/ui/battle-rewards.js';
import {drawRewardContact,drawXPPulse} from '../../apps/client/src/render/reward-strokes.js';
import {GameAudio} from '../../apps/client/src/audio/audio.js';

const players=Array.from({length:8},(_,i)=>({id:'p'+i,name:'가상 학생 '+i,abilityId:'emoji-114'}));
function make(t,mode='solo',abilityId='emoji-114'){
 const events=[];
 const w=createWorld(undefined,{mode,teamCount:2,matchId:'m'},'feel365',players.map((p,i)=>({...p,abilityId,team:mode==='solo'?0:i?2:1})),e=>{if(e.type==='KO')events.push(e);});
 for(const p of w.game.participants)p.spawnProtectionUntilFrame=0;
 t.after(()=>destroyWorld(w));
 return {w,g:w.game,events,actors:w.game.participants};
}
function kill(v,a,context={basic:true}){v.hp=1;v.takeDamage(200,a,false,null,{scaled:true,...context});assert.equal(v.alive,false);}

for(const mode of ['solo','team-elim','team-capture','team-respawn'])test('F01 '+mode+' cumulative kill score and 360 inclusive, per-life bursts',t=>{
 const {w,g,events,actors:[a,...enemies]}=make(t,mode);
 const at=[0,360,720,1079,1440,1440,1440];
 for(const [i,f]of at.entries()){
  g.frame=f;kill(enemies[i],a);
  announcePlayerKill(g,a,enemies[i]); // duplicate authoritative delivery
 }
 assert.deepEqual(events.map(e=>e.data.burst),[1,2,3,4,1,2,3]);
 assert.deepEqual(events.map(e=>e.serverTick),at);
 assert.equal(a.bestBurst,4);assert.equal(a.kills,7);
 assert.deepEqual(g.firstBlood,{id:a.remoteId,tick:0});
 if(mode==='team-respawn'||mode==='team-capture'){
  w.brTeamKillDeath(enemies[0]);enemies[0].tkQuiz.correct=w.brTeamKillRules().quizNeeded;
  assert.ok(w.brRespawnPlayer(enemies[0],false));enemies[0].spawnProtectionUntilFrame=0;
  kill(a,enemies[0]);w.brTeamKillDeath(a);a.tkQuiz.correct=w.brTeamKillRules().quizNeeded;
  assert.ok(w.brRespawnPlayer(a,false));g.frame+=1;
  kill(enemies[0],a);
  assert.equal(events.at(-1).data.lifeSeq,1);assert.equal(events.at(-1).data.victimLife,1);
  assert.equal(events.at(-1).data.burst,1);assert.equal(a.bestBurst,4);
 }
});

test('F02 confirmed combatants only, dead owner keeps official first blood, not a cue',t=>{
 const {g,events,actors:[a,b,c,d,e,f,h]}=make(t);
 kill(b,null,{attackKind:'environment'});
 a.alive=false;kill(c,a);
 assert.deepEqual(g.firstBlood,{id:a.remoteId,tick:0});assert.equal(a.kills,1);
 a.alive=true;a.lifeSeq++;
 kill(d,a,{ctx:{ownerLifeSeq:0},periodic:true});
 e.isClone=true;kill(e,a);f.isReworkTurret=true;kill(f,a);
 assert.equal(events.length,0);
 kill(h,a,{periodic:true});
 assert.equal(events.length,1);assert.equal(events[0].data.burst,1);
 const cause={lethal:true,source:a.remoteId,life:0,kind:'direct'};
 const teammate={remoteId:'x',alive:false,team:1,lifeSeq:0,lastDeathCause:cause};
 a.team=1;announcePlayerKill(g,a,teammate);
 teammate.team=2;g.practice=true;announcePlayerKill(g,a,teammate);
 assert.equal(events.length,1);
});

test('F02 live runner sends one reliable KO only to the credited player, not host or peers',t=>{
 const sent=[],manager={},simulation=attachSimulation(manager,{});
 simulation.suspend();
 const members=new Map([...players,{id:'host'}].map(p=>[p.id,{...p,draft:{abilityId:p.abilityId},role:p.id==='host'?'host':'student',
  peer:{send(type,e,o){if(type==='EVENT'&&e.type==='KO')sent.push([p.id,e,o]);}}}]));
 const room={config:{mode:'solo'},members,matchId:'m',students:()=>[...members.values()].filter(m=>m.role==='student')};
 manager.startBattle(room);t.after(()=>{simulation.stop();destroyWorld(room.world);});
 const [a,b]=room.world.game.participants;
 kill(b,a);assert.equal(sent.length,1);
 const [recipient,e,o]=sent[0];assert.equal(recipient,'p0');assert.equal(o.reliable,true);
 assert.deepEqual(e.data,{ownerId:'p0',lifeSeq:0,victimId:'p1',victimLife:0,burst:1,kills:1});
});

test('F02 client life, authority event & victim de-dup and old tick rejection',()=>{
 const ledger=new KillLedger();
 const event={type:'KO',eventId:'m:1',serverTick:4,data:{ownerId:'p0',victimId:'p1',lifeSeq:1,victimLife:0,burst:1}};
 const accept=e=>ledger.record(e,'m','p0',1);
 assert.ok(!accept({...event,type:'FX'}));assert.ok(!accept({...event,eventId:'old:1'}));
 assert.ok(!ledger.record(event,'m','p0',2));assert.ok(!ledger.record(event,'m','p1',1));
 assert.ok(accept(event));assert.ok(!accept(event));assert.ok(!accept({...event,eventId:'m:2'}));
 const next={...event,eventId:'m:3',data:{...event.data,victimLife:1}};
 assert.ok(!accept({...next,serverTick:3}));assert.ok(accept(next));
 for(let i=4;i<300;i++)assert.ok(accept({...next,eventId:'m:'+i,data:{...event.data,victimLife:i}}));
 assert.equal(ledger.events.size,64);assert.equal(ledger.victims.size,1);
 let calls=0;
 GameAudio.prototype.effect.call({effects:true,seen:new Set(),session:{},controller:{sfx(){calls++;}}},{type:'FX',eventId:'m:fake',data:{kind:'elimination',sourceId:'p0'}},'p0',1);
 assert.equal(calls,0);
});

test('F03 same-run accumulated XP crosses levels, health alone, Lv.6 truncation',t=>{
 const {w,actors:[a,b]}=make(t);
 const sum=l=>manifest.xp.slice(1,l).reduce((n,x)=>n+x,0);
 const xp=p=>totalXP(getPrivateSelfState(w,p.remoteId).run);
 b.hp-=10;w.brAwardRunXP(b,sum(3),.1);assert.equal(b.run.level,3);
 assert.equal(xp(b),sum(3));assert.equal(xp(a),0);
 b.hp=b.maxHp;assert.equal(xp(b),sum(3));
 w.brAwardRunXP(b,999);assert.equal(xp(b),sum(6));w.brAwardRunXP(b,900);assert.equal(xp(b),sum(6));
});

test('F03 break owner is not collector, health is not XP and death bundles give their real amount',t=>{
 const {w,g,actors:[a,b,c]}=make(t);
 const xp=p=>totalXP(getPrivateSelfState(w,p.remoteId).run);
 const crate=g.farmBoxes.find(row=>row.kind==='xp');
 b.pos=new w.Vec2(crate.pos.x,crate.pos.y);g.rebuildSpatialGrid();
 assert.ok(w.brFarm.damage(g,crate,a,999,'test-break'));
 g.frame+=12;w.brFarm.update(g);
 assert.equal(xp(a),0);assert.equal(xp(b),1);
 b.hp-=30;const hp=b.hp;w.brFarm.spawn(g,b.pos,1,2);
 g.frame+=12;w.brFarm.update(g);
 assert.ok(b.hp>hp);assert.equal(xp(b),1);
 c.pos=new w.Vec2(b.pos.x,b.pos.y);kill(c,a);
 const drop=g.xpBundles.find(row=>row.source===1);
 assert.ok(drop);g.frame+=12;w.brFarm.update(g);
 assert.equal(xp(b),1+drop.amount);assert.equal(xp(a),0);
});

test('F03 farm contact needs break, same visible crate, fresh tick and viewport',()=>{
 const rows=[[1,8,4,100,'xp',24]],renderer={timeline:{samples:[{state:{serverTick:10,farm:{b:rows}}}]},session:{roomMeta:{graphicsPreset:'low'}},cam:{x:0,y:0}};
 const fx={id:'m:7',kind:'impact',tick:11,receivedAt:80,x:8,y:4,style:'farm-break',geometry:{broken:1,crateId:1}};
 let lines=0;
 const draw=(f,t=13)=>drawRewardContact(renderer,{line(){lines++;}},f,{screenX:50,screenY:50,zoom:1},t,100,100,100);
 draw({...fx,geometry:{broken:0,crateId:1}});draw({...fx,geometry:{broken:1,crateId:2}});
 draw({...fx,x:200});draw({...fx},20);assert.equal(lines,0);
 draw({...fx});assert.equal(lines,3);
 renderer.session.roomMeta.graphicsPreset='high';draw({...fx});assert.equal(lines,8);
 renderer.timeline.samples=[];draw({...fx});assert.equal(lines,8);
 const a={x:0,y:0,radius:30,lifeSeq:1};
 const drawGain=life=>drawXPPulse({life,xpAt:0,levelAt:0},{line(){lines++;}},a,90,1);
 assert.equal(drawGain(0),1);assert.equal(lines,8);
 assert.ok(drawGain(1)>1&&drawGain(1)<=1.06);assert.equal(a.radius,30);
});

test('F04 reward starts only from newer private revisions, life reset and stale revisions are silent',t=>{
 const original=globalThis.document;
 globalThis.document={hidden:false,getElementById(){return {};}};
 t.after(()=>{globalThis.document=original;});
 const scope={matchId:'m',connectionEpoch:1};
 const receipt=Object.assign(Object.create(BattleRewards.prototype),{ui:{net:{scope},room:{phase:'BATTLE'},timeline:{},renderer:{session:{}}},chip:{}});
 const sample=(revision,n,lifeSeq=0)=>receipt.sample({alive:true,lifeSeq,run:{level:4,xp:0,matchKey:'m',revision,paths:{rapid:n},chips:[{id:'rapid',tier:n,name:'RAPID',icon:'⚡'}]}});
 sample(2,2);assert.equal(receipt.pending,null);
 sample(1,3);sample(2,3);assert.equal(receipt.pending,null);
 sample(3,3);assert.equal(receipt.pending.text,'⚡ RAPID III · 완성!');
 receipt.pending=null;sample(3,3);sample(4,3);assert.equal(receipt.pending,null);
 sample(5,3,1);scope.connectionEpoch++;sample(6,3,1);assert.equal(receipt.pending,null);
});

test('F04 rejected selection, old offer replay and 왕귀 III never re-trigger an awakening',t=>{
 const {w,g,actors:[a]}=make(t,'solo','emoji-149');
 assert.equal(a.ability.t,'F');
 for(const tier of [1,2,3]){
  w.brAwardRunXP(a,manifest.xp[tier]);
  const {offer,revision}=a.run;assert.ok(offer);
  if(!offer.cards.some(c=>c.id==='wanggui'))offer.cards[0]=w.brRunCard(a,'wanggui',tier);
  assert.equal(w.brChooseRun(a,'rejected','wanggui'),false);
  assert.equal(a.run.revision,revision);
  assert.equal(w.brChooseRun(a,offer.id,'wanggui'),true);
  assert.equal(w.brChooseRun(a,offer.id,'wanggui'),false);
  assert.equal(a.run.revision,revision+1);
  assert.equal(a.run.paths.wanggui,tier);
 }
 const notices=g.classroomAnnouncements.events.filter(e=>e.kind==='awakening');
 assert.equal(notices.length,1);assert.equal(notices[0].playerId,a.remoteId);
});
