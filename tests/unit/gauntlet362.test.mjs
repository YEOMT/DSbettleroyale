import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld, applyCommand, destroyWorld, stepWorld, getTeacherState} from '../../packages/engine/src/index.js';
import {giveLegendary} from '../../packages/engine/src/combat/legendary.js';
import {gauntletState, hasGauntlet} from '../../packages/engine/src/combat/gauntlet.js';

const near = (x,y,e=1e-5) => assert.ok(Math.abs(x-y)<e, x+' vs '+y);
function setup(t, attacker='emoji-056', defender='emoji-003') {
  const events = [];
  const w = createWorld(undefined, {mode:'solo',mapIndex:0,matchId:'punch:1'}, 'gauntlet',
    [attacker,defender,defender,...Array(3).fill('emoji-003')].map((abilityId,i)=>({id:'p'+i,name:'P'+i,abilityId})), e=>events.push(e));
  t.after(()=>destroyWorld(w));
  const g=w.game, R=w.BRRework, [p,q,z]=g.participants, v=(x,y=0)=>new w.Vec2(x,y);
  w.brFarm.dispose(g);
  g.walls=[];g.smokes=[];
  for (const [i,a] of g.participants.entries()) {
    // Keep six real players alive to isolate the punch from the final-five boost.
    a.pos=i<3?v([0,300,1100][i]):v(i*350,1600);
    a.vel=v(0);
    a.spawnProtectionUntilFrame=0;
    a.cooldown=a.basicCooldown=0;
  }
  g.rebuildSpatialGrid();
  const equip=()=>giveLegendary(w,g,p,'gauntlet');
  const fire=(seq=1, options={})=>applyCommand(w,{type:'ACTION',kind:'legendary',playerId:'p0',instanceId:p.legendary?.id,
    lifeSeq:p.lifeSeq,aim:v(1),seq,...options});
  const tick=(n=1)=>{for(let i=0;i<n;i++)stepWorld(w);};
  const wall=(x,y=0,width=2,height=500,angle=0)=>{
    const b=new w.Wall(x,y,width,height,angle);b.spinSpeed=0;g.walls=[b];
  };
  const fx=style=>events.filter(e=>e.type==='FX' && e.data.style===style);
  return {w,g,R,p,q,z,v,equip,fire,tick,wall,fx};
}

for (const [tier,guard] of [[0,false],[3,false],[3,true]]) {
  test('bubble → archmage, Wanggui '+tier+', iron '+guard+': one neutral HP hit and one impulse', t=>{
    const {w,g,p,q,equip,fire,tick,fx}=setup(t);
    if (tier) {
      p.run.paths.wanggui=tier;w.brRecomputeRun(p);
      assert.equal(p.run.mods.wangguiPower,7.2);
      Object.assign(p.run.mods,{skillControl:3,basicDamage:2,skillDamage:2});
    }
    if (guard) q.combatBuff={kind:'guard',life:q.lifeSeq,end:600};
    const hp=q.hp;
    equip();
    assert.ok(fire().accepted);
    assert.equal(fire().reason,'OLD_ACTION');
    tick(14);
    assert.equal(p.pos.x,0);
    assert.equal(gauntletState(p,g.frame).phase,'windup');
    tick();
    assert.equal(p.pos.x,33);
    assert.equal(gauntletState(p,g.frame).phase,'dash');
    tick(5);
    near(p.pos.x,300-p.radius-q.radius);
    near(hp-q.hp,guard?66.6:111);
    assert.equal(q.stunned,18);
    near(q.rw.impulse.x,30);
    tick();
    near(q.pos.x,330);
    assert.equal(q.stunned,17);
    tick(38);
    near(q.pos.x-300,167,1.5);
    assert.equal(fx('gauntlet-punch').length,1);
    assert.equal(fx('gauntlet-punch')[0].data.geometry.confirmed,true);
    assert.equal(g.projectiles.length,0);
    near(hp-q.hp,guard?66.6:111);
    assert.equal(p.firedLegendarySeq,1);
    assert.equal(p.legendary.charges,2);
  });
}

