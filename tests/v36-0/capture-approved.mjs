// Explicit review tool, never executed by CI. Freezes exact authorized leaves.
import fs from 'node:fs';import assert from 'node:assert/strict';
import {manifest} from '../../packages/content/src/manifest.js';
import {createRuleContext} from '../../packages/engine/src/index.js';
import {runtimeProfiles} from '../v35-6/profile.mjs';
import {mechanics} from '../../tools/ci/roster-scope.mjs';
const base=JSON.parse(fs.readFileSync('tests/v36-0/baseline.json'));
const ids=['004','020','038','039','042','052','070','072','094','113','142','152'].map(x=>'emoji-'+x);
const additions=['154','155','156','157','158'].map(x=>'emoji-'+x);
const delta=[];
function walk(before,after,path){if(JSON.stringify(before)===JSON.stringify(after))return;if(before&&after&&typeof before==='object'&&typeof after==='object'&&!Array.isArray(before)&&!Array.isArray(after)){for(const k of new Set([...Object.keys(before),...Object.keys(after)]))walk(before[k],after[k],[...path,k]);}else delta.push({path,...(before!==undefined?{before}:{}),...(after!==undefined?{after}:{})});}
const runtime=runtimeProfiles(createRuleContext());
for(const row of base.manifest.roster){const next=manifest.roster.find(x=>x.id===row.id);const start=delta.length;walk(mechanics(row),mechanics(next),['roster',row.id]);walk(mechanics(base.manifest.reworkDefinitions[row.id]),mechanics(manifest.reworkDefinitions[row.id]),['defs',row.id]);walk(base.runtime[row.id],runtime[row.id],['runtime',row.id]);if(delta.length>start)assert.ok(ids.includes(row.id),'UNAPPROVED '+row.id);}
assert.deepEqual(manifest.roster.filter(r=>!base.manifest.roster.some(b=>b.id===r.id)).map(r=>r.id),additions);
for(const key of Object.keys(base.manifest).filter(k=>!['roster','reworkDefinitions','rosterVersion'].includes(k)))assert.deepEqual(manifest[key],base.manifest[key],key);
fs.writeFileSync('tests/v36-0/approved.json',JSON.stringify({base:base.base,ids,additions,delta},null,2)+'\n');console.log(JSON.stringify({leaves:delta.length,changed:[...new Set(delta.map(d=>d.path[1]))]}));
