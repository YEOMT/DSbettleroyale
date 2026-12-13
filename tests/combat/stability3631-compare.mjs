// Read every attempted arm. Failed or incomplete pairs are retained, never
// turned into fast samples. Retests are separate cohorts, not replacements.
import fs from 'node:fs';
import path from 'node:path';
import {gzipSync,gunzipSync} from 'node:zlib';
import assert from 'node:assert/strict';
const [input,out,base,patch,condition]=process.argv.slice(2);
assert.equal(base,'2c9fcc8e03120756f9b6b7a93e500ca14dc0e856');
assert.match(patch,/^[0-9a-f]{40}$/);assert.notEqual(base,patch);
const [count,renderer,quality]=condition.split('_');
const players=Number(count);
fs.mkdirSync(out,{recursive:true});
const trials={},all={},failures=[];
const stages=['normal','overlap','burst','expired'];
const rawFrames={};
for(const key of fs.readdirSync(input).sort()){
 const file=path.join(input,key,'report.json');
 if(!fs.existsSync(file))throw Error('Missing report '+key);
 const data=JSON.parse(fs.readFileSync(file));
 const [round,profile,arm]=key.split('-');
 assert.equal(profile,condition);assert.ok(['base','patch'].includes(arm));
 assert.equal(data.round,round);assert.equal(data.players,players);
 assert.equal(data.renderer,renderer);assert.equal(data.quality,quality);
 assert.equal(data.sha,arm==='base'?base:patch);
 assert.equal(data.version,arm==='base'?'36.3.1':'36.3.2');
 if(data.error)data.error=data.error.split('    at ')[0].trim();
 trials[key]=data;
 rawFrames[key]=JSON.parse(gunzipSync(fs.readFileSync(path.join(input,key,'raw.json.gz'))));
 if(data.status!=='PASS')failures.push(key);
}
const median=arr=>{
 if(!arr.length)return null;
 const a=arr.slice().sort((x,y)=>x-y);
 return (a[Math.floor((a.length-1)*.5)]+a[Math.floor(a.length*.5)])*.5;
};
const round=n=>n==null?null:Math.round(n*1000)/1000;
{
 const samples=[],risks=[];
 const ids=new Set(Object.keys(trials).map(k=>k.split('-')[0]));
 assert.deepEqual([...ids],['1','2','3','4','5']);
 let baselinePass=0,candidatePass=0,authorityMatches=0;
 for(const id of ids){
  const [a,b]=['base','patch'].map(arm=>trials[[id,condition,arm].join('-')]);
  assert.ok(a&&b);
  if(a.status==='PASS')baselinePass++;
  if(b.status==='PASS')candidatePass++;
  if(a.outcome&&b.outcome){assert.deepEqual(a.outcome,b.outcome,'tick 789 round '+id);authorityMatches++;}
  if(a?.status!=='PASS'||b?.status!=='PASS')continue;
  assert.equal(a.version,'36.3.1');assert.equal(b.version,'36.3.2');
  for(const key of ['device','display','connections','syntheticStudents','players','quality','renderer','seed','graphics','browser','attacks','viewport','outcome'])
   assert.deepEqual(a[key],b[key],quality+' '+id+' '+key);
  samples.push([a,b]);
 }
 const summary=all[condition]={attempts:ids.size,matched:samples.length,baselinePass,candidatePass,authorityMatches,risks};
 for(const stage of stages){
  const row=summary[stage]={};
  for(const [field,keys]of [
   ['', ['stepCpu.p95','snapshotCpu.p95','pumpCpu.p95','sendCpu.p95','bytes']],
   ...['host','student'].map(role=>[role+'.',['frames','explosions','toggles.mean','calls.mean','vertices.mean','gap.p95','gap.p99','draw.mean','draw.p95','submit.mean',
    'layout.mean','info.mean','hp.mean','name.mean','level.mean','equipment.mean','sphere.mean','burst.mean',
    'misses.mean','canvases.mean','longTasks','heap.p95']])
  ]){
   for(const name of keys){
    const key=field+name;
    const [a,b]=[0,1].map(i=>median(samples.map(pair=>key.split('.').reduce((o,k)=>o?.[k],pair[i][stage])).filter(Number.isFinite)));
    const change=a>0&&b!=null?(b/a-1)*100:null;
    row[key]=[round(a),round(b),round(change)];
    if(change>10&&/^(stepCpu|pumpCpu|sendCpu|snapshotCpu|bytes)|\.(gap|draw|heap)\./.test(key))
     risks.push([stage,key,round(change)]);
   }
  }
 }
}
const info={base,patch,condition,schema:'base, patch, deltaPercent. Median of per-run statistics within complete pairs only.',failures,all};
fs.writeFileSync(path.join(out,'comparison.json'),JSON.stringify(info,null,2)+'\n');
fs.writeFileSync(path.join(out,'runs.json'),JSON.stringify(trials,(k,v)=>typeof v==='number'?round(v):v,1)+'\n');
fs.writeFileSync(path.join(out,'samples.json.gz'),gzipSync(JSON.stringify(rawFrames)));
console.log({failures});
for(const [quality,row]of Object.entries(all)){
 console.log(quality,row.matched,'/',row.attempts);
 for(const key of ['host.gap.p95','student.gap.p99','host.draw.mean','student.draw.mean','stepCpu.p95','snapshotCpu.p95','pumpCpu.p95','bytes'])
  console.log(key,row.overlap[key]);
 console.log('review',row.risks);
}