test('walk boost is additive only up to the 2× ceiling, direct-only temporary shield shares capacity', t=>{
  const {w,g,p,q,R,v,equip,fire,tick}=setup(t);
  const base=w.brHumanMoveSpeed(p), ctx=R.context(p,g,v(1));
  R.shield(ctx,p,70,500);
  equip();
  near(w.brHumanMoveSpeed(p),base);
  assert.ok(fire().accepted);
  near(w.brHumanMoveSpeed(p),base*1.3);
  p.run.mods.moveSpeed=1.8;
  near(w.brHumanMoveSpeed(p),base*2);
  p.run.mods.moveSpeed=2.25;
  near(w.brHumanMoveSpeed(p),base*2.25);
  const capacity=p.maxHp*.60-70;
  assert.equal(p.legendary.shield,capacity);
  assert.equal(p.rw.shields[0].amount,70);
  p.takeDamage(15,q,false,null,{actionKind:'attack'});
  assert.equal(p.legendary.shield,capacity-15);
  p.takeDamage(10,q,false,null,{actionKind:'skill',periodic:true});
  assert.equal(p.legendary.shield,capacity-15);
  assert.equal(p.rw.shields[0].amount,60);
  R.shield(ctx,p,110,500);
  assert.equal(p.rw.shields[0].amount,110);
  near(p.legendary.shield,p.maxHp*.60-110);
  g.frame=419;tick();
  assert.equal(p.legendary,null);
  assert.equal(p.rw.shields[0].amount,110);
});

test('three misses travel exactly 660, 72 start interval, cooldown and commands survive unequip correctly',t=>{
  const {w,g,p,q,z,v,equip,fire,tick}=setup(t);
  q.pos=v(-1300);z.pos=v(-900);
  p.cooldown=250;
  equip();
  const skill={kind:'skill',instanceId:undefined};
  assert.ok(fire(1).accepted);
  assert.equal(fire(1,skill).reason,'LOCKED');
  tick(35);near(p.pos.x,660);
  assert.equal(p.legendary.charges,2);
  assert.equal(p.cooldown,215);
  assert.equal(p.firedSkillSeq||0,0);
  tick(36);
  assert.equal(fire(2).reason,'COOLDOWN');
  tick();
  assert.equal(p.receivedLegendarySeq,2);
  assert.equal(p.firedLegendarySeq,1);
  assert.equal(p.legendary.charges,2);
  assert.ok(fire(3).accepted);
  tick(72);
  near(p.pos.x,1320);
  assert.equal(p.firedLegendarySeq,3);
  assert.ok(fire(4).accepted);
  tick(35);
  near(p.pos.x,1980);
  assert.equal(p.legendary,null);
  assert.equal(p.basicCooldown,0);
  assert.equal(w.BRRework.inputLocks(p,g).skill,false);
  assert.equal(fire(1,skill).reason,'OLD_ACTION');
  tick(38);
  assert.equal(p.basicCooldown,0);
  assert.ok(fire(5,{kind:'attack',instanceId:undefined}).accepted);
  tick();
  assert.equal(p.firedAttackSeq,5);
  assert.equal(g.projectiles.length,1);
});

test('419 accepted, 420 expiry strips speed and shield while preserving one pending punch',t=>{
  const {w,g,p,q,equip,fire,tick}=setup(t);
  const base=w.brHumanMoveSpeed(p), hp=q.hp;
  equip();assert.ok(fire(1,{aim:{x:-1,y:0}}).accepted);tick(35);
  p.pos=new w.Vec2(0,0);g.frame=419;
  assert.ok(fire(2).accepted);
  tick();
  assert.equal(g.frame,420);
  assert.equal(p.legendary.shield,0);
  near(w.brHumanMoveSpeed(p),base);
  assert.equal(hasGauntlet(p,g.frame),true);
  tick(20);
  near(hp-q.hp,111);
  assert.equal(p.legendary,null);
  assert.equal(p.basicCooldown,0);
  assert.equal(fire(3).reason,'STALE_ITEM');
  tick(55);
  assert.equal(p.firedLegendarySeq,2);
  assert.equal(g.projectiles.length,0);
});

test('420 rejects an unstarted late punch, no fallback attack or skill on release',t=>{
  const {g,p,equip,fire,tick}=setup(t);
  equip();assert.ok(fire(1,{aim:{x:-1,y:0}}).accepted);tick(35);g.frame=419;tick();
  assert.equal(fire(2).reason,'STALE_ITEM');
  tick(8);
  assert.equal(p.firedLegendarySeq,1);assert.equal(p.firedAttackSeq||0,0);
  assert.equal(g.projectiles.length,0);
});

test('hit alone does not cancel; forced interruption consumes charge, duplicate inputs cannot fire', t=>{
  const {w,g,R,p,q,v,equip,fire,tick}=setup(t);
  equip();fire();tick(3);
  p.takeDamage(120,q,false,null,{actionKind:'attack'});
  assert.equal(p.legendary.shield,0);
  applyCommand(w,{type:'INPUT',playerId:'p0',lifeSeq:p.lifeSeq,seq:1,move:v(-1),aim:v(0,-1)});
  tick(12);
  near(p.pos.x,33);near(p.pos.y,0);
  assert.equal(p.lastAimDir.x,1);
  R.applyStun(R.context(q,g,v(-1)),p,20);
  tick();
  assert.equal(p.legendary.charges,2);
  assert.equal(p.legendary.punch,null);
  assert.equal(p.firedLegendarySeq,1);
  assert.equal(fire().reason,'OLD_ACTION');
  tick(30);
  assert.equal(q.hp,q.maxHp);
  assert.equal(g.pendingDashContacts.length,0);
});

