import {manifest} from '../../packages/content/src/manifest.js';
import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {parseManifest,reviewedMigrationScope,rosterMechanics,sameMechanics} from './roster-scope.mjs';
import {characterShards} from './character-shards.mjs';
import {focusedSelection} from './focused.mjs';
import {revision} from './proof.mjs';
const documentation=/^(docs\/.*\.md|README\.md)$/;
const style=/^apps\/client\/.*\.(css|webp|png|jpe?g|avif)$/;
// Only inert CSS/Markdown changes can be low risk. JS under ui may send commands.
export function classify(files, diff='') {
 const edits=files.filter(f=>!documentation.test(f)),docs=files.length>0&&!edits.length;
 const styles=!!edits.length&&edits.every(f=>style.test(f))&&!/@import|url\(/i.test(diff);
 const areas=new Set();
 for(const f of edits){
  if(style.test(f)){areas.add('presentation');if(!styles)areas.add('ui');continue;}
  // A known file must never hide a second, unknown executable in a mixed PR.
  let owned=false;
  for(const [area,pattern] of Object.entries({
   practice:/practice/,ceremony:/ceremony|awards365/,rewards:/feel365|battle-rewards|classroom-announcements/,
   audio:/audio/,ui:/\/ui\/|quiz|lobby|apps\/client\/.*\.html/,
   render:/render|camera|presentation|impact36|attack-pose|visibility|\/fx[/.]/,
   network:/net\/|input[./-]|server\/|protocol\/|timeline|connection|controls|prediction/,
   server:/server\/|transport|protocol\//,room:/room|lifetime|results?|rematch|memory|session|runner|lifecycle/,
   rules:/engine\/|content\/|supply|legendary/,growth:/overdrive357|v35-7|augment|growth|progression/,
   recovery:/recovery356|v35-6/,drive:/overdrive355|v35-5/,polish:/polish354/,
   signature:/signature359/,classroom:/classroom364|replay3641|classroom-authority/,
   dependencies:/package(-lock)?\.json|vite\.config|\.nvmrc/,
   releaseops:/deploy|workflow|tools\/ci|build|package.*json|vite\.config|AGENTS|\.nvmrc|releaseops/
  }))if(pattern.test(f)){areas.add(area);owned=true;}
  if(!owned)areas.add('shared');
 }
 if(!files.length)areas.add('shared');
 const has=(...keys)=>keys.some(k=>areas.has(k));
 const characters=docs?[]:[...new Set([...diff.matchAll(/emoji-\d{3}/g)].map(m=>m[0]))];
 return {schema:2,files,docsOnly:docs,risk:docs?'documentation':styles?'presentation':'high',
  areas:[...areas],characters,rosterSize:manifest.roster.length,
  focused:focusedSelection([...areas]),releaseRecommended:has('network','room','shared','render','classroom','dependencies'),
  roster10:!docs&&(files.some(f=>/roster10/.test(f))||characters.some(id=>/^emoji-1(4[1-9]|50)$/.test(id))),
  combat:!docs&&(files.some(f=>f.startsWith('tests/combat/'))||has('practice','ceremony','rewards','network','room','rules','render','ui','shared','dependencies')),
  common:!docs,browser:!docs,layout:has('presentation','render','shared','ui','dependencies'),
  audio:areas.has('audio'),representative:!docs,load:has('network','rules','shared','room','dependencies'),
  deep:[],notRun:['all77','full-camera','full-layout','real-time-quiz','600s-load','physical-classroom'],
  reason:docs?'Inert documentation only':styles?'CSS or static image, no external imports':'Executable/shared changes conservatively retain all quick unit/parity/integration checks'};
}
export function changes(base,cwd=process.cwd()){
 if(!/^[\w][\w./~-]*$/.test(base))throw Error('INVALID_BASE');
 const paths=args=>execFileSync('git',args,{encoding:'utf8',cwd}).split('\0').filter(Boolean);
 return [...new Set([...paths(['diff','--name-only','-z','--no-renames',base,'--']),...paths(['ls-files','-z','--others','--exclude-standard'])])].sort();
}
export function makePlan(base){
 const files=changes(base);
 // Generated full manifests are checked for all IDs by Quick. Their formatting
 // must not turn a ten-character patch into a full browser Deep Audit.
 const inputs=['apps/client','packages',':(exclude)packages/content/src/manifest.js',':(exclude)packages/content/src/display.js',':(exclude)packages/engine/src/world/roster-text.js'];
 let diff=execFileSync('git',['diff','--unified=0',base,'--',...inputs],{encoding:'utf8',maxBuffer:20e6});
 for(const file of execFileSync('git',['ls-files','-z','--others','--exclude-standard','--',...inputs],{encoding:'utf8'}).split('\0').filter(Boolean))diff+='\n'+fs.readFileSync(file,'utf8');
 const plan=classify(files,diff);plan.characters=plan.characters.filter(id=>manifest.roster.some(a=>a.id===id));
 if(files.includes('packages/engine/src/world/roster-text.js')){
  const previous=parseManifest(execFileSync('git',['show',base+':packages/content/src/manifest.js'],{encoding:'utf8',maxBuffer:20e6}));
  const focusedInputs=[...inputs,':(exclude)packages/engine/src/world/rules.js'];
  let focused=execFileSync('git',['diff','--unified=0',base,'--',...focusedInputs],{encoding:'utf8',maxBuffer:20e6});
  for(const file of execFileSync('git',['ls-files','-z','--others','--exclude-standard','--',...focusedInputs],{encoding:'utf8'}).split('\0').filter(Boolean))focused+='\n'+fs.readFileSync(file,'utf8');
  const scope=reviewedMigrationScope(previous,manifest,[...focused.matchAll(/emoji-\d{3}/g)].map(m=>m[0]));
  if(scope){plan.characters=scope.characters;plan.rosterTextMigration={base,preservedAuthorityEntries:scope.preserved,changed:scope.changed,removed:scope.removed,reason:'83-card text migration: full authority projection preserves 81 kits; retain both reworks and every explicit non-registry code reference. Quick/combat/representative/load unchanged.'};}
 }
 if(files.includes('packages/content/src/manifest.js')){
  // A numeric roster registration or a change far from a declaration may
  // have no literal emoji ID in the source diff. Compare final mechanics too.
  const prior=rosterMechanics(parseManifest(execFileSync('git',['show',base+':packages/content/src/manifest.js'],{encoding:'utf8',maxBuffer:20e6})));
  const current=rosterMechanics(manifest);
  plan.characters=[...new Set([...plan.characters,...Object.keys(current).filter(id=>!sameMechanics(prior[id],current[id]))])].sort();
 }
 plan.roster10 ||= plan.characters.some(id=>/^emoji-1(4[1-9]|50)$/.test(id));
 return {...plan,revision:revision(base)};
}
export function outputs(plan){
 return {docs:String(plan.docsOnly),combat:String(plan.combat),roster10:String(plan.roster10),
  releaseops:String(plan.areas.includes('releaseops')),characterShards:JSON.stringify(characterShards(plan.characters)),
  focused:JSON.stringify(Object.keys(plan.focused))};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const plan=makePlan(process.argv[2]||'origin/main');
 fs.mkdirSync('artifacts',{recursive:true});fs.writeFileSync('artifacts/check-plan.json',JSON.stringify(plan,null,2));
 if(process.env.GITHUB_OUTPUT)for(const [key,value]of Object.entries(outputs(plan)))fs.appendFileSync(process.env.GITHUB_OUTPUT,key+'='+value+'\n');
 console.log(JSON.stringify(plan,null,2));
}
