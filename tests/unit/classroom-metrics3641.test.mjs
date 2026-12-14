import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {observe,summary} from '../combat/classroom-metrics3641.mjs';

test('full-round histogram retains early stalls and exact excess despite quantile overflow',()=>{
 const histogram=observe({test:true}),h=histogram();
 assert.equal(h.stats(0).p99,null);
 for(const value of [100,250,500,1900.5])h.add(value);
 const tail=h.stats(30000);
 assert.equal(tail.overflow,1);assert.equal(tail.max,1900.5);
 assert.equal(tail.reliableP99,false);assert.equal(tail.p99,1000);
 assert.deepEqual(tail.perMinute,[8,6,4]);assert.equal(tail.msPerMinute,4701);
 for(let i=0;i<10000;i++)h.add(i<6000?16.66:33.33);
 const all=h.stats(120000);
 assert.deepEqual([all.n,all.p50,all.p95,all.p99,all.reliableP99],[10004,16.7,33.3,33.3,true]);
 assert.equal(all.max,1900.5);assert.equal(all.stall,3);
 assert.equal(all.msPerMinute,1175.25);assert.deepEqual(all.perMinute,[2,1.5,1]);
});

// Deliberately run the serialized probe with no module bindings, as a
// Playwright evaluate() would. No session tokens or network are involved.
function page(){
 let now=0;
 const clock={now:()=>now,timeOrigin:1e12};
 const net=Object.assign(new EventTarget(),{ws:{bufferedAmount:0},scope:{connectionEpoch:1},
  pending:new Map(),clock:{rtt:40,offset:500},send(){}});
 const controls={enabled:true,seq:0,batch:[],lastMove:{x:0,y:0},feedback:{},actions:{attack:0},gestures:new Map()};
 const timeline={samples:[],effects:[],history:[],lifeKey:'0:0',metrics:{corrections:[]},
  predict(command){this.history.push(command);},
  accept(s,at){this.samples.push({state:s,at});return true;},
  frame(){return {self:{alive:true},effects:this.effects,renderTick:1};}};
 const renderer={enabled:true,session:{},staticFloor:{field:{stats:{bytes:0}}},seenFx:new Set(),
  feedback(view){for(const fx of view.effects)this.seenFx.add(fx.id);},
  draw(view){this.feedback(view,now);now+=2;},
  frame(){this.draw(timeline.frame(),now);}};
 const ui={room:{phase:'BATTLE'},screen(){},self(){},battleHud(){}};
 const window=Object.assign(new EventTarget(),{requestAnimationFrame:fn=>fn(now),auditApp:{net,renderer,controls,timeline,ui}});
 const document=Object.assign(new EventTarget(),{hidden:false});
 const context={window,document,performance:clock};
 runInNewContext('('+observe.toString()+')()',context);
 window.stage('battle');
 return {window,document,net,timeline,ui,controls,
  status:detail=>net.dispatchEvent(Object.assign(new Event('status'),{detail})),
  at:t=>{now=t;},
  draw:(t,extra=false)=>{now=t;if(extra)renderer.frame();else window.requestAnimationFrame(()=>renderer.frame());},
  read:()=>runInNewContext('('+summary.toString()+')()',context)};
}

test('combat turns cannot inflate rAF or regular draws, confirmed hits occur once and only after submission',()=>{
 const p=page();
 p.draw(10);
 const hit={kind:'hit',geometry:{confirmed:true},id:10,receivedAt:14};
 p.timeline.effects=[hit,{...hit,id:11,preview:true},{...hit,id:12,geometry:{confirmed:true,periodic:true}}];
 p.draw(30,true);p.draw(110);p.draw(360);
 const s=p.read();
 assert.equal(s.frame.n,2);assert.equal(s.opportunity.n,2);assert.equal(s.allDrawGap.n,3);
 assert.equal(s.frame.stall,1);assert.equal(s.frame.count100,2);
 assert.equal(s.supplementalDraw.n,1);assert.equal(s.confirmedDraw.n,1);
 assert.equal(s.confirmedSupplemental.max,18);assert.equal(s.long,null);
 assert.equal(s.stalls.filter(v=>v.name==='frame'&&v.cause==='UNRESOLVED').length,2);
});

test('hidden/recovery time never enters foreground gaps; stage markers and sanitized causes survive rematch',()=>{
 const p=page();
 p.draw(10);p.at(20);p.document.hidden=true;p.document.dispatchEvent(new Event('visibilitychange'));
 p.at(2020);p.document.hidden=false;p.document.dispatchEvent(new Event('visibilitychange'));
 p.draw(2030);p.at(2040);p.status({connected:false,code:1006,reason:'private string'});
 p.at(3040);p.status({connected:true});p.draw(3050);p.draw(3080);
 p.at(3100);p.ui.room.phase='RESULTS';p.ui.screen('results');
 p.at(3400);p.window.stage('rematch');p.at(3600);
 const s=p.read();
 assert.equal(s.durationMs,100);assert.equal(s.frame.max,30);
 assert.equal(s.segments.hidden.durationMs,2000);assert.equal(s.segments.recovery.durationMs,1000);
 assert.equal(s.segments.results.durationMs,300);assert.equal(s.segments.rematch.durationMs,200);
 assert.equal(s.restores[0],1000);assert.equal(s.close[0][1],'abnormal');
 assert.ok(!JSON.stringify(s).includes('private string'));
 p.window.restart();const empty=p.read();
 assert.equal(empty.close.length,0);assert.equal(empty.received,0);assert.equal(empty.frame.n,0);
});

test('input latency needs an applied movement edge on this life; source gaps and age use separate clocks',()=>{
 const p=page();
 p.at(20);
 p.window.dispatchEvent(Object.defineProperties(new Event('keydown'),{key:{value:'d'},timeStamp:{value:12}}));
 p.draw(22);assert.equal(p.read().inputDraw.n,0);
 p.timeline.predict({seq:1,move:{x:1,y:0}});p.draw(28);
 p.at(40);p.timeline.accept({serverNow:530,serverTick:1});
 p.at(115);p.timeline.accept({serverNow:580,serverTick:4});
 const s=p.read();
 assert.equal(s.inputQueue.p95,8);assert.equal(s.inputs.moveStart.p95,18);
 assert.equal(s.arrivals.p95,75);assert.equal(s.sourceGap.p95,50);assert.equal(s.age.max,35);
 p.at(120);
 p.window.dispatchEvent(Object.defineProperties(new Event('keyup'),{key:{value:'d'},timeStamp:{value:115}}));
 p.timeline.lifeKey='1:0';p.timeline.predict({seq:2,move:{x:0,y:0}});p.draw(130);
 assert.equal(p.read().inputDraw.n,1);assert.equal(p.read().unmatched,1);
});
