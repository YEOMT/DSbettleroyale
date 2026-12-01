// Fixed, bounded component ablation. Run from repo root:
// node --expose-gc tools/performance/closure3581-ablation.mjs
// No server traffic, GPU, production access or speed-threshold assertions.
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {PerformanceObserver} from 'node:perf_hooks';
import assert from 'node:assert/strict';
import {parse} from 'acorn';
import {Container,Sprite,Texture} from 'pixi.js';
import {createWorld,destroyWorld,getTeacherState,getVisibleState,getHostVisibleState} from '../../packages/engine/src/index.js';
import {focus357,prepare357,finish357} from '../../tests/v35-7/scenario.mjs';

const refs={v357:'5585c8ca5f262d51e3732fb2115bab6e660fefd5',v358:'213d89a5534e2b9b595717d322edd5a45a0c0e20'};
const snapshotOnly=process.argv.includes('--snapshot-only');
const files={timeline:'apps/client/src/presentation/timeline.js',snapshot:'apps/server/src/ws/snapshot.js',renderer:'apps/client/src/render/renderer.js',pool:'apps/client/src/render/transient-sprites.js'};
const text=(ref,file)=>ref==='candidate'?fs.readFileSync(file,'utf8'):execFileSync('git',['show',ref+':'+file],{encoding:'utf8',windowsHide:true});
const sha=s=>createHash('sha256').update(s.replaceAll('\r\n','\n')).digest('hex');
const sources={},versions={};
for(const [label,ref]of Object.entries({...refs,candidate:'candidate'})){
 sources[label]={};versions[label]={ref,hashes:{}};
 for(const [key,file]of Object.entries(files)){
  if(label==='v357'&&key==='pool')continue;
  sources[label][key]=text(ref,file);versions[label].hashes[key]=sha(sources[label][key]);
 }
}
async function moduleFrom(source,file){
 const rewritten=source.replace(/from '([^']+)'/g,(full,p)=>`from '${p.startsWith('.')?pathToFileURL(path.resolve(path.dirname(file),p)).href:import.meta.resolve(p)}'`);
 return import('data:text/javascript;base64,'+Buffer.from(rewritten).toString('base64'));
}
const modules={};
for(const label of Object.keys(sources))modules[label]={
 Timeline:(await moduleFrom(sources[label].timeline,files.timeline)).Timeline,
 snapshotEncoder:(await moduleFrom(sources[label].snapshot,files.snapshot)).snapshotEncoder,
};
// The browser renderer cannot be imported in Node. Extract only its unchanged
// image method; instantiate real Pixi Containers/Sprites, without GPU rendering.
function imageClass(source){const c=parse(source,{ecmaVersion:'latest',sourceType:'module'}).body.find(n=>n.type==='ExportNamedDeclaration'&&n.declaration?.id?.name==='Renderer').declaration;const m=c.body.body.find(n=>n.key.name==='image');return new Function('Sprite','return class {'+source.slice(m.start,m.end)+'}')(Sprite);}
const pools={v357:null,v358:(await moduleFrom(sources.v358.pool,files.pool)).TransientSprites,candidate:(await moduleFrom(sources.candidate.pool,files.pool)).TransientSprites};
const imageClasses=Object.fromEntries(Object.entries(sources).map(([k,s])=>[k,imageClass(s.renderer)]));
const quantiles=a=>{const b=a.slice().sort((a,b)=>a-b);return {count:b.length,p95:b[Math.floor((b.length-1)*.95)]||0,p99:b[Math.floor((b.length-1)*.99)]||0,max:b.at(-1)||0};};
const flush=()=>new Promise(resolve=>setImmediate(resolve));
let gcEntries=[];const observer=new PerformanceObserver(list=>gcEntries.push(...list.getEntries().map(e=>({at:e.startTime,ms:e.duration,kind:e.detail.kind}))));observer.observe({entryTypes:['gc']});
async function measure(work){
 global.gc?.();await flush();await flush();gcEntries=[];
 const before=process.memoryUsage(),at=performance.now(),cpu=process.cpuUsage();
 const result=work();const end=performance.now(),used=process.cpuUsage(cpu),after=process.memoryUsage();
 await flush();await flush();
 const natural=gcEntries.filter(e=>e.at>=at&&e.at<end);global.gc?.();await flush();const retained=process.memoryUsage();
 return {...result,wallMs:end-at,cpuMs:(used.user+used.system)/1000,memory:{before,after,retained,retainedHeapDelta:retained.heapUsed-before.heapUsed},gc:{count:natural.length,totalMs:natural.reduce((n,e)=>n+e.ms,0),...quantiles(natural.map(e=>e.ms)),kinds:natural.map(e=>e.kind)}};
}
function timeline(T,frames,check=false){
 const t=new T(),cost=[],output=[];let checksum=0;
 for(let frame=0;frame<frames;frame++){
  const now=frame*1000/60,tick=frame+100;
  if(frame%3===0){
   const actors=Array.from({length:30},(_,i)=>({id:'p'+i,x:tick*3+i*10,y:i*15,lifeSeq:1,warpSeq:0,alive:true}));
   const shots=Array.from({length:200},(_,i)=>({id:'q'+i,owner:'p'+i%30,life:1,kind:'projectile',native:true,x:tick*5,y:i*8,dx:5,dy:0,start:0,rangeRemaining:10000,actionKind:'attack',actionSeq:i,ordinal:0}));
   t.accept({snapshotSeq:frame/3+1,serverTick:tick,actors,shots},now);t.effects=[];
   for(let i=0;i<100;i++)t.event({type:'FX',serverTick:tick-5,eventId:'fx'+i,data:{kind:'swing',sourceId:'p'+i%30,targetId:'p'+(i+1)%30,geometry:{lifeSeq:1,targetLife:1,displayMs:200}}},now);
   for(let i=0;i<30;i++)t.event({type:'SHOT_SPAWN',serverTick:tick,eventId:'q'+i,data:shots[i]},now);
  }
  const at=performance.now(),v=t.frame(now);cost.push(performance.now()-at);checksum+=v.actors[4].x+v.shots.length+v.effects.length;if(check)output.push(v);
 }
 const bounds={samples:t.samples.length,indexes:t.sampleIndexes?.length||0};t.reset();assert.equal(t.samples.length,0);assert.equal(t.sampleIndexes?.length||0,0);
 return {checksum,output:check?output:undefined,frameMs:quantiles(cost),bounds,afterReset:{samples:t.samples.length,indexes:t.sampleIndexes?.length||0}};
}
function sprites(label,frames,check=false){
 const r=new imageClasses[label]();r.pixi=true;r.texture=()=>Texture.EMPTY;r.sprites=new Map();r.world=new Container();r.transientSprites=pools[label]?new pools[label]():null;
 let created=0,peak=0,prior=[];const seen=new WeakSet(),cost=[],output=[];
 // Compare effective rendering under the actual default world, while retaining
 // the raw inherit/normal difference in the report (not silently dropping it).
 const effectiveBlend=s=>s.blendMode!=='inherit'?s.blendMode:s.parent?effectiveBlend(s.parent):'normal';
 const state=s=>[s.x,s.y,s.width,s.height,s.rotation,s.alpha,s.skew.x,s.skew.y,s.anchor.x,s.anchor.y,s.tint,effectiveBlend(s)];
 for(let frame=0;frame<frames;frame++){
  const at=performance.now(),current=[];
  for(let i=0;i<60;i++){const key='shot-'+frame+'-'+i;r.image({},frame+i,i*2,8,key,i*.01,.9,.1,{axisX:1,axisY:0});const sprite=r.sprites.get(key);if(!seen.has(sprite)){seen.add(sprite);created++;}current.push(key);}
  peak=Math.max(peak,r.sprites.size);if(check)output.push(r.world.children.map(state));
  for(const key of prior){const sprite=r.sprites.get(key);r.transientSprites?r.transientSprites.release(sprite):sprite.destroy();r.sprites.delete(key);}prior=current;cost.push(performance.now()-at);
 }
 for(const key of prior){const sprite=r.sprites.get(key);r.transientSprites?r.transientSprites.release(sprite):sprite.destroy();r.sprites.delete(key);}
 const reserve=r.transientSprites?.size||0;r.transientSprites?.clear();r.world.destroy({children:true});assert.equal(r.transientSprites?.size||0,0);
 return {created,peak,reserve,afterReset:0,frameMs:quantiles(cost),output:check?output:undefined};
}
function snapshotFixture(players){
 const world=createWorld(undefined,{mode:'team-capture',teamCount:2},'bench3581',Array.from({length:players},(_,i)=>({id:'synthetic-'+i,name:'Synthetic '+i,abilityId:focus357[i%focus357.length],team:i%2+1})));
 world.game.participants.forEach((p,i)=>{prepare357(world,p,i);p.pos.x=i%5*35;p.pos.y=Math.floor(i/5)*35;});finish357(world);
 const teacher=getTeacherState(world),views=[getHostVisibleState(teacher),...world.game.participants.map(p=>getVisibleState(world,p.remoteId,undefined,teacher))];
 for(const view of views)if(view.self){delete view.self.aimProfiles;delete view.self.visualProfiles;view.self.profileRevision=1;}
 return {world,teacher,views};
}
function snapshots(encode,f,frames){const costs=[],scope={roomInstanceId:'synthetic',matchId:'bench3581',connectionEpoch:1};let bytes=0;
 for(let i=0;i<frames;i++){const start=performance.now(),fn=encode(f.teacher,i,123+i);for(const view of f.views)bytes+=fn(view,scope).length;costs.push(performance.now()-start);}
 return {bytes,snapshotMs:quantiles(costs),views:f.views.length,boxes:f.teacher.farm.b.length};
}
const rawBlendDefaults={};for(const label of Object.keys(pools)){const p=pools[label]?new pools[label]():null,s=p?p.take(Texture.EMPTY):new Sprite(Texture.EMPTY);rawBlendDefaults[label]=s.blendMode;s.destroy();p?.clear();}
const report={schema:1,versions,rawBlendDefaults,selectedComponents:snapshotOnly?['snapshot']:['timeline','sprites','snapshot'],environment:{node:process.version,platform:process.platform,exposedGC:typeof global.gc==='function'},scope:'isolated CPU/allocation ablation, no GPU/network/physics; p95/p99 are component cost, NOT live snapshot/WS/frame delay',protocol:{trials:3,orders:[['v357','v358','candidate'],['candidate','v358','v357'],['v358','v357','candidate']],warmups:{timelineFrames:1200,spriteFrames:100,snapshotFrames:150},measured:{timelineFrames:6000,spriteFrames:400,snapshotFrames:450},gc:'Forced collection only outside measured block; natural GC duration filtered by block timestamps; RSS includes process/JIT/native high-water effects, retained heap after GC not leak proof'},rows:[]};
try{
 if(!snapshotOnly){
 const expectedTimeline=timeline(modules.v357.Timeline,300,true).output,expectedSprites=sprites('v357',5,true).output;
 for(const label of ['v358','candidate']){assert.deepEqual(timeline(modules[label].Timeline,300,true).output,expectedTimeline);assert.deepEqual(sprites(label,5,true).output,expectedSprites);}
 for(const label of Object.keys(modules)){timeline(modules[label].Timeline,1200);sprites(label,100);}
 for(let trial=0;trial<3;trial++)for(const label of report.protocol.orders[trial])for(const component of ['timeline','sprites']){
  const row={trial,label,component,...await measure(()=>component==='timeline'?timeline(modules[label].Timeline,6000):sprites(label,400))};report.rows.push(row);console.log(JSON.stringify({component,trial,label,cpuMs:row.cpuMs,wallMs:row.wallMs,gc:row.gc.count}));
 }
 }
 for(const players of [20,30]){
  const f=snapshotFixture(players);
  try{
   const scope={roomInstanceId:'synthetic',matchId:'bench3581',connectionEpoch:1};
   for(const view of f.views){const expected=modules.v357.snapshotEncoder(f.teacher,1,123)(view,scope);for(const label of ['v358','candidate'])assert.deepEqual(modules[label].snapshotEncoder(f.teacher,1,123)(view,scope),expected);}
   for(const label of Object.keys(modules))snapshots(modules[label].snapshotEncoder,f,150);
   for(let trial=0;trial<3;trial++)for(const label of report.protocol.orders[trial]){const row={trial,label,component:'snapshot',players,...await measure(()=>snapshots(modules[label].snapshotEncoder,f,450))};report.rows.push(row);console.log(JSON.stringify({component:'snapshot',players,trial,label,cpuMs:row.cpuMs,wallMs:row.wallMs,gc:row.gc.count}));}
  }finally{destroyWorld(f.world);}
 }
 for(const players of [20,30])assert.equal(new Set(report.rows.filter(r=>r.component==='snapshot'&&r.players===players).map(r=>r.bytes)).size,1);
 report.status='PASS';
}catch(error){report.status='FAIL';report.error=error.stack;process.exitCode=1;}
finally{observer.disconnect();fs.mkdirSync('artifacts/v35-8-1',{recursive:true});fs.writeFileSync('artifacts/v35-8-1/'+(snapshotOnly?'ablation-snapshot-after-revert.json':'ablation.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,rows:report.rows.length,error:report.error}));}
