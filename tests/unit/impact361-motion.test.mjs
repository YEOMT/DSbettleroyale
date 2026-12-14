import test from 'node:test';
import assert from 'node:assert/strict';
import {AttackPoses} from '../../apps/client/src/render/attack-pose.js';
import {execute} from '../combat/impact361-fixture.mjs';

function playback({actors,events,snapshot}){
 const poses=new AttackPoses();
 for(const e of events)poses.accept(e,actors,1000);
 poses.snapshot(snapshot,snapshot.serverTick-3,1000);
 return poses;
}
function at(p,f,i,ms,reduced=false){
 return p.sample(f.actors[i],1,f.snapshot.serverTick+ms*.06,1000+ms,reduced,false);
}

test('an extrapolated display clock cannot consume a new execution or revive a late one',()=>{
 const f=execute('004'),tick=f.snapshot.serverTick,hit=f.events.find(e=>e.data?.kind==='hit');
 const fx={...hit.data,id:hit.eventId,tick:hit.serverTick};
 function create(lastTick){
  const p=new AttackPoses();
  p.snapshot({actors:f.actors,serverTick:lastTick,shots:[]},null,800);
  p.renderedTick=tick+3.5;
  for(const e of f.events)p.accept(e,f.actors,1000);
  return p;
 }
 const p=create(tick-1);
 assert.equal(p.impactLevel(fx,1010,tick+3.5),4);
 assert.equal(p.sample(f.actors[0],1,tick+3.5,1010,false).smear,1.25);
 assert.equal(p.sample(f.actors[0],1,tick+3.5,1025,false).smear,0);
 assert.equal(p.impactLevel(fx,1046,tick+3.5),0);
 const late=create(tick+1);
 assert.equal(late.impactLevel(fx,1010,tick+3.5),0);
 assert.ok(!late.sample(f.actors[0],1,tick+3.5,1010,false)?.smear);
 const nova=execute('020'),dash=new AttackPoses();
 dash.renderedTick=4.5;
 dash.snapshot({...nova.snapshot,serverTick:3},0,1000);
 assert.equal(dash.sample(nova.actors[0],1,4.5,1010,false).smear,1.21);
 assert.equal(dash.sample(nova.actors[0],1,4.5,1030,false).smear,0);
 const stale=new AttackPoses();stale.renderedTick=4.5;
 stale.snapshot({...nova.snapshot,serverTick:8},0,1000);
 assert.ok(!stale.sample(nova.actors[0],1,4.5,1010,false)?.smear);
});

test('real local punch and blink contacts pause both body peaks, recover within the old lifetime and never mutate authority',()=>{
 for(const [id,kind,n]of [['025','skill',1],['004','skill',1],['042','attack',3],['155','skill',120]]){
  const f=execute(id,kind,n),before=structuredClone(f.actors),p=playback(f);
  for(const i of [0,1]){
   const entry=(i?p.hurts:p.active).get(f.actors[i].id),lifetime=i?160:id==='004'?95:205;
   assert.equal(entry?.holdMs,id==='025'?45:id==='004'?40:42,id);
   at(p,f,i,0);
   const start=entry.holdAt,end=start+entry.holdMs;
   const pose={...at(p,f,i,start+.1)};assert.equal(pose.freezeMs,entry.holdMs);
   assert.deepEqual(at(p,f,i,end-.1),pose,id+' holds the image transform');
   assert.equal(at(p,f,i,end+1).freezeMs,0);
   assert.ok(Math.abs(at(p,f,i,lifetime-1).x)<Math.abs(pose.x));
   const tail=at(p,f,i,lifetime);
   assert.ok(!(i?p.hurts:p.active).has(f.actors[i].id));
   if(!i&&id==='004'){
    // Blink ends at 95ms. The independent, pre-existing contact expires at 100ms.
    assert.ok(tail.squash>0);assert.equal(tail.freezeMs,0);assert.equal(tail.smear,0);
    assert.equal(at(p,f,i,100),null);
   }else assert.equal(tail,null);
  }
  assert.deepEqual(f.actors,before);
 }
});

test('real hammer 1/2, partial charge, an ordinary fist, unboosted beast and bowling do not acquire peak dwell by style alone',()=>{
 for(const args of [['042','attack',1],['042','attack',2],['155','skill',90],['025','attack'],['140','attack'],['034','skill']]){
  const f=execute(...args),p=playback(f);
  assert.ok(f.events.some(e=>e.data?.kind==='hit'),String(args));
  assert.ok(!p.active.get('a')?.holdMs&&!p.hurts.get('b')?.holdMs,String(args));
  if(args[0]==='155')assert.ok(at(p,f,0,10).smear>1,'a non-max release can still stretch');
 }
});

