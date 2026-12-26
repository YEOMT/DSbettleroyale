import test from 'node:test';
import assert from 'node:assert/strict';
import {RoomManager} from '../apps/server/src/rooms/room.js';
import {createWorld,destroyWorld,exportResult} from '../packages/engine/src/index.js';
import {finalizeCeremony} from '../apps/server/src/rooms/ceremony.js';
import {readCeremony} from '../packages/protocol/src/ceremony.js';
import {arrangePodium} from '../apps/client/src/ui/ceremony.js';

function match(t,mode='solo'){
 let now=1000;
 const manager=new RoomManager({maxRooms:1,maxPlayers:30,maxActiveBattles:1},{now:()=>now});
 manager.changed=()=>{};
 manager.startBattle=room=>{
  room.world=createWorld(undefined,{...room.config,matchId:room.matchId},room.matchId,
   room.students().map(p=>({id:p.id,name:p.name,team:p.team,abilityId:p.draft.abilityId})));
 };
 const r=manager.create('Teacher');
 t.after(()=>{if(r.world)destroyWorld(r.world);});
 r.configure({mode});
 for(let i=0;i<6;i++)r.addMember('Test '+i);
 const command=(kind)=>r.command(r.host,kind,{});
 command('START_QUIZ');now+=5000;r.advanceCountdown();
 r.students()[3].quiz.score=4;r.beginDraft();command('START_BATTLE');
 return {r,players:r.world.game.participants,finish(natural=true){
  r.world.game.isGameOver=natural;
  const original=exportResult(r.world);
  r.finish({natural});
  for(const key of ['players','teams','teamWinner','winnerId','awards','funAwards'])
   assert.deepEqual(r.result[key],original[key],key+' official result preserved');
  return r.result;
 },advance:ms=>now+=ms,command};
}
function fixture(mode='solo',count=6){
 const players=Array.from({length:count},(_,i)=>({id:'p'+i,name:'동명',team:i%2+1,
  tier:'F',build:{wanggui:0},rank:i+1,kills:0,damage:0,quizCorrect:0}));
 const members=new Map(players.map(p=>[p.id,{quiz:{score:0}}]));
 const world={byId:new Map(players.map(p=>[p.id,{}])),game:{}};
 const result={mode,drawRule:'normal',finalizedTick:7200,players,winnerId:'p0',awards:[]};
 const room={members,world,resultPresentation:mode==='solo'?{}:null};
 return {players,world,members,result,get:()=>finalizeCeremony(result,room,true)};
}
const one=(result,key)=>result.ceremony.awards.find(a=>a.key===key);

test('R01 natural finish is immutable, replay has 600 ms left at +2400 and zero at +3000',t=>{
 const {r,players,finish,advance,command}=match(t);
 players.slice(1).forEach(p=>p.alive=false);
 const result=finish(),presentation=r.resultPresentation;
 assert.equal(result.endKind,'solo-last');
 assert.equal(presentation.id,result.resultId);assert.equal(presentation.finalizedTick,result.finalizedTick);
 assert.equal(presentation.winnerId,result.winnerId);
 assert.deepEqual(one(result,'quiz').ids,[r.students()[3].id]);
 assert.ok(result.awards.find(a=>a.label==='IRON WALL').detail.startsWith('받은 피해'));
 assert.ok(!result.ceremony.awards.some(a=>a.key==='taken'));
 advance(2400);r.finish();
 assert.equal(r.result,result);assert.equal(r.resultPresentation,presentation);
 assert.equal(presentation.showResultsAt-r.publicState(r.host).serverTime,600);
 assert.throws(()=>command('REMATCH'),/RESULT_PRESENTATION_ACTIVE/);
 advance(600);command('REMATCH');
 assert.equal(r.result,null);assert.equal(r.resultPresentation,null);
 assert.ok(r.students().every(p=>!p.quiz));
});

test('R02 simultaneous elimination, draw, teacher stop and team win follow server result',t=>{
 const solo=match(t);solo.players.forEach(p=>p.alive=false);
 assert.equal(solo.finish().endKind,'solo-no-survivor');assert.equal(solo.r.resultPresentation,null);
 const forced=match(t);forced.players[0].kills=5;
 assert.equal(forced.finish(false).endKind,'manual');assert.deepEqual(forced.r.result.ceremony.awards,[]);
 forced.command('REMATCH');assert.equal(forced.r.phase,'LOBBY');
 const tied=match(t,'team-capture');
 assert.equal(tied.finish().endKind,'team-draw');assert.equal(tied.r.resultPresentation,null);
 const team=match(t,'team-elim');team.players.filter(p=>p.team===2).forEach(p=>p.alive=false);
 const result=team.finish();assert.equal(result.endKind,'team-win');
 assert.deepEqual(one(result,'ace').ids,[result.awards.find(a=>a.label==='CHAMPION ACE').id]);
});

