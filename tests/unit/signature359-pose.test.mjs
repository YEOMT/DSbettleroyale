import {createHash} from 'node:crypto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {manifest,contentHash} from '../../packages/content/src/manifest.js';
import {AttackPoses,poseFamily} from '../../apps/client/src/render/attack-pose.js';
import {signatureProfiles,signatureProfile,signatureForHit,signatureEnvelope,featuredSignatureIds} from '../../apps/client/src/render/visual-signature.js';

const actor=(abilityId,id='a',lifeSeq=2)=>({id,abilityId,lifeSeq,alive:true,radius:32,x:40,y:80});
const shot=(a,kind='attack',seq=1,tick=60)=>({type:'SHOT_SPAWN',serverTick:tick,data:{owner:a.id,life:a.lifeSeq,actionKind:kind,actionSeq:seq,dx:.8,dy:.6,ordinal:0,id:'shot-'+seq}});
const hit=(source,target,level=3,tick=60)=>{const basic=manifest.roster.find(r=>r.id===source.abilityId).basic;return {type:'FX',serverTick:tick,data:{kind:'hit',style:basic.close?'basic-'+basic.style:'ranged-basic',sourceId:source.id,targetId:target.id,amount:30,impactLevel:level,dx:.8,dy:.6,geometry:{confirmed:true,lifeSeq:source.lifeSeq,targetLife:target.lifeSeq,castId:'match:source:life:17',ordinal:0}}};};
const durations={heavy:205,slash:105,quick:85,recoil:160,burst:100,orbit:100,field:130,travel:95};
const sample=(p,a,ms=0)=>p.sample(a,1,60+ms*.06,1000+ms,false,false);

test('all91 profiles use final basic/skill metadata, exactly15 data exceptions, no manifest mutation',()=>{
 const before=JSON.stringify(manifest);assert.equal(manifest.roster.length,91);assert.equal(signatureProfiles.size,91);
 assert.equal(contentHash,createHash('sha256').update(JSON.stringify(manifest)).digest('hex'),'generated manifest fingerprint is exact');
 assert.deepEqual([...featuredSignatureIds].sort(),['000','003','004','006','022','023','025','026','033','034','056','087','133','140','152'].map(x=>'emoji-'+x));
 const impacts=new Set(),bodies=new Set();
 for(const row of manifest.roster){const record=signatureProfiles.get(row.id);assert.ok(Object.isFrozen(record));
  for(const kind of ['attack','skill']){const p=signatureProfile(row.id,kind);assert.equal(p,record[kind]);assert.equal(p.id,row.id);assert.equal(p.kind,kind);assert.ok(Object.isFrozen(p));
   assert.ok(p.rhythm&&p.impact&&p.body&&p.focus&&p.color&&p.shape&&p.contact);assert.ok(p.motion.knots.length<=6);impacts.add(p.impact);bodies.add(p.body);
   assert.equal(p.actualKind,kind==='attack'?row.basic.style||'standard':row.skill?.kind||row.ability.sub||row.ability.type);
  }
 }
 assert.ok(impacts.size>=8);assert.ok(bodies.size>=5);assert.equal(signatureProfile('unknown'),null);assert.equal(JSON.stringify(manifest),before);
});

test('15 featured actual attack/skill trajectories differ while original lifetime and world coordinates stay exact',()=>{
 const fingerprints={attack:new Set(),skill:new Set()};
 for(const id of featuredSignatureIds)for(const kind of ['attack','skill']){
  const a=actor(id),before=structuredClone(a),p=new AttackPoses();p.accept(shot(a,kind),[a],1000);const entry=p.active.get('a'),ms=durations[entry.family];
  assert.equal(entry.family,poseFamily(id,kind));assert.equal(entry.signature,signatureProfile(id,kind));assert.ok(ms);
  const values=[];let output;
  for(const u of [0,.08,.18,.32,.5,.72,.92]){const value=sample(p,a,u*ms);assert.ok(value);if(output)assert.equal(value,output,'same output object');output=value;
   assert.ok(Math.hypot(value.x,value.y)<=9.600001);assert.ok(Math.abs(value.rotation)<=.180001);assert.ok(value.squash>=-.22&&value.squash<=.26);
   values.push([value.x,value.y,value.rotation,value.squash].map(x=>Number(x.toFixed(5))));
  }
  fingerprints[kind].add(JSON.stringify(values));assert.equal(sample(p,a,ms),null,'no extended attack lifetime');assert.deepEqual(a,before);
 }
 assert.equal(fingerprints.attack.size,15);assert.equal(fingerprints.skill.size,15);
});

