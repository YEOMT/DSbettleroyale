// Run inside the shared four-student solo browser fixture.
import assert from 'node:assert/strict';
import {stepWorld} from '../../packages/engine/src/index.js';

export async function verifyCombatSupply(h) {
    const w=h.room.world, g=w.game, pages=[h.host,h.student];
    const id=await h.student.evaluate(()=>auditApp.ui.room.self.id);
    const student=w.byId.get(id), rival=w.byId.get(h.clients[0].session.playerId);
    const publish=async()=>{
        h.publish();
        await Promise.all(pages.map(page=>page.waitForFunction(seq=>auditApp.timeline.lastSeq>=seq,h.room.snapshotSeq)));
    };
    await Promise.all(pages.map(page=>page.evaluate(()=>{
        const renderer=auditApp.renderer, original=renderer.image;
        window.drawnSupplies=new Set();
        window.restoreSupplyDrawing=()=>{renderer.image=original;};
        renderer.image=function(icon,x,y,r,key,...rest){
            if(key==='combat-supply'||key.startsWith('legendary-'))drawnSupplies.add(key);
            return original.call(this,icon,x,y,r,key,...rest);
        };
    })));
    try {
        // Exercise the final supply warning for a four-student room.
        const roll=g.soloSupplies.roll;
        try {
            g.soloSupplies.roll=()=>.99;
            g.soloSupplies.nextCombat=g.frame+1;stepWorld(w);
        } finally { g.soloSupplies.roll=roll; }
        const drop=g.combatSupply;
        assert.ok(drop&&!drop.landed);
        assert.ok(drop.final);assert.equal(drop.landAt-drop.expires,-1080);
        student.pos=new w.Vec2(drop.pos.x,drop.pos.y);
        student.vel=new w.Vec2(0,0);student.warpSeq=(student.warpSeq||0)+1;g.rebuildSpatialGrid();
        await publish();
        await Promise.all(pages.map(page=>page.waitForFunction(kind=>
            auditApp.renderer.escapeMini?.combat?.[3]===kind &&
            drawnSupplies.has('combat-supply') &&
            document.querySelector('.br-classroom-banner')?.textContent.includes('최후의 전설 보급'),drop.kind)));
        for(let n=0;g.frame<drop.landAt-1;n++)stepWorld(w);
        assert.equal(g.combatSupply,drop);assert.ok(!student.legendary,'warning cannot be collected');
        stepWorld(w);
        assert.equal(g.combatSupply,null);
        assert.equal(student.legendary?.kind,drop.kind);
        assert.equal(student.legendary.end-g.frame,720);
        // Put the connected peer in view for the public buff icon packet. No
        // extra simulation step is needed or allowed between claim and capture.
        assert.ok(rival);rival.pos=new w.Vec2(student.pos.x+20,student.pos.y);
        const peerState=h.clients[0].next('SNAPSHOT',s=>s.actors?.some(a=>a.id===id&&a.legendary?.kind===drop.kind));
        await publish();await peerState;
        await Promise.all(pages.map(page=>page.waitForFunction(actorId=>
            !auditApp.renderer.escapeMini?.combat && Array.from(drawnSupplies).some(k=>k.startsWith('legendary-')&&k.includes(actorId)) &&
            document.querySelector('.br-classroom-banner')?.textContent.includes('획득'),id)));
        const hud=await h.student.locator('#br-legendary-remaining').textContent();
        assert.match(hud,/12초/);
        return {kind:drop.kind,warningTicks:180,buffTicks:720,hostAndStudentDraw:true,peerSeesBuff:true,hud};
    }finally{
        await Promise.all(pages.map(page=>page.evaluate(()=>{window.restoreSupplyDrawing?.();delete window.restoreSupplyDrawing;delete window.drawnSupplies;})));
    }
}
