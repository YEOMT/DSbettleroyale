// Run from each checkout with the same fixture. Only synthetic actor IDs.
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const load=file=>import(pathToFileURL(path.resolve(file)));
const {applyCommand,createWorld,destroyWorld,exportResult,stepWorld,contentHash}=await load('packages/engine/src/index.js');
const {giveLegendary}=await load('packages/engine/src/combat/legendary.js');
function sample(label){
 const w=createWorld(undefined,{mode:'solo',mapIndex:0,matchId:'proof:1'},'gates',
  Array.from({length:4},(_,i)=>({id:'p'+i,name:'Test '+i,abilityId:i?'emoji-003':'emoji-157'})));
 try{
  const g=w.game,[p,q]=g.participants;
  w.brFarm.dispose(g);g.walls=[];g.smokes=[];g.finalPhaseTriggered=true;
  for(const [i,a]of g.participants.entries()){
   a.pos=new w.Vec2(i?700:0,i?(i-2)*250:0);a.vel=new w.Vec2(0,0);
   a.cooldown=a.basicCooldown=a.spawnProtectionUntilFrame=0;
   if(i)a.hp=80;
  }
  g.rebuildSpatialGrid();
  const use=kind=>{
   assert.ok(giveLegendary(w,g,p,kind));
   assert.ok(applyCommand(w,{type:'ACTION',kind:'legendary',seq:1,playerId:p.remoteId,
    lifeSeq:p.lifeSeq,instanceId:p.legendary.id,aim:{x:1,y:0},distance:700}).accepted);
  };
  if(label==='gauntlet'||label==='shinra'){
   if(label==='gauntlet'){q.pos=new w.Vec2(300,0);g.rebuildSpatialGrid();}
   use(label);
   for(let i=0;i<180&&!w.finished;i++)stepWorld(w);
   const result=exportResult(w);
   return {kills:p.kills,damage:p.damageDealt,receipt:q.lastDeathCause,
    players:result.players.map(({id,rank,kills,deaths,damage,taken})=>({id,rank,kills,deaths,damage,taken}))};
  }
  if(label==='giant' || label==='late')use('giant');
  if(label==='late')for(let i=0;i<450;i++)stepWorld(w);
  assert.ok(w.BRRework.cast(p,g,new w.Vec2(1,0)));
  if(label==='reverse')use('giant');
  const start=g.frame,log=[],b=p.rw.gates360;
  do{
   if([0,59,60,119,120,180,240,299,300].includes(g.frame-start)||[479,480].includes(g.frame))
    log.push({tick:g.frame,hp:p.hp,max:p.maxHp,paid:b.paid,alive:p.alive});
   if(!p.alive||g.frame>=Math.max(480,start+300))break;
   stepWorld(w);
  }while(true);
  return log;
 }finally{destroyWorld(w);}
}
const version=JSON.parse(readFileSync('package.json')).version;
console.log(JSON.stringify({version,contentHash,...Object.fromEntries(
 ['normal','giant','late','reverse','gauntlet','shinra'].map(k=>[k,sample(k)]))},null,2));
