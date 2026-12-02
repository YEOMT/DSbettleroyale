// Three exact builds, one attempt each, same scenario and browser harness.
// Existing live assertions and per-process ten-minute budget are unchanged.
import fs from 'node:fs';
import path from 'node:path';
import {execFileSync,spawnSync} from 'node:child_process';
import {sourceHash} from '../build-id.mjs';
import {closureBaselines,closureScenarios,compareReports,performanceStatus} from './closure3581-metrics.mjs';
const root=process.cwd(),renderer=process.argv[2]||'canvas',quality=process.argv[3]||'low',players=Number(process.env.POLISH_PLAYERS||20),rounds=5;
const scenario=closureScenarios.find(s=>s.renderer===renderer&&s.quality===quality&&s.players===players);
if(!scenario)throw Error('INVALID_CLOSURE_SCENARIO');
if(process.env.POLISH_ROUNDS&&Number(process.env.POLISH_ROUNDS)!==rounds)throw Error('CLOSURE_REQUIRES_FIVE_ROUNDS');
const out=path.resolve('artifacts/v35-8-1',`${renderer}-${quality}-${players}`),tag='-closure3581';fs.mkdirSync(out,{recursive:true});
const git=(args)=>execFileSync('git',['-c','safe.directory='+root,...args],{encoding:'utf8',windowsHide:true});
const report={baselines:closureBaselines,candidateSha:git(['rev-parse','HEAD']).trim(),...scenario,attempts:[],comparisons:[],functionStatus:'NOT_RUN',performanceStatus:'NOT_RUN',
 scope:'three production builds, same runner sequential; three real browser surfaces plus identical synthetic peers; physical devices and separate server/browser machines NOT_RUN'};
const name=label=>`live-${label}-${renderer}-${quality}-solo-${players}-prepared-r${rounds}${tag}`;
function run(label,cwd,args,env={}){
 const startedAt=Date.now(),started=performance.now(),r=spawnSync(process.execPath,args,{cwd,env:{...process.env,...env},windowsHide:true,encoding:'utf8',maxBuffer:16e6,timeout:600000});
 fs.writeFileSync(path.join(out,label+'.log'),(r.stdout||'')+'\n'+(r.stderr||''));
 const row={label,command:args.join(' '),startedAt,ms:performance.now()-started,exit:r.status,status:r.error?.code==='ETIMEDOUT'?'TIMEOUT':r.error?'INFRA_FAILURE':r.status===0?'PASS':'FAIL'};
 report.attempts.push(row);console.log(JSON.stringify(row));return row;
}
function archive({label,sha}){
 const base=path.join(out,'source-'+label),marker=path.join(base,'.baseline-sha');
 if(fs.existsSync(marker)&&fs.readFileSync(marker,'utf8').trim()!==sha)throw Error('BASELINE_SHA_MISMATCH');
 if(!fs.existsSync(marker)){
  fs.mkdirSync(base,{recursive:true});const tar=path.join(out,label+'.tar');git(['archive','--format=tar','--output='+tar,sha]);
  execFileSync('tar',['-xf',tar,'-C',base],{windowsHide:true});fs.writeFileSync(marker,sha+'\n');
 }
 // Test-only overlays: every version uses the same observation/fixture code.
 for(const file of ['tests/combat/recovery356-live.mjs','tests/combat/recovery356-browser-meter.mjs',
  'tests/combat/recovery357-probe.mjs','tests/combat/transport-probe.mjs','tests/combat/delivery-probe.mjs',
  'tests/combat/recovery356-profiler.mjs','tests/v35-7/scenario.mjs','tests/combat/polish354-authority.mjs','tests/combat/input-window-probe.mjs']){
  fs.mkdirSync(path.dirname(path.join(base,file)),{recursive:true});fs.copyFileSync(file,path.join(base,file));
 }
 return base;
}
try{
 const versions=[...closureBaselines.map(v=>({...v,cwd:archive(v)})),{label:'candidate',cwd:root}];
 for(const v of versions){
  if(v.label!=='candidate'&&run(v.label+'-build',v.cwd,['tools/build.mjs']).status!=='PASS')continue;
  const release=JSON.parse(fs.readFileSync(path.join(v.cwd,'dist/release.json'),'utf8')),
   client=JSON.parse(fs.readFileSync(path.join(v.cwd,'dist/client/version.json'),'utf8'));
  for(const key of ['buildId','sourceHash','protocolVersion','contentHash','engineRevision'])if(release[key]!==client[key])throw Error('UNPAIRED_BUILD '+v.label+' '+key);
  if(v.label==='candidate'&&release.sourceHash!==sourceHash())throw Error('CANDIDATE_BUILD_STALE');
  report.builds??=[];report.builds.push({label:v.label,...release});
  const result=run(v.label,v.cwd,['tests/combat/recovery356-live.mjs',v.label,renderer,quality],{
   SMOOTH358:'1',OVERDRIVE357:'1',CLASSROOM_BUNDLE:'1',LOAD_BUILT:'1',POLISH_ACTION_TRACE:'1',
   POLISH_PLAYERS:String(players),POLISH_ROUNDS:String(rounds),POLISH_RUN_TAG:tag,
  });
  const dir=path.join(v.cwd,'artifacts/v35-8',name(v.label));
  if(fs.existsSync(dir+'/report.json')&&fs.statSync(dir+'/report.json').mtimeMs>=result.startedAt){
   result.live=JSON.parse(fs.readFileSync(dir+'/report.json','utf8'));if(result.live.status==='PARTIAL')result.status='PARTIAL';
   fs.cpSync(dir,path.join(out,name(v.label)),{recursive:true});
  }else if(result.status==='PASS'){result.status='INFRA_FAILURE';result.error='MISSING_FRESH_REPORT';}
 }
 const expected=rounds+(players===20?4:0),live=label=>report.attempts.find(a=>a.label===label)?.live;
 for(const [before,after]of [['v357','v358'],['v357','candidate'],['v358','candidate']]){
  const rows=compareReports(live(before),live(after));report.comparisons.push({before,after,expected,performanceStatus:performanceStatus(rows,expected),rows});
 }
 const attempts=report.attempts;
 report.functionStatus=attempts.length===5&&attempts.every(a=>a.status==='PASS')?'PASS':attempts.some(a=>['FAIL','TIMEOUT','INFRA_FAILURE'].includes(a.status))?'FAIL':'PARTIAL';
 const current=report.comparisons.filter(c=>c.after==='candidate');
 report.performanceStatus=current.every(c=>c.performanceStatus==='PASS')?'PASS':current.every(c=>c.performanceStatus==='NOT_RUN')?'NOT_RUN':'PARTIAL';
 if(report.functionStatus!=='PASS')process.exitCode=1;
}catch(error){report.error=error.stack;report.functionStatus='INFRA_FAILURE';process.exitCode=1;}
finally{
 for(const row of report.attempts)if(row.live){row.report=name(row.label)+'/report.json';row.liveStatus=row.live.status;row.liveMs=row.live.ms;delete row.live;}
 fs.writeFileSync(path.join(out,'comparison.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify({functionStatus:report.functionStatus,performanceStatus:report.performanceStatus,comparisons:report.comparisons.map(c=>({before:c.before,after:c.after,windows:c.rows.length,status:c.performanceStatus}))}));
}
