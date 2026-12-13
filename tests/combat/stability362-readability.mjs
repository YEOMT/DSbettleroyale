import {auditHarness} from '../fidelity-v33-2/harness.mjs';
import {giveLegendary} from '../../packages/engine/src/combat/legendary.js';
import assert from 'node:assert/strict';
import fs from 'node:fs';
const mode=process.argv[2];
const h=await auditHarness({players:6,renderer:mode,viewport:{width:1180,height:736},studentContext:{viewport:{width:844,height:390},hasTouch:true,isMobile:true}});
const folder="artifacts/v36-2/readability-"+mode;fs.mkdirSync(folder,{recursive:true});
const rows=[];const all=fn=>Promise.all([h.host,h.student].map(fn));
try{
for(let i=0;i<6;i++){
 await h.command('CONFIGURE',{mapIndex:i===5?-1:i,mode:i===5?'team-capture':'solo',teamCount:i===5?3:2});
 await h.battle();
 await all(p=>p.waitForFunction(theme=>auditApp.renderer.staticFloor.field.theme===theme&&!!auditApp.renderer.cameraPose,i));
 const row={i,drawn:await all(p=>p.evaluate(()=>{let r=auditApp.renderer;return {pixi:!!r.pixi,canvas:!!r.ctx,theme:r.staticFloor.field.theme,bytes:r.staticFloor.field.stats.bytes,actors:auditApp.timeline.samples.at(-1).state.actors.length,err:r.lastRenderError}}))};rows.push(row);
 for(let s of row.drawn){assert.equal(s.pixi,mode==='pixi');if(mode==='canvas')assert.equal(s.canvas,true);assert.ok(!s.err&&s.bytes>0&&s.bytes<=20*1024*1024&&s.actors);}
 await all((p,n)=>p.screenshot({path:folder+'/'+i+'-'+n+'.png'}));
 if(i===2){
 const w=h.room.world,g=w.game,[viewer,p]=g.participants,cloud=g.smokes[0];
 const at=distance=>new w.Vec2(cloud.x+distance,cloud.y);
 p.pos=at(0);assert.ok(giveLegendary(w,g,p,'gauntlet'));
 await all(page=>page.evaluate(id=>{
  const r=auditApp.renderer,draw=r.draw.bind(r),name=r.name.bind(r),image=r.image.bind(r);
  let state;
  r.name=(a,...rest)=>{if(a.id===id)state.name=true;return name(a,...rest)};
  r.image=(s,x,y,d,key,...rest)=>{if(key==='legendary-'+id)state.glove=true;return image(s,x,y,d,key,...rest)};
  r.draw=(v,t)=>{state={name:false,glove:false,actor:v.actors.some(a=>a.id===id)};draw(v,t);window.lastPaint={...state,tick:auditApp.timeline.renderTick};};
 },p.remoteId));
 row.visibility=[];
 async function test(stage,expected){
  g.rebuildSpatialGrid();
  const at=g.frame;h.publish();
  await all(page=>page.waitForFunction(t=>window.lastPaint?.tick>=t,at,{timeout:4000}));
  const [host,student]=await all(page=>page.evaluate(()=>window.lastPaint));
  row.visibility.push({stage,host,student});console.log(mode,stage,host,student);
  assert.ok(host.actor&&host.glove);
  for(const key of ['actor','name','glove'])assert.equal(student[key],expected,stage+key);
  if(['outside','shared','stealth','attack'].includes(stage))await all((page,index)=>page.screenshot({path:folder+'/'+stage+index+'.png'}));
 }
 g.frame+=9;viewer.pos=at(cloud.radius+145);await test('outside',false);
 g.frame+=9;viewer.pos=at(Math.min(135,cloud.radius-1));await test('shared',true);
 g.frame+=9;p.invisible=true;assert.ok(cloud.radius>87);
 p.pos=new w.Vec2(Math.round(cloud.x)-85,cloud.y);viewer.pos=new w.Vec2(p.pos.x+171,p.pos.y);await test('stealth',false);
 g.frame+=9;viewer.pos=new w.Vec2(p.pos.x+170,p.pos.y);await test('skill170',true);
 g.frame+=9;p.invisible=false;p.pos=at(0);viewer.pos=at(cloud.radius+145);w.brRevealSmoke(p,g,60,'attack');await test('attack',true);
 g.frame+=60;await test('attackEnd',false);
 g.frame+=9;w.brRevealSmoke(p,g,36,'damage');await test('damage',true);
 g.frame+=36;await test('damageEnd',false);
 }
 await h.command('END');await all(p=>p.locator('#br-results').waitFor());
 await h.command('REMATCH');await all(p=>p.waitForFunction(()=>auditApp.ui.room.phase==='LOBBY'&&!auditApp.renderer.enabled));
 const clean=await all(p=>p.evaluate(()=>{const {renderer:r,timeline:t}=auditApp;return [r.staticFloor.field.stats.bytes,r.sprites.size,r.textures.size,r.poses.active.size,t.effects.length,t.samples.length]}));row.clean=clean;
 assert.ok(clean.flat().every(v=>v===0));assert.deepEqual(h.errors,[]);h.room.fixtureFrozen=false;
 console.log(mode,i,'PASS');
}
}finally{fs.writeFileSync(folder+'/checked.json',JSON.stringify({rows,errors:h.errors},null,2));await h.close()}
