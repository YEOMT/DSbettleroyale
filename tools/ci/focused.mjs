import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {directoryHash,verifyBuild} from './proof.mjs';

const scene=(name,args=[],env={})=>({args:['tests/combat/'+name+'.mjs',...args],env});
const live=(name,mode='solo',extra={})=>scene(name,['candidate','canvas','low'],{POLISH_MODE:mode,POLISH_PLAYERS:'20',POLISH_ROUNDS:'1',...extra});
// Commands are owned here, never interpolated from diff text, PR metadata or artifact contents.
export const focused={
 practice:[{args:['tests/browser/practice365.mjs'],env:{}}],
 ceremony:[{args:['tests/browser/awards365.mjs'],env:{}}],
 // Vite sets NODE_ENV=production in the building process. Isolate each
 // fixture authority (as in the other renderer pairs) from the previous build.
 rewards:['canvas','pixi'].map(renderer=>({args:['tests/browser/feel365.mjs',renderer],env:{}})),
 lobby:[scene('lobby364')],
 classroom:[scene('classroom364',['canvas','low','20','3','same'],{CLASSROOM_UPGRADE:'1'})],
 replay:[scene('replay3641',['60','canvas','low'])],
 controls:[scene('recovery356-grapple'),...['canvas','pixi'].map(r=>scene('polish354-feedback',[r]))],
 transport:[scene('polish354-server',['ci','30','1'],{LOAD_BUILT:'0',CLASSROOM_BUNDLE:'0'})],
 'recovery-live':[live('recovery356-live','solo',{OVERDRIVE357:'1',POLISH_ACTION_TRACE:'1'})],
 'drive-live':[live('overdrive355-live')],
 'polish-live':[live('polish354','team-capture')]
};
for(const renderer of ['canvas','pixi']){
 const quality=renderer==='canvas'?'low':'balanced';
 focused['signature-'+renderer]=[
  scene('impact364-live',[renderer,'low']),
  ...(renderer==='pixi'?[scene('impact364-live',['pixi','balanced'])]:[]),
  ...(renderer==='canvas'?[scene('signature359-identity',[renderer,quality,'all'],{SIGNATURE_TRACE:'1'})]:[])
 ];
 focused['recovery-'+renderer]=[scene('recovery356-identity',[renderer,quality])];
 focused['drive-'+renderer]=[
  ...(renderer==='canvas'?[scene('overdrive355-balance',['candidate'])]:[]),
  scene('overdrive355-identity',[renderer,renderer==='canvas'?'low':'high'])
 ];
 focused['tiers-'+renderer]=[scene('overdrive357-identity',[renderer,quality],{OVERDRIVE_GROUP:'all'})];
}
// Keep the original partition boundaries for expensive software WebGL.
const signatureParts=['first','second','third'].map(group=>{
 const key='signature-pixi-'+group;
 focused[key]=[scene('signature359-identity',['pixi','balanced',group],{SIGNATURE_TRACE:'1'})];
 return key;
});
const tierParts=['tiers-pixi','tiers-pixi-second'];
for(const [i,id] of tierParts.entries())focused[id]=[scene('overdrive357-identity',['pixi','balanced'],{OVERDRIVE_GROUP:i?'second':'first'})];

export function focusedSelection(areas){
 const selected={};
 const include=(ids,...owners)=>{
  const matched=owners.filter(a=>areas.includes(a));
  if(matched.length)for(const id of ids)selected[id]=matched.join(', ');
 };
 include(['practice'],'practice','shared','dependencies','rules','room','ui');
 include(['ceremony'],'ceremony','shared','dependencies','room','ui');
 include(['rewards'],'rewards','shared','dependencies','rules','render','growth');
 include(['lobby'],'ui','presentation','dependencies','shared');
 include(['classroom','replay'],'render','network','room','shared','dependencies','classroom');
 include(['controls'],'network','room','rules','shared','recovery','polish','dependencies');
 include(['transport'],'server','room','polish','dependencies');
 include(['recovery-live'],'growth','network','room','recovery','dependencies');
 include(['drive-live'],'growth','drive','dependencies');
 include(['polish-live'],'room','polish','dependencies');
 for(const r of ['canvas','pixi']){
  include(r==='pixi'?['signature-pixi',...signatureParts]:['signature-canvas'],'render','rules','shared','dependencies','signature');
  include(['recovery-'+r],'render','rules','shared','dependencies','recovery');
  include(['drive-'+r],'render','rules','shared','dependencies','drive');
  include(r==='pixi'?tierParts:['tiers-canvas'],'render','rules','shared','dependencies','growth');
 }
 return selected;
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const id=process.argv[2],plan=JSON.parse(fs.readFileSync('artifacts/check-plan.json'));
 if(!Object.hasOwn(focused,id)||!Object.hasOwn(plan.focused,id))throw Error('UNKNOWN_OR_UNSELECTED_SUITE');
 const dir='artifacts/receipts',report={id,sha:process.env.GITHUB_SHA,attempt:Number(process.env.GITHUB_RUN_ATTEMPT||1),status:'NOT_RUN',steps:[]};
 fs.mkdirSync(dir,{recursive:true});
 const save=()=>fs.writeFileSync(dir+'/'+id+'.json',JSON.stringify(report,null,2));
 const start=Date.now();
 try{
  report.buildHash=verifyBuild(plan).hash;
  for(const {args,env} of focused[id]){
   const row={args,env,status:'NOT_RUN'};
   report.steps.push(row);save();
   const t=Date.now(),r=spawnSync(process.execPath,args,{stdio:'inherit',windowsHide:true,
    timeout:Math.max(1,450000-(t-start)),env:{...process.env,CLASSROOM_BUNDLE:'1',LOAD_BUILT:'1',
     PLAYWRIGHT_CHANNEL:args.includes('pixi')?'chromium':'',...env}});
   row.ms=Date.now()-t;
   row.status=r.error?.code==='ETIMEDOUT'?'TIMEOUT':r.error||r.signal?'INFRA_FAILURE':r.status===0?'PASS':'FAIL';
   if(!['polish354-server','overdrive355-balance'].some(name=>args[0].endsWith('/'+name+'.mjs'))&&fs.existsSync('artifacts/classroom-client'))
    row.client={variant:'private-observer',hash:directoryHash('artifacts/classroom-client')};
   save();
  }
  report.status=report.steps.find(row=>row.status!=='PASS')?.status||'PASS';
  if(report.status!=='PASS')process.exitCode=1;
 }catch(error){report.status='INFRA_FAILURE';throw error;}
 finally{report.ms=Date.now()-start;save();console.log(JSON.stringify(report));}
}