test('confirmed victim reactions use incoming attack type, not victim identity, and heavy actual hits scale within existing durations',()=>{
 const victim=actor('emoji-056','target');const values=[];
 for(const id of ['emoji-006','emoji-025','emoji-023','emoji-000','emoji-003','emoji-022']){
  const source=actor(id),p=new AttackPoses();p.accept(hit(source,victim),[source,victim],1000);const entry=p.hurts.get(victim.id);
  assert.equal(entry.signature.id,id);assert.notEqual(entry.signature.id,victim.abilityId);sample(p,victim,0);const pose=sample(p,victim,25);assert.ok(pose.hurt);assert.equal(pose.wall,false);
  values.push([pose.x,pose.rotation,pose.squash].map(x=>x.toFixed(5)).join(','));assert.ok(sample(p,victim,135)?.hurt);
  assert.ok(sample(p,victim,144)?.hurt);assert.equal(sample(p,victim,145),null);
 }
 assert.equal(new Set(values).size,6);
 const source=actor('emoji-025');const amplitude=[];
 for(const level of [1,4]){const p=new AttackPoses();p.accept(hit(source,victim,level),[source,victim],1000);sample(p,victim,0);const duration=level===1?95:160;amplitude.push(Math.abs(sample(p,victim,duration*.2).squash));
  if(level===1)assert.ok(sample(p,victim,80)?.hurt);
  assert.ok(sample(p,victim,duration-1)?.hurt);assert.equal(sample(p,victim,duration),null);}
 assert.ok(amplitude[1]>amplitude[0]);
});

test('all15 signature contact reactions have distinct compression/rebound timing, not just amplitude scaling',()=>{
 const trajectories=new Set(),phaseSchedules=new Set();
 for(const id of featuredSignatureIds){const profile=signatureProfile(id,'attack'),out={shift:0,squash:0,turn:0},samples=[];
  for(let i=0;i<20;i++){signatureEnvelope(profile,'hit',i/20,out);samples.push(out.squash);}
  const peak=Math.max(...samples.map(Math.abs));trajectories.add(samples.map(x=>(x/peak).toFixed(4)).join(','));
  phaseSchedules.add(profile.hit.knots.map(k=>k[0]).join(','));assert.ok(profile.hit.knots.every(k=>k[0]>=0&&k[0]<=1));
 }
 assert.equal(phaseSchedules.size,15);assert.equal(trajectories.size,15);
});

test('ambiguous native contacts fall back, periodic/shield/invalid contacts do not fake HP hurt',()=>{
 assert.equal(signatureForHit('emoji-152','PROJ:ROSTER10_152',{}),null,'star basic and periodic channel remain distinct');
 assert.equal(signatureForHit('emoji-003','skill-machine',{}),signatureProfile('emoji-003','skill'));
 assert.equal(signatureForHit('emoji-026','rw:freeze',{}),signatureProfile('emoji-026','skill'));
 assert.equal(signatureForHit('emoji-026','basic-punch',{}),signatureProfile('emoji-026','attack'));
 assert.equal(signatureForHit('emoji-023','ranged-basic',{castId:'match:source:life:17'}),signatureProfile('emoji-023','attack'),'actual ranged-basic event has no basic cast suffix');
 assert.equal(signatureForHit('emoji-137','ranged-power',{}),signatureProfile('emoji-137','skill'));
 assert.equal(signatureForHit('emoji-003','rw-projectile',{}),signatureProfile('emoji-003','skill'));
 assert.equal(signatureForHit('emoji-047','heavy',{}),null,'bare shared weapon style does not falsely choose basic');
 assert.equal(signatureForHit('unknown','basic-punch',{}),null);
 const a=actor('emoji-025'),b=actor('emoji-056','b');
 for(const patch of [{amount:0},{geometry:{confirmed:false}},{geometry:{periodic:true}},{geometry:{targetLife:1}}]){
  const p=new AttackPoses(),e=hit(a,b);p.accept({...e,data:{...e.data,...patch,geometry:{...e.data.geometry,...patch.geometry}}},[a,b],1000);assert.equal(p.hurts.size,0);
 }
 const staleSource=new AttackPoses();staleSource.accept(hit(a,b),[{...a,lifeSeq:3},b],1000);assert.equal(staleSource.hurts.get('b').signature,null,'never reuse changed-life source appearance');
});

test('actual physical projectile families keep bullet contact despite colored trails; element and bounce metadata remain distinct',()=>{
 for(const id of ['emoji-137','emoji-074','emoji-087','emoji-063','emoji-070','emoji-126']){
  const row=manifest.roster.find(r=>r.id===id),p=signatureProfile(id,'attack');assert.ok(row.ability.pTrail,id+' has cosmetic trail color');
  assert.equal(row.basic.close,false);assert.equal(row.basic.type,'bullet');assert.equal(p.impact,'bullet',id);assert.equal(p.body,'recoil');
  assert.equal(signatureForHit(id,'ranged-basic',{castId:'match:source:life:17'}),p);
 }
 for(const id of ['emoji-003','emoji-085'])assert.equal(signatureProfile(id,'attack').impact,'energy',id);
 for(const id of ['emoji-034','emoji-045'])assert.equal(signatureProfile(id,'attack').impact,'elastic',id);
 for(const id of ['emoji-112','emoji-114'])assert.equal(signatureProfile(id,'skill').impact,'weight',id);
 assert.equal(signatureForHit('emoji-070','dart-center',{castId:'match:source:life:17'}),signatureProfile('emoji-070','attack'));
 assert.equal(signatureForHit('emoji-023','dart-center',{}),null,'dart contact alias is not generic');
});

