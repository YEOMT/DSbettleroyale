import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,destroyWorld,applyCommand,stepWorld,getVisibleState,getStaticState} from '../../packages/engine/src/index.js';
import {gauntletGuide} from '../../apps/client/src/render/aim-guide.js';
import {giveLegendary} from '../../packages/engine/src/combat/legendary.js';
import {cases,prepare,near} from '../combat/dash362-scenarios.mjs';

function scene(t,owner='emoji-056'){
 const w=createWorld(undefined,{mode:'solo',mapIndex:0,matchId:'dash:1'},'dash',Array.from({length:6},(_,i)=>({id:'p'+i,name:'P'+i,abilityId:i?'emoji-003':owner})));
 w.brFarm.dispose(w.game);
 t.after(()=>destroyWorld(w));
 return w;
}
for(const key of cases)test('forward sweep '+key,t=>{
 const w=scene(t),g=w.game,s=prepare(w,key);
 const {self,actors}=getVisibleState(w,'p0');
 const preview=gauntletGuide(self,1,0,getStaticState(w),w,w.brHostBodyWalls(g),actors);
 near(preview.range,s.preview);near(preview.width,2*s.radius);
 const cmd={type:'ACTION',kind:'legendary',playerId:'p0',lifeSeq:s.p.lifeSeq,instanceId:s.p.legendary.id,aim:{x:1,y:0},seq:1};
 assert.ok(applyCommand(w,cmd).accepted);
 // Frame zero (command receipt) is now the first of the 15 windup frames.
 const start=g.frame;
 while(g.frame<start+14)stepWorld(w);
 assert.equal(g.frame-s.p.legendary.punch.start,14);
 assert.equal(s.p.legendary.charges,2);
 assert.equal(applyCommand(w,cmd).reason,'OLD_ACTION');
 s.beforeContact();
 for(let i=0;i<20&&s.p.legendary.punch;i++)stepWorld(w);
 s.check();
});

for(const style of ['native','rework'])for(const facing of [1,-1])test(style+' overlap '+facing,t=>{
 const w=scene(t),g=w.game,{p,q}=prepare(w,'front'),v=x=>new w.Vec2(x,0);
 p.legendary=null;
 q.pos=v(facing*(p.radius+q.radius)*.65);
 g.rebuildSpatialGrid();
 if(style==='native'){
  w.brStartPlayerDash(p,v(1),33,400,40,0,0,'melee-lunge','#fff');
  p.playerDash.contact(g,p.pos,v(33));
 }else{
  const R=w.BRRework;
  R.dash(R.context(p,g,v(1)),{range:330,speed:33,width:p.radius*2,damage:40});
  stepWorld(w);
 }
 assert.equal(q.hp<q.maxHp,facing>0);
});

test('pickup at maximum charge preserves the charged attack and its release',t=>{
 const w=scene(t,'emoji-155'),g=w.game,R=w.BRRework,[p,q]=g.participants,dir=new w.Vec2(1,0);
 g.walls=[];p.pos=new w.Vec2(0,0);q.pos=new w.Vec2(370,0);g.rebuildSpatialGrid();
 p.cooldown=0;
 assert.equal(R.heldSkill(p,g,'PRESS',dir,{seq:1}),true);
 for(let seq=1;seq<=120;seq++){
  assert.ok(applyCommand(w,{type:'INPUT',playerId:p.remoteId,lifeSeq:p.lifeSeq,seq,clientTick:seq,
   move:{x:0,y:0},aim:{x:1,y:0},skillHeld:true}).accepted);
  stepWorld(w);
 }
 near(R.wirePlayer(p,g).hold.range,850);
 assert.ok(giveLegendary(w,g,p,'gauntlet'));
 near(R.wirePlayer(p,g).hold.range,850);
 const release={type:'ACTION',kind:'skill',skillPhase:'RELEASE',playerId:'p0',lifeSeq:p.lifeSeq,aim:{x:1,y:0},seq:2};
 assert.ok(applyCommand(w,release).accepted);
 stepWorld(w);
 assert.equal(p.rw.held360,null);
 assert.equal(p.legendary.phase,'held');
 assert.equal(p.firedSkillSeq,2);
 for(let i=0;i<30;i++)stepWorld(w);
 assert.ok(q.hp<q.maxHp);
});
