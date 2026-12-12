import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld, destroyWorld, applyCommand, getPrivateSelfState, stepWorld} from '../../packages/engine/src/index.js';
import {canGrow} from '../../packages/engine/src/combat/giant.js';
import {giveLegendary, clearLegendary, tickLegendary} from '../../packages/engine/src/combat/legendary.js';
import {manifest} from '../../packages/content/src/manifest.js';
import {previewShots} from '../../apps/client/src/presentation/previews.js';
import {aimGuide} from '../../apps/client/src/render/aim-guide.js';

const RG=180.969984;
const near=(x,y,label='')=>assert.ok(Math.abs(x-y)<1e-7,label+' '+x+' vs '+y);
function setup(kit='emoji-013',target='emoji-003') {
  const w=createWorld(undefined,{mode:'solo',mapIndex:0,matchId:'giant:1'},'giant',
    [kit,target,...Array(4).fill('emoji-003')].map((abilityId,i)=>({id:'p'+i,name:'P'+i,abilityId})));
  const g=w.game,[p,q]=g.participants,v=(x,y=0)=>new w.Vec2(x,y);
  w.brFarm.dispose(g);g.walls=[];g.smokes=[];
  for(const [i,a] of g.participants.entries()){
    a.pos=i<2?v(340*i):v(350*i,1700);
    a.vel=v(0);a.spawnProtectionUntilFrame=0;a.cooldown=a.basicCooldown=0;
  }
  g.rebuildSpatialGrid();
  const use=a=>applyCommand(w,{type:'ACTION',kind:'legendary',playerId:a.remoteId,lifeSeq:a.lifeSeq,
    instanceId:a.legendary.id,seq:(a.receivedLegendarySeq||0)+1});
  function drink(a=p){
    assert.equal(giveLegendary(w,g,a,'giant'),true);
    assert.deepEqual(use(a),{accepted:true});
    assert.equal(a.legendary.end-g.frame,480);
  }
  const fire=()=>assert.equal(w.brBasicAttack(p,g,v(1)),true,kit);
  const self=()=>getPrivateSelfState(w,p.remoteId);
  return {w,g,p,q,v,use,drink,fire,self};
}

test('v36.3 all 91 actual basics share aim, preview, hit geometry and one direct multiplier',()=>{
  let melee=0,ranged=0;
  for(const kit of manifest.roster){
    const {w,g,p,q,v,drink,fire,self}=setup(kit.id);
    try{
      const base=self(),b=w.brRunBasicProfile(p.ability,p.run.mods);
      const {radius:r,maxHp,speed,knockbackResist}=p;
      const pos=b.close?r+b.rangeBonus+q.radius-.25:340;
      q.pos=v(pos);g.rebuildSpatialGrid();
      fire();
      const before=q.maxHp-q.hp,cd=p.basicCooldown,original=g.projectiles.slice();
      p.pos=v(0);p.basicCooldown=0;q.hp=q.maxHp;
      q.pos=v(b.close?RG+2*b.rangeBonus+q.radius-.25:340);
      g.rebuildSpatialGrid();drink();
      const hero=self(),a=hero.aimProfiles.attack,visual=hero.visualProfiles.attack;
      assert.equal(p.radius,RG,kit.id);
      assert.equal(p.maxHp,Math.max(1000,maxHp));
      assert.equal(g.maxBodyRadius,RG);
      assert.equal(p.speed,speed);assert.equal(p.knockbackResist,knockbackResist);
      assert.deepEqual(hero.aimProfiles.skill,base.aimProfiles.skill,kit.id);
      assert.equal(a.spec.giant,true);
      assert.equal(a.basic.close,b.close);
      const shotsBefore=original.map(s=>[s.size,s.damage]);
      fire();near(p.basicCooldown,cd);
      if(b.close){
        melee++;
        assert.ok(before>0,kit.id);
        near(q.maxHp-q.hp,before*1.7,kit.id);
        near(a.spec.halfAngle,b.halfAngle);
        near(a.range+a.spec.step,RG+2*b.rangeBonus);
        near(visual.range,a.range+a.spec.step);
        near(p.pos.x,a.spec.step);
      }else{
        ranged++;
        const shots=g.projectiles.slice(original.length),preview=previewShots(hero,'attack',1,v(1),0);
        assert.equal(original.length,b.count,kit.id);
        assert.equal(shots.length,b.count,kit.id);
        assert.equal(preview.length,b.count,kit.id);
        for(const [i,shot] of shots.entries()){
          const s=original[i];
          near(shot.damage,s.damage*1.7,kit.id);near(shot.size,s.size*2);
          near(shot.size,a.width);near(a.spec.width,shot.size*2);
          near(shot.size,preview[i].radius);near(shot.pos.x,preview[i].x);near(shot.pos.y,preview[i].y);
          near(shot.vel.x,s.vel.x);near(shot.vel.y,s.vel.y);
          for(const key of ['life','explodeRadius','type','pierce','bounces','knockback','dotDamageMult'])
            assert.equal(shot[key],s[key],kit.id+' '+key);
        }
        assert.deepEqual(original.map(s=>[s.size,s.damage]),shotsBefore);
      }
      clearLegendary(w,g,p);
      near(p.radius,r);near(p.maxHp,maxHp);near(p.basicCooldown,cd);
      assert.deepEqual(self().aimProfiles,base.aimProfiles,kit.id);
      for(const [i,shot] of g.projectiles.slice(original.length).entries()){
        near(shot.damage,shotsBefore[i][1]*1.7);near(shot.size,shotsBefore[i][0]*2);
      }
    }finally{destroyWorld(w);}
  }
  assert.deepEqual({melee,ranged},{melee:46,ranged:45});
});

