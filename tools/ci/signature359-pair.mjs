// Exact v35.8.1 and candidate; existing live fixture, one attempt per build.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {sourceHash} from '../build-id.mjs';
import {signatureBaseline,signatureScenarios,signatureOverlays,compareSignatureReports,performanceStatus,lifecycleSummary} from './signature359-metrics.mjs';
const root=process.cwd(),renderer=process.argv[2]||'canvas',quality=process.argv[3]||'low',players=Number(process.env.POLISH_PLAYERS||20),rounds=5;
const scenario=signatureScenarios.find(s=>s.renderer===renderer&&s.quality===quality&&s.players===players);
if(!scenario)throw Error('INVALID_SIGNATURE_SCENARIO');
if(process.env.POLISH_ROUNDS&&Number(process.env.POLISH_ROUNDS)!==rounds)throw Error('SIGNATURE_REQUIRES_FIVE_ROUNDS');
const out=path.resolve('artifacts/v35-9',`${renderer}-${quality}-${players}`),tag='-signature359';fs.mkdirSync(out,{recursive:true});
if(fs.existsSync(path.join(out,'comparison.json')))throw Error('SIGNATURE_ATTEMPT_ALREADY_RECORDED');
const git=args=>execFileSync('git',['-c','safe.directory='+root,...args],{encoding:'utf8',windowsHide:true});
const sha256=file=>createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const report={baseline:signatureBaseline,candidateSha:git(['rev-parse','HEAD']).trim(),...scenario,attempts:[],comparison:[],functionStatus:'NOT_RUN',performanceStatus:'NOT_RUN',
 scope:'same runner sequential paired production builds; three actual browsers and identical synthetic peers; physical devices, separate machines and AWS NOT_RUN'};
const name=label=>`live-${label}-${renderer}-${quality}-solo-${players}-prepared-r${rounds}${tag}`;
function run(label,cwd,args,env={}){
 const startedAt=Date.now(),started=performance.now(),r=spawnSync(process.execPath,args,{cwd,env:{...process.env,...env},windowsHide:true,encoding:'utf8',maxBuffer:16e6,timeout:600000});
 fs.writeFileSync(path.join(out,label+'.log'),(r.stdout||'')+'\n'+(r.stderr||''));
 const row={label,command:args.join(' '),startedAt,ms:performance.now()-started,exit:r.status,status:r.error?.code==='ETIMEDOUT'?'TIMEOUT':r.error?'INFRA_FAILURE':r.status===0?'PASS':'FAIL'};
 report.attempts.push(row);console.log(JSON.stringify(row));return row;
}
function archive(){
 const base=path.join(out,'source-v3581'),marker=path.join(base,'.baseline-sha');
 if(fs.existsSync(marker)&&fs.readFileSync(marker,'utf8').trim()!==signatureBaseline.sha)throw Error('BASELINE_SHA_MISMATCH');
 if(!fs.existsSync(marker)){
  fs.mkdirSync(base,{recursive:true});const tar=path.join(out,'v3581.tar');git(['archive','--format=tar','--output='+tar,signatureBaseline.sha]);
  execFileSync('tar',['-xf',tar,'-C',base],{windowsHide:true});fs.writeFileSync(marker,signatureBaseline.sha+'\n');
 }
 // The unchanged authority fixture and observer code are identical in A and B.
 report.overlayHashes={};for(const file of signatureOverlays){
  fs.mkdirSync(path.dirname(path.join(base,file)),{recursive:true});fs.copyFileSync(file,path.join(base,file));
  const hash=sha256(file);if(sha256(path.join(base,file))!==hash)throw Error('OVERLAY_MISMATCH '+file);report.overlayHashes[file]=hash;
 }
 return base;
}
try{
 const base=archive(),versions=[{...signatureBaseline,cwd:base},{label:'candidate',cwd:root}];
 for(const version of versions){
  if(version.label!=='candidate'&&run('v3581-build',version.cwd,['tools/build.mjs']).status!=='PASS')continue;
  const release=JSON.parse(fs.readFileSync(path.join(version.cwd,'dist/release.json'),'utf8')),
   client=JSON.parse(fs.readFileSync(path.join(version.cwd,'dist/client/version.json'),'utf8'));
  for(const key of ['buildId','sourceHash','protocolVersion','contentHash','engineRevision'])if(release[key]!==client[key])throw Error('UNPAIRED_BUILD '+version.label+' '+key);
  if(version.label==='candidate'&&release.sourceHash!==sourceHash())throw Error('CANDIDATE_BUILD_STALE');
  report.builds??=[];report.builds.push({label:version.label,...release});
  if(report.builds.length===2)for(const key of ['protocolVersion','contentHash','engineRevision'])if(release[key]!==report.builds[0][key])throw Error('GAMEPLAY_FINGERPRINT_CHANGED '+key);
  const result=run(version.label,version.cwd,['tests/combat/recovery356-live.mjs',version.label,renderer,quality],{
   SMOOTH358:'1',OVERDRIVE357:'1',CLASSROOM_BUNDLE:'1',LOAD_BUILT:'1',POLISH_ACTION_TRACE:'1',SIGNATURE_INPUT_WINDOWS:'1',
   POLISH_PLAYERS:String(players),POLISH_ROUNDS:String(rounds),POLISH_RUN_TAG:tag,
  });
  const dir=path.join(version.cwd,'artifacts/v35-8',name(version.label));
  if(fs.existsSync(dir+'/report.json')&&fs.statSync(dir+'/report.json').mtimeMs>=result.startedAt){
   result.live=JSON.parse(fs.readFileSync(dir+'/report.json','utf8'));if(result.live.status==='PARTIAL')result.status='PARTIAL';else if(result.live.status!=='PASS')result.status='FAIL';
   fs.cpSync(dir,path.join(out,name(version.label)),{recursive:true});
  }else if(result.status==='PASS'){result.status='INFRA_FAILURE';result.error='MISSING_FRESH_REPORT';}
 }
 const baseline=report.attempts.find(a=>a.label==='v3581')?.live,candidate=report.attempts.find(a=>a.label==='candidate')?.live;
 report.expectedComparisons=rounds+(players===20?4:0);report.comparison=compareSignatureReports(baseline,candidate);
 report.lifecycle={baseline:lifecycleSummary(baseline),candidate:lifecycleSummary(candidate)};
 report.functionStatus=report.attempts.length===3&&report.attempts.every(a=>a.status==='PASS')?'PASS':report.attempts.some(a=>['FAIL','TIMEOUT','INFRA_FAILURE'].includes(a.status))?'FAIL':'PARTIAL';
 report.performanceStatus=performanceStatus(report.comparison,report.expectedComparisons);
 if(report.functionStatus!=='PASS')process.exitCode=1;
}catch(error){report.error=error.stack;report.functionStatus=report.attempts.some(a=>a.status==='FAIL')?'FAIL':'INFRA_FAILURE';process.exitCode=1;}
finally{
 for(const attempt of report.attempts)if(attempt.live){attempt.report=name(attempt.label)+'/report.json';attempt.liveStatus=attempt.live.status;attempt.liveMs=attempt.live.ms;delete attempt.live;}
 fs.writeFileSync(path.join(out,'comparison.json'),JSON.stringify(report,null,2));
 console.log(JSON.stringify({functionStatus:report.functionStatus,performanceStatus:report.performanceStatus,windows:report.comparison.length}));
}