test('pickup preserves native motion, held and buffered actions without removing existing locks',t=>{
  const {w,g,R,p,v,equip,fire,tick}=setup(t,'emoji-155');
  assert.ok(R.heldSkill(p,g,'PRESS',v(1),{seq:1}));
  assert.ok(p.rw.held360);
  p.stunned=7;p.basicCooldown=21;p.cooldown=60;
  p.playerDash={remaining:100};p.dashFrames=12;
  assert.ok(fire(1,{kind:'attack',instanceId:undefined}).accepted);
  equip();
  assert.ok(p.rw.held360);
  assert.equal(p.playerDash.remaining,100);
  assert.equal(p.dashFrames,12);
  assert.equal(p.stunned,7);
  assert.equal(p.basicCooldown,21);
  assert.equal(fire(2).reason,'LOCKED');
  assert.equal(w.actionPending.size,1);
  assert.equal(p.firedAttackSeq||0,0);
  p.playerDash=null;p.dashFrames=0;tick(30);
  assert.equal(p.resolvedAttackSeq,1);
  assert.equal(p.legendary.phase,'held');
  assert.equal(p.cooldown,30);
});

test('time stop advances deadlines and windup together, then resumes at the same tick',t=>{
  const {g,p,q,equip,fire,tick}=setup(t);
  equip();fire();tick(10);
  g.timeStop360={owner:q,ownerLife:q.lifeSeq,start:g.frame,end:g.frame+11};
  tick(10);
  assert.deepEqual([p.legendary.end,p.legendary.ready,p.legendary.punch.start],[430,82,10]);
  assert.ok(!p.basicFloorEnd);
  tick(4);near(p.pos.x,0);
  tick();near(p.pos.x,33);
});

for (const type of ['thin','angled','corner','container','boundary','wall tie']) {
  test(type+' stops swept punch before contact, no damage or second wall hit',t=>{
    const {w,g,p,q,z,v,equip,fire,tick,wall,fx}=setup(t);
    let stop=200-1-p.radius;
    if(type==='thin')wall(200);
    if(type==='angled'){wall(200,0,2,500,Math.PI/4);stop=200-(p.radius+1)*Math.SQRT2;}
    if(type==='corner'){wall(200,60,2,60);stop=199-Math.sqrt(p.radius**2-30**2);}
    if(type==='container'){
      g.farmBoxes=[{id:'box',pos:v(200),halfSize:30,hp:100,maxHp:100}];g.farmRevision++;
      stop=170-p.radius;
    }
    if(type==='boundary'){
      p.pos=v(g.worldRadius-200);stop=g.worldRadius-p.radius-4;
    }
    if(type==='wall tie'){
      q.pos=v(180,q.radius-2);
      stop=q.pos.x-Math.sqrt((p.radius+q.radius)**2-q.pos.y**2);
      wall(stop+p.radius+1,-40,2,80);
    }
    const hp=q.hp;
    z.pos=v(-900);
    equip();fire();tick(35);
    near(p.pos.x,stop,.01);
    near(q.hp,hp);
    assert.equal(fx('gauntlet-wall').length,1);
    assert.equal(fx('gauntlet-punch').length,0);
    assert.equal(p.legendary.charges,2);
    assert.ok(!p.legendary.punch);
    assert.equal(w.game.pendingDashContacts.length,0);
  });
}

test('simultaneous moving targets, smaller ID wins exactly once even when concealed', t=>{
  const {g,p,q,z,v,equip,fire,tick,fx}=setup(t);
  q.pos=v(220,89);z.pos=v(220,-89);
  g.smokes=[{x:220,y:89,radius:55,update(){}}];
  const hp=q.hp;
  equip();fire();tick(17);
  q.vel=v(0,-22);z.vel=v(0,22);
  tick(2);
  near(q.hp,hp-111);
  near(z.hp,hp);
  assert.equal(fx('gauntlet-punch').length,1);
  assert.equal(fx('gauntlet-punch')[0].data.targetId,q.remoteId);
  assert.equal(p.legendary.charges,2);
});

test('target impulse hits wall once without added damage, stun refresh or a second launch',t=>{
  const {p,q,equip,fire,tick,fx,wall}=setup(t);
  const hp=q.hp;
  wall(424);
  q.stunned=100;
  q.knockbackResist=.5;
  equip();fire();tick(20);
  near(q.rw.impulse.x,15);tick();
  assert.equal(q.stunned,79);
  tick(35);
  assert.equal(q.stunned,44);
  near(q.hp,hp-111);
  assert.equal(fx('gauntlet-wall').length,1);
  assert.equal(fx('gauntlet-wall')[0].data.targetId,q.remoteId);
  assert.equal(p.legendary.charges,2);
});

