import {Renderer} from '../render/renderer.js';
import {Timeline} from '../presentation/timeline.js';
import {ArenaInput} from './input.js';
import {manifest} from '../../../../packages/content/src/manifest.js';
import {display} from '../../../../packages/content/src/display.js';
import {fingerprint} from '../../../../packages/protocol/src/index.js';
import './arena.css';

// No host assets, backend selection, global subscriptions, Pixi or persistent rAF.
class LocalCanvas extends Renderer{
 init(){
  this.ctx=this.canvas.getContext('2d');this.dpr=1;
  this.resize=()=>{this.canvas.width=innerWidth;this.canvas.height=innerHeight;};
  this.resize();
  this.studentCamera.update=(actor,move,w,h)=>{
   const dx=this.extent||400;
   return {x:(actor?.x||0)+dx*.28,y:actor?.y||0,screenX:w/2,screenY:h*.48,
    zoom:Math.min(w/(dx*1.65+230),h/600,1.15),mode:'student'};
  };
 }
}
const copy=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
const signed=v=>(v>0?'+':'')+Number(v.toFixed(2));
function feedback(r,changes,view,patrol){
 const c=r.ctx,p=r.cameraPose;
 const x=v=>p.screenX+(v-p.x)*p.zoom,y=v=>p.screenY+(v-p.y)*p.zoom;
 c.save();c.resetTransform();c.textAlign='center';c.font='900 14px system-ui';c.lineWidth=4;c.strokeStyle='#06101e';
 function label(s,X,Y,color){c.fillStyle=color;c.strokeText(s,X,Y);c.fillText(s,X,Y);}
 if(patrol){
  c.save();c.setLineDash([4,6]);c.strokeStyle='#fde68a99';c.lineWidth=2;
  c.beginPath();c.moveTo(x(patrol.x),y(patrol.y));c.lineTo(x(patrol.x+patrol.dx),y(patrol.y+patrol.dy));c.stroke();c.restore();
 }
 for(const actor of view.actors){
  if(!actor.alive)continue;
  const bottom=y(actor.y)+actor.radius*p.zoom+20;
  const status=actor.warning?actor.warning==='shot'?'⚠ 사격':'⚠ 근접':actor.rw?.frozen?'시간 정지':actor.stunned>0?'기절':actor.shield>0?'보호 '+Math.ceil(actor.shield):'';
  if(status)label(status,x(actor.x),bottom,'#ffdf88');
  let rows=0;
  for(let i=changes.length-1;i>=0&&rows<3;i--){
   const {data:d,serverTick}=changes[i];
   if(d.targetId!==actor.id||d.lifeSeq!==actor.lifeSeq||view.serverTick-serverTick>=42)continue;
   const amount=[d.hp?'HP '+signed(d.hp):'',d.shield?'보호 '+signed(d.shield):''].filter(Boolean).join('  ');
   label(amount,x(actor.x),bottom+20*(++rows),d.hp<0?'#ffb3bc':d.hp>0?'#86efac':'#93e4ff');
  }
 }
 c.restore();
}
function hud(root,id,mode,actions){
 const entry=manifest.roster.find(a=>a.id===id);
 root.innerHTML=`<canvas aria-label="연습 전장"></canvas>
 <header><b></b><button class="swap">캐릭터 변경</button><button class="back">기록으로</button></header>
 <aside><button class="reset">↻ 다시 연습</button><select aria-label="더미 설정">
 <option value="recommended">더미 · 추천</option><option value="static">더미 · 고정</option><option value="patrol">더미 · 왕복</option>
 <optgroup label="공격"><option value="shot">공격 · 단발 탄</option><option value="melee">공격 · 근접</option></optgroup></select>
 <button class="tip">힌트</button></aside><p role="status">훈련 준비 중…</p>
 <div class="dojo-stick" aria-label="이동"><i></i></div>
 <span class="dojo-cancel">× 취소</span>
 <button class="dojo-attack"><strong>평타</strong><small></small></button>
 <button class="dojo-skill"><strong></strong><small></small></button>
 <footer>WASD 이동　·　Space 평타　·　Q 스킬</footer>`;
 const q=s=>root.querySelector(s),hint=q('p');
 copy(q('header b'),entry.emoji+' '+entry.name+' · 연습 중');
 copy(q('.dojo-skill strong'),display.cards[id].label||entry.name);
 q('.dojo-attack').title=display.cards[id].basic;
 q('.dojo-skill').title=display.cards[id].skill;
 q('select').value=mode;
 q('select').onchange=e=>actions.restart(e.target.value);
 q('select').onblur=()=>{if(document.activeElement===document.body)root.focus();};
 q('.swap').onclick=actions.change;q('.back').onclick=actions.back;
 q('.reset').onclick=()=>actions.restart(mode);
 let expiry=0,tip='';
 q('.tip').onclick=()=>{expiry=performance.now()+6500;hint.hidden=false;root.focus();};
 const slots=['attack','skill'].map(kind=>[kind,q('.dojo-'+kind+' small')]);
 return (state,input,paused)=>{
  if(!tip&&state){tip=state.hint;expiry=performance.now()+6500;}
  hint.hidden=!paused&&performance.now()>expiry&&!!state;
  copy(hint,paused?'잠시 멈춤':tip||'훈련 준비 중…');
  if(!state)return;
  for(const [kind,slot]of slots){
   const {frames,state:status}=input.state(kind);
   const recast=state.self.rw?.recast;
   copy(slot,status==='RECAST'?(id==='emoji-156'?'기폭':'재시전')+(recast?.left>1?' ×'+recast.left:''):
    status==='CHANNEL'?(state.self.rw.hold?'충전 중':'조작 중'):status==='READY'?'준비':frames>0?(frames/60).toFixed(1)+'초':
    ({DEAD:'회복 중',STUNNED:'기절',FROZEN:'정지',CAPTURED:'구속'})[status]||'대기');
  }
 };
}
export function start(root,id,mode,generation,actions,settings,idleWorker){
 const update=hud(root,id,mode,actions),canvas=root.querySelector('canvas');
 const timeline=new Timeline(),r=new LocalCanvas(canvas,timeline,{roomMeta:{graphicsPreset:'low',mode:'team-elim'},reducedMotion:settings.reducedMotion});
 // Local rather than network playback: no smoothing delay against a stale server sample.
 timeline.nextRenderTick=()=>timeline.samples.at(-1).state.serverTick;
 const worker=idleWorker||new Worker(new URL('../../../practice/worker.js',import.meta.url),{type:'module'});
 const controller=new AbortController(),{signal}=controller;
 let disposed=false,paused=false,raf=0,unread,current,sending=false,latest,timer;
 const commands=[],changes=[];
 function post(type,fields){if(!disposed)worker.postMessage({type,generation,...fields});}
 function flush(){
  if(sending||paused||disposed)return;
  const pair=commands.shift()||latest;
  if(!pair)return;
  if(pair===latest)latest=null;
  sending=true;post('control',pair);
 }
 function send(input,action){
  if(action){
   if(commands.length>=16){actions.fail();return;}
   commands.push({input,action});latest=null;
  }else latest={input};
  flush();
 }
 const controls=r.controls=new ArenaInput(root,r,settings.assist,send,signal);
 function resize(){controls.neutral();r.resize();}
 window.addEventListener('resize',resize,{signal});
 window.visualViewport?.addEventListener('resize',resize,{signal});
 for(const name of ['gesturestart','gesturechange','contextmenu'])root.addEventListener(name,e=>e.preventDefault(),{signal,passive:false});
 function draw(now){
  raf=0;
  if(disposed||paused||!unread)return;
  try{
   const state=unread;unread=null;
   const life=current?.self.lifeSeq;
   if(state.static){
    timeline.setStatic(state.static);
    r.extent=Math.max(220,...state.actors.map(a=>Math.abs(a.x-state.self.x)));
   }
   if(current&&(life!==state.self.lifeSeq||current.self.alive&&!state.self.alive)){controls.neutral();changes.length=0;controls.assist.scope.BRMP.aimHelpHeld=null;}
   for(const a of state.actors)if(a.id!=='self')a.emoji=a.team===state.self.team?'🛡️':'🎯';
   timeline.accept(state,now);timeline.offset={x:0,y:0};
   controls.enabled=true;
   for(const event of state.events){
    if(event.type==='PRACTICE_CHANGE'){if(changes.length>=16)changes.shift();changes.push(event);}
    else{timeline.event(event,now);r.poses.accept(event,state.actors,now);}
   }
   r.poses.snapshot(state,current?.serverTick,now,()=>{});
   const view=timeline.frame(now);
   r.draw(view,now);feedback(r,changes,view,state.patrol);
   update(state,controls,false);
   current=state;post('drawn');actions.ready();
  }catch(error){console.error(error);actions.fail();}
 }
 function schedule(){if(unread&&!paused&&!raf)raf=requestAnimationFrame(draw);}
 function sample(){controls.sample();}
 worker.onmessage=({data:m})=>{
  if(disposed||m.generation!==generation)return;
  if(m.type==='invalid')actions.fail();
  if(m.type==='consumed'){sending=false;flush();}
  if(m.type==='view'){unread=m.state;schedule();actions.ready();}
 };
 worker.onerror=worker.onmessageerror=actions.fail;
 post('start',{id,mode,version:fingerprint,paused});
 timer=setInterval(sample,1000/60);root.focus({preventScroll:true});
 return {
  get state(){return current;},
  pause(value){
   if(disposed||paused===value)return;
   paused=value;clearInterval(timer);cancelAnimationFrame(raf);raf=0;
   if(value){controls.neutral();controls.enabled=false;latest=null;commands.length=0;}
   else{controls.enabled=!!current;timer=setInterval(sample,1000/60);schedule();}
   post('pause',{value});update(current,controls,value);
  },
  dispose(reuse){
   if(disposed)return;
   controls.enabled=false;controller.abort();controls.neutral();
   clearInterval(timer);cancelAnimationFrame(raf);worker.onmessage=worker.onerror=worker.onmessageerror=null;
   post(reuse?'dispose':'stop');disposed=true;if(!reuse)worker.terminate();
   timeline.reset();r.reset();current=unread=latest=null;commands.length=changes.length=0;
   canvas.width=canvas.height=0;
   return reuse?worker:null;
  }
 };
}
