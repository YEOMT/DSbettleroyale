// Browser consumes the same reliable game events and private snapshots as a
// student. Only server fixtures choose opponents, crate positions and offers.
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {auditHarness} from '../fidelity-v33-2/harness.mjs';
import {manifest} from '../../packages/content/src/manifest.js';

const dir='artifacts/v36-5/feedback';
mkdirSync(dir,{recursive:true});
const sizes=[[390,844],[844,390],[1024,768],[1366,768]];
for(const renderer of process.argv[2]?[process.argv[2]]:['canvas','pixi']){
 const h=await auditHarness({players:10,renderer,quality:'low',studentContext:{hasTouch:true}});
 const p=h.student;
 try{
  await h.command('START_QUIZ');await h.command('BEGIN_DRAFT');
  const members=h.room.students();
  members[0].draft.abilityId='emoji-114';
  for(const m of members.slice(1)){m.draft.abilityId='emoji-042';m.name='긴한글별명가나다라마바사';}
  await h.command('START_BATTLE');
  await p.waitForFunction(()=>auditApp.renderer.enabled&&auditApp.ui.augments.rewards.run&&
   (auditApp.renderer.pixi||auditApp.renderer.ctx));
  h.room.fixtureFrozen=true;
  assert.equal(await p.evaluate(()=>!!auditApp.renderer.pixi),renderer==='pixi');
  const w=h.room.world,g=w.game,[owner,...victims]=g.participants;
  const chip=p.locator('#br-run-level-alert');
  await p.evaluate(()=>{
   const {audio,renderer,net}=auditApp,r=renderer.rewards;
   window.readout={shown:[],sound:[],ko:[],maxFX:0};
   const show=r.show.bind(r),sound=audio.reward.bind(audio);
   audio.reward=(...args)=>{readout.sound.push(args);sound(...args);};
   r.show=(item,now)=>{
    show(item,now);
    const rect=r.chip.getBoundingClientRect();
    const obstacles=Array.from(document.querySelectorAll('#br-attack,#br-skill,#br-joystick,#br-run-panel,.br-battle-hud'))
     .filter(e=>{const q=e.getBoundingClientRect();return q.width&&q.height&&q.left<rect.right&&q.right>rect.left&&q.bottom>rect.top&&q.top<rect.bottom;});
    readout.shown.push({text:r.chip.textContent,kind:item.kind,visible:rect.width>0&&rect.height>0&&
     rect.top>=0&&rect.bottom<=innerHeight&&rect.left>=0&&rect.right<=innerWidth,overlap:obstacles.map(e=>e.id||e.className)});
   };
   net.addEventListener('event',({detail:e})=>{
    if(e.type==='KO')readout.ko.push(e);
    if(e.type==='FX'&&e.data.style==='overdrive-rapid')readout.maxFX++;
   });
  });
  for(const [i,[width,height]] of sizes.entries()){
   await p.setViewportSize({width,height});
   await p.evaluate(quiet=>{auditApp.renderer.session.reducedMotion=quiet;auditApp.audio.effects=!quiet;},i===1);
   await p.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
   g.frame+=60;
   const batch=i===3?3:1;
   const m=members[0].peer;m.beginBatch();
   for(let j=0;j<batch;j++){
    const victim=victims[i+j];
    victim.hp=1;victim.spawnProtectionUntilFrame=0;
    victim.takeDamage(999,owner,false,null,{basic:true,scaled:true});assert.equal(victim.alive,false);
   }
   m.endBatch();h.publish();
   await p.waitForFunction(n=>readout.shown.length>=n,i+1);
   const shown=await p.evaluate(()=>readout.shown.at(-1));
   assert.ok(shown.visible,JSON.stringify({width,height,shown}));
   assert.deepEqual(shown.overlap,[]);
   assert.ok(shown.text.startsWith(['K.O.!','DOUBLE KILL!','TRIPLE KILL!','RAMPAGE! ×6'][i]),shown.text);
   await p.screenshot({path:dir+'/'+renderer+'-'+width+'-ko.png'});
  }
  const counts=await p.evaluate(()=>{
   for(const e of readout.ko)auditApp.ui.receive('event',e);
   return [readout.ko.length,readout.sound.filter(a=>a[0]==='ko').length,readout.shown.length];
  });
  assert.deepEqual(counts,[6,4,4]);assert.equal(owner.bestBurst,6);
  assert.equal(await h.host.evaluate(()=>auditApp.renderer.rewards.ledger),null);
  await chip.waitFor({state:'hidden'});
  // A remote student opens a real crate and its XP is collected by this player.
  const box=g.farmBoxes.find(x=>x.kind==='xp'),remote=victims.at(-1);
  assert.ok(box);owner.pos=new w.Vec2(box.pos.x,box.pos.y);g.xpBundles.length=0;
  g.rebuildSpatialGrid();w.brFarm.changed(g);g.frame+=1;h.publish();
  await p.waitForFunction(id=>auditApp.ui.lastView.farm.b.some(row=>row[0]===id),box.id);
  assert.ok(w.brFarm.damage(g,box,remote,999,'fixture-open'));
  g.frame+=13;w.brFarm.update(g);h.publish();
  assert.equal(owner.run.xp,1);assert.equal(remote.run.xp,0);
  await p.waitForFunction(()=>Number.isFinite(auditApp.renderer.rewards.xpAt));
  const total=manifest.xp.slice(1,3).reduce((n,x)=>n+x,0);
  w.brAwardRunXP(owner,total-owner.run.xp);h.publish();
  await p.waitForFunction(()=>readout.shown.some(x=>x.kind==='level'));
  assert.equal(await p.locator('#br-run-level').textContent(),'LV.3');
  const choose=async tier=>{
   const offer=owner.run.offer;
   assert.ok(offer&&w.brRunEffectiveNext(owner,'rapid'));
   if(!offer.cards.some(c=>c.id==='rapid'))offer.cards[0]=w.brRunCard(owner,'rapid',tier);
   // Give the scripted offer a unique ID so a prior offer cannot stand in.
   offer.id+=':test-'+tier;owner.run.revision++;h.publish();
   await p.locator('[data-run-path="rapid"][data-run-offer="'+offer.id+'"]').tap();
   await p.waitForFunction(tier=>auditApp.ui.selfState.run.paths.rapid===tier,tier);
   assert.equal(owner.run.paths.rapid,tier);
  };
  await choose(1);await choose(2);
  w.brAwardRunXP(owner,manifest.xp[3]);await choose(3);
  await p.waitForFunction(()=>readout.shown.some(x=>x.kind==='max'));
  h.publish();h.publish();
  const feedback=await p.evaluate(()=>readout);
  assert.equal(feedback.shown.filter(x=>x.kind==='max').length,1);
  assert.equal(feedback.sound.filter(a=>a[0]==='max').length,1);
  assert.equal(feedback.maxFX,1);
  assert.ok(feedback.shown.some(x=>x.kind==='max'&&x.text.includes('III · 완성!')));
  await p.screenshot({path:dir+'/'+renderer+'-max.png'});
  await h.command('END');
  await p.waitForFunction(()=>auditApp.ui.room.phase==='RESULTS');
  assert.equal(await chip.isVisible(),false);assert.deepEqual(h.errors,[]);
  console.log('F01–F05',renderer,'low',counts,'growth / actual RAPID III + one overdrive FX / results PASS');
 }catch(error){console.error(renderer,h.errors,error);throw error;}
 finally{await h.close();}
}
