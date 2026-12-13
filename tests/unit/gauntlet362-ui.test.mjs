import test from 'node:test';
import assert from 'node:assert/strict';
import {actionState} from '../../apps/client/src/input/action-state.js';
import {AimAssist} from '../../apps/client/src/input/aim.js';
import {Controls} from '../../apps/client/src/input/controls.js';
import {Timeline} from '../../apps/client/src/presentation/timeline.js';
import {aimGuide} from '../../apps/client/src/render/aim-guide.js';
import {AttackPoses} from '../../apps/client/src/render/attack-pose.js';
import {drawGauntlet,punchPose} from '../../apps/client/src/render/gauntlet.js';
import {drawSupply,supplyTypes} from '../../apps/client/src/render/supplies.js';
import {announcementText} from '../../apps/client/src/ui/classroom-banner.js';
import {actionHud,clearDetonationHud} from '../../apps/client/src/ui/battle.js';
import {createWorld,destroyWorld,applyCommand,getPrivateSelfState,getTeacherState,stepWorld} from '../../packages/engine/src/index.js';
import {giveLegendary} from '../../packages/engine/src/combat/legendary.js';

const self=()=>({id:'a',abilityId:'emoji-023',x:0,y:0,radius:30,lifeSeq:1,alive:true,basicCooldown:0,cooldown:0,
 hp:280,maxHp:300,legendary:{kind:'gauntlet',id:'a-1',life:1,end:720,start:300,phase:'active'},rw:{sourceTick:300,locks:{}},gauntlet:{phase:'idle',ready:300,end:720,charges:3,shield:90}});
const aim={x:1,y:0};

function fakeDom(t){
 const old=globalThis.document,nodes=new Map();
 function get(id){
  if(!nodes.has(id)){
   const attrs=new Map();
   nodes.set(id,{hidden:true,style:{getPropertyValue(){},setProperty(){}},classList:{toggle(){},remove(){}},
    getAttribute:key=>attrs.get(key),setAttribute:(key,value)=>attrs.set(key,value),querySelector(){},hasPointerCapture(){return false;}});
  }
  return nodes.get(id);
 }
 globalThis.document={getElementById:get};
 t.after(()=>old?globalThis.document=old:delete globalThis.document);
 return get;
}

test('punch uses raw PC/touch axis and visible body, wall and arena limits even with a native skill profile',()=>{
 const t=new Timeline(),a=t.predicted=self();
 t.samples=[{at:performance.now()}];
 const assist=new AimAssist(t);
 assert.deepEqual(assist.resolve('legendary',aim,1,true),{aim,rawAim:aim});
 const map={worldRadius:1000};
 const guide=(others=[],walls=[],kind='legendary')=>aimGuide(a,kind,{aim,power:.18},map,t.kernel,walls,others);
 const b={...a,x:360,id:'b'};
 assert.equal(guide().range,660);
 assert.equal(guide([b]).range,300);
 assert.equal(guide([{...b,alive:false}]).range,660);
 assert.equal(guide([b],[{x:200,y:0,w:40,h:80,angle:0,kind:'crate'}]).x,150);
 a.x=840;assert.equal(guide().range,126);assert.equal(guide([],[],'skill'),null);
 a.gauntlet.phase='windup';assert.equal(guide(),null);
});

test('pickup and idle charges preserve native actions while committing a punch cancels conflicting gestures only',t=>{
 fakeDom(t);
 const sent=[],timeline=new Timeline(),a=timeline.predicted=self();
 const c=Object.assign(Object.create(Controls.prototype),{enabled:true,timeline,assist:new AimAssist(timeline),heldSkill:{life:1,epoch:2,match:3},
  net:{scope:{connectionEpoch:2,matchId:3},ws:{readyState:1},command:(type,payload)=>{sent.push(payload);return Promise.resolve();}},
  move:{x:.5,y:0},keys:new Set(),aim,actions:{attack:0,skill:0},lastFire:{},feedback:{},sounds:new Map(),
  gestures:new Map([['attack',{id:1}],['skill',{id:2,held:true}]])});
 const active=a.gauntlet;
 a.legendary.phase='held';delete a.gauntlet;
 c.clearBlockedGestures(a);
 assert.ok(c.heldSkill);assert.equal(c.gestures.size,2);
 a.gauntlet=active;a.legendary.phase='active';
 c.clearBlockedGestures(a);
 assert.ok(c.heldSkill);assert.equal(c.gestures.size,2);
 a.gauntlet.phase='windup';c.clearBlockedGestures(a);
 assert.equal(c.heldSkill,null);assert.equal(c.gestures.size,0);assert.deepEqual(c.move,{x:.5,y:0});
 c.fire('skill',{aim});assert.equal(sent.length,0);
 c.fire('attack',{aim,power:1});assert.equal(sent.length,0);
 assert.equal(timeline.previews.size,0);
 a.gauntlet.phase='idle';
 c.fire('attack',{aim,power:1});assert.equal(sent.length,1);
 assert.equal(sent[0].kind,'attack');assert.equal(sent[0].gauntlet,undefined);
 assert.deepEqual(sent[0].aim,aim);
 c.gestures.set('attack',{id:3});delete a.gauntlet;delete a.legendary;
 c.clearBlockedGestures(a);assert.equal(c.gestures.size,1);assert.equal(sent.length,1);
});