test('six execution-only smears have distinct 20–35ms windows and bounded, perpendicular axes; snapshots never infer one from displacement',()=>{
 const seen=new Set();
 for(const id of ['004','038','020','133','155','025']){
  const f=execute(id,'skill',id==='155'?120:1),p=playback(f);
  const e=p.active.get('a');assert.ok(e?.smear,id);
  const ms=e.smear.ms;assert.ok(ms>=20&&ms<=35);
  const pose={...at(p,f,0,0)};assert.ok(pose.smear>=1.15&&pose.smear<=1.32);
  assert.equal(pose.axisX*e.dx+pose.axisY*e.dy,0);seen.add(pose.smear);
  assert.equal(at(p,f,0,ms-.1).smear,pose.smear);
  assert.ok(!at(p,f,0,ms)?.smear);
  for(const event of f.events)p.accept(event,f.actors,1036);
  assert.ok(!at(p,f,0,37)?.smear,'duplicate execution cannot renew');
  assert.ok(!at(playback(f),f,0,100)?.smear,'no stale first draw');
  assert.equal(at(playback(f),f,0,10,true),null);
 }
 assert.equal(seen.size,6);
 const f=execute('020'),p=new AttackPoses();
 f.snapshot.actors[0].x+=500;p.snapshot({...f.snapshot,shots:[]},0,1000);
 assert.equal(at(p,f,0,1),null);
 const q=f.snapshot.shots.find(s=>s.kind==='dash');
 p.accept({type:'SHOT_SPAWN',serverTick:q.start,data:{...q,kind:'projectile'}},f.actors,1000);
 assert.equal(at(p,f,0,2).smear,0,'Nova radial projectile is not the preceding dash');
 p.clear();p.accept({type:'SHOT_SPAWN',serverTick:q.start,data:{...q,dx:-4,dy:3}},f.actors,1000);
 const diagonal=at(p,f,0,10);assert.equal(diagonal.smear,1.21);
 assert.deepEqual([diagonal.axisX,diagonal.axisY],[-.6,-.8]);
});

test('level 3 contact is linked once to the confirmed event and life; stale, coalesced or retired events never renew',()=>{
 const f=execute('025'),hit=f.events.find(e=>e.data?.kind==='hit');
 hit.data.impactLevel=3;
 const p=playback(f),fx={...hit.data,id:hit.eventId,tick:hit.serverTick};
 const check=(event=fx,ms=0)=>p.impactLevel(event,1000+ms,fx.tick+.06*ms);
 assert.equal(check(),3);assert.equal(check({...fx,id:'other'}),0);assert.equal(check(fx,46),0);
 assert.equal(p.impactLevel(fx,1050,fx.tick+3,90),3,'a fresh bar can still match after a snapshot interval');
 assert.equal(p.impactLevel(fx,1100,fx.tick+6,90),0,'a stale loss cannot be replayed');
 assert.equal(check({...fx,geometry:{...fx.geometry,targetLife:1}}),0);
 at(p,f,1,0);
 const s=p.hurts.get('b');assert.equal(s.holdMs,35);assert.equal(at(p,f,1,36).freezeMs,35);
 for(let n=1;n<6;n++)p.accept({...hit,eventId:'another'+n,serverTick:hit.serverTick+n},f.actors,1040+n*10);
 assert.equal(p.hurts.get('b'),s);assert.ok(at(p,f,1,144));assert.equal(at(p,f,1,145),null);
 const late=playback(f);assert.equal(at(late,f,0,100).freezeMs,0);assert.equal(at(late,f,1,100).freezeMs,0);
 const jumped=playback(f);at(jumped,f,0,0);
 assert.equal(jumped.sample(f.actors[0],1,fx.tick+8,1040,false,false).freezeMs,0);
 const preview=playback({...f,events:f.events.map(e=>({...e,preview:true}))});
 assert.equal(preview.active.size+preview.hurts.size,0);
 for(const i of [0,1]){
  const actors=structuredClone(f.actors);actors[i].lifeSeq++;
  const changed=playback({...f,actors});
  assert.ok(!changed.active.get('a')?.holdMs&&!changed.hurts.get('b')?.holdMs);
 }
 p.snapshot({actors:[{...f.actors[0],alive:false},{...f.actors[1],lifeSeq:1}],shots:[]},0,1140);
 assert.equal(check(),0);assert.equal(p.active.size+p.hurts.size+p.contacts.size+p.outputs.size,0);
 p.clear();assert.equal(p.hurtLedger.size+p.fired.size,0);
});