test('v36.3 ratio follows live HP on use and expiration, including death and permanent growth',t=>{
  const {w,g,p,q,drink}=setup();t.after(()=>destroyWorld(w));
  near(p.radius,90.484992);near(p.maxHp,465);
  for(const [max,hp,active,loss,restored] of [[400,200,500,250,100],[400,400,1000,300,280],[1200,900,900,300,600]]){
    p.hp=hp;p.maxHp=max;drink();near(p.hp,active);
    p.takeDamage(loss,q);g.frame=p.legendary.end-1;tickLegendary(w,g,p);near(p.radius,RG);
    g.frame++;tickLegendary(w,g,p);
    near(p.maxHp,max);near(p.hp,restored);assert.equal(p.legendary,null);
  }
  p.maxHp=465;p.hp=232.5;
  const R=w.BRRework,c=R.context(p,g,p.lastAimDir);
  R.shield(c,p,31,600);
  drink();near(p.rw.shields[0].amount,31);
  assert.equal(w.brRunEffectiveNext(p,'titan'),true);
  p.run.paths.titan=3;w.brRecomputeRun(p);near(p.maxHp,1046.25);near(p.hp,523.125);
  R.heal(c,p,42.5);clearLegendary(w,g,p);near(p.maxHp,1046.25);near(p.hp,565.625);
  drink();p.hp=0;p.alive=false;tickLegendary(w,g,p);
  near(p.hp,0);near(p.maxHp,1046.25);near(p.radius,90.484992);assert.equal(p.alive,false);
});

test('v36.3 shrinking ring and players do not block, wall and arena edge refuse without consuming or teleporting',t=>{
  const {w,g,p,q,v,use}=setup();t.after(()=>destroyWorld(w));
  giveLegendary(w,g,p,'giant');
  const held={...p.legendary};
  g.walls=[new w.Wall(170,0,10,500,0)];
  assert.equal(use(p).reason,'NO_SPACE');assert.deepEqual(p.legendary,held);near(p.pos.x,0);
  g.walls=[];p.pos=v(g.worldRadius-170);
  assert.equal(use(p).reason,'NO_SPACE');assert.deepEqual(p.legendary,held);
  p.pos=v(750);q.pos=v(851);g.mapRadius=500;
  assert.equal(canGrow(w,g,p),true);assert.equal(use(p).accepted,true);near(p.pos.x,750);
  w.BRRework.shield(w.BRRework.context(p,g,v(1)),p,600,600);
  clearLegendary(w,g,p);
  near(p.rw.shields[0].amount,465*.6);
  giveLegendary(w,g,p,'giant');g.frame++;assert.ok(use(p).accepted);
  p.lifeSeq++;p.radius=50;p.maxHp=405;p.hp=405;tickLegendary(w,g,p);
  near(p.maxHp,405);near(p.radius,50);near(p.hp,405);
});

