import test from 'node:test';
import assert from 'node:assert/strict';
import {AttackPoses} from '../../apps/client/src/render/attack-pose.js';

const actor=(lifeSeq=2,warpSeq=0)=>({id:'a',abilityId:'emoji-025',alive:true,lifeSeq,warpSeq,radius:32,x:0,y:0});
const attack={type:'FX',serverTick:69,data:{kind:'swing',sourceId:'a',dx:1,dy:0,style:'punch',geometry:{kind:'attack',seq:2,lifeSeq:2}}};
const hit={type:'FX',serverTick:69,data:{kind:'hit',sourceId:'b',targetId:'a',amount:20,dx:-1,dy:0,impactLevel:3,geometry:{confirmed:true,lifeSeq:2,targetLife:2,castId:'hit-2'}}};
const wall={type:'FX',serverTick:69,data:{kind:'impact',style:'heavy-wall',sourceId:'b',targetId:'a',dx:1,dy:0,geometry:{confirmed:true,stage:'wall',profile:'fist',lifeSeq:2,targetLife:2,castId:'wall-2'}}};
const sample=(p,a,tick,now)=>p.sample(a,1,tick,now,false,false);

test('new-life attack/hurt/wall received before buffered old-life draw survive until matching authority life',()=>{
 for(const [event,channel]of [[attack,'active'],[hit,'hurts'],[wall,'walls']]){
  const p=new AttackPoses(),a=actor(),actors=[a,{...a,id:'b'}];p.accept(event,actors,1000);
  const accepted=p[channel].get(a.id);assert.ok(accepted);
  assert.equal(sample(p,actor(1),63.87,1003),null,'never draw a life2 event on life1');
  assert.equal(p[channel].get(a.id),accepted,'buffered old life is not authority to retire a new-life event');
  p.accept(event,actors,1010);assert.equal(p[channel].get(a.id),accepted);assert.equal(accepted.born,1000,'duplicate cannot renew');
  const visible=sample(p,a,70,1030);assert.ok(visible);assert.ok(accepted.shownAt!=null);
  assert.equal(visible.wall,channel==='walls');assert.equal(visible.hurt,channel==='hurts');
  assert.equal(sample(p,a,90,1300),null,'original short envelope still expires');
 }
});

test('future-life hold is bounded and never replays expired or old authority lives',()=>{
 const a=actor(),p=new AttackPoses();p.accept(attack,[a],1000);
 assert.equal(sample(p,actor(1),65,1501),null);assert.equal(p.active.size,0,'original500ms fresh gate is unchanged');
 assert.equal(sample(p,a,70,1502),null);
 p.accept(attack,[a],1510);assert.equal(p.active.size,0,'already consumed duplicate cannot restart');
 const q=new AttackPoses();q.accept(attack,[a],1000);
 assert.equal(sample(q,actor(3),70,1010),null);assert.equal(q.active.size,0,'newer displayed life retires old entry');
 q.accept(attack,[actor(3)],1020);assert.equal(q.active.size,0,'stale event rejected against authoritative life');
 const r=new AttackPoses();r.accept(attack,[a],1000);
 r.snapshot({actors:[actor(3)],shots:[],serverTick:70},69,1010);assert.equal(r.active.size,0,'authoritative snapshot always invalidates stale life');
});

test('warp boundary and low-frame cadence do not move pose clocks or mutate actor coordinates',()=>{
 const p=new AttackPoses(),a=actor(2,4),before=structuredClone(a);p.accept(attack,[a],1000);
 assert.equal(sample(p,actor(2,3),68,1040),null,'pre-event interpolated warp cannot display the pose');
 const first=sample(p,a,70,1080);assert.ok(first);const shown=p.active.get('a').shownAt;
 assert.equal(sample(p,a,100,shown+205),null,'heavy still lasts205ms from its one-time display start');
 assert.deepEqual(a,before);
 for(let round=0;round<5;round++){p.clear();p.accept(attack,[a],2000+round*1000);sample(p,actor(1),65,2003+round*1000);p.clear();assert.equal(p.active.size+p.hurts.size+p.walls.size+p.contacts.size+p.outputs.size+p.fired.size,0);}
});

test('new-life contact compression survives an old draw without renewing its100ms lifetime',()=>{
 const a=actor(),b={...a,id:'b'},p=new AttackPoses();
 const event={...hit,data:{...hit.data,sourceId:'a',targetId:'b'}};
 p.accept(event,[a,b],1000);const contact=p.contacts.get('a');assert.ok(contact);
 assert.equal(sample(p,actor(1),65,1003),null);assert.equal(p.contacts.get('a'),contact);
 assert.ok(sample(p,a,70,1040));assert.equal(contact.born,1000);
 assert.equal(sample(p,a,75,1100),null);assert.equal(p.contacts.size,0);
});
