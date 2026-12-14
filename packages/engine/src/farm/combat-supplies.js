import {giveLegendary} from '../combat/legendary.js';
import {LEGENDARY as L, LEGENDARY_KINDS} from '../../../content/src/legendary-config.js';

const realPlayer = p => p.alive && p.remoteId && p.id !== 999 && !p.isClone && !p.cloneOwner && !p.isReworkTurret;

const finalAttempts = 8;
const clearance = 75, approach = 100;

export function initSoloSupplies(r, g) {
    if (r.session?.roomMeta?.mode !== 'solo') return;
    const meta = r.session.roomMeta, rng = name => r.brHashRandom(meta.seed + '|' + r.matchId + '|' + name);
    // Location attempts, lottery and type never advance the XP or combat streams.
    g.combatSupply=null;
    g.soloSupplies = {
        random:rng('supplies'), location:rng('legendary-position'),
        roll:rng('legendary-roll'), type:rng('legendary-kind'), count:0, nextCombat:L.interval,
        final:{state:'waiting', attempts:0, next:0},
        kinds:meta.drawRule==='normal' && meta.legendaryEnabled!==false
            ? LEGENDARY_KINDS.filter(k=>k!=='gauntlet'||meta.gauntletEnabled!==false) : []
    };
}

function landingRing(r, g, frames) {
    if (!g.ring?.plan) return g.ringGeometry;
    const plan = r.brRingCopy(g.ring.plan);
    return r.brRingAdvance(plan, plan.tick + frames);
}

function validGround(g, pos, ring, radius) {
    return ring && Math.hypot(pos.x - ring.cx, pos.y - ring.cy) + radius <= ring.radius
        && !g.checkWallCollision(pos, radius) && !g.blocksCoverEntry?.(pos, radius)
        && !g.escapeBlocks?.(pos, radius);
}

function accessible(r, g, pos, ring) {
    if (!validGround(g, pos, ring, clearance)) return false;
    // A character-sized approach corridor, swept against the actual walls and
    // crates, keeps the pickup reachable even behind rounded/rotated cover.
    const walls = r.brHostBodyWalls(g);
    const end = new r.Vec2(0, 0);
    for (let i = 0; i < 8; i++) {
        const angle = i * Math.PI / 4;
        end.x = pos.x + approach * Math.cos(angle);
        end.y = pos.y + approach * Math.sin(angle);
        if (validGround(g, end, ring, 45) && !r.combatTraceWalls(pos, end, 45, walls)) return true;
    }
    return false;
}

function chooseGround(r, g, fallFrames, isXp, random = g.soloSupplies.random) {
    const ring = landingRing(r, g, fallFrames);
    if (!ring || ring.radius <= clearance) return null;
    const radius = Math.min(ring.radius - clearance, isXp ? 720 : g.worldRadius);
    const other = isXp ? g.combatSupply : g.supplyDrop;
    for (let attempt = 0; attempt < 48; attempt++) {
        const angle = random() * 2 * Math.PI, distance = Math.sqrt(random()) * radius;
        const pos = new r.Vec2(ring.cx + distance * Math.cos(angle), ring.cy + distance * Math.sin(angle));
        if (other && Math.hypot(pos.x - other.pos.x, pos.y - other.pos.y) < 160) continue;
        if (g.participants.some(p => p.alive && p.pos.dist(pos) < p.radius + clearance)) continue;
        if (accessible(r, g, pos, ring)) return pos;
    }
    return null;
}