test('real featured skill hit schemas resolve skill identity without a synthetic geometry.kind',()=>{
 // Styles observed from actual R.hit/projectile resolution, including handlers
 // whose damage defaults to the native TYPE:SUB label in Participant.takeDamage.
 const styles={
  'emoji-006':'ORBIT:SWORD_ORBIT','emoji-004':'finisher','emoji-133':'MELEE:SOUL_CLEAVE',
  'emoji-025':'MELEE:HEAVY_PUNCH','emoji-140':'rw-projectile','emoji-033':'DASH:BULLDOZER_DASH',
  'emoji-023':'rw-projectile','emoji-087':'rw-projectile','emoji-034':'rw-projectile',
  'emoji-003':'rw-projectile','emoji-000':'fire-impact','emoji-026':'PROJ:ICE_SHARD',
  'emoji-022':'rw-projectile','emoji-056':'rw-projectile',
 };
 const target=actor('emoji-152','target');
 for(const [id,style] of Object.entries(styles)){
  const source=actor(id),e=hit(source,target);e.data.style=style;const p=new AttackPoses();p.accept(e,[source,target],1000);
  assert.equal(p.hurts.get(target.id)?.signature,signatureProfile(id,'skill'),id+' '+style);
  if(['heavy','slash','quick'].includes(poseFamily(id,'attack',style)))assert.equal(p.contacts.get(source.id)?.weight,signatureProfile(id,'skill').hitWeight,id+' source contact weight');
  else assert.equal(p.contacts.size,0,id+' preserves existing ranged source contact policy');
  assert.equal(signatureForHit(id,style,{...e.data.geometry,periodic:true}),null,id+' periodic damage stays flash only');
 }
 assert.equal(signatureForHit('emoji-023','finisher',{}),null,'exact alias belongs only to compatible skill metadata');
 assert.equal(signatureForHit('emoji-026','MELEE:SOUL_CLEAVE',{}),null,'unrelated native style remains unknown');
 assert.equal(signatureForHit('emoji-152','PROJ:ROSTER10_152',{}),null,'ambiguous native star style does not manufacture channel contact');
});

test('real wall reaction uses victim mass without adding force, keeps175ms and exact authority direction',()=>{
 const samples=[];
 for(const id of ['emoji-140','emoji-056']){const a=actor(id),before=structuredClone(a),p=new AttackPoses(),e={type:'FX',serverTick:60,data:{kind:'impact',style:'heavy-wall',targetId:a.id,sourceId:'attacker',dx:-.6,dy:.8,geometry:{confirmed:true,stage:'wall',profile:'fist',castId:'wall',targetLife:2,lifeSeq:2}}};
  p.accept(e,[a],1000);const entry=p.walls.get(a.id);assert.equal(entry.signature,signatureProfile(id,'wall'));sample(p,a,0);const pose=sample(p,a,45);samples.push([pose.x,pose.squash]);assert.equal(pose.axisX,-.6);assert.equal(pose.axisY,.8);assert.ok(pose.wall);assert.ok(Math.hypot(pose.x,pose.y)<=4);assert.equal(sample(p,a,175),null);assert.deepEqual(a,before);
 }
 assert.notDeepEqual(samples[0],samples[1]);
});

test('RAPID/MULTI presentation stays one current channel, no fake shot or delayed replay across five lifetimes',()=>{
 const p=new AttackPoses(),a=actor('emoji-003');
 for(let round=0;round<5;round++){
  const current={...a,lifeSeq:round+2};
  for(let seq=1;seq<=40;seq++){const e=shot(current,'skill',seq,60+seq),now=1000+seq*8;p.accept(e,[current],now);const first=p.active.get(current.id);for(let ordinal=1;ordinal<8;ordinal++)p.accept({...e,data:{...e.data,ordinal,id:'pellet-'+ordinal}},[current],now+1);assert.equal(p.active.get(current.id),first);assert.equal(first.born,now);assert.equal(p.active.size,1);}
  p.clear();for(const map of [p.active,p.hurts,p.walls,p.contacts,p.outputs,p.fired,p.hurtLedger,p.wallLedger,p.contactLedger])assert.equal(map.size,0);
 }
 const profile=signatureProfile('emoji-003','skill'),out={shift:0,squash:0,turn:0};for(let i=0;i<10000;i++)assert.equal(signatureEnvelope(profile,'burst',(i%99)/100,out),out);
 assert.equal(signatureProfiles.size,91);assert.ok(Object.isFrozen(profile.motion.knots));
});
