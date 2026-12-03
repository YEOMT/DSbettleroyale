import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {manifest} from '../../packages/content/src/manifest.js';
import {createRuleContext} from '../../packages/engine/src/index.js';
import {mechanics} from '../../tools/ci/roster-scope.mjs';
import {runtimeProfiles} from '../v35-6/profile.mjs';
import {approved360,previousManifest360,previousRuntime360} from '../v36-0/approved.mjs';
const base=JSON.parse(fs.readFileSync(new URL('../v36-0/baseline.json',import.meta.url)));
test('v36.0 exact reviewed leaves and five additions, all other 86-kit and global values unchanged',()=>{
 assert.equal(base.base,'85f10af366a547b0c4b4eb1f7c65ade66471a81a');
 assert.equal(manifest.roster.length,91);assert.equal(new Set(manifest.roster.map(r=>r.id)).size,91);
 assert.deepEqual(manifest.roster.filter(r=>!base.manifest.roster.some(b=>b.id===r.id)).map(r=>r.id),approved360.additions);
 assert.deepEqual(mechanics(previousManifest360(manifest)),mechanics(base.manifest));
 const runtime=runtimeProfiles(createRuleContext());assert.deepEqual(previousRuntime360(runtime),base.runtime);
 for(const old of base.manifest.roster){const current=manifest.roster.find(r=>r.id===old.id);for(const key of ['maxHp','radius','speed','damageMult'])assert.equal(current[key],old[key],old.id+' '+key);}
 assert.deepEqual({...runtime['emoji-142'],tier:'S'},base.runtime['emoji-142'],'Mountain rank only; damage, walking, shot cadence and augment eligibility stay exact');
 for(const [id,tier,hp]of [['154','S',550],['155','S',550],['156','A',400],['157','A',400],['158','A',400]]){const p=runtime['emoji-'+id];assert.equal(p.tier,tier);assert.equal(p.hp,hp);assert.equal(p.basic.close,true);}
});
