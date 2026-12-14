import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorld, destroyWorld, applyCommand, getVisibleState, getTeacherState, finishGauntlets} from '../../packages/engine/src/index.js';
import {scheduleSoloSupplies, updateSoloSupplies} from '../../packages/engine/src/farm/combat-supplies.js';
import {clearLegendary} from '../../packages/engine/src/combat/legendary.js';
import {snapshotEncoder} from '../../apps/server/src/ws/snapshot.js';
import {readConfig} from '../../apps/server/src/config.js';
import {Room,RoomManager} from '../../apps/server/src/rooms/room.js';

function fixture(t,{count=6,drawRule='normal',abilityId='emoji-056',...options}={}){
    const w=createWorld(undefined,{mode:'solo',mapIndex:0,matchId:'test:1',drawRule,...options},'supply-test',
        Array.from({length:count},(_,i)=>({id:'p'+i,name:'P'+i,abilityId})));
    t.after(()=>destroyWorld(w));
    w.game.soloSupplies.roll=()=>w.game.frame===3000?0:.99;
    w.game.soloSupplies.type=()=>0;
    return w;
}
// Vec2 has a distinct prototype per independent rule context. Compare every owned field.
function sameDrop(a,b){assert.deepEqual(structuredClone(a),structuredClone(b));}
function wave(w,tick){
    w.game.frame=tick;
    scheduleSoloSupplies(w,w.game);
    return w.game.combatSupply;
}
function update(w,tick){
    w.game.frame=tick;
    updateSoloSupplies(w,w.game);
}
function second(w){
    const first=wave(w,1500);
    assert.ok(!first);
    update(w,2400);
    assert.equal(w.game.combatSupply,null);
    return wave(w,3000);
}

test('room locks its supply flag at creation; old and new rooms cannot change each other',()=>{
    const manager=new RoomManager(readConfig({GAUNTLET_ENABLED:'false'}));
    const a=new Room(manager,'100001','fixture');
    manager.config.gauntletEnabled=true;
    const b=new Room(manager,'100002','fixture');
    assert.equal(a.gauntletEnabled,false);
    assert.equal(b.gauntletEnabled,true);
    assert.equal(readConfig({}).gauntletEnabled,true);
});

test('25/50/55/73/75 s, XP and ordinary random stream, no additional special waves',t=>{
    for(let mapIndex=0;mapIndex<5;mapIndex++){
        const a=fixture(t,{mapIndex}),b=fixture(t,{mapIndex,legendaryEnabled:false});
        for(const w of [a,b])w.game.supplyDropSpawnFrame=3000;
        sameDrop(wave(a,1500),wave(b,1500));
        for(const w of [a,b])update(w,2400);
        const d=wave(a,3000),old=wave(b,3000);
        assert.ok(!old);
        assert.equal(d.kind,'gauntlet');
        assert.equal(d.landAt,3300);
        assert.equal(d.expires,4380);
        sameDrop(a.game.supplyDrop.pos,b.game.supplyDrop.pos);
        assert.ok(a.game.supplyDrop.pos.dist(d.pos)>=160);
        assert.ok(!a.game.escapeBlocks(d.pos,75)&&!a.game.checkWallCollision(d.pos,75)&&!a.game.blocksCoverEntry(d.pos,75));
        assert.ok(a.game.participants.every(p=>p.pos.dist(d.pos)>=75+p.radius));
        assert.deepEqual(getTeacherState(a).farm.c.slice(2),[0,'gauntlet',3300,4380]);
        a.game.participants.at(-1).alive=false;
        update(a,3299);assert.ok(!d.landed);update(a,3300);assert.ok(d.landed);
        assert.equal(getTeacherState(a).farm.c[2],1);
        update(a,4379);assert.equal(a.game.combatSupply,d);
        update(a,4380);assert.equal(a.game.combatSupply,null);
        a.game.participants.at(-1).alive=true;
        update(b,4380);
        for(let tick=4500;tick<=10500;tick+=1500){
            const next=wave(a,tick);sameDrop(next,wave(b,tick));
            assert.ok(!next);
            for(const w of [a,b])update(w,tick+900);
        }
    }
});

