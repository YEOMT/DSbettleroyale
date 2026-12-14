// Compare the three prespecified paired runs, never select a subset.
// The fixed-scene verdict is independent of the classroom and physical tests.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {isDeepStrictEqual} from 'node:util';
const [control,candidate]=process.argv.slice(2);
const result={pairs:[],metric:'meanStudentDrawMs',targetPct:20,status:'INCOMPARABLE'};
const environment=['hash','seed','adapter','os','cpu','cores','browser','browserPages','buffer','dpr','preset','renderer','backend','quality','viewport','players','seconds','variant','harness','firstPaint','counts'];
const read=(dir,i)=>JSON.parse(fs.readFileSync(dir+'/pair'+i+'-canvas-low.json'));
const median=a=>[...a].sort((x,y)=>x-y)[1];
const worse=(a,b)=>b-a>Math.max(.1*a,2);
try{
 let common;
 for(let i=1;i<=3;i++){
  const a=read(control,i),b=read(candidate,i);common??=a;
  for(const [r,arm,sha] of [[a,'control',process.env.BASE_SHA],[b,'candidate',process.env.GITHUB_SHA]]){
   assert.equal(r.arm,arm);assert.equal(r.status,'PASS');assert.equal(r.build.buildId,sha);
   assert.ok(r.seconds>=90&&r.seconds<=120&&r.draw.n>=100&&r.frame.n>=100&&r.mean>0);
   for(const key of environment)assert.ok(isDeepStrictEqual(r[key],common[key]),'mismatch '+key+' pair '+i);
  }
  const pair={i,mean:[a.mean,b.mean],gainPct:100*(1-b.mean/a.mean),crate:[a.crate,b.crate],
   gap99:[a.frame.p99,b.frame.p99],burden:[a.hitch,b.hitch],long:[a.frame.slow,b.frame.slow]};
  pair.regression=[pair.mean,pair.gap99,pair.burden].some(x=>worse(...x))||pair.long[1]>pair.long[0];
  result.pairs.push(pair);
 }
 const gains=result.pairs.map(p=>p.gainPct);
 result.medianGainPct=median(gains);result.worstGainPct=Math.min(...gains);
 result.unresolved=result.pairs.some(p=>p.long.some(x=>x>0));
 result.status=result.pairs.some(p=>p.regression)?'REGRESSION':
  result.medianGainPct>=result.targetPct&&gains.filter(x=>x>0).length>=2?'IMPROVED':'NO_REGRESSION';
 result.goalMet=result.status==='IMPROVED'&&!result.unresolved;
}finally{
 console.log(result);fs.writeFileSync(candidate+'/comparison.json',JSON.stringify(result,null,2));
}
