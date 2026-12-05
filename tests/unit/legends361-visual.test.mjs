import test from 'node:test';
import assert from 'node:assert/strict';
import {legendsRotation,drawLegends,legendsEffect} from '../../apps/client/src/render/legends360.js';
import {overdriveShot} from '../../apps/client/src/render/overdrive-feedback.js';

const actor=(extra={})=>({id:'a',lifeSeq:1,alive:true,abilityId:'emoji-113',x:10,y:20,radius:30,rw:{sourceTick:30,rework360:{crab:{start:0,end:150,radius:150,pulses:1}}},...extra});
function painter(){const calls=[];return {calls,p:new Proxy({},{get:(_,key)=>(...args)=>calls.push({key,args})}),r:{text:(...args)=>calls.push({key:'text',args})}};}

test('Crab consumes its authority buffer at render cadence, stops on freeze, pause, expiry, stun and life change',()=>{
 const a=actor(),motions=new Map(),angles=[];
 for(let i=0;i<6;i++){a.rw.sourceTick=30+Math.floor(i/3)*3;angles.push(legendsRotation(a,25.5+i,i*1000/60,motions));}
 for(let i=1;i<angles.length;i++)assert.ok(Math.abs(angles[i]-angles[i-1]-.48)<1e-8,'no 20Hz staircase');
 const last=angles.at(-1);a.rw.frozen=true;a.rw.sourceTick+=30;a.rw.rework360.crab.start+=30;a.rw.rework360.crab.end+=30;
 assert.equal(legendsRotation(a,60,600,motions),last,'World pause preserves exact angle');
 a.rw.frozen=false;assert.equal(legendsRotation(a,60,700,motions,true),last,'overload pause preserves angle');
 legendsRotation(a,60,710,motions);assert.ok(motions.get('a').phase<=a.rw.sourceTick-a.rw.rework360.crab.start);
 a.stunned=1;assert.equal(legendsRotation(a,61,720,motions),0);assert.equal(motions.size,0);
 a.stunned=0;a.lifeSeq=2;a.rw.rework360.crab={start:60,end:210};assert.equal(legendsRotation(a,60,730,motions),0);assert.equal(motions.get('a').life,2);
 a.rw.sourceTick=210;assert.equal(legendsRotation(a,208,800,motions),0);assert.equal(motions.size,0);
 a.rw.sourceTick=61;a.alive=false;assert.equal(legendsRotation(a,61,810,motions),0);
});

test('Kira warning follows the marked life with the exact authority EXPANSION radius and expires at the server deadline',()=>{
 const a=actor({rw:{sourceTick:90,bombMark:{life:1,end:180,radius:528}}}),f=painter();
 drawLegends(f.r,f.p,{actors:[a]},1);assert.ok(f.calls.some(c=>c.key==='circle'&&c.args[0]===10&&c.args[1]===20&&c.args[2]===528));assert.ok(f.calls.some(c=>c.key==='text'&&c.args[0]==='2'));
 f.calls.length=0;a.x=60;a.rw.sourceTick=150;drawLegends(f.r,f.p,{actors:[a]},1);assert.ok(f.calls.some(c=>c.key==='circle'&&c.args[0]===60&&c.args[2]===528&&c.args[3]==='#f97316'));
 f.calls.length=0;a.rw.sourceTick=180;drawLegends(f.r,f.p,{actors:[a]},1);assert.equal(f.calls.length,0);
});

test('Nika authority range/width, finite max-charge highlight and release arm do not change actor coordinates',()=>{
 const a=actor({abilityId:'emoji-155',rw:{sourceTick:120,hold:{kind:'charge',start:0,end:120,range:850,width:260,dx:1,dy:0}}}),f=painter(),before=structuredClone(a);
 drawLegends(f.r,f.p,{actors:[a]},1);assert.deepEqual(a,before);assert.ok(f.calls.some(c=>c.key==='line'&&c.args[2]===860&&c.args[3]===150));assert.ok(f.calls.some(c=>c.key==='circle'&&c.args[3]==='#fff7d6'));
 f.calls.length=0;a.rw.sourceTick=129;drawLegends(f.r,f.p,{actors:[a]},1);assert.equal(f.calls.some(c=>c.key==='circle'&&c.args[3]==='#fff7d6'),false,'max-charge flash is not a loop');
 const fx={kind:'swing',style:'rw:elastic-charge',x:10,y:20,dx:1,dy:0,size:400,geometry:{confirmed:true,lifeSeq:1,width:140}};
 f.calls.length=0;assert.equal(legendsEffect(f.p,fx,.86,1,a),true);assert.ok(f.calls.some(c=>c.key==='line'&&Math.abs(c.args[2]-410)<1e-8));
 f.calls.length=0;assert.equal(legendsEffect(f.p,fx,.3,1,a),true);assert.equal(f.calls.length,0,'arm returns before original effect expiry');
 for(const alpha of [0,-.1,1.1])assert.equal(legendsEffect(f.p,fx,alpha,1,a),false);
 assert.equal(legendsEffect(f.p,fx,.86,1,{...a,lifeSeq:2}),false);
});

