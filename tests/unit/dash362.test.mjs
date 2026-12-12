import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,destroyWorld,applyCommand,stepWorld,getVisibleState,getStaticState} from '../../packages/engine/src/index.js';
import {gauntletGuide} from '../../apps/client/src/render/aim-guide.js';
import {equipGauntlet} from '../../packages/engine/src/combat/gauntlet.js';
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
 const cmd={type:'ACTION',kind:'attack',playerId:'p0',lifeSeq:s.p.lifeSeq,gauntlet:true,aim:{x:1,y:0},seq:1};
 assert.ok(applyCommand(w,cmd).accepted);
 for(let i=0;i<15;i++)stepWorld(w);
 assert.equal(applyCommand(w,cmd).reason,'OLD_ACTION');
 s.beforeContact();
 for(let i=0;i<20&&s.p.combatBuff.punch;i++)stepWorld(w);
 s.check();
});

for(const style of ['native','rework'])for(const facing of [1,-1])test(style+' overlap '+facing,t=>{
 const w=scene(t),g=w.game,{p,q}=prepare(w,'front'),v=x=>new w.Vec2(x,0);
 p.combatBuff=null;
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

test('pickup at maximum charge cancels hold with no stored release',t=>{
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
 equipGauntlet(w,g,p);
 assert.equal(p.rw.held360,null);
 const release={type:'ACTION',kind:'skill',skillPhase:'RELEASE',playerId:'p0',lifeSeq:p.lifeSeq,aim:{x:1,y:0},seq:2};
 assert.equal(applyCommand(w,release).reason,'GAUNTLET_LOCKED');
 stepWorld(w);
 assert.equal(q.hp,q.maxHp);
 assert.equal(p.combatBuff.charges,3);
 assert.equal(p.firedSkillSeq,1);
});
