// Exercise the same renderers and WS snapshots as the classroom. Fixtures
// place the participants and supply drops, never manufacture a result row.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {auditHarness} from '../fidelity-v33-2/harness.mjs';
import {batchFixture} from '../simulation-fixture.mjs';
import {applyCommand,stepWorld} from '../../packages/engine/src/index.js';
import {giveLegendary} from '../../packages/engine/src/combat/legendary.js';
const [renderer,count]=process.argv.slice(2),players=Number(count);
assert.ok(['canvas','pixi'].includes(renderer)&&[4,6,20,30].includes(players));
const dir='artifacts/v3631/screens/'+renderer+'-'+players;
fs.mkdirSync(dir,{recursive:true});
const sizes=[{width:1024,height:700},{width:680,height:480}];
const quality=renderer==='canvas'?'low':players===30?'high':'balanced';
const h=await auditHarness({players,renderer,quality,viewport:sizes[0],studentContext:{hasTouch:true}});
const {room,host,student}=h,pages=[host,student],all=fn=>Promise.all(pages.map(fn));
const report={renderer,players,quality,status:'FAIL',scenes:[]};
function observe(){
 const r=auditApp.renderer,draw=r.draw.bind(r);
 r.draw=(v,now)=>{
  draw(v,now);
  const z=r.cameraPose.zoom,own=r.actorLayouts.get(v.self?.id),names=[];
  const overlap=(a,x,y,w,h)=>Math.abs(a.x-x)<(a.w+w)/2&&Math.abs(a.y-y)<(a.h+h)/2;
  let conflicts=0,visible=0,badges=0;
  for(const [id,l]of r.actorLayouts){
   if(l.badge)badges++;
   if(!l.nameVisible)continue;
   if(!r.pixi||r.sprites.get((r.teacher?'host-info-name-':'name-')+id)?.visible)visible++;
   const a=l.name;
   for(const q of r.actorLayouts.values()){
    const b=q.hp;
    if(overlap(a,b.x+b.w/2,b.y+b.h/2,b.w,b.h))conflicts++;
    if(q.levelVisible&&overlap(a,q.level.x,q.level.y,q.level.w,q.level.h))conflicts++;
    if(q.badge&&overlap(a,q.badge.x,q.badge.y,2*q.badge.size,2*q.badge.size))conflicts++;
   }
   if(names.some(b=>overlap(a,b.x,b.y,b.w,b.h)))conflicts++;
   names.push(a);
  }
  window.observed={tick:v.renderTick,width:innerWidth,backend:r.pixi?'pixi':'canvas',error:r.lastRenderError||null,
   visible,names:names.length,conflicts,actors:r.actorLayouts.size,badges,spheres:v.spheres?.length||0,
   sand:[...r.sprites.keys()].filter(k=>k.startsWith('sand-')).length,
   bars:[...r.actorLayouts.values()].filter(l=>l.hpVisible).length,ownLevel:own?.hpVisible&&own?.levelVisible&&(!r.pixi||r.sprites.get('level-'+v.self.id)?.visible),
   ownHp:own&&own.hp.w*z,cache:r.textures.size,rims:[...r.sprites.keys()].filter(k=>k.startsWith('rim-')).length};
 };
}
try{
 while(pages.length<(players===4?5:3)){
  const bot=h.clients.pop(),ctx=await h.browser.newContext({viewport:sizes[0],hasTouch:true});
  h.contexts.push(ctx);
  await ctx.addInitScript(t=>sessionStorage.setItem('dsbr-resume',t),bot.session.token);
  await ctx.route(/dropbox/,r=>r.abort());const other=await ctx.newPage();
  other.on('pageerror',e=>h.errors.push(e.message));await other.goto(h.url+'/?renderer='+renderer);
  await other.locator('#br-student-wait').waitFor();
  await other.evaluate(async()=>{window.auditApp=await import('/src/main.js');});
  await bot.close();pages.push(other);
 }
 report.clients={browsers:pages.length,students:pages.length-1,synthetic:h.clients.length,
  connected:[...room.members.values()].filter(m=>m.connected).length};
 assert.equal(report.clients.connected,players+1);
 assert.equal(report.clients.synthetic+report.clients.students,players);
 await all(p=>p.evaluate(observe));
 await h.command('START_QUIZ');await h.command('BEGIN_DRAFT');
 for(const [i,a] of room.students().entries())a.draft.abilityId=i?'emoji-003':'emoji-157';
 room.fixtureFrozen=true;
 await h.command('START_BATTLE');
 const w=room.world,g=w.game,actors=g.participants,[p,q,u,v]=actors;
 w.brFarm.dispose(g);g.walls=[];g.smokes=[];g.finalPhaseTriggered=true;
 const point=(a,x,y)=>{a.pos=new w.Vec2(x,y);a.vel=new w.Vec2(0,0);a.spawnProtectionUntilFrame=a.cooldown=a.basicCooldown=0;};
 const advance=n=>{for(let i=0;i<n;i++)batchFixture(room,()=>stepWorld(w));};
 function use(a,kind,aim={x:1,y:0},distance=500){
  assert.ok(giveLegendary(w,g,a,kind));
  assert.deepEqual(applyCommand(w,{type:'ACTION',playerId:a.remoteId,lifeSeq:a.lifeSeq,kind:'legendary',
   instanceId:a.legendary.id,seq:1,aim,distance}),{accepted:true});
 }
 async function scene(name,expected=0){
  h.publish();
  for(const size of sizes){
   await all(async(page,index)=>{
    await page.setViewportSize(size);
    await page.waitForFunction(([tick,width])=>window.observed?.tick>=tick&&observed.width===width,[g.frame,size.width]);
    const row=await page.evaluate(()=>window.observed);
    report.scenes.push({name,index,...row});
    assert.equal(row.backend,renderer);assert.equal(row.error,null);
    assert.ok(row.bars>0);assert.equal(row.conflicts,0);assert.equal(row.names,row.visible);assert.equal(row.spheres,expected);
    if(index){assert.ok(row.ownLevel);assert.ok(row.ownHp>=63.99);}
    if(renderer==='pixi'&&expected)assert.ok(row.sand>=expected);
    if(name==='expired')assert.equal(row.sand+row.badges,0);
    await page.screenshot({path:dir+'/'+name+'-'+size.width+'-'+index+'.jpg',type:'jpeg',quality:88});
   });
  }
 }
 point(p,0,0);
 if(players===4){
  actors.slice(1).forEach((a,i)=>{point(a,700,(i-1)*250);a.hp=80;});
  g.rebuildSpatialGrid();h.staticState();h.publish();
  await all(page=>page.waitForFunction(()=>auditApp.timeline.samples.length&&auditApp.renderer.enabled));
  use(p,'shinra',{x:1,y:0},700);advance(179);h.publish();
  assert.equal(p.kills,0);room.fixtureFrozen=false;
  await all(page=>page.locator('#br-results').waitFor());
  assert.equal(room.resultPresentation?.durationMs,3500);
  const result=room.result;
  assert.equal(result.winnerId,p.remoteId);assert.equal(result.players.length,4);
  assert.equal(result.players[0].kills,3);assert.equal(result.players[0].damage,240);
  for(const a of result.players.slice(1)){
   assert.equal(a.deaths,1);assert.equal(a.taken,80);assert.equal(a.lastDeathCause.skill,'신라천정');
  }
  const tables=await all(async(page,i)=>{
   const {rows,table}=await page.evaluate(()=>({rows:auditApp.ui.room.result.players,
     table:[...document.querySelectorAll('#br-ranking tr')].map(r=>[...r.cells].map(c=>c.textContent))}));
   assert.deepEqual(rows,result.players);assert.equal(table.length,5);
   assert.equal(table[1][table[0].indexOf('처치')],'3');assert.equal(table[1][table[0].indexOf('피해량')],'240');
   await page.screenshot({path:dir+'/results-'+i+'.jpg',type:'jpeg',quality:90});
   return table;
  });
  for(const table of tables)assert.deepEqual(table,tables[0]);
  report.result={winner:result.players[0].name,tablesCompared:tables.length,table:tables[0],causes:result.players.slice(1).map(a=>a.lastDeathCause.skill)};
 }else{
  actors.forEach((a,i)=>{
   const theta=i*2*Math.PI/players;
   point(a,Math.cos(theta)*1250,Math.sin(theta)*1250);a.hp=a.maxHp=3000;
  });
  point(p,0,0);point(q,300,0);point(u,-500,0);point(v,0,-500);point(actors.at(-1),260,300);
  g.rebuildSpatialGrid();h.staticState();advance(6);await scene('separate');
  use(p,'gauntlet');advance(24);assert.equal(q.hp,2889);await scene('punch');
  // A dense encounter is deliberately deterministic, independent of the
  // simulation's random spawn. Movement and the subsequent pulls are real.
  for(let i=4;i<players-1;i++){
   const theta=i*2.4,d=250+12*i;point(actors[i],Math.cos(theta)*d,Math.sin(theta)*d);
  }
  g.rebuildSpatialGrid();use(u,'shinra');use(v,'shinra',{x:0,y:1});advance(66);
  await scene('pull',2);
  use(actors.at(-1),'giant');advance(70);await scene('giant',2);
  advance(420);assert.equal(g.spheres.size,0);assert.ok(actors.every(a=>!a.legendary));
  await scene('expired');
  await h.command('END');await all(page=>page.locator('#br-results').waitFor());
 }
 assert.equal((await h.command('REMATCH')).accepted,true);
 await all(page=>page.waitForFunction(()=>auditApp.ui.room.phase==='LOBBY'&&!auditApp.renderer.enabled));
 report.rematch=await all(page=>page.evaluate(()=>{
  const r=auditApp.renderer;
  return [r.actorLayouts?.size||0,r.hostInfoSources?.size||0,r.sprites.size,r.textures.size,r.legendaryStarts?.size||0,
    Number(!!r.labelGrid||!!r.sandSource||!!r.legendaryBadges||!!r.legendaryIcons)];
 }));
 assert.ok(report.rematch.flat().every(n=>n===0));
 assert.equal(room.world,null);assert.equal(room.students().filter(a=>a.connected).length,players);
 // Three more rounds in the original six-player room. Four simultaneous
 // casts use exactly the real per-match budget. No hidden fifth pickup.
 if(players===6){
  report.repeat=[];
  for(let round=2;round<=4;round++){
   await h.command('START_QUIZ');await h.command('BEGIN_DRAFT');
   for(const member of room.students())member.draft.abilityId='emoji-003';
   await h.command('START_BATTLE');
   const world=room.world,game=world.game;
   world.brFarm.dispose(game);game.smokes=[];game.walls=[];game.finalPhaseTriggered=true;
   for(const [i,a]of game.participants.entries()){
    const angle=i*Math.PI/3;
    a.pos=new world.Vec2(360*Math.cos(angle),360*Math.sin(angle));
    a.vel=new world.Vec2(0,0);a.hp=a.maxHp=3000;a.spawnProtectionUntilFrame=0;
   }
   game.rebuildSpatialGrid();h.staticState();
   for(const a of game.participants.slice(0,4)){
    assert.ok(giveLegendary(world,game,a,'shinra'));
    assert.ok(applyCommand(world,{type:'ACTION',playerId:a.remoteId,lifeSeq:a.lifeSeq,seq:1,
     kind:'legendary',instanceId:a.legendary.id,aim:{x:-a.pos.x/360,y:-a.pos.y/360},distance:360}).accepted);
   }
   const run=n=>{for(let i=0;i<n;i++)batchFixture(room,()=>stepWorld(world));h.publish();};
   run(60);
   await all(page=>page.waitForFunction(()=>observed.spheres===4&&observed.tick>=60));
   const active=await all(page=>page.evaluate(()=>[observed.sand,observed.cache]));
   run(141);assert.equal(game.spheres.size,0);
   await all(page=>page.waitForFunction(()=>observed.tick>=201&&observed.spheres===0));
   const expired=await all(page=>page.evaluate(()=>{
    const r=auditApp.renderer;
    return [observed.sand,observed.badges,Number(!!r.sandSource),Object.keys(r.legendaryBadges||{}).length,r.legendaryStarts?.size||0];
   }));
   assert.ok(expired.flat().every(n=>n===0));
   await h.command('END');await all(page=>page.locator('#br-results').waitFor());
   assert.equal((await h.command('REMATCH')).accepted,true);
   await all(page=>page.waitForFunction(()=>auditApp.ui.room.phase==='LOBBY'&&!auditApp.renderer.enabled));
   const clean=await all(page=>page.evaluate(()=>{
    const r=auditApp.renderer;return [r.sprites.size,r.textures.size,r.actorLayouts.size,r.tracks.size,r.hostInfoSources?.size||0];
   }));
   assert.ok(clean.flat().every(n=>n===0));report.repeat.push({round,active,expired,clean});
  }
 }
 assert.equal(h.app.metrics.overloads,0);assert.deepEqual(h.errors,[]);report.status='PASS';
}catch(e){report.error=e.stack;throw e;}
finally{
 report.errors=h.errors;console.log(renderer,players,report.status,report.scenes.length);
 fs.writeFileSync(dir+'/audit.json',JSON.stringify(report,null,2));await h.close();
}