// Restrict scheduled goods to the moving ring. Score each legal sample once,
// keeping the longest usable window without consuming the item/XP RNG.
function legendaryGround(r,g,final) {
    const delay=final?L.finalWarning:L.warning;
    const horizons=[0,240,480,600,840,L.ground];
    const rings=horizons.map(t=>landingRing(r,g,delay+t)),ring=rings[0];
    if(!ring||ring.radius<=clearance)return null;
    const random=g.soloSupplies.location, radius=Math.min(ring.radius*.65,ring.radius-clearance);
    const other=g.supplyDrop, walls=g.walls.filter(w=>w.spinSpeed);
    let best=null, score=0;
    // Search the exact future centre first, then rings at increasing distance.
    for(let i=0;i<(final?241:48);i++){
        const band=final?Math.ceil(i/16):0;
        const a=final?(i+band*.5)*Math.PI/8:random()*Math.PI*2;
        const d=final?band*Math.min(75,radius/15):Math.sqrt(random())*radius;
        const p=new r.Vec2(ring.cx+Math.cos(a)*d,ring.cy+Math.sin(a)*d);
        if(p.dist(g.center)+clearance>g.worldRadius || other&&p.dist(other.pos)<160)continue;
        if(g.participants.some(q=>q.alive&&q.pos.dist(p)<q.radius+clearance))continue;
        if(g.farmBoxes.some(b=>r.brCrateCircleTouches(b,p,clearance)))continue;
        if(walls.some(w=>p.dist(w.pos||w)<Math.hypot(w.w||w.width,w.h||w.height)/2+clearance))continue;
        if(!accessible(r,g,p,ring))continue;
        if(final)return p;
        let k=1;
        while(k<rings.length&&Math.hypot(p.x-rings[k].cx,p.y-rings[k].cy)+clearance+approach<=rings[k].radius)k++;
        if(k===rings.length)return p;
        if(k>=3&&k>score){best=p;score=k;}
    }
    return best;
}

function issue(r,g,s,pos,final){
    const slot=final?s.final.reserved:null;
    const kind=slot?.kind??s.kinds[Math.floor(s.type()*s.kinds.length)];
    const id=slot?.id??++s.count;
    const landAt=g.frame+(final?L.finalWarning:L.warning);
    g.combatSupply={pos,kind,id,landAt,expires:landAt+L.ground,landed:false,final};
    if(final){
        s.final.state='issued';
        s.final.reserved=null;
    }
    r.brFarm.changed(g);
    g.announceClassroom?.(final?'supply-final':'supply-incoming',{supply:kind});
}

function finalOpportunity(r,g,s){
    const f=s.final;
    if(f.state==='waiting'){
        f.state='pending';
        const old=g.combatSupply;
        if(old){
            if(old.expires>g.frame)f.reserved={kind:old.kind,id:old.id??s.count};
            g.combatSupply=null;
            r.brFarm.changed(g);
        }
    }
    if(f.state!=='pending'||g.frame<f.next)return;
    f.next=g.frame+30;f.attempts++;
    const pos=legendaryGround(r,g,true);
    if(pos)issue(r,g,s,pos,true);
    else if(f.attempts===finalAttempts){
        f.state='resolved';f.reason='NO_SAFE_LANDING';f.reserved=null;
        g.announceClassroom?.('supply-canceled',{});
    }
}

export function legendaryChance(tick) {
    return L.chances[Math.min(L.chances.length, Math.floor(tick/L.interval))-1] || 0;
}

export function scheduleSoloSupplies(r, g) {
    const schedule = g.soloSupplies;
    if(!schedule)return;
    let alive=0;
    for(const p of g.aliveRealPlayers)if(realPlayer(p))alive++;
    if (alive<2||g.isGameOver||r.finished) {
        const f=schedule.final;
        if(f.state==='pending'){f.state='resolved';f.reason='ENDED';f.reserved=null;}
        return;
    }
    if (g.frame >= g.supplyDropSpawnFrame) {
        g.supplyDropSpawnFrame = g.frame + 4500;
        if (!g.supplyDrop) {
            const pos = chooseGround(r, g, 105, true);
            if (pos) {
                g.supplyDrop = new r.SupplyDrop(pos);
                r.brFarm.changed(g);
                g.announce('SUPPLY DROP', 90);
            }
        }
    }
    if(!schedule.kinds.length||g.frame<1)return;
    if(alive<=5||schedule.final.state!=='waiting'){
        finalOpportunity(r,g,schedule);
        return;
    }
    if (g.frame < schedule.nextCombat) return;
    const chance = legendaryChance(schedule.nextCombat);
    schedule.nextCombat += L.interval;
    if (g.combatSupply||schedule.count>=L.limit-1||schedule.roll()>=chance)return;
    const pos=legendaryGround(r,g,false);
    if(pos)issue(r,g,schedule,pos,false);
}

