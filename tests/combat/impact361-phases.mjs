// Separate, deterministic painter check. Real engine output and real canvas
// backends, selected sample times. Does not measure rAF, latency or playability.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {bundledHarness} from './bundled-harness.mjs';
import {createGameServer} from '../../apps/server/src/main.js';
import {execute} from './impact361-fixture.mjs';

const server=await createGameServer({port:0,hostSecret:'test-host'});
let client,browser;
try{
 client=await bundledHarness('http://127.0.0.1:'+server.address.port);
 browser=await chromium.launch({channel:process.env.PLAYWRIGHT_CHANNEL||'chromium',args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const scenes=[['025','skill',1],['155','skill',120],['042','attack',3],['004','skill',1],['020','skill',1]];
 for(const backend of ['canvas','pixi']){
  const page=await browser.newPage({viewport:{width:800,height:600}});
  await page.goto('http://127.0.0.1:'+client.httpServer.address().port+'/?renderer='+backend);
  for(const args of scenes){
   const result=await page.evaluate(async ({actors,events,map,snapshot})=>{
    const {renderer:r,timeline}=window.auditApp;
    await r.ready;
    r.reset();timeline.static=map;
    const tick=snapshot.serverTick;
    const draw=(rows,ms,effects)=>{
     timeline.frameActors.clear();
     for(const a of rows)timeline.frameActors.set(a.id,a);
     const renderTick=tick+ms*.06;
     r.draw({...snapshot,actors:rows,self:rows[0],effects,renderTick,effectTick:renderTick},1000+ms);
    };
    draw(actors,-50,[]);
    const effects=[];
    for(const e of events){
     r.poses.accept(e,actors,1000);
     if(e.type==='FX')effects.push({...e.data,id:e.eventId,tick:e.serverTick,receivedAt:1000,firstVisibleAt:1000});
    }
    r.poses.snapshot(snapshot,tick-3,1000);
    const seen={backend:r.pixi?'pixi':'canvas',stretch:0,held:0,contact:0,flash:0};
    const factory=r.paint.brCombatPainter,originalImage=r.image;
    const restore=[];
    r.image=function(...a){
     originalImage.apply(this,a);
     if(a[4].startsWith('actor-')){
      seen.stretch=Math.max(seen.stretch,a[8]?.smear||0);
      seen.held=Math.max(seen.held,a[8]?.freezeMs||0);
     }
    };
    const wrapped=new WeakSet();
    r.paint.brCombatPainter=function(...args){
     const pen=factory.apply(this,args);
     if(!wrapped.has(pen)){
      wrapped.add(pen);
      for(const [fn,index,color,key] of [['rect',4,'#fff7cd','flash'],['circle',3,'#101526','contact']]){
       const orig=pen[fn];
       pen[fn]=function(...a){const v=orig.apply(this,a);if(a[index]===color&&a[2]>0)seen[key]++;return v;};
       restore.push(()=>{pen[fn]=orig;});
      }
     }
     return pen;
    };
    try{
     for(const ms of [5,35,55,75])draw(snapshot.actors,ms,effects);
    }finally{
     for(const undo of restore)undo();
     r.image=originalImage;r.paint.brCombatPainter=factory;
    }
    return seen;
   },execute(...args));
   const id=args[0];
   console.log(backend,id,result);
   assert.equal(result.backend,backend);
   if(id!=='042')assert.ok(result.stretch>=1.15&&result.stretch<=1.32);
   if(['025','155','042'].includes(id)){
    assert.ok(result.held>=40&&result.held<=45);
    assert.ok(result.contact>0&&result.flash>0);
   }
  }
  await page.close();
 }
}finally{
 await browser?.close();await client?.close();await server.close();
}
