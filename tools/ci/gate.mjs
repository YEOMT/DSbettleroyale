import fs from 'node:fs';
import {isDeepStrictEqual} from 'node:util';
import {fileURLToPath} from 'node:url';
import {focused} from './focused.mjs';
import {makePlan,outputs} from './plan.mjs';
import {verifyBuild} from './proof.mjs';

const read=file=>JSON.parse(fs.readFileSync(file,'utf8'));
const conclusion=value=>({success:'PASS',failure:'FAIL',cancelled:'CANCELLED',timed_out:'TIMEOUT',startup_failure:'INFRA_FAILURE',skipped:'NOT_RUN'})[value]||'NOT_RUN';

export function gate(plan,expected,needs,receipts,proof){
 if(!plan||plan.schema!==2||!isDeepStrictEqual(plan,expected))throw Error('INVALID_OR_STALE_CHECK_PLAN');
 const chosen=Object.keys(plan.focused),out=outputs(plan);
 for(const id of chosen)if(!Object.hasOwn(focused,id))throw Error('UNKNOWN_SUITE '+id);
 const checks={quick:true,targeted:plan.common,combat:plan.combat,roster10:plan.roster10,
  'isolated-release':out.releaseops==='true',characters:out.characterShards!=='[]',focused:!!chosen.length};
 const results={};
 for(const [name,selected] of Object.entries(checks)){
  const actual=needs[name]?.result;
  const status=selected?conclusion(actual):actual==='skipped'?'NOT_APPLICABLE':'FAIL';
  results[name]={status,reason:selected?plan.reason:'not selected by changed areas '+(plan.areas.join(', ')||plan.risk)};
 }
 if(!isDeepStrictEqual(needs.quick?.outputs,out))results.outputs={status:'FAIL',reason:'plan/output mismatch'};
 if(!plan.docsOnly&&(!proof?.hash||!isDeepStrictEqual(plan.revision,proof.revision)))results.build={status:'FAIL',reason:'missing or stale build'};
 for(const [id,commands] of Object.entries(focused)){
  const receipt=receipts[id];
  if(!chosen.includes(id)){
   results[id]={status:receipt?'FAIL':'NOT_APPLICABLE',reason:'no corresponding owner in '+(plan.areas.join(', ')||plan.risk)};
   continue;
  }
  let status='NOT_RUN';
  if(receipt){
   const valid=receipt.id===id&&receipt.sha===plan.revision.tested&&receipt.buildHash===proof?.hash;
   const complete=isDeepStrictEqual(receipt.steps?.map(({args,env})=>({args,env})),commands);
   if(valid&&complete&&receipt.status==='PASS'&&receipt.steps.every(s=>s.status==='PASS'))status='PASS';
   else status=['TIMEOUT','INFRA_FAILURE','CANCELLED','NOT_RUN'].includes(receipt.status)?receipt.status:'FAIL';
  }
  results[id]={status,reason:plan.focused[id]};
 }
 for(const id of Object.keys(receipts))if(!Object.hasOwn(focused,id))throw Error('UNKNOWN_RECEIPT '+id);
 const ok=Object.values(results).every(r=>r.status==='PASS'||r.status==='NOT_APPLICABLE');
 return {status:ok?'PASS':'FAIL',revision:plan.revision,proof,results,releaseRecommended:plan.releaseRecommended};
}

// A job retry keeps earlier artifacts and unaffected jobs. Artifact IDs and
// download order are not chronological. Select by attempt, never by status.
export function readReceipts(dir,sha,current){
 const rows={},prefix='receipt-'+sha+'-';
 if(!fs.existsSync(dir))return rows;
 if(!Number.isSafeInteger(current)||current<1)throw Error('INVALID_ATTEMPT');
 for(const name of fs.readdirSync(dir)){
  const match=name.startsWith(prefix)&&/^([1-9]\d*)-([a-z0-9-]+)$/.exec(name.slice(prefix.length));
  if(!match||!Object.hasOwn(focused,match[2])||Number(match[1])>current)throw Error('INVALID_RECEIPT_PATH');
  const id=match[2],attempt=Number(match[1]),path=dir+'/'+name;
  if(!isDeepStrictEqual(fs.readdirSync(path),[id+'.json']))throw Error('INVALID_RECEIPT_FILES');
  const receipt=read(path+'/'+id+'.json');
  if(receipt.attempt!==attempt||receipt.id!==id||receipt.sha!==sha)throw Error('RECEIPT_MISMATCH');
  if(!rows[id]||attempt>rows[id].attempt)rows[id]=receipt;
 }
 return rows;
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const plan=read('artifacts/check-plan.json');
 const receipts=readReceipts('artifacts/receipt-runs',plan.revision.tested,Number(process.env.GITHUB_RUN_ATTEMPT||1));
 const proof=plan.docsOnly?null:verifyBuild(plan);
 const report=gate(plan,makePlan(process.env.BASE),JSON.parse(process.env.CI_NEEDS),receipts,proof);
 console.log(JSON.stringify(report,null,2));
 if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,
  ['### required-checks '+report.status,'','Tested '+report.revision.tested,'','Suite | Status | Reason','---|---|---',
   ...Object.entries(report.results).map(([k,v])=>[k,v.status,v.reason].join(' | ')),
   '',report.releaseRecommended?'Release evidence required for high-impact changes.':'Performance and device checks are separate.',''].join('\n'));
 if(report.status!=='PASS')process.exitCode=1;
}
