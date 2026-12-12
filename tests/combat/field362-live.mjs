// Only the fixture clock and the starting positions are controlled. Actions go
// through real DOM, WebSocket, authority, snapshot compression and renderer.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {auditHarness,delay} from '../fidelity-v33-2/harness.mjs';
import {batchFixture} from '../simulation-fixture.mjs';
import {stepWorld} from '../../packages/engine/src/index.js';
import {themeOf} from '../../apps/client/src/render/field-art.js';

const renderer=process.argv[2]||'canvas';
const dir='artifacts/v36-2/live-'+renderer;
fs.mkdirSync(dir,{recursive:true});
const h=await auditHarness({players:6,renderer,viewport:{width:1120,height:720},studentContext:{hasTouch:true}});
const {room,host,student}=h,report={renderer,rooms:[],status:'FAIL'},start=performance.now();
const snap=(page,name)=>page.screenshot({path:dir+'/'+name+'.png'});
async function waitServer(predicate,description){
    const end=performance.now()+3000;
    while(!predicate()&&performance.now()<end)await delay(10);
    assert.ok(predicate(),description);
}
const tick=n=>{
    for(let i=0;i<n;i++)batchFixture(room,()=>stepWorld(room.world));
    h.publish();
};
const readView=page=>page.evaluate(()=>{
    const {renderer:r,timeline:t}=auditApp,field=r.staticFloor.field;
    return {theme:field.theme,stats:{...field.stats},backend:r.pixi?'pixi':'canvas',error:r.lastRenderError||null,
        zoom:r.cameraPose?.zoom,alive:t.predicted?.alive,seq:t.lastSeq,charges:t.predicted?.gauntlet?.charges};
});
try{
    const bot=h.clients.pop(),ctx=await h.browser.newContext({viewport:{width:980,height:640},hasTouch:true});
    h.contexts.push(ctx);
    await ctx.addInitScript(token=>sessionStorage.setItem('dsbr-resume',token),bot.session.token);
    await ctx.route(/dropbox/,r=>r.abort());
    const other=await ctx.newPage();
    other.on('pageerror',e=>h.errors.push(e.message));
    await other.goto(h.url+'/?renderer='+renderer);
    await other.locator('#br-student-wait').waitFor();
    await other.evaluate(async()=>{window.auditApp=await import('/src/main.js');});
    await bot.close();
    const pages=[host,student,other];
    // One team capture rematch follows the solo equipment test.
    for(const capture of [false,true]){
        const mapIndex=capture?-1:renderer==='pixi'?4:1;
        await h.command('CONFIGURE',{mode:capture?'team-capture':'solo',teamCount:capture?3:2,mapIndex});
        await h.command('START_QUIZ');await h.command('BEGIN_DRAFT');
        const members=room.students(),owner=members[0],target=members.at(-1);
        if(!capture){owner.draft.abilityId='emoji-056';target.draft.abilityId='emoji-003';}
        await h.command('START_BATTLE');
        await Promise.all(pages.map(page=>page.waitForFunction(()=>auditApp.renderer.enabled&&auditApp.renderer.cameraPose&&auditApp.timeline.samples.length>0)));
        room.fixtureFrozen=true;
        const w=room.world,g=w.game,p=w.byId.get(owner.id),q=w.byId.get(target.id);
        const theme=themeOf(room.static),views=await Promise.all(pages.map(readView));
        report.rooms.push({theme,views});
        assert.equal(theme,capture?5:mapIndex);
        for(const v of views){assert.equal(v.backend,renderer);assert.equal(v.theme,theme);assert.ok(v.stats.bytes>0&&v.stats.bytes<=20*1024*1024);assert.equal(v.error,null);}
        await snap(host,capture?'capture':'overview');
        const focus=host.locator('#br-focus-toggle');
        if(capture)assert.equal(await focus.isDisabled(),true,'capture stays at full map');
        else {
            await focus.click();await delay(370);
            await snap(host,'focus');
        }
        if(!capture){
            // Force only the two draws for this fixture. Exercise real eligibility, placement and landing.
            g.soloSupplies.roll=()=>0;g.soloSupplies.type=()=>0;
            g.frame=2999;g.soloSupplies.nextCombat=3000;
            tick(1);
            const d=g.combatSupply;
            assert.equal(d.kind,'gauntlet');assert.equal(d.landAt,3300);
            const angles=Array.from({length:32},(_,i)=>i*Math.PI/16);
            const point=(a,n)=>new w.Vec2(d.pos.x+n*Math.cos(a),d.pos.y+n*Math.sin(a));
            const angle=angles.find(a=>!w.combatTraceWalls(d.pos,point(a,270),Math.max(p.radius,q.radius),w.brHostBodyWalls(g))
                &&!g.escapeBlocks(point(a,216),q.radius)&&!g.smokes.some(s=>w.brSmokeContains(s,point(a,216))));
            assert.ok(Number.isFinite(angle),'clear approach');
            p.pos=point(angle,-12);q.pos=point(angle,216);
            for(const a of [p,q])a.vel=new w.Vec2(0,0);
            g.rebuildSpatialGrid();
            tick(3);await delay(210);
            await student.waitForFunction(()=>auditApp.timeline.samples.at(-1).state.farm.c?.[3]==='gauntlet');
            await snap(student,'warning');
            tick(296);assert.ok(!p.legendary);
            tick(1);assert.equal(p.legendary.kind,'gauntlet');
            tick(3);
            await student.locator('#br-legendary-status').waitFor();
            assert.match(await student.locator('#br-legendary-status').innerText(),/인피니티 건틀렛.*보유/);
            assert.notEqual(await student.locator('#br-skill-label').textContent(),'스킬 잠금');
            assert.equal(await student.locator('#br-attack-label').textContent(),'공격');
            await snap(student,'equipped');
            // Reload while wearing it. The very next touch must be a punch.
            await student.reload();
            await student.locator('#br-legendary-status').waitFor();
            await student.evaluate(async()=>{window.auditApp=await import('/src/main.js');});
            await student.waitForFunction(()=>auditApp.timeline.predicted?.legendary?.phase==='held'&&auditApp.renderer.cameraPose);
            await student.bringToFront();
            const rect=await student.locator('#br-legendary').boundingBox();
            const x=rect.x+rect.width/2,y=rect.y+rect.height/2;
            const cdp=await student.context().newCDPSession(student);
            const touch=(type,length)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{id:1,x:x+Math.cos(angle)*length,y:y+Math.sin(angle)*length}]});
            await touch('touchStart',0);await touch('touchMove',54);
            await student.waitForFunction(()=>auditApp.renderer.aimGuide?.gauntlet===true);
            await snap(student,'guide');
            await touch('touchEnd',0);
            await waitServer(()=>p.firedLegendarySeq>0,'one touch action');
            const action=await student.evaluate(()=>auditApp.controls.feedback.legendary);
            assert.equal(p.firedLegendarySeq,1);
            assert.equal(action.instanceId,p.legendary.id);assert.equal(action.kind,'gauntlet');
            const hp=q.hp,origin=p.pos;
            tick(1);
            assert.equal(p.firedLegendarySeq,action.seq);
            tick(9);await delay(170);
            assert.equal(p.pos.dist(origin),0);
            await snap(other,'windup');
            await snap(host,'windup-host');
            tick(7);await delay(100);
            assert.ok(p.pos.dist(origin)>0);
            tick(6);
            const loss=hp-q.hp;
            assert.ok(Math.abs(loss-111)<1e-6,'actual student punch loss '+loss);
            assert.equal(p.legendary.charges,2);assert.ok(q.stunned>0);
            await Promise.all(pages.map(page=>page.waitForFunction(({id,hp})=>auditApp.timeline.samples.at(-1).state.actors.some(a=>a.id===id&&Math.abs(a.hp-hp)<1e-5),{id:q.remoteId,hp:q.hp})));
            report.contact={loss,charges:p.legendary.charges,stun:q.stunned,receivedBy:pages.length,resumed:true};
            await snap(student,'hit');
            tick(p.legendary.end-g.frame);
            assert.equal(p.legendary,null);
            await student.waitForFunction(()=>!auditApp.timeline.predicted.gauntlet&&document.querySelector('#br-attack-label').textContent==='공격');
            await student.locator('#br-skill').tap();
            await waitServer(()=>w.actionPending.get(p.remoteId)?.some(a=>a.kind==='skill'),'restored skill');
            tick(1);assert.ok(p.firedSkillSeq>0);
        }else{
            assert.ok(!g.soloSupplies);
            await snap(other,'capture-student');
        }
        await h.command('END');
        await Promise.all(pages.map(page=>page.locator('#br-results').waitFor()));
        await h.command('REMATCH');
        await Promise.all(pages.map(page=>page.waitForFunction(()=>auditApp.ui.room.phase==='LOBBY'&&!auditApp.renderer.enabled)));
        for(const page of pages)assert.equal((await readView(page)).stats.bytes,0);
        room.fixtureFrozen=false;
    }
    assert.deepEqual(h.errors,[]);
    report.status='PASS';
}catch(error){report.error=error.stack;process.exitCode=1;}
finally{
    report.errors=h.errors;report.ms=performance.now()-start;
    console.log(JSON.stringify({renderer,status:report.status,contact:report.contact,error:report.error,errors:h.errors.slice(0,2),ms:report.ms}));
    fs.writeFileSync(dir+'/report.json',JSON.stringify(report,null,2));
    await h.close();
}
