import assert from 'node:assert/strict';
import test from 'node:test';
import {Controls} from '../../apps/client/src/input/controls.js';
import {actionState} from '../../apps/client/src/input/action-state.js';
import {LEGENDARY} from '../../packages/content/src/legendary-config.js';

function setup(t,kind){
 const listeners={},calls=[],on=(type,f)=>(listeners[type]??=[]).push(f);
 const canvas={getBoundingClientRect:()=>({left:0,top:0,width:800,height:600})};
 const el={style:{},addEventListener(){},querySelector(){return {style:{}};},setAttribute(){},classList:{add(){},remove(){}}};
 const globals={addEventListener:on,document:{getElementById:()=>el,addEventListener:on,querySelectorAll:()=>[]},innerWidth:800,innerHeight:600};
 for(const [k,v] of Object.entries(globals)){
  const old=globalThis[k];globalThis[k]=v;
  t.after(()=>{if(old===undefined)delete globalThis[k];else globalThis[k]=old;});
 }
 const self={x:0,y:0,lifeSeq:1,alive:true,rw:{sourceTick:7},legendary:{id:'slot',kind,life:1,phase:'held',end:500}};
 const c=Object.assign(Object.create(Controls.prototype),{enabled:true,actions:{legendary:0},lastFire:{},feedback:{},keys:new Set(),move:{x:0,y:0},gestures:new Map(),timeline:{predicted:self},net:{scope:{matchId:'a',connectionEpoch:2},async command(type,p){calls.push({type,...p});}},state:k=>actionState(self,k),tick(){},renderer:{canvas,cameraPose:{screenX:400,screenY:300,x:0,y:0,zoom:1}}});
 c.bind();
 const emit=(type,key,extra={})=>listeners[type]?.forEach(f=>f({key,preventDefault(){this.defaultPrevented=true;},...extra}));
 const point=(x,y)=>emit('pointermove','',{pointerType:'mouse',target:canvas,clientX:x,clientY:y});
 point(550,300);emit('keydown','f');return {c,self,calls,emit,point};
}
for(const kind of ['gauntlet','shinra']){
 test(kind+' F then fresh movement uses the same stationary cursor at preview and release',t=>{
  const {c,self,calls,emit,point}=setup(t,kind);
  for(const key of ['w','a','s','d','ArrowUp','ArrowLeft','ArrowDown','ArrowRight']){
   emit('keydown',key);emit('keydown','f',{repeat:true});emit('keydown','a');
   c.renderer.cameraPose.y=55;self.y=5;
   const preview=c.legendary.target();emit('keyup','f');emit('keyup','f');
   assert.equal(calls.length,1,key+' action');const cmd=calls.pop();
   assert.equal(cmd.kind,'legendary');assert.deepEqual(cmd.aim,preview.aim);
   assert.ok(Math.abs(cmd.aim.y-50/Math.hypot(150,50))<1e-9);
   if(kind==='shinra')assert.equal(cmd.distance,preview.power*LEGENDARY.shinra.range);
   emit('keyup',key);emit('keyup','a');point(550,300);emit('keydown','f');
  }
  point(100,100);emit('keyup','f');assert.ok(calls[0].aim.x<0);
 });
}
for(const reason of ['life','epoch','match','item','expired','dead','canvas','outside','centre','escape','blur','hidden','resize']){
 test('no late F release after '+reason,t=>{
  const {c,self,calls,emit,point}=setup(t,'shinra');
  const changes={life:()=>self.lifeSeq++,epoch:()=>c.net.scope.connectionEpoch++,match:()=>c.net.scope.matchId='b',item:()=>self.legendary.id='next',
   expired:()=>self.rw.sourceTick=500,dead:()=>self.alive=false,canvas:()=>c.renderer.canvas={},outside:()=>point(850,330),centre:()=>point(400,300),
   escape:()=>emit('keydown','Escape'),blur:()=>emit('blur',''),hidden:()=>{document.hidden=true;emit('visibilitychange','');},resize:()=>{c.renderer.canvas.getBoundingClientRect=()=>({left:0,top:0,width:300,height:600});emit('resize','');}};
  changes[reason]();emit('keyup','f');assert.equal(calls.length,0);assert.ok(!c.legendary.drag);
 });
}