test('v36.3 WIDE III adds only its original delta and the current cone hits precisely up to its edge',t=>{
  const {w,g,p,q,v,drink,fire,self}=setup();t.after(()=>destroyWorld(w));
  p.run.paths.wide=3;w.brRecomputeRun(p);
  const normal=self().aimProfiles.attack;
  const reach=RG+2*86+(p.radius+86)*2;
  near(normal.range+normal.spec.step,529.454976);near(reach,705.939968);
  drink();
  const a=self().aimProfiles.attack;
  near(a.range+a.spec.step,reach);near(a.spec.halfAngle,normal.spec.halfAngle);
  const ctx=w.brAimHelpContext('attack',1,p,g);
  near(ctx.profile.range,reach);
  const at=(x,wall=false)=>{
    p.pos=v(0);q.pos=v(x);p.basicCooldown=0;
    g.walls=wall?[new w.Wall(400,0,4,500,0)]:[];
    g.rebuildSpatialGrid();const hp=q.hp;fire();return hp-q.hp;
  };
  near(at(reach+q.radius+.1),0);
  near(at(reach+q.radius-.1,true),0);
  assert.ok(at(reach+q.radius-.1)>0);
  clearLegendary(w,g,p);assert.equal(p.run.paths.wide,3);
});

test('v36.3 hammer combo is corrected once, with a real short step clipped by cover in preview and authority',t=>{
  const {w,g,p,q,v,drink,fire,self}=setup('emoji-042');t.after(()=>destroyWorld(w));
  q.pos=v(300);q.hp=q.maxHp=1000;g.rebuildSpatialGrid();drink();
  const basic=self().aimProfiles.attack;
  for(let i=0;i<2;i++){fire();p.basicCooldown=0;p.pos=v(0);}
  const hero=self(),next=hero.aimProfiles.attack;
  assert.equal(hero.rw.rework360.hammer.count,2);
  near(next.range+next.spec.step,(basic.range+basic.spec.step)*1.35);
  g.walls=[new w.Wall(RG+5,0,2,500,0)];
  const view=aimGuide(hero,'attack',{aim:v(1),power:1},{worldRadius:g.worldRadius},w,g.walls);
  near(view.range,next.range);
  const hp=q.hp;fire();near(q.hp,hp);
  assert.ok(p.pos.x>0&&p.pos.x<next.spec.step);
  near(view.origin.x,p.pos.x);near(view.x,p.pos.x+next.range);
});

test('v36.3 GIANT III, multishot, rank and crayon third attack are each applied once, including at a wall',t=>{
  for(const kit of ['emoji-003','emoji-094']){
    const {w,g,p,q,v,drink,fire,self}=setup(kit);t.after(()=>destroyWorld(w));
    p.run.paths.giant=3;p.run.paths.multi=2;w.brRecomputeRun(p);
    // MULTI removes the small single-bullet correction before GIANT is applied.
    const r=kit==='emoji-003'?13*1.14:10;
    near(w.brBasicShotSize(p.ability,true,p.run.mods),r);
    near(p.run.mods.basicSize,3.4);
    const basic=w.brRunBasicProfile(p.ability,p.run.mods);
    assert.ok(basic.count>1);
    g.walls=[new w.Wall(RG+1,0,1,800,0)];
    drink();
    for(let i=1;i<=3;i++){
      const radius=r*4.4*(i===3&&kit==='emoji-094'?1.5:1);
      p.basicCooldown=0;g.projectiles.length=0;
      near(self().aimProfiles.attack.spec.width,radius*2);
      near(self().visualProfiles.attack.radius,radius);
      fire();assert.equal(g.projectiles.length,basic.count);
      for(const shot of g.projectiles){
        near(shot.size,radius);near(shot.vel.mag(),basic.speed);
        assert.ok(shot.pos.x+shot.size<=RG+.001);
        for(let tick=0;tick<20&&shot.life>0;tick++)shot.update(g);
        assert.equal(shot.life,0);assert.ok(shot.pos.x<RG+1);
      }
      near(q.hp,q.maxHp);
    }
    clearLegendary(w,g,p);near(self().aimProfiles.attack.width,r*3.4);
  }
});

