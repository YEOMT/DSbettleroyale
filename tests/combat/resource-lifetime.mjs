// Allocation/lifetime fixture, not a continuous-play performance verdict.
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {auditHarness,bounded} from '../fidelity-v33-2/harness.mjs';
const label=process.argv[2]||'candidate',baseline=label==='before';
const h=await auditHarness({players:2,renderer:'pixi',mode:'team-capture',quality:'balanced'}),started=performance.now(),report={label,status:'NOT_RUN'};
try{
 await h.battle();const page=h.student;await page.waitForFunction(async()=>{const r=(await import('/src/main.js')).renderer;return r.cameraPose;});
 report.resources=await bounded(page.evaluate(async()=>{
  const {renderer:r,timeline:t}=await import('/src/main.js');r.enabled=false;const view=t.frame(),self=view.self,at=performance.now(),counts=()=>({sprites:r.sprites.size,labels:r.labels.size,textures:r.textures.size,tracks:r.tracks.size,deaths:r.deaths.size});
  // Preserve all 100 distinct drops and the same logical timestamps. Give
  // Chromium a presentation opportunity per submission instead of queuing
  // 101 WebGL frames in a single JS task ahead of the close handshake.
  const before=counts();
  if(!r.pixi)throw Error('RESOURCE_TEST_REQUIRES_PIXI');
  for(let i=0;i<100;i++){
   await new Promise(requestAnimationFrame);
   r.draw({...view,farm:{...view.farm,x:[[10000+i,self.x,self.y,1,0]]}},at+i*17);
  }
  await new Promise(requestAnimationFrame);
  if(!r.pixi)throw Error('RESOURCE_TEST_LOST_PIXI');
  r.draw({...view,farm:{...view.farm,x:[]}},at+1701);const after=counts(),retiredDrops=[...r.labels.keys()].filter(k=>k.startsWith('drop-')).length;
  const ownedSources=[...r.textures.values()].map(x=>x.source),levelSources=[...r.sprites].filter(([k])=>k.startsWith('level-')).map(([,s])=>s.texture.source);r.reset();
  return {before,after,retiredDrops,reset:counts(),unreleasedOwnedSources:ownedSources.filter(s=>!s.destroyed).length,unreleasedLevelSources:levelSources.filter(s=>!s.destroyed).length};
 }),120000,'RESOURCE_DRAWS_TIMEOUT');
 if(!baseline){assert.equal(report.resources.retiredDrops,0,'retired drop labels retained');assert.equal(report.resources.unreleasedOwnedSources,0);assert.equal(report.resources.unreleasedLevelSources,0,'level texture sources survive reset');for(const value of Object.values(report.resources.reset))assert.equal(value,0);}
 assert.deepEqual(h.errors,[]);
 report.assertions='PASS';
}finally{
 report.drawPhaseMs=performance.now()-started;
 try{
  await h.close();
  report.cleanup='PASS';
  report.status=report.assertions==='PASS'?(baseline?'MEASURED':'PASS'):'FAIL';
 }catch(err){
  report.cleanup=String(err.message).includes('TIMEOUT')?'TIMEOUT':'FAIL';
  report.status=report.cleanup;
  throw err;
 }finally{
  report.ms=performance.now()-started;
  fs.mkdirSync('artifacts/tablet-stability',{recursive:true});
  fs.writeFileSync('artifacts/tablet-stability/'+label+'-resources.json',JSON.stringify(report,null,2));
  console.log(report);
 }
}
