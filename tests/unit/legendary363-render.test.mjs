import {test} from 'node:test';
import assert from 'node:assert/strict';
import {badgeLayout,drawEquipment} from '../../apps/client/src/render/legendary.js';
import {drawSphere,drawSandBurst,sphereRadius} from '../../apps/client/src/render/shinra.js';
import {drawSupply} from '../../apps/client/src/render/supplies.js';
import {Timeline} from '../../apps/client/src/presentation/timeline.js';
import {GameAudio} from '../../apps/client/src/audio/audio.js';
import {LEGENDARY as L,LEGENDARY_KINDS} from '../../packages/content/src/legendary-config.js';

function scene(){
 const ops=[];
 const paint=Object.fromEntries(['circle','dashedCircle','arc','ellipse','line','image','glyph','text'].map(name=>[name,(...a)=>ops.push([name,...a])]));
 const r={...paint,session:{roomMeta:{}},timeline:{samples:[]},cam:{x:0,y:0},cameraPose:{screenX:50,screenY:50},
    legendaryIcons:{},legendaryBadges:{},gloveSource:{},sandSource:{}};
 for(const kind of LEGENDARY_KINDS){
  r.legendaryIcons[kind]={};r.legendaryBadges[kind]={};r.legendaryBadges[kind+'-active']={};
 }
 const actor={id:'one',alive:true,lifeSeq:1,x:0,y:0,radius:40};
 const draw=t=>drawEquipment(r,paint,actor,{effectTick:t},1);
 return {r,paint,ops,actor,draw};
}

test('all four public drops, held medallions and elapsed rings use the supplied clocks',()=>{
 for(const kind of LEGENDARY_KINDS){
  const {r,paint,ops,actor:a,draw}=scene();
  for(const down of [false,true])drawSupply(r,paint,[0,0,down,kind,300,1020],.5,true,down?300:0);
  assert.deepEqual(ops.filter(x=>x[0]==='text').map(x=>x[1].split(' ').at(-1)),['5초','12초']);
  a.legendary={id:'l1',phase:'held',kind,life:1,start:10,end:10+L.hold};
  ops.length=0;draw(10);
  assert.equal(ops.length,1,'restore should not replay the pickup glint');
  assert.equal(ops[0][1],r.legendaryBadges[kind]);
  assert.equal(ops[0][4],12);
  assert.ok(ops[0][2]>0&&ops[0][3]<0);
  a.supply='haste';a.supplyEnd=600;
  a.legendary={...a.legendary,phase:'active',start:20,end:20+L[kind].ticks,charges:2};
  if(kind==='gauntlet')a.gauntlet={phase:'idle',end:a.legendary.end,shield:10};
  ops.length=0;draw(20+L[kind].ticks/2);
  assert.ok(!ops.some(x=>x[0]==='glyph'),'removed haste is never drawn');
  assert.ok(ops.some(x=>x[0]==='image'&&x[1]===r.legendaryBadges[kind+'-active']));
  const ring=ops.find(x=>x[0]==='arc'&&x[6]==='#6cf4de');
  assert.equal(ring[5]-ring[4],Math.PI);
  for(const hidden of [{alive:false},{lifeSeq:2}]){
   ops.length=0;drawEquipment(r,paint,{...a,...hidden,supply:undefined},{effectTick:30},1);assert.equal(ops.length,0);
  }
  delete a.supply;ops.length=0;draw(a.legendary.end);assert.equal(ops.length,0);
 }
});

test('screen-relative anchors avoid the active line and haste, including host overview',()=>{
 const a={x:0,y:0},small=badgeLayout(a,40,.1,true,0,null);
 assert.ok(small.size*.1>=7);
 assert.equal(badgeLayout(a,L.giant.radius,1,false,0,null).size,12);
 assert.ok(badgeLayout(a,40,.2,false,40,null).x<0);
 assert.ok(badgeLayout(a,40,1,false,0,{dx:.72,dy:-.69,range:400}).x<0);
 const nearby=new Map([['other',{hp:{x:16,y:18,w:28,h:4},level:{top:-26,w:20}}]]);
 assert.ok(badgeLayout(a,14,1,true,0,null,nearby).x<0);
});

test('only a newly observed, visible transition glints. Committed punch outlasts the clock without a badge',()=>{
 const {r,actor:a,ops,draw}=scene();
 r.timeline.samples.push({state:{serverTick:99,actors:[{...a}]}});
 a.legendary={id:'l1',phase:'held',kind:'gauntlet',life:1,start:100,end:820};
 draw(102);assert.ok(ops.some(x=>x[0]==='circle'));
 ops.length=0;draw(114);assert.deepEqual(ops.map(x=>x[0]),['image']);
 a.legendary.phase='active';a.legendary.end=530;
 a.gauntlet={phase:'dash',dx:1,dy:0,end:530,phaseEnd:538};
 ops.length=0;draw(531);
 assert.deepEqual(ops.filter(x=>x[0]==='image').map(x=>x[5]),['glove-left-one','glove-right-one']);
 assert.ok(ops.some(x=>x[0]==='line'));
});

