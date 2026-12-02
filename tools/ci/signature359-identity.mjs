// One attempt each. Exact v35.8.1 source, identical observer overlays, real builds.
import fs from 'node:fs';import path from 'node:path';import {execFileSync,spawnSync} from 'node:child_process';
import {sourceHash} from '../build-id.mjs';
const root=process.cwd(),baseSha='b2cc565cb747036c4aae2acd04eeef410cb67642',renderer=process.argv[2]||'canvas',quality=process.argv[3]||'low',group=process.argv[4]||'first',compare=process.env.SIGNATURE_COMPARE==='1';
const lag=process.env.SIGNATURE_LAG==='1',runTag=process.env.SIGNATURE_RUN_TAG||'';
if(runTag&&!/^[a-zA-Z0-9_-]+$/.test(runTag))throw Error('INVALID_SIGNATURE_RUN_TAG');
const out=path.resolve('artifacts/v35-9',`identity-pair-${renderer}-${quality}-${group}${lag?'-lag':''}${runTag?'-'+runTag:''}`);
if(fs.existsSync(path.join(out,'comparison.json')))throw Error('PRESERVE_EXISTING_ATTEMPT '+out);
fs.mkdirSync(out,{recursive:true});
const report={baseSha,renderer,quality,group,attempts:[],status:'NOT_RUN',visualJudgment:'NOT_VERIFIED',scope:'fixed authority fixtures, actual browser draws/filmstrips; not continuous-play or subjective feel proof'};
const git=args=>execFileSync('git',['-c','safe.directory='+root,...args],{encoding:'utf8',windowsHide:true});
function run(label,cwd,args,env={}){const start=Date.now(),r=spawnSync(process.execPath,args,{cwd,env:{...process.env,...env},encoding:'utf8',windowsHide:true,maxBuffer:16e6,timeout:480000});fs.writeFileSync(path.join(out,label+'.log'),(r.stdout||'')+'\n'+(r.stderr||''));const row={label,startedAt:start,ms:Date.now()-start,status:r.error?.code==='ETIMEDOUT'?'TIMEOUT':r.error?'INFRA_FAILURE':r.status===0?'PASS':'FAIL',exit:r.status};report.attempts.push(row);console.log(JSON.stringify(row));return row;}
function paired(cwd,label){const r=JSON.parse(fs.readFileSync(path.join(cwd,'dist/release.json'))),c=JSON.parse(fs.readFileSync(path.join(cwd,'dist/client/version.json')));for(const k of ['buildId','sourceHash','contentHash','protocolVersion','engineRevision'])if(r[k]!==c[k])throw Error('UNPAIRED '+label+' '+k);if(label==='candidate'&&r.sourceHash!==sourceHash())throw Error('STALE_CANDIDATE_BUILD');report.builds??=[];report.builds.push({label,...r});}
const liveName=label=>`identity-${label}-${renderer}-${quality}-${group}${lag?'-lag':''}`;
try{
 const versions=[];
 if(compare){
  const base=path.join(out,'source-baseline'),marker=path.join(base,'.baseline-sha');
  if(fs.existsSync(marker)&&fs.readFileSync(marker,'utf8').trim()!==baseSha)throw Error('WRONG_BASELINE');
  if(!fs.existsSync(marker)){fs.mkdirSync(base,{recursive:true});const tar=path.join(out,'baseline.tar');git(['archive','--format=tar','--output='+tar,baseSha]);execFileSync('tar',['-xf',tar,'-C',base],{windowsHide:true});fs.writeFileSync(marker,baseSha+'\n');}
  for(const file of ['tests/combat/signature359-identity.mjs','tests/combat/signature359-observer.mjs','tests/combat/signature359-scenes.mjs'])fs.copyFileSync(file,path.join(base,file));
  if(run('baseline-build',base,['tools/build.mjs']).status==='PASS')versions.push(['baseline',base]);
 }
 versions.push(['candidate',root]);report.head=git(['rev-parse','HEAD']).trim();
 for(const [label,cwd]of versions){
  paired(cwd,label);const attempt=run(label,cwd,['tests/combat/signature359-identity.mjs',renderer,quality,group],{CLASSROOM_BUNDLE:'1',LOAD_BUILT:'1',SIGNATURE_LABEL:label,SIGNATURE_CAPTURE:compare?'1':'0'});
  const dir=path.join(cwd,'artifacts/v35-9',liveName(label));
  if(fs.existsSync(dir+'/report.json')&&fs.statSync(dir+'/report.json').mtimeMs>=attempt.startedAt){attempt.report=liveName(label)+'/report.json';const data=JSON.parse(fs.readFileSync(dir+'/report.json'));attempt.rows=data.rows.length;attempt.reportStatus=data.status;fs.cpSync(dir,path.join(out,liveName(label)),{recursive:true});if(data.status!=='PASS')attempt.status=data.status==='INFRA_FAILURE'?'INFRA_FAILURE':'FAIL';}
  else if(attempt.status==='PASS'){attempt.status='INFRA_FAILURE';attempt.error='MISSING_FRESH_REPORT';}
 }
 report.status=report.attempts.length===(compare?3:1)&&report.attempts.every(a=>a.status==='PASS')?'PASS':'FAIL';
 // Preserve actual captured timings/images side by side; do not interpolate or
 // fabricate missing animation frames. Subjective polish remains a review step.
 let html='<!doctype html><meta charset="utf-8"><title>Signature actual frames</title><style>body{background:#111;color:#eee;font:16px sans-serif}section{border-top:1px solid #555}img{width:260px;max-width:31vw}small{display:block}</style><h1>Actual browser frame evidence</h1><p>Fixed-contact fixture. Different draw cadence remains visible; not an FPS comparison or fabricated synchronized playback.</p>';
 for(const a of report.attempts.filter(a=>a.report)){const data=JSON.parse(fs.readFileSync(path.join(out,a.report)));html+='<h2>'+a.label+'</h2>';for(const r of data.rows){html+='<section><h3>'+r.id+' '+r.name+' '+r.kind+'</h3>';for(const s of r.screens){html+='<p>'+['attacker/mobile','opponent/desktop','host/desktop'][s.role]+'</p>';for(const c of s.captures)html+=`<span><img src="${liveName(a.label)}/${c.file}"><small>u=${c.u.toFixed(3)}, bin=${c.bin}</small></span>`;}html+='</section>';}}
 fs.writeFileSync(path.join(out,'frames.html'),html);if(report.status!=='PASS')process.exitCode=1;
}catch(error){report.error=error.stack;report.status='INFRA_FAILURE';process.exitCode=1;}
finally{fs.writeFileSync(path.join(out,'comparison.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({status:report.status,attempts:report.attempts,dir:out}));}
