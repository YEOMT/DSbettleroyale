import assert from "node:assert/strict";
import {createWorld,getStaticState,applyCommand,getTeacherState,stepWorld,destroyWorld} from '../../packages/engine/src/index.js';

// Capture the actual order and payloads: the hammer swings before damage,
// whereas the front punches resolve damage before broadcasting their swing.
export function execute(id,kind='skill',n=1){
 const events=[],w=createWorld(undefined,{},'motion361',[{id:'a',abilityId:'emoji-'+id},{id:'b',abilityId:'emoji-114'}],e=>events.push(e));
 const a=w.byId.get('a'),b=w.byId.get('b'),g=w.game,R=w.BRRework;
 try{
  w.brFarm.dispose(g);g.walls=[];g.smokes=[];a.spawnProtectionUntilFrame=b.spawnProtectionUntilFrame=0;
  b.hp=b.maxHp=10000;
  let actors;
  for(let i=1;i<=(id==='155'?1:n);i++){
   a.pos=new w.Vec2(0,0);b.pos=new w.Vec2(['004','038'].includes(id)?520:115,0);g.rebuildSpatialGrid();
   events.length=0;actors=getTeacherState(w).actors;
   if(id==='155'){
    const aim=new w.Vec2(1,0);R.heldSkill(a,g,'PRESS',aim,{seq:1});actors=getTeacherState(w).actors;
    g.frame=n;R.heldSkill(a,g,'RELEASE',aim,{seq:2});
   }else{
    assert.ok(applyCommand(w,{type:'ACTION',playerId:'a',lifeSeq:a.lifeSeq,kind,seq:i,aim:{x:1,y:0},aimPower:1}).accepted);
    const frames=i<n?60:id==='025'&&kind==='skill'?13:id==='133'?25:id==='034'?2:1;
    for(let j=0;j<frames;j++)stepWorld(w);
   }
  }
  return {actors,events,map:getStaticState(w),snapshot:getTeacherState(w)};
 }finally{destroyWorld(w);}
}