test('real survivors trigger final, restricted draws and blocked ordinary slots stay empty',t=>{
    for(const options of [{count:3},{drawRule:'f-only'},{drawRule:'s-only',abilityId:'emoji-003'},{count:4},{}]){
        const w=fixture(t,options);
        if(options.count===4)w.game.participants[3].isClone=true;
        if(!Object.keys(options).length){
            // Reject only the independent stream by forcing every special sample onto a player.
            w.game.soloSupplies.location=()=>0;
            w.game.participants[0].pos=new w.Vec2(0,0);
        }
        if(options.count){
            const d=wave(w,1500);
            assert.ok(d.final);assert.equal(d.landAt,1680);assert.equal(d.kind,'gauntlet');
        }else assert.ok(!second(w));
    }
    for(const at of [3030,3300,3330]){
        const w=fixture(t),d=second(w);
        assert.equal(d.kind,'gauntlet');
        w.game.ring.plan.radius=10;
        update(w,at);
        assert.equal(w.game.combatSupply,null);
        assert.equal(w.game.soloSupplies.nextCombat,4500);
    }
});

test('strict pickup radius, wall, tie, visibility on the wire, no theft and end cleanup',t=>{
    const w=fixture(t),d=second(w),g=w.game,[p,q]=g.participants;
    const set=(a,dx)=>{a.pos=new w.Vec2(d.pos.x+dx,d.pos.y);g.rebuildSpatialGrid();};
    update(w,3300);
    set(p,p.radius+43.001);update(w,3301);assert.equal(g.combatSupply,d);
    const walls=g.walls;
    g.walls=[new w.Wall(d.pos.x+20,d.pos.y,2,180,0)];
    set(p,50);update(w,3302);assert.equal(g.combatSupply,d);
    g.walls=walls;
    p.combatBuff={kind:'haste',end:3900,life:p.lifeSeq};
    set(p,0);set(q,0);update(w,3303);
    assert.equal(p.legendary.kind,'gauntlet');assert.ok(!q.legendary);
    assert.equal(g.combatSupply,null);
    const mine=getVisibleState(w,p.remoteId).self;
    assert.equal(mine.legendary.phase,'held');assert.equal(mine.legendary.end,4023);
    assert.equal(mine.gauntlet,undefined);assert.equal(mine.supplyEnd,undefined);
    g.smokes=[{x:p.pos.x,y:p.pos.y,radius:100}];set(q,300);
    const teacher=getTeacherState(w),encode=snapshotEncoder(teacher,42,0);
    const view=getVisibleState(w,q.remoteId,undefined,teacher);
    const packed=JSON.parse(encode(view,{})).payload;
    assert.ok(!packed.actors.some(a=>a.id===p.remoteId));
    assert.equal(packed.announcements.events.at(-1).kind,'supply-claimed');
    assert.ok(!('playerId' in packed.announcements.events.at(-1)));
    assert.equal(JSON.parse(encode(teacher,{})).payload.announcements.events.at(-1).playerId,p.remoteId);
    g.combatSupply={...d,kind:'giant'};
    update(w,3304);assert.equal(g.combatSupply.kind,'giant');
    g.combatSupply=d;
    finishGauntlets(w);assert.equal(p.legendary,null);assert.equal(p.combatBuff.kind,'haste');assert.equal(g.combatSupply,null);
});

test('held skill, recast and late actions resolve without firing across both weapon changes',t=>{
    const w=fixture(t,{abilityId:'emoji-155'}),d=second(w),g=w.game,p=g.participants[0];
    const action=(kind,seq,extra={})=>applyCommand(w,{type:'ACTION',playerId:p.remoteId,lifeSeq:p.lifeSeq,kind,seq,aim:{x:1,y:0},...extra});
    assert.ok(action('skill',1,{skillPhase:'PRESS'}).accepted);
    p.pos=d.pos;g.rebuildSpatialGrid();update(w,3300);
    assert.equal(w.actionPending.size,1);
    assert.ok(action('legendary',1,{instanceId:p.legendary.id}).accepted);
    assert.equal(w.actionPending.size,0);
    for(const [index,phase] of ['PRESS','RELEASE','CANCEL',null].entries()){
        const result=action('skill',2+index,phase?{skillPhase:phase}:{castId:'old'});
        assert.equal(result.reason,'LOCKED');
    }
    assert.equal(action('attack',1,{gauntlet:false}).reason,'LOCKED');
    clearLegendary(w,g,p);g.frame++;
    assert.equal(action('attack',2,{gauntlet:true}).reason,'LOCKED');
    assert.equal(action('skill',5).reason,'OLD_ACTION');
    assert.deepEqual(getVisibleState(w,p.remoteId).self.actions,{attack:2,skill:5,firedAttack:0,firedSkill:0});
    assert.ok(action('attack',3,{gauntlet:false}).accepted);
    assert.ok(action('skill',6,{skillPhase:'PRESS'}).accepted);
});