test('server clock, charges, independent shield, cooldown and skill lock are cleared on leaving battle',t=>{
 const get=fakeDom(t),a=self();
 a.rw.recast={id:'old',left:1};a.basicCooldown=9;
 get('br-legendary').setAttribute('data-kind','gauntlet');
 get('br-attack-label').textContent='공격';
 assert.equal(actionState(a,'skill').state,'RECAST');assert.equal(actionState(a,'attack').frames,9);
 a.gauntlet.ready=372;assert.equal(actionState(a,'legendary').frames,72);
 assert.equal(actionState(a,'attack').frames,9);
 actionHud(a);
 assert.equal(get('br-legendary-status').hidden,false);
 assert.equal(get('br-legendary-remaining').textContent,'인피니티 건틀렛 · 3회 · 7.0초');
 assert.equal(get('br-gauntlet-shield').textContent,'임시 보호막 90');
 assert.notEqual(get('br-skill-label').textContent,'스킬 잠금');
 assert.equal(get('br-attack-label').textContent,'공격');
 assert.equal(get('br-legendary-timer').textContent,'7.0초');
 a.rw.sourceTick=720;Object.assign(a.gauntlet,{phase:'dash',charges:0,shield:0});
 actionHud(a);assert.equal(actionState(a,'attack').canAim,false);
 assert.equal(get('br-gauntlet-shield').textContent,'');
 assert.equal(actionState(a,'skill').state,'LOCKED');
 clearDetonationHud();assert.equal(get('br-legendary-status').hidden,true);assert.equal(get('br-legendary').hidden,true);
 assert.equal(get('br-attack-label').textContent,'공격');
});

test('single cached glove source, drop clocks and privacy-safe announcements are independent of terrain',()=>{
 const labels=[],images=[],arcs=[],r={gloveSource:{},text:t=>labels.push(t),image:source=>images.push(source)};
 const p={circle(){},dashedCircle(){},arc:(...args)=>arcs.push(args)};
 for(const landed of [false,true])drawSupply(r,p,[0,0,landed,'gauntlet',3300,4020],1,true,landed?3300:3000);
 assert.deepEqual(labels,['인피니티 건틀렛 접근 · 5초','인피니티 건틀렛 · 12초']);
 const a=self();a.statusTick=510;drawGauntlet(r,p,a,{},1);
 assert.equal(images.length,4);assert.ok(images.every(source=>source===r.gloveSource));
 assert.equal(arcs.length,2);assert.equal(arcs[0][4]-arcs[0][3],Math.PI);
 assert.equal(supplyTypes.haste.duration,600);
 const event={kind:'supply-claimed',supply:'gauntlet'},players=[{id:'a',name:'교실'}];
 assert.equal(announcementText(event,players),'인피니티 건틀렛 획득!');
 assert.match(announcementText({...event,playerId:'a'},players),/교실.*인피니티 건틀렛/);
});

test('actual server windup, dash and HP loss drive axial poses and confirmed wall uses a separate once-only envelope',t=>{
 const events=[],w=createWorld(undefined,{},'gauntlet-ui',[{id:'a',abilityId:'emoji-023'},{id:'b',abilityId:'emoji-114'}],e=>events.push(e));
 t.after(()=>destroyWorld(w));
 const p=w.byId.get('a'),q=w.byId.get('b'),r={},poses=new AttackPoses();
 w.brFarm.dispose(w.game);w.game.walls=[];w.game.smokes=[];
 p.pos=new w.Vec2(0,0);q.pos=new w.Vec2(360,0);p.spawnProtectionUntilFrame=q.spawnProtectionUntilFrame=0;
 w.game.rebuildSpatialGrid();assert.ok(giveLegendary(w,w.game,p,'gauntlet'));
 applyCommand(w,{type:'ACTION',kind:'legendary',playerId:'a',lifeSeq:p.lifeSeq,seq:1,aim,aimPower:1,instanceId:p.legendary.id});
 stepWorld(w);const wind=getPrivateSelfState(w,'a');assert.equal(wind.gauntlet.phase,'windup');
 assert.equal(punchPose(r,wind,wind.gauntlet.phaseEnd).squash,.16);
 assert.equal(wind.x,0);
 for(let i=0;i<15;i++)stepWorld(w);
 const dash=getPrivateSelfState(w,'a');assert.equal(dash.gauntlet.phase,'dash');
 const pose=punchPose(r,dash,dash.rw.sourceTick);assert.equal(pose.smear,1.25);assert.equal(pose.axisY,1);
 for(let i=0;i<12;i++)stepWorld(w);
 const hit=events.find(e=>e.data?.style==='gauntlet-punch'),actors=getTeacherState(w).actors,b=actors.find(a=>a.id==='b');
 assert.ok(hit);assert.ok(hit.data.amount>0);
 poses.accept({...hit,data:{...hit.data,amount:0}},actors,0);assert.equal(poses.hurts.size,0);
 poses.accept(hit,actors,0);assert.equal(poses.contacts.size,0);
 poses.sample(b,1,hit.serverTick,0,false,false);
 const ms=[0,80,105,135,160][poses.hurts.get('b').level];
 assert.equal(poses.sample(b,1,hit.serverTick,ms*.18,false,false).squash,.18);
 const wall={...hit,serverTick:hit.serverTick+6,data:{...hit.data,kind:'impact',style:'gauntlet-wall',geometry:{...hit.data.geometry,stage:'wall'}}};
 poses.accept(wall,actors,100);poses.sample(b,1,wall.serverTick,100,false,false);
 assert.equal(poses.sample(b,1,wall.serverTick,120,false,false).squash,.09);
 poses.accept(wall,actors,200);poses.sample(b,1,wall.serverTick+6,201,false,false);
 assert.equal(poses.walls.size,0);
});
