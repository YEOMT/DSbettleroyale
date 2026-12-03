import test from 'node:test';import assert from 'node:assert/strict';
import {Controls} from '../../apps/client/src/input/controls.js';
import {actionState} from '../../apps/client/src/input/action-state.js';
import {aimGuide} from '../../apps/client/src/render/aim-guide.js';
import {legendsRotation,timeStopVisible,drawLegends,legendsProjectile} from '../../apps/client/src/render/legends360.js';
import {sampleFlight} from '../../apps/client/src/presentation/flight.js';
function fixture(t,id='emoji-155'){
 const listeners=new Map(),elements=new Map(),commands=[],batches=[];let now=1000;
 const on=(map,type,f)=>{if(!map.has(type))map.set(type,[]);map.get(type).push(f);};
 const make=()=>{const events=new Map(),captures=new Set(),classes=new Set();return {events,style:{},clientWidth:100,clientHeight:100,classList:{add:k=>classes.add(k),remove:k=>classes.delete(k)},setAttribute(){},querySelector(){return this.knob??=make();},getBoundingClientRect:()=>({left:0,top:0,width:100,height:100}),addEventListener:(type,f)=>on(events,type,f),setPointerCapture:id=>captures.add(id),hasPointerCapture:id=>captures.has(id),releasePointerCapture:id=>captures.delete(id)};};
 const document={hidden:false,getElementById:id=>{if(!elements.has(id))elements.set(id,make());return elements.get(id);},querySelectorAll:()=>[],addEventListener:(type,f)=>on(listeners,type,f)};
 for(const [key,value]of Object.entries({document,addEventListener:(type,f)=>on(listeners,type,f),innerWidth:800,innerHeight:600})){const old=Object.getOwnPropertyDescriptor(globalThis,key);Object.defineProperty(globalThis,key,{value,configurable:true,writable:true});t.after(()=>old?Object.defineProperty(globalThis,key,old):delete globalThis[key]);}
 t.mock.method(performance,'now',()=>now);
 const net={scope:{connectionEpoch:2,matchId:'m'},session:{},ws:{readyState:1},command:async(type,p)=>commands.push({type,...p}),send:(type,p)=>batches.push({type,...p})};
 const self={id:'a',abilityId:id,lifeSeq:3,alive:true,cooldown:0,basicCooldown:0,rw:{sourceTick:0,locks:{}},aimProfiles:{skill:{range:280,rangeMin:280,spec:{shape:'line',width:100}}}};
 const timeline={predicted:self,predict(){},preview(){},cancelPreview(){},samples:[],walls:[]};
 const c=new Controls(net,timeline);clearInterval(c.timer);c.enabled=true;c.assist.resolve=(_k,aim)=>({aim,rawAim:aim});
 const dispatch=(element,type,data={})=>{const e={key:'',target:{},button:0,preventDefault(){},...data};for(const f of(element?.events||listeners).get(type)||[])f(e);};
 return {c,self,net,commands,batches,dispatch,element:id=>document.getElementById(id),advance:()=>now+=250};
}
test('two-finger movement and Nika hold coexist; one PRESS and RELEASE, cancellation never fires and controls recover',t=>{
 const f=fixture(t),{c,dispatch,element,commands,batches}=f,stick=element('br-joystick'),skill=element('br-skill');
 dispatch(stick,'pointerdown',{pointerId:1,clientX:75,clientY:50});dispatch(skill,'pointerdown',{pointerId:2,clientX:50,clientY:50});
 assert.equal(c.pointer,1);assert.equal(c.heldSkill.source,'pointer:2');assert.equal(commands.length,1);assert.equal(commands[0].skillPhase,'PRESS');
 c.sendSample(c.move,true);assert.equal(batches.at(-1).commands.at(-1).skillHeld,true);assert.ok(batches.at(-1).commands.at(-1).move.x>0);
 dispatch(skill,'pointermove',{pointerId:2,clientX:50,clientY:90});dispatch(skill,'pointerup',{pointerId:2,clientX:50,clientY:90});
 dispatch(skill,'lostpointercapture',{pointerId:2});assert.deepEqual(commands.map(c=>c.skillPhase),['PRESS','RELEASE']);assert.deepEqual(commands[1].aim,{x:0,y:1});assert.equal(c.pointer,1);
 f.advance();dispatch(skill,'pointerdown',{pointerId:3,clientX:50,clientY:50});dispatch(skill,'pointercancel',{pointerId:3});assert.equal(commands.at(-1).skillPhase,'CANCEL');assert.equal(c.heldSkill,null);
 f.advance();dispatch(skill,'pointerdown',{pointerId:4,clientX:50,clientY:50});assert.equal(commands.at(-1).skillPhase,'PRESS');dispatch(stick,'pointerup',{pointerId:1});assert.deepEqual(c.move,{x:0,y:0});
});
test('MJ keyboard autorepeat cannot add casts, keyup releases, life/epoch changes cannot release a stale hold',t=>{
 const f=fixture(t,'emoji-152');f.dispatch(null,'keydown',{key:'q',code:'KeyQ',repeat:false});f.dispatch(null,'keydown',{key:'q',code:'KeyQ',repeat:true});assert.equal(f.commands.length,1);
 f.dispatch(null,'keyup',{key:'q'});assert.equal(f.commands.at(-1).skillPhase,'RELEASE');f.advance();f.c.beginHeld('key:q');const count=f.commands.length;f.net.scope.connectionEpoch++;f.c.endHeld('RELEASE');assert.equal(f.commands.length,count);
 f.advance();f.c.beginHeld('key:q');f.self.lifeSeq++;f.c.endHeld('RELEASE');assert.equal(f.commands.length,count+1);
});
test('held skills retain existing sound only on confirmed channel start or actual charged release',t=>{
 const f=fixture(t),played=[];f.c.audio={action:(...args)=>played.push(args)};
 f.c.beginHeld('key:q');const press=f.commands[0].seq;assert.equal(f.c.sounds.size,0);f.c.endHeld('RELEASE');const seq=f.commands.at(-1).seq;assert.notEqual(seq,press);assert.equal(f.c.sounds.get('skill').seq,seq);assert.equal(played.length,0);
 f.c.confirmShot({type:'FX',data:{sourceId:'a',kind:'swing',geometry:{confirmed:true,kind:'skill',seq:press,lifeSeq:3}}});assert.equal(played.length,0,'old press never consumes release sound');
 f.c.confirmShot({type:'FX',data:{sourceId:'a',kind:'swing',geometry:{confirmed:true,kind:'skill',seq,lifeSeq:3}}});assert.deepEqual(played,[['skill',3]]);
 f.advance();f.self.abilityId='emoji-152';f.c.beginHeld('key:q');const channelSeq=f.commands.at(-1).seq;assert.equal(played.length,1);
 f.c.confirmSounds({...f.self,actions:{skill:channelSeq,firedSkill:channelSeq}});assert.deepEqual(played,[['skill',3],['skill',2]]);
});
test('ordinary skill remains release-fired without a hold lease; stun cancellation and frozen input gating are separate',t=>{
 const f=fixture(t,'emoji-025'),skill=f.element('br-skill');f.dispatch(skill,'pointerdown',{pointerId:2,clientX:50,clientY:50});assert.equal(f.commands.length,0);
 f.dispatch(skill,'pointerup',{pointerId:2,clientX:50,clientY:50});assert.equal(f.commands.length,1);assert.equal(f.commands[0].skillPhase,undefined);f.c.sendSample({x:0,y:0},true);assert.equal('skillHeld'in f.batches.at(-1).commands.at(-1),false);
 f.self.abilityId='emoji-155';f.advance();f.c.beginHeld('key:q');f.self.stunned=5;f.c.clearBlockedGestures(f.self);assert.equal(f.commands.at(-1).skillPhase,'CANCEL');
 assert.equal(actionState({...f.self,stunned:0,rw:{frozen:true}},'skill').state,'FROZEN');
});
test('time stop holds the physical gesture without replay and paused shots never extrapolate past authority',t=>{
 const f=fixture(t);f.c.beginHeld('key:q');f.self.rw={sourceTick:40,frozen:true};f.c.clearBlockedGestures(f.self);assert.ok(f.c.heldSkill);assert.equal(f.commands.length,1);
 f.c.sendSample({x:1,y:0},true);assert.equal(f.batches.at(-1).commands.at(-1).skillHeld,true);f.c.endHeld('RELEASE');assert.equal(f.commands.length,2);
 const q={id:'q',kind:'projectile',x:30,y:40,dx:1,dy:0,speed:24,paused:true,path:[30,20,40,0,33,30,40,0]};
 assert.equal(sampleFlight(q,null,33,39),q);assert.equal(sampleFlight({...q,paused:false,path:[]},null,33,39).x,174);
});
test('server charge geometry and channel radius are exact, hold remains aimable despite cooldown and indefinite recast is bounded',()=>{
 const a={alive:true,x:2,y:3,cooldown:900,rw:{hold:{kind:'charge',range:541,width:173},locks:{skill:true}},aimProfiles:{skill:{spec:{shape:'line'},range:850,rangeMin:280}}};
 assert.equal(actionState(a,'skill').state,'CHANNEL');assert.equal(actionState(a,'skill').canAim,true);assert.equal(actionState(a,'skill').canFire,false);
 const guide=aimGuide(a,'skill',{aim:{x:0,y:1},power:1});assert.deepEqual([guide.range,guide.width,guide.x,guide.y],[541,173,2,544]);
 a.rw.hold={kind:'channel',range:360};assert.equal(aimGuide(a,'skill',{aim:{x:1,y:0},power:1}).radius,360);
 assert.equal(actionState({...a,rw:{recast:{left:0,indefinite:true}}},'skill').state,'RECAST_WAIT');
});
test('authority-only display ends on death/expiry and uses bounded primitives for charge, countdown, invulnerability and crescent',()=>{
 const calls=[],p=new Proxy({},{get:(_,key)=>(...args)=>calls.push({key,args})}),r={text:(...args)=>calls.push({key:'text',args})};
 const a={id:'a',alive:true,x:0,y:0,radius:30,rw:{sourceTick:60,timeStopEnd:120,gatesEnd:90,bombMark:{end:180},hold:{kind:'charge',start:0,end:120,range:565,width:180,dx:1,dy:0},rework360:{brickEnd:80,crab:{start:0,end:150,radius:150}}}};
 assert.equal(timeStopVisible([a]),true);drawLegends(r,p,{actors:[a]},1);assert.ok(calls.some(c=>c.key==='text'&&c.args[0]==='2'));assert.ok(legendsRotation(a)>0);assert.ok(calls.length<15);
 assert.equal(legendsProjectile(p,{style:'crescent-wave',x:0,y:0,dx:1,dy:0,radius:65},1),true);assert.equal(legendsProjectile(p,{style:'ordinary'},1),false);
 a.rw.sourceTick=180;assert.equal(timeStopVisible([a]),false);assert.equal(legendsRotation(a),0);a.alive=false;calls.length=0;drawLegends(r,p,{actors:[a]},1);assert.equal(calls.length,0);
});
