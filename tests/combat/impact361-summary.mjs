// Usage: node tests/combat/impact361-summary.mjs path/to/report.json [...]
// Print Markdown even for failed or missing files. Propagate failure to CI.
import fs from 'node:fs';
import assert from 'node:assert/strict';

const paths=process.argv.slice(2);
assert.ok(paths.length,'Pass the bound three-view report paths');
const roles=['first','second','host'],show=(n,d=1)=>Number.isFinite(n)?n.toFixed(d):'—';
const row=cols=>console.log('| '+cols.join(' | ')+' |');
function header(cols){row(cols);row(cols.map(()=>'---'));}
function quantile(values,q){
 if(!values.length)return '—';
 return show([...values].sort((a,b)=>a-b)[Math.ceil(values.length*q)-1],2);
}
function timings(values){
 return [quantile(values,.95),quantile(values,.99),quantile(values,1),values.filter(n=>n>50).length].join(' / ');
}
function metrics(scenes,i,group){
 const views=scenes.map(s=>s.views[i]),draw=views.flatMap(v=>v.draw),gap=views.flatMap(v=>v.gap);
 const heap=views.flatMap(v=>[v.heapStart,v.heapEnd]).filter(Number.isFinite).map(n=>n/2**20);
 const fps=gap.length*1000/gap.reduce((sum,n)=>sum+n,0);
 row([roles[i],group,draw.length,show(fps),timings(draw),timings(gap),
  [heap[0],Math.max(...heap),heap.at(-1)].map(n=>show(n)).join(' / ')]);
}
function marks(v,key){
 return Object.entries(v[key]).map(([id,value])=>id.slice(-3)+'='+value+'×'+(v.counts?.[id]?.[key]??'?')).join(', ')||'—';
}
for(const path of paths){
 if(!fs.existsSync(path)){
  console.log('Missing report '+path);process.exitCode=1;continue;
 }
 const t=JSON.parse(fs.readFileSync(path,'utf8'));
 console.log('\n## '+t.renderer+' '+(t.baseline?'baseline':'candidate')+' · '+t.status+' · '+show(t.ms/1000)+'s · '+t.rounds.length+' rounds\n');
 if(t.status!=='PASS'||t.missing.length||t.errors.length||t.rounds.length!==3||t.scenes.length!==12)process.exitCode=1;
 for(const item of t.missing)console.log('- FAIL '+item.join(' / '));
 if(t.error)console.log('- '+t.error.split('\n')[0]);
 for(const error of t.errors)console.log('- Browser error '+error);
 console.log('\nGroups use the same actions in both versions. Strong and travel include their recovery frames. Control includes hammer 1/2, periodic damage, 26% and healed HP.\n');
 header(['View','Scenes','Frames','FPS','Draw ms p95 / p99 / max / n>50','Gap ms p95 / p99 / max / n>50','JS heap MiB first / peak / last']);
 for(let i=0;i<3;i++){
  metrics(t.scenes,i,'all');
  metrics(t.scenes.filter(s=>['hammer-3','fist','nika'].includes(s.name)),i,'strong');
  metrics(t.scenes.filter(s=>['void','nova'].includes(s.name)),i,'travel');
  metrics(t.scenes.filter(s=>['hp-25','hp-10'].includes(s.name)),i,'low HP');
  metrics(t.scenes.filter(s=>['hammer-1','hammer-2','channel','hp-26','hp-100'].includes(s.name)),i,'control');
 }
 console.log('\nEach pose entry identifies the actor, hold milliseconds or stretch multiplier, and submitted image count. First draw is the first render at or after the contact tick.\n');
 header(['Scene','View','n','Hit level / HP','First draw ms after receipt / tick age ms','Freeze','Smear','Contact','HP flash','Edge n / min–max']);
 for(const {name,views} of t.scenes)for(const [i,v] of views.entries()){
  const hit=v.hits[0];
  row([name,roles[i],v.draw.length,hit?hit.level+' / '+show(hit.amount,2)+(hit.periodic?' DOT':''):'—',
   hit?show(hit.firstDraw)+' / '+show(hit.logicalAge):'—',marks(v,'freeze'),marks(v,'smear'),v.impacts,v.flashes.length,
   v.edge.length?v.edge.length+' / '+show(Math.min(...v.edge),3)+'–'+show(Math.max(...v.edge),3):'—']);
 }
}
