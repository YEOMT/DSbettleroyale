import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld,destroyWorld} from '../../packages/engine/src/index.js';
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-6,`${a} != ${b}`);
function fixture(t,id){
 const w=createWorld(undefined,{mode:'solo'},'bombs361',[{id:'p',name:'Synthetic P',abilityId:'emoji-'+id},{id:'q',name:'Synthetic Q',abilityId:'emoji-114'}]),g=w.game,R=w.BRRework,[p,q]=g.participants;
 t.after(()=>destroyWorld(w));w.brFarm.dispose(g);g.walls=[];g.smokes=[];g.zones=[];g.finalPhaseTriggered=true;
 const v=(x,y=0)=>new w.Vec2(x,y),place=(a,x,y=0)=>{a.pos=v(x,y);a.vel=v(0);};
 for(const a of[p,q]){a.hp=a.maxHp=10000;a.cooldown=a.basicCooldown=a.spawnProtectionUntilFrame=0;a.damageMult=1;}place(p,0);place(q,1500);g.rebuildSpatialGrid();
 const events=[];w.eventSink=e=>events.push(e);
 return {w,g,R,p,q,v,place,events,cast(){assert.equal(R.cast(p,g,v(1)),true);return g.rw.entities.find(e=>['lob','projectile'].includes(e.kind));},tick(n){for(let i=0;i<n;i++){g.frame++;w.timeMs+=1000/60;g.rebuildSpatialGrid();R.tick(g);}}};
}
test('dynamite approved 42+42 window keeps flight, one entity, original blast and cooldown',t=>{
 const f=fixture(t,'039'),{p,q,R,g,place}=f,s=R.defs[p.ability.id].skill,e=f.cast(),identity=e.id;
 assert.deepEqual([s.flightFrames,s.landedFrames,s.autoExplodeFrames,s.cooldownFrames],[42,42,84,660]);
 f.tick(41);assert.ok(e.height>0);f.tick(1);near(e.height,0);near(e.pos.x,e.targetPos.x);assert.equal(e.dead,false);assert.equal(e.id,identity);
 place(q,e.pos.x+20);const hp=q.hp;f.tick(41);near(q.hp,hp);f.tick(1);near(hp-q.hp,s.centerDamage);assert.equal(e.reason,'expired');assert.equal(p.rw.recast,null);assert.equal(p.cooldown,660);
 const blasts=f.events.filter(e=>e.type==='FX'&&e.data.kind==='explosion');assert.equal(blasts.length,1);R.end(e,'manual');f.tick(120);near(q.hp,hp-s.centerDamage);
});
for(const phase of ['flight','landed'])test('dynamite '+phase+' manual is exactly once at current position',t=>{
 const f=fixture(t,'039'),{p,q,R,g,v,place}=f,e=f.cast();f.tick(phase==='flight'?8:55);place(q,e.pos.x,e.pos.y);g.rebuildSpatialGrid();const hp=q.hp,cast=p.rw.recast.ctx.castId;
 assert.equal(R.recast(p,g,v(1),'different-cast'),false);assert.equal(e.dead,false);assert.equal(R.recast(p,g,v(1),cast),true);near(hp-q.hp,R.defs[p.ability.id].skill.centerDamage);assert.equal(R.recast(p,g,v(1),cast),false);f.tick(120);near(hp-q.hp,R.defs[p.ability.id].skill.centerDamage);
});
test('Soda range-only grace retains one ID and ends at45+30; no new launch or repeated explosion',t=>{
 const f=fixture(t,'072'),{p,q,R,g,place}=f,e=f.cast(),id=e.id,spawnCount=f.events.filter(x=>x.type==='SHOT_SPAWN').length;
 f.tick(44);assert.equal(e.phase,'out');f.tick(1);assert.equal(e.phase,'landed');near(e.pos.x,720);assert.equal(e.speed,0);assert.equal(e.end,75);assert.equal(p.rw.recast.end,76);assert.equal(e.id,id);assert.equal(f.events.filter(x=>x.type==='SHOT_SPAWN').length,spawnCount);
 place(q,e.pos.x+50);const hp=q.hp;f.tick(29);near(q.hp,hp);f.tick(1);near(hp-q.hp,22);assert.equal(e.reason,'expired');assert.equal(p.cooldown,540);R.end(e,'manual');f.tick(90);near(hp-q.hp,22);
});
test('Soda endpoint manual recast has exact identity and one original blast',t=>{
 const f=fixture(t,'072'),{p,q,R,g,v,place}=f,e=f.cast();f.tick(55);place(q,e.pos.x+50);g.rebuildSpatialGrid();const hp=q.hp,cast=p.rw.recast.ctx.castId;
 assert.equal(R.recast(p,g,v(1),cast),true);assert.equal(e.reason,'manual');near(hp-q.hp,22);assert.equal(R.recast(p,g,v(1),cast),false);f.tick(100);near(hp-q.hp,22);
});
for(const kind of ['hit','wall'])test('Soda '+kind+' explodes at the original collision tick without grace',t=>{
 const f=fixture(t,'072'),{w,q,g,place}=f;if(kind==='hit')place(q,200);else{g.walls=[new w.Wall(200,0,20,500,0,'wall')];place(q,80,100);}g.rebuildSpatialGrid();const hp=q.hp,e=f.cast();f.tick(20);assert.equal(e.reason,kind);assert.equal(e.phase,'out');assert.ok(e.dead);assert.ok(q.hp<hp);assert.equal(f.events.filter(x=>x.type==='FX'&&x.data.kind==='explosion').length,1);
});
for(const id of ['039','072'])for(const reason of ['death','life','rematch'])test(id+' '+reason+' cleanup cancels the parked bomb and stale cast',t=>{
 const f=fixture(t,id),{p,q,R,g,v,place}=f,e=f.cast(),cast=p.rw.recast.ctx.castId;f.tick(50);place(q,e.pos.x+50);const hp=q.hp;
 if(reason==='death'){p.alive=false;R.cleanup(p,g,reason);}else if(reason==='life'){p.lifeSeq++;f.tick(1);}else R.reset(g,'rematch');
 f.tick(120);near(q.hp,hp);assert.equal(e.dead,true);assert.equal(R.recast(p,g,v(1),cast),false);assert.equal(R.world(g).entities.filter(e=>!e.dead).length,0);
 if(reason!=='life'){p.alive=true;p.lifeSeq++;}p.cooldown=0;assert.equal(R.cast(p,g,v(1)),true);assert.notEqual(p.rw.recast.ctx.castId,cast);assert.equal(R.recast(p,g,v(1),cast),false);
});
test('generic projectiles without range callback preserve range end; zero grace is original path',t=>{
 const f=fixture(t,'072'),{p,R,g,v}=f,c=R.context(p,g,v(1)),generic=R.projectile(c,{range:48,speed:16,radius:5,damage:0});f.tick(3);assert.equal(generic.reason,'range');
 R.defs[p.ability.id].skill.rangeHoldFrames=0;const soda=f.cast();f.tick(45);assert.equal(soda.reason,'range');assert.equal(soda.dead,true);
});
test('Kira warning radius is the same scaled authority radius as the confirmed blast',t=>{
 for(const tier of [0,3]){const f=fixture(t,'156'),{w,p,q,R,g,place,v}=f;p.run.paths={expansion:tier};w.brRecomputeRun(p);p.damageMult=1;place(q,140);g.rebuildSpatialGrid();assert.equal(R.cast(p,g,v(1)),true);const m=p.rw.mark360,radius=R.sized(m.ctx,240);near(R.wirePlayer(q,g).bombMark.radius,radius);assert.equal(R.recast(p,g,v(1),p.rw.recast.ctx.castId),true);f.tick(180);const explosion=f.events.find(e=>e.type==='FX'&&e.data.kind==='explosion');assert.ok(explosion);near(explosion.data.size,radius);near(q.hp,10000-(tier===3?105.5:100));near(radius,tier===3?600:240);}
});



