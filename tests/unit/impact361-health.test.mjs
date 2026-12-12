import test from 'node:test';
import assert from 'node:assert/strict';
import {drawStudentHealth,drawHostHealthFlash,markHealthHit,pruneHealthTrails} from '../../apps/client/src/render/health-feedback.js';
import {screenEffects} from '../../apps/client/src/render/screen-effects.js';

function fixture(teacher=false){
 const actor={id:'p',lifeSeq:3,abilityId:'emoji-025',alive:true,hp:100,maxHp:100,x:100,y:50,radius:20,rw:{sourceTick:30}};
 const renderer={teacher,session:{}},rects=[],paint={rect(...args){rects.push(args);}};
 function draw(now,hp,tick){
  rects.length=0;
  actor.hp=hp;actor.rw.sourceTick=tick;
  if(teacher)drawHostHealthFlash(renderer,paint,actor,{x:10,y:100,w:50,h:4},now);
  else drawStudentHealth(renderer,paint,actor,1,now);
  return rects.find(row=>row[4]==='#fff7cd');
 }
 function hit(now,tick,level=3,amount=25,geometry={},age=0){
  markHealthHit(renderer,{kind:'hit',targetId:'p',tick,amount,firstVisibleAt:now-age,
   geometry:{confirmed:true,hostFrame:tick,targetLife:3,...geometry}},now,level,tick);
 }
 draw(0,100,30);
 return {renderer,actor,rects,draw,hit};
}

test('confirmed loss follows the actual bar, preserves the delayed trail and merges successive hits',()=>{
 const {renderer,rects,draw,hit}=fixture();
 hit(10,31);
 assert.equal(draw(10,100,30),undefined,'FX cannot predict damage');
 const first=draw(50,75,33);
 assert.deepEqual(first.slice(0,4),[116,85,16,8]);
 assert.deepEqual(rects.slice(0,3).map(r=>[r[2],r[4]]),[[64,'#1f2937'],[64,'#ef4444'],[48,'#34d399']]);
 const until=renderer.hpTrails.get('p').flashUntil;
 assert.ok(until>=110&&until<=150);
 hit(95,35,4,15);
 const second=draw(100,60,36);
 assert.deepEqual(second.slice(0,4),[106.4,85,25.6,8]);
 assert.ok(second[5]>first[5]);
 assert.equal(renderer.hpTrails.get('p').flashUntil,until);
 assert.equal(draw(until,60,36),undefined);
 assert.equal(rects[1][2],64);
 draw(500,60,60);
 assert.ok(rects[1][2]>38.4&&rects[1][2]<64);
});

test('local snapshot may precede FX, host also paints only strong direct loss, not other simultaneous damage',()=>{
 for(const teacher of [false,true]){
  const {draw,hit}=fixture(teacher);
  assert.equal(draw(20,60,33),undefined);
  draw(55,60,36);
  hit(85,32,4,25);
  const flash=draw(85,60,36);
  assert.deepEqual(flash.slice(0,4),teacher?[40,100,12.5,4]:[106.4,85,16,8]);
  assert.equal(draw(95,70,39),undefined,'heal clears loss segment');
  assert.equal(draw(115,65,42),undefined,'later DOT cannot reuse the hit');
 }
});

test('a release on the snapshot boundary can precede or follow its HP sample',()=>{
 const early=fixture();
 early.hit(10,30,4);
 assert.equal(early.draw(20,100,30),undefined);
 assert.ok(early.draw(40,75,33));
 const late=fixture();
 late.draw(25,75,33);
 late.hit(40,30,4);
 assert.ok(late.draw(50,75,33));
 const unrelated=fixture();
 unrelated.hit(10,30,4);
 unrelated.draw(25,100,33);
 assert.equal(unrelated.draw(40,80,36),undefined);
});

test('no synthetic damage, late presentation, cross-life or offscreen flash',()=>{
 for(const geometry of [{confirmed:false},{periodic:true},{targetLife:2}]){
  const {hit,draw}=fixture();hit(20,31,4,25,geometry);
  assert.equal(draw(45,75,33),undefined);
 }
 for(const [level,amount,age] of [[2,25,0],[4,0,0],[4,25,100]]){
  const {hit,draw}=fixture();hit(20,31,level,amount,{},age);
  assert.equal(draw(45,75,33),undefined);
 }
 for(const change of [{lifeSeq:4},{maxHp:125},{abilityId:'emoji-026'}]){
  const {hit,draw,actor}=fixture();hit(20,31);Object.assign(actor,change);
  assert.equal(draw(45,75,33),undefined);
 }
 const {hit,draw,renderer}=fixture();
 hit(10,32);assert.equal(draw(55,100,33),undefined,'absorbed or fully healed');
 assert.equal(draw(90,75,36),undefined,'next snapshot unrelated');
 hit(210,35);assert.equal(draw(210,75,39),undefined,'stale hit');
 renderer.cam={x:1000,y:0};renderer.cameraPose={screenX:0,screenY:0,zoom:1};
 hit(220,40);assert.equal(draw(225,50,42),undefined);
 pruneHealthTrails(renderer,225);assert.equal(renderer.hpTrails.size,1);
 pruneHealthTrails(renderer,240);assert.equal(renderer.hpTrails.size,0);
});

function edges(pixi,hp,now,overrides={}){
 const calls=[];
 const ctx={save(){},restore(){},setTransform(){},createRadialGradient:()=>({addColorStop(){}}),fillRect(){},drawImage(){},
  strokeRect(...rect){calls.push({color:this.strokeStyle,alpha:this.globalAlpha,rect});}};
 const screen={clear(){},rect(...rect){this.box=rect;return this;},stroke(style){calls.push({...style,rect:this.box});}};
 const r={pixi,dpr:1,screen,ctx,session:{},paint:{brGetNameSprite(){}},...overrides.r};
 const self={id:'p',alive:true,hp,maxHp:100,x:100,y:0,...overrides.actor};
 screenEffects(r,{self:{id:'p'},...overrides.view},{lod:'performance'},self,800,500,now);
 return calls;
}
for(const pixi of [false,true])test((pixi?'Pixi':'Canvas')+' low-health edges respect thresholds, accessibility and warning priority',()=>{
 assert.equal(edges(pixi,25.01,0).length,0);
 const edge=edges(pixi,25,0);
 assert.equal(edge.length,3);
 assert.equal(edge[0].color,pixi?0xff2448:'#ff2448');
 assert.deepEqual(edge[0].rect,[4.5,4.5,791,491]);
 assert.equal(edge[0].alpha,.08);
 assert.ok(edge[2].alpha<edge[1].alpha&&edge[1].alpha<edge[0].alpha);
 assert.equal(edges(pixi,10.01,450)[0].alpha,.08);
 const peak=edges(pixi,10,450)[0].alpha,low=edges(pixi,10,1350)[0].alpha;
 assert.ok(peak>low&&low>.08&&peak<=.211);
 assert.equal(edges(pixi,10,2250)[0].alpha,peak);
 for(const t of [450,1350])assert.equal(edges(pixi,5,t,{r:{session:{reducedMotion:true}}})[0].alpha,.08);
 for(const opts of [{r:{teacher:true}},{r:{timeStopped:true}},{actor:{alive:false}},{view:{self:null}},{view:{presentation:{gameOver:true}}}]){
  assert.equal(edges(pixi,5,450,opts).length,0);
 }
 const ring=edges(pixi,5,450,{view:{ring:{cx:0,cy:0,radius:20}}});
 assert.equal(ring.length,1);
 assert.notEqual(ring[0].color,edge[0].color);
});
