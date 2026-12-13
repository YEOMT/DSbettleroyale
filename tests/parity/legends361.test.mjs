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
test('v36.1 authority remains exact except the enumerated v36.2 and v36.3 supply integration',()=>{
 const git=args=>execFileSync('git',args,{encoding:'utf8',windowsHide:true,maxBuffer:8e6});
 const release='2d55aafba81cda39a935af72e8ce279b14e55ec3';
 const protectedPaths=['apps/server','packages/protocol','packages/engine/src/movement'];
 assert.equal(git(['diff',base.base,release,'--',...protectedPaths]),'');
 // Exact insertions only. No file-wide exceptions for rates, validation or overload protection.
 const additions={
  'apps/server/src/config.js':["legendaryEnabled:env.LEGENDARY_ENABLED!=='false',","gauntletEnabled:env.GAUNTLET_ENABLED!=='false',"],
  'apps/server/src/rooms/room.js':['  this.legendaryEnabled=manager.config.legendaryEnabled!==false;\n','finishGauntlets,','  this.gauntletEnabled=manager.config.gauntletEnabled!==false;\n','finishGauntlets(this.world);'],
  'apps/server/src/simulation/runner.js':['legendaryEnabled:room.legendaryEnabled,','gauntletEnabled:room.gauntletEnabled,',`     if(event.type==='FX'&&(d.style?.startsWith('gauntlet')||d.style==='shinra-hit')){
      const source=world.byId.get(d.sourceId),target=world.byId.get(d.targetId);
      if((source&&source!==self&&world.game.isConcealedFrom(source,self))||
         (target&&target!==self&&world.game.isConcealedFrom(target,self)))continue;
     }
`],
  'apps/server/src/ws/snapshot.js':['spheres:ignoredSpheres,',",'spheres'",[`{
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
  'packages/engine/src/movement/prediction.js':["||state.legendary?.kind==='shinra'&&state.legendary.phase==='active'","||state.gauntlet?.phase==='windup'||state.gauntlet?.phase==='dash'&&!dash"],
  'packages/protocol/src/index.js':[['v36.3-authority-legendary','v36.0-authority-1-legends'],
   `p.kind==='legendary'
  ? Object.keys(p).every(k=>['kind','seq','instanceId','aim','aimPower','distance'].includes(k))&&int(p.seq,1)&&str(p.instanceId,64)&&vec(p.aim)&&num(p.aimPower??1,0,1)&&(p.distance===undefined||num(p.distance,0,1e6))
  : p.instanceId===undefined&&p.distance===undefined&&(p.gauntlet===undefined||p.kind==='attack'&&p.gauntlet===false)&&`,",'gauntlet','instanceId','distance'"]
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
 const freeze="  if(p.legendary?.ready!=null){p.legendary.ready++;R.pauseTimed(p.legendary.punch,g);}\n";
 let authority=prefix(fs.readFileSync(file,'utf8'));
 // v36.3.1 allows only the two exact dynamic payment substitutions.
 for(const [prior,updated] of [
  [
    "const fixed={...c,run:{...c.run,duration:1}},p=c.owner;R.state(p).gates360={ctx:c,start:now(c.g),end:now(c.g)+300,nextTick:now(c.g)+60,cost:p.maxHp*.12,paid:0};",
    "const fixed={...c,run:{...c.run,duration:1}},p=c.owner,start=now(c.g);\n  const payments=s.durationFrames/s.intervalFrames;\n  R.state(p).gates360={ctx:c,start,end:start+s.durationFrames,nextTick:start+s.intervalFrames,\n   interval:s.intervalFrames,payments,fraction:s.healthCost/payments,paid:0};"
  ],
  [
    "const b=s.gates360;if(b&&g.frame>=b.nextTick){b.nextTick+=60;b.paid++;p.hp=Math.max(0,p.hp-b.cost);if(p.hp<=0)costDeath(p,g);else if(b.paid>=5){s.gates360=null;s.buffs=s.buffs.filter(x=>x.ctx.castId!==b.ctx.castId);}}",
    "const b=s.gates360;\n   if(b&&g.frame>=b.nextTick){\n    // Pay from current maximum HP after growth or a change of form. Shields do not absorb costs.\n    b.nextTick+=b.interval;b.paid++;\n    p.hp=Math.max(0,p.hp-p.maxHp*b.fraction);\n    if(p.hp<=0)costDeath(p,g);\n    else if(b.paid>=b.payments){s.gates360=null;s.buffs=s.buffs.filter(x=>x.ctx.castId!==b.ctx.castId);}\n   }"
  ]
]){
  assert.ok(authority.includes(updated));
  authority=authority.replace(updated,prior);
 }
 assert.ok(authority.includes(freeze));
 assert.equal(authority.replace(freeze,'').replace('p.combatBuff,p.legendary]', 'p.combatBuff]'),prefix(git(['show',base.base+':'+file])),'display metadata cannot change time-stop or held-skill authority');
});