test('v36.3 the outermost giant hurt circle is found across cells for melee, native shots, zones and rework projectiles',t=>{
  const {w,g,p,q,v,drink,fire}=setup();t.after(()=>destroyWorld(w));
  const R=w.BRRework,cell=g.spatialCellSize;
  q.pos=v(cell,cell);drink(q);near(g.maxBodyRadius,RG);
  const reach=p.radius+w.brRunBasicProfile(p.ability,p.run.mods).rangeBonus;
  p.pos=v(cell-reach-RG+.05,cell);g.rebuildSpatialGrid();
  function contact(label,fn){
    const hp=q.hp;fn();assert.ok(q.hp<hp,label);
  }
  contact('cone',fire);
  const from=v(cell-5,cell-RG-9.95);
  const shot=new w.Projectile(p,from,v(1),10,20,10,'bullet','#eee',0,null,{impactStyle:'ranged-basic'});
  contact('native shot',()=>shot.update(g));
  const area=v(cell,cell-RG-39.95);
  const zone=new w.Zone(p,area,40,11,16,'#fff','fire');
  contact('native zone',()=>zone.update(g));
  const ctx=R.context(p,g,v(1));
  contact('reworked area',()=>R.area(ctx,area,40,11));
  R.projectile(ctx,{pos:from,dir:v(1),range:400,radius:10,speed:10,damage:11});
  contact('reworked shot',()=>{g.frame++;R.tick(g);});
  clearLegendary(w,g,q);assert.ok(g.maxBodyRadius<RG);
  q.hp=q.maxHp;R.area(ctx,area,40,11);near(q.hp,q.maxHp);
});

test('v36.3 ranged damage stays on outbound shots after expiry but does not transfer to a reflection or skills',t=>{
  const {w,g,p,q,v,drink,fire}=setup('emoji-003','emoji-028');t.after(()=>destroyWorld(w));
  fire();const basic=g.projectiles.pop();
  p.basicCooldown=0;drink();fire();
  const shot=g.projectiles.pop();clearLegendary(w,g,p);
  near(shot.damage,basic.damage*1.7);
  const R=w.BRRework;
  R.buff(R.context(q,g,v(-1)),q,'ironReflect',1,90);
  for(let tick=0;tick<20&&!shot.reflectedOnce;tick++)shot.update(g);
  assert.equal(shot.owner,q);near(shot.damage,basic.damage);near(q.hp,q.maxHp);
  const launches=[];
  for(const active of [false,true]){
    const scene=setup('emoji-000');t.after(()=>destroyWorld(scene.w));
    if(active)scene.drink();
    assert.equal(scene.w.brCastPlayerSkill(scene.p,scene.g,scene.v(1),1),true);
    const projectile=scene.g.rw.entities.find(x=>x.kind==='projectile');
    assert.ok(projectile);
    launches.push([projectile.damage,projectile.radius,projectile.speed,projectile.range,scene.p.cooldown]);
  }
  assert.deepEqual(launches[1],launches[0]);
});

test('v36.3 eight simulation seconds keep ordinary input usable then restore the same living body',t=>{
  const {w,g,p,v,drink}=setup('emoji-003');t.after(()=>destroyWorld(w));
  const r=p.radius;
  drink();stepWorld(w);
  const input={playerId:p.remoteId,lifeSeq:p.lifeSeq,seq:1,aim:v(1),aimPower:1};
  const queue=kind=>assert.equal(applyCommand(w,{type:'ACTION',kind,...input}).accepted,true);
  queue('attack');stepWorld(w);assert.ok(p.basicCooldown>0);
  queue('skill');stepWorld(w);assert.ok(p.cooldown>0);
  while(g.frame<479&&!w.finished)stepWorld(w);
  assert.equal(g.frame,479);near(p.radius,RG);
  stepWorld(w);assert.equal(g.frame,480);near(p.radius,r);assert.equal(p.legendary,null);
});