test('Crab contact and dart collapse require positive confirmed damage on the same live target',()=>{
 const a=actor(),b=actor({id:'b',lifeSeq:2}),f=painter(),fx={kind:'hit',style:'crab-spin',amount:8,x:30,y:0,dx:1,dy:0,size:12,geometry:{confirmed:true,lifeSeq:1,targetLife:2}};
 assert.equal(legendsEffect(f.p,fx,.8,1,a,b),true);assert.equal(f.calls.length,2);
 for(const patch of [{amount:0},{geometry:{...fx.geometry,confirmed:false}},{geometry:{...fx.geometry,targetLife:3}}]){f.calls.length=0;assert.equal(legendsEffect(f.p,{...fx,...patch},.8,1,a,b),false);assert.equal(f.calls.length,0);}
 f.calls.length=0;legendsEffect(f.p,{...fx,style:'dart-third'},.8,1,a,b);assert.equal(f.calls.length,1);
});

test('combo indicators are bounded to actual target life; existing purple painter retains its outline and projectile geometry',()=>{
 const a=actor({rw:{sourceTick:30,rework360:{hammer:{target:'b:2',targetId:'b',count:2,end:260},darts:[{targetId:'b',life:2,count:2,end:260}]}}}),b=actor({id:'b',lifeSeq:2,rw:{}}),f=painter();
 drawLegends(f.r,f.p,{actors:[a,b]},1);assert.equal(f.calls.length,5);f.calls.length=0;b.lifeSeq=3;drawLegends(f.r,f.p,{actors:[a,b]},1);assert.equal(f.calls.length,0);
 const q={style:'crayon-purple',x:10,y:20,dx:1,dy:0,radius:13.5},original=structuredClone(q);assert.equal(overdriveShot(f.p,q,1),true);assert.deepEqual(q,original);assert.equal(f.calls.length,3);assert.equal(f.calls[2].args[3],'#f3e8ff');assert.equal(f.calls[2].args[2],13.5);
});

test('World remaining time stays outside the name row; expired and mismatched-life displays do not persist',()=>{
 const a=actor({rw:{life:1,sourceTick:30,timeStopOwner:'a',timeStopEnd:120}}),f=painter();drawLegends(f.r,f.p,{actors:[a]},1);
 const label=f.calls.find(c=>c.key==='text');assert.deepEqual(label.args.slice(0,3),['2',54,-18]);assert.ok(label.args[2]>a.y-a.radius-26+8,'outside the name row');
 for(const rw of [{...a.rw,life:0},{...a.rw,sourceTick:120}]){f.calls.length=0;drawLegends(f.r,f.p,{actors:[{...a,rw}]},1);assert.equal(f.calls.length,0);}
 f.calls.length=0;drawLegends(f.r,f.p,{actors:[{...a,rw:{sourceTick:30,bombMark:{life:0,end:120,radius:240}}}]},1);assert.equal(f.calls.length,0,'old-life bomb mark remains hidden');
});

test('Pixi Kira countdown label stays above its backdrop without recreating the label',()=>{
 const a=actor({rw:{sourceTick:30,bombMark:{life:1,end:180,radius:240}}}),f=painter(),label={parent:{}},children=[];
 f.r.pixi=true;f.r.labels=new Map([['fx-legends-mark-a',label]]);f.r.fg={addChild(child){children.push(child);child.parent=this;}};
 drawLegends(f.r,f.p,{actors:[a]},1);drawLegends(f.r,f.p,{actors:[a]},1);assert.deepEqual(children,[label]);assert.equal(label.parent,f.r.fg);
});
