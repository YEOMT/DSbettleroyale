import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {createHash} from 'node:crypto';import {execFileSync} from 'node:child_process';
import {createRuleContext} from '../../packages/engine/src/index.js';
import {manifest} from '../../packages/content/src/manifest.js';
import {mechanics} from '../../tools/ci/roster-scope.mjs';
import {runtimeProfiles} from '../v35-6/profile.mjs';
import {previousManifest361} from '../v36-0-1/approved.mjs';
const base=JSON.parse(fs.readFileSync(new URL('../v36-0-1/baseline.json',import.meta.url))),hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
test('v36.0.1 preserves all91 mechanics, actual actor profiles and global balance',()=>{
 assert.equal(manifest.roster.length,91);assert.equal(new Set(manifest.roster.map(a=>a.id)).size,91);
 assert.equal(hash(mechanics(previousManifest361(manifest,{required:true}))),base.mechanics);assert.equal(hash(runtimeProfiles(createRuleContext())),base.runtime);
});
test('server/protocol/protections and the World/charge/mark/Gates authority logic stay exact',()=>{
 const git=args=>execFileSync('git',args,{encoding:'utf8',windowsHide:true,maxBuffer:8e6});
 assert.equal(git(['diff',base.base,'--','apps/server','packages/protocol','packages/engine/src/movement']),'');
 const file='packages/engine/src/abilities/legends360.js',prefix=source=>source.replaceAll('\r\n','\n').split(' const wire=R.wirePlayer;')[0];
 assert.equal(prefix(fs.readFileSync(file,'utf8')),prefix(git(['show',base.base+':'+file])),'display metadata cannot change time-stop or held-skill authority');
});