test('an anonymous danger disk overlaps the viewport independently of its centre and caster',()=>{
 const {r,paint,ops}=scene();
 r.session.roomMeta.graphicsPreset='low';r.session.reducedMotion=true;
 const s={x:900,y:0,start:20,end:200,id:'s1'};
 assert.equal(sphereRadius(168)*2,L.shinra.diameter);
 assert.equal(sphereRadius(179)/sphereRadius(168),.88);
 assert.equal(sphereRadius(180),0);
 for(const tick of [20,43,44,187,188,199]){
  ops.length=0;drawSphere(r,paint,s,tick,1,100,100);
  assert.ok(ops.some(x=>x[0]==='dashedCircle'&&x[3]===990));
  assert.ok(ops.some(x=>x[0]==='circle'&&x[3]===675&&x[6]===(tick>=188?4:2.4)));
  assert.equal(ops.some(x=>x[0]==='line'),tick>=188);
 }
 ops.length=0;drawSphere(r,paint,s,200,1,100,100);drawSphere(r,paint,{...s,x:1070},24,1,100,100);
 assert.equal(ops.length,0);
 const fx={x:0,y:0,size:675,tick:200,id:'fx-1'};
 drawSandBurst(r,paint,fx,212,1,100,100);assert.equal(ops[0][3],675);
 ops.length=0;drawSandBurst(r,paint,fx,218,1,100,100);assert.equal(ops.length,0);
});

test('sphere progression bridges a 20 Hz expiry, stops on cancellation and freezes with shifted clocks',()=>{
 const s={id:'s1',x:1,y:0,start:0,end:180};
 const frame=(at,next,tick)=>{
  const t=new Timeline();
  const snap=(seq,spheres)=>({serverTick:at+3*(seq-1),actors:[],shots:[],snapshotSeq:seq,spheres});
  t.accept(snap(1,[s]),0);t.accept(snap(2,next),50);t.renderTick=tick;
  return t.frame(50);
 };
 assert.deepEqual(frame(177,undefined,179).spheres,[s]);
 assert.equal(frame(177,undefined,180).spheres,undefined);
 assert.equal(frame(66,undefined,67).spheres,undefined);
 const paused=frame(66,[{...s,start:3,end:183}],68);
 assert.equal(paused.effectTick-paused.spheres[0].start,66);
 assert.equal(s.start,0);
});

test('Pixi reuses the disk and both moving bands, rebuilding only the terminal boundary',()=>{
 const {r,paint,ops}=scene();
 let clears=0;
 class Graphics{
  position={set(){}};
  scale={set(){}};
  clear(){clears++;return this;}
 }
 Object.assign(r,{pixi:true,sprites:new Map(),paint:{brCombatPainter:()=>paint},
  world:{getChildIndex:()=>0,addChildAt(){},setChildIndex(){}},
  image:(source,x,y,radius,key)=>r.sprites.set(key,{source,x,y,radius})});
 const s={x:0,y:0,start:0,end:180,id:'s1'};
 for(const t of [0,23,24,25,100,167,168,179])drawSphere(r,paint,s,t,1,500,500,Graphics);
 assert.equal(r.sprites.size,4);
 assert.equal(clears,4);
 assert.equal(ops.filter(x=>x[0]==='dashedCircle').length,2);
 assert.equal(r.sprites.get('sand-rings-s1').warning,true);
});

test('pitch increases by phase, one blast per FX ID and no sound on mute',t=>{
 const hz=[],curve={setValueAtTime(){},exponentialRampToValueAtTime(){},linearRampToValueAtTime(){}};
 const ac={state:'running',currentTime:0,createOscillator:()=>({
  frequency:{...curve,setValueAtTime:f=>hz.push(f)},connect(){},start(){},stop(){}
 }),createGain:()=>({gain:curve,connect(){}})};
 const page=globalThis.document;t.after(()=>{if(page===undefined)delete globalThis.document;else globalThis.document=page;});
 globalThis.document={hidden:false};
 const audio={seen:new Set(),session:{},effects:true,controller:{ensure:()=>ac},volume:1,sand:GameAudio.prototype.sand};
 audio.sand('s1',0);audio.sand('s1',0);audio.sand('s1',5);
 assert.equal(hz.length,2);assert.ok(hz[1]>hz[0]);
 audio.sand('fx1','burst');audio.sand('fx1','burst');assert.equal(hz.length,3);
 audio.effects=false;audio.sand('fx2','burst');assert.equal(hz.length,3);
});
