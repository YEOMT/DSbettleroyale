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
test('v36.1 authority remains exact except the enumerated v36.2 supply integration',()=>{
 const git=args=>execFileSync('git',args,{encoding:'utf8',windowsHide:true,maxBuffer:8e6});
 const release='2d55aafba81cda39a935af72e8ce279b14e55ec3';
 const protectedPaths=['apps/server','packages/protocol','packages/engine/src/movement'];
 assert.equal(git(['diff',base.base,release,'--',...protectedPaths]),'');
 // Exact insertions only. No file-wide exceptions for rates, validation or overload protection.
 const additions={
  'apps/server/src/config.js':["gauntletEnabled:env.GAUNTLET_ENABLED!=='false',"],
  'apps/server/src/rooms/room.js':['finishGauntlets,','  this.gauntletEnabled=manager.config.gauntletEnabled!==false;\n','finishGauntlets(this.world);'],
  'apps/server/src/simulation/runner.js':['gauntletEnabled:room.gauntletEnabled,',`     if(event.type==='FX'&&d.style?.startsWith('gauntlet')){
      const source=world.byId.get(d.sourceId),target=world.byId.get(d.targetId);
      if((source&&source!==self&&world.game.isConcealedFrom(source,self))||
         (target&&target!==self&&world.game.isConcealedFrom(target,self)))continue;
     }
`],
  'apps/server/src/ws/snapshot.js':[[`{
   if(view.announcements===announcements)chunks.push(announcementBlock);
   else if(view.announcements)chunks.push(Buffer.from(',"announcements":'),json(view.announcements));
  }`,'chunks.push(announcementBlock);']],
  'packages/engine/src/movement/geometry.js':[`// A forward contact starts where the two bodies approach or graze. A
// separating overlap is not an entry. dx/dy are the relative displacement.
__brScope.combatDashCircleTime = function combatDashCircleTime(x,y,dx,dy,r) {
            if(x*dx+y*dy>1e-8 || (x===0&&y===0&&(dx||dy)))return null;
            return __brScope.combatSegmentCircleTime(x,y,dx,dy,r);
        };

`],
  'packages/engine/src/movement/prediction.js':["||state.gauntlet?.phase==='windup'||state.gauntlet?.phase==='dash'&&!dash"],
  'packages/protocol/src/index.js':[['v36.2-authority-gauntlet','v36.0-authority-1-legends'],"(p.gauntlet===undefined||p.kind==='attack'&&typeof p.gauntlet==='boolean')&&",",'gauntlet'"]
 };
 assert.deepEqual(git(['diff','--name-only',release,'--',...protectedPaths]).trim().split('\n'),Object.keys(additions));
 for(const [path,changes] of Object.entries(additions)){
  let current=fs.readFileSync(path,'utf8').replaceAll('\r\n','\n');
  for(const edit of changes){
   const [added,original='']=Array.isArray(edit)?edit:[edit];
   assert.ok(current.includes(added),path);
   current=current.replace(added,original);
  }
  assert.equal(current,git(['show',release+':'+path]),path);
 }
 const file='packages/engine/src/abilities/legends360.js',prefix=source=>source.replaceAll('\r\n','\n').split(' const wire=R.wirePlayer;')[0];
 const freeze="  if(p.combatBuff?.kind==='gauntlet'){p.combatBuff.ready++;R.pauseTimed(p.combatBuff.punch,g);}\n";
 const authority=prefix(fs.readFileSync(file,'utf8'));
 assert.ok(authority.includes(freeze));
 assert.equal(authority.replace(freeze,''),prefix(git(['show',base.base+':'+file])),'display metadata cannot change time-stop or held-skill authority');
});