export function activeSupply(player, tick) {
    const buff = player?.combatBuff;
    return buff && buff.kind!=='haste' && player.alive && player.lifeSeq === buff.life && tick < buff.end ? buff : null;
}

export function updateSoloSupplies(r, g) {
    const xp = g.supplyDrop;
    // A newly scheduled compression or a moving wall can invalidate the
    // announced landing. Cancel that wave instead of moving it without notice.
    if (xp && (xp.fallFrames === 1 || g.frame % 30 === 0)
        && !accessible(r, g, xp.pos, landingRing(r, g, Math.max(0, xp.fallFrames)))) {
        g.supplyDrop = null;
        r.brFarm.changed(g);
    }
    const drop = g.combatSupply;
    if (!drop) return;
    if(!LEGENDARY_KINDS.includes(drop.kind)){g.combatSupply=null;r.brFarm.changed(g);return;}
    const remaining = drop.landAt - g.frame;
    if (g.frame >= drop.expires || ((remaining === 0 || g.frame % 30 === 0)
        && !accessible(r, g, drop.pos, landingRing(r, g, Math.max(0, remaining))))) {
        if (g.frame<drop.expires)g.announceClassroom?.('supply-canceled',{supply:drop.kind});
        if(drop.final){g.soloSupplies.final.state='resolved';g.soloSupplies.final.reason=g.frame>=drop.expires?'EXPIRED':'UNSAFE';}
        g.combatSupply = null;
        r.brFarm.changed(g);
        return;
    }
    if (remaining > 0) return;
    if (!drop.landed) {
        drop.landed = true;
        r.brFarm.changed(g);
    }
    let picker = null, best = Infinity;
    for (const p of g.getNearbyParticipants(drop.pos, Math.max(150, g.maxBodyRadius + 43))) {
        if (!realPlayer(p) || p.legendary) continue;
        const distance = p.pos.dist(drop.pos);
        if (distance >= p.radius + 43 || distance > best || (distance === best && p.id >= picker.id)) continue;
        if (g.checkWallBetween(p.pos, drop.pos)) continue;
        if (r.combatTraceWalls(p.pos, drop.pos, 8, r.brHostBodyWalls(g))) continue;
        best = distance;
        picker = p;
    }
    if (!picker) return;
    if(!giveLegendary(r,g,picker,drop.kind))return;
    if(drop.final){g.soloSupplies.final.state='resolved';g.soloSupplies.final.reason='CLAIMED';}
    g.combatSupply = null;
    r.brFarm.changed(g);
    g.announceClassroom?.('supply-claimed', {supply: drop.kind, playerId: picker.remoteId});
}

export function supplyDirectHit(attacker, target, reflected, ctx) {
    if (!attacker || attacker === target || !attacker.remoteId || attacker.id === 999 || attacker.isClone
        || attacker.cloneOwner || attacker.isReworkTurret || reflected || ctx?.reflected || ctx?.periodic
        || ctx?.visualPeriodic || ctx?.secondary || ctx?.entity?.actionKind === 'summon'
        || ctx?.actionKind === 'summon' || ctx?.attackKind === 'zone' || ctx?.supplyIndirect
        || ctx?.style === 'skill-zone-burst' || ctx?.style === 'mushroom-impact') return false;
    if (ctx?.rw && !ctx.basic && ctx.ctx?.abilityId === 'emoji-126') return false; // Ground pin trap.
    return !!(ctx?.basic || ctx?.actionKind === 'attack' || ctx?.actionKind === 'skill'
        || ctx?.rw || attacker._runSkillCast || attacker.currentImpactStyle);
}
