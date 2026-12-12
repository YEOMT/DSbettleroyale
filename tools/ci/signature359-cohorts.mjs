import {isDeepStrictEqual} from 'node:util';
import {signatureBaseline} from './signature359-metrics.mjs';

// Both cohorts compare releases with identical content. Only the explicit
// v36.1 -> v36.2 pair crosses a rule revision, with the new supply disabled.
const historicalRevision='v35.7-authority-1-overdrive-ii';
export function signatureCohort(name,head){
 if(name==='history')return {
  name,base:signatureBaseline,candidate:{label:'v359',sha:'85f10af366a547b0c4b4eb1f7c65ade66471a81a'},
  contentHash:'50bf66b2cf37e2bf137e107715510d4393aa5110f3787a5c0b5162ca09788598',
  revisions:[historicalRevision,historicalRevision]
 };
 if(name==='upgrade'&&/^[a-f0-9]{40}$/.test(head))return {
  name,base:{label:'v361',sha:'2d55aafba81cda39a935af72e8ce279b14e55ec3'},candidate:{label:'candidate',sha:head},
  contentHash:'a3b2ee6b89c35483b7121d235991d3e9a93e85bd629e2dd97d4c324f698b8c84',
  revisions:['v36.0-authority-1-legends','v36.2-authority-gauntlet']
 };
 throw Error('INVALID_SIGNATURE_COHORT');
}

export function verifySignatureBuild(release,client,source,label){
 for(const key of ['buildId','sourceHash','protocolVersion','contentHash','engineRevision']){
  if(!release[key]||release[key]!==client[key])throw Error('UNPAIRED_BUILD '+label+' '+key);
 }
 if(release.sourceHash!==source)throw Error('STALE_BUILD '+label);
}

export function verifySignaturePair(cohort,before,after){
 for(const key of ['protocolVersion','contentHash']){
  if(before[key]!==after[key])throw Error('GAMEPLAY_FINGERPRINT_CHANGED '+key);
 }
 if(before.contentHash!==cohort.contentHash||before.protocolVersion!==33)throw Error('UNEXPECTED_SIGNATURE_CONTENT_OR_PROTOCOL');
 if(before.engineRevision!==cohort.revisions[0]||after.engineRevision!==cohort.revisions[1])throw Error('GAMEPLAY_FINGERPRINT_CHANGED engineRevision');
}

// Keep a failed run's own diagnostics, but never compare mismatched windows.
export function verifySignatureWorkload(scenario,before,after){
 for(const data of [before,after]){
  for(const key of ['renderer','quality','players','rounds'])if(data[key]!==scenario[key])throw Error('SIGNATURE_SCENARIO_MISMATCH '+key);
  if(data.rows.length!==scenario.rounds)throw Error('SIGNATURE_ROUNDS_MISSING');
 }
 const modes=['solo','team-elim','team-capture','solo','team-capture'];
 for(const [i,mode] of modes.entries()){
  const alive=i===0&&scenario.players===20?[20,6,5,3,2]:[scenario.players];
  const builds=[before,after].map(report=>{
   const row=report.rows[i];
   if(row.round!==i+1||row.mode!==mode||row.rule!=='normal'||!isDeepStrictEqual(row.stages.map(s=>s.alive),alive))
    throw Error('SIGNATURE_WINDOW_MISMATCH '+(i+1));
   if(row.growth?.builds?.length!==scenario.players)throw Error('SIGNATURE_ROSTER_MISSING '+(i+1));
   return row.growth.builds.map(({ability,choices,paths})=>({ability,choices,paths}));
  });
  if(!isDeepStrictEqual(...builds))throw Error('SIGNATURE_ROSTER_MISMATCH '+(i+1));
 }
}