for (const defense of ['shield','immune','counter','lethal']) {
  test('gauntlet respects '+defense+' and only controls surviving HP damage',t=>{
    const {g,R,p,q,v,equip,fire,tick}=setup(t,'emoji-056',defense==='immune'?'emoji-052':'emoji-003');
    if(defense==='shield')R.shield(R.context(q,g,v(-1)),q,150,120);
    if(defense==='immune')assert.equal(R.cast(q,g,v(-1)),true);
    if(defense==='counter')q.counterFrames=60;
    if(defense==='lethal')q.hp=80;
    const hp=q.hp, self=p.hp;
    equip();fire();tick(25);
    if(defense==='counter'){
      near(self-p.hp,55.5);
      near(hp-q.hp,111);
      assert.ok(q.stunned>0);
    }else{
      near(q.hp,defense==='lethal'?0:hp);
      assert.equal(q.stunned,0);
      assert.ok(!q.rw?.impulse);
    }
  });
}

test('death before deferred resolution discards punch',t=>{
  const {w,g,p,q,equip,fire,tick,fx}=setup(t);
  equip();fire();tick(19);
  const update=q.update, initial=q.hp;
  q.update=function(game){
    update.call(this,game);
    assert.ok(game.pendingDashContacts.some(d=>d.p===p));
    p.takeDamage(1000,q,false,null,{actionKind:'skill'});
  };
  tick();
  assert.equal(p.alive,false);
  assert.equal(p.legendary,null);
  near(q.hp,initial);
  assert.equal(g.pendingDashContacts.length,0);
  assert.equal(fx('gauntlet-punch').length,0);
  const actor=getTeacherState(w).actors.find(a=>a.id===p.remoteId);
  assert.ok(actor&&!actor.gauntlet);
});

test('life replacement before deferred resolution invalidates both sides of the sweep',t=>{
  for(const who of ['source','target']){
    const {p,q,equip,fire,tick,fx}=setup(t);
    equip();fire();tick(19);
    const update=q.update, hp=q.hp;
    q.update=function(game){
      update.call(this,game);
      (who==='source'?p:q).lifeSeq++;
      this.update=update;
    };
    tick();
    near(q.hp,hp);
    assert.equal(fx('gauntlet-punch').length,0);
    if(who==='source'){
      tick();
      assert.equal(p.legendary,null);
    }
  }
});

test('pickup preserves windup; activation cancels channel and windup but preserves independent shots, zones and locks',t=>{
  const {g,p,R,v,equip,fire,tick}=setup(t);
  const c=R.context(p,g,v(-1));
  const shot=R.projectile(c,{dir:v(-1),speed:5,damage:10,radius:12,range:500});
  const zone=R.zone(c,{pos:v(-600),radius:60,damage:4,duration:90});
  const beam=R.channel(c,{range:400,width:20,damage:3,duration:30});
  let released=false;
  R.schedule(c,3,()=>{released=true;},{cancelOnStun:true});
  R.lock(c,{attack:true,move:true},10);
  equip();
  assert.ok(!beam.dead);
  assert.ok(fire().accepted);
  assert.equal(beam.dead,true);
  assert.equal(p.rw.channel,null);
  assert.ok(p.rw.lock);
  tick(5);
  assert.equal(released,false);
  assert.equal(p.legendary.charges,2);
  assert.ok(R.world(g).entities.includes(shot));
  assert.ok(R.world(g).entities.includes(zone));
  tick(6);
  assert.equal(p.firedLegendarySeq,1);
  assert.equal(fire(2).reason,'COOLDOWN');tick(61);
  assert.ok(fire(3).accepted);
  tick();
  assert.equal(p.firedLegendarySeq,3);
});

test('ghost wall traversal cannot carry a punch through thin cover',t=>{
  const {p,q,equip,fire,tick,fx,wall}=setup(t,'emoji-008');
  wall(150);
  equip();fire();tick(40);
  near(p.pos.x,149-p.radius,.03);
  near(q.hp,q.maxHp);
  assert.equal(fx('gauntlet-wall').length,1);
});

test('protected player stops movement on first contact but takes no damage or control',t=>{
  const {p,q,equip,fire,tick,fx,wall}=setup(t,'emoji-008');
  q.spawnProtectionUntilFrame=120;
  wall(430);
  const hp=q.hp;
  equip();fire();tick(40);
  near(q.hp,hp);
  assert.equal(q.stunned,0);
  assert.ok(!q.rw.impulse);
  near(p.pos.x,300-p.radius-q.radius,.03);
  assert.equal(fx('gauntlet-wall').length,0);
  assert.equal(fx('gauntlet-punch').length,0);
  assert.equal(p.legendary.punch,null);
});