test('R03 champion absorbs own medals, exact ties stay together, no runners-up',()=>{
 const {players,get,world,members}=fixture();
 Object.assign(players[0],{kills:5,damage:50});
 for(const p of players.slice(1,3)){p.kills=3;p.damage=40;world.byId.get(p.id).bestBurst=3;}
 members.get('p2').quiz.score=5;world.game.firstBlood={id:'p3',tick:600};
 const result=get(),layout=arrangePodium('p0',result.ceremony.awards);
 assert.deepEqual(layout.champion.map(a=>a.key),['kills','damage']);
 assert.deepEqual(layout.cards.map(c=>c.award.ids),[['p1','p2'],['p3']]);
 assert.equal(layout.cards[0].extra[0].key,'quiz');assert.equal(one(result,'first').value,600);
 Object.assign(players[1],{kills:5,damage:50});
 assert.deepEqual(one(get(),'kills').ids,['p0','p1']);assert.deepEqual(one(get(),'damage').ids,['p0','p1']);
 players[1].damage--;assert.deepEqual(one(get(),'kills').ids,['p0']);
});

test('R04 zero, malformed awards and large ties use only eligible IDs',()=>{
 const {players,get}=fixture('solo',20);
 assert.deepEqual(get().ceremony.awards,[]);
 players.forEach(p=>p.kills=1);
 const r=get(),ids=new Map(players.map(p=>[p.id,p]));
 assert.deepEqual(one(r,'kills').ids,players.map(p=>p.id));
 r.ceremony.awards.push({key:'quiz',value:3,unit:'correct',ids:['missing']},
  {key:'burst',value:NaN,unit:'kills',ids:['p1']},{key:'damage',unit:'damage',value:2,ids:['p1','p1']});
 assert.deepEqual(readCeremony(r,ids),[one(r,'kills')]);
 r.ceremony.version=2;assert.equal(readCeremony(r,ids),null);
});

test('R05 normal F comeback eligibility, no F-only medal or respawn quiz substitution',()=>{
 const {players,result,get,members}=fixture();
 players[5].build.wanggui=3;assert.equal(one(get(),'comeback'),undefined);
 players[4].build.wanggui=3;assert.equal(one(get(),'comeback').value,5);
 result.drawRule='f-only';assert.equal(one(get(),'comeback'),undefined);
 result.drawRule='normal';result.players=players.slice(0,5);assert.equal(one(get(),'comeback'),undefined);
 players[1].quizCorrect=400;
 for(const m of members.values())m.quiz.score=3;
 assert.equal(one(get(),'quiz'),undefined);
 members.get('p2').quiz.score=4;assert.deepEqual(one(get(),'quiz').ids,['p2']);
});

test('R06 capture preserves official EPS ties, support totals, units, quiz and mode order',t=>{
 const {r,players,finish}=match(t,'team-capture'),w=r.world,c=w.game.capture;
 c.scores[1]=64;
 for(const [i,p] of players.entries()){
  const rec=w.BRCapture.record(c,p);
  if(i<2)rec.points=40+i*1e-10;
  if(i===2){rec.heal=3;rec.shield=20;}
  if(i===3){rec.pointKills=2;rec.pointAssists=2;}
  if(i===4)p.tkStats.quizCorrect=90;
 }
 const result=finish();
 assert.equal(result.endKind,'team-win');assert.deepEqual(result.tiedTeams,[1]);
 assert.deepEqual(result.ceremony.awards.map(a=>a.key),['capture','support','combat','quiz']);
 assert.equal(one(result,'capture').unit,'%p');assert.equal(one(result,'capture').ids.length,2);
 assert.equal(one(result,'support').value,23);assert.equal(one(result,'combat').value,4);
 assert.deepEqual(one(result,'quiz').ids,[players[3].remoteId]);
});

test('R06 internal respawn uses existing major IDs, excludes empty combat and joke awards',t=>{
 const {r,players,finish}=match(t,'team-respawn'),w=r.world;
 assert.equal(finalizeCeremony(exportResult(w),r,true).ceremony.awards.length,0);
 const p=players[0],m=w.brTKState(w.game);
 m.kills[p.remoteId]=3;m.scores[p.team]=3;p.tkStats.bestStreak=2;p.damageDealt=125;w.game.frame=120;
 const result=finish();
 assert.deepEqual(result.ceremony.awards.map(a=>a.key),['mvp','clutch','damage','survival','kills']);
 assert.deepEqual(result.ceremony.awards.map(a=>a.ids[0]),result.awards.map(a=>a.id));
 assert.equal(result.funAwards.length,3);
});
