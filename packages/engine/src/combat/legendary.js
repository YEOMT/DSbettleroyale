import {LEGENDARY as L, LEGENDARY_KINDS} from '../../../content/src/legendary-config.js';
import {discardActions, interruptWindup, startGauntlet} from './gauntlet.js';
import {canGrow, startGiant, endGiant} from './giant.js';

export function giveLegendary(r,g,p,kind) {
  if (!p.alive || p.legendary || !LEGENDARY_KINDS.includes(kind)) return false;
  g.legendarySerial=(g.legendarySerial||0)+1;
  p.legendary={kind,id:'l'+g.legendarySerial,phase:'held',life:p.lifeSeq,start:g.frame,end:g.frame+L.hold};
  return true;
}

export function clearLegendary(r,g,p) {
  const b=p.legendary;
  if (!b) return;
  if (b.phase==='active') {
    if (b.kind==='giant') endGiant(r,g,p);
    if (b.kind==='shinra') g.spheres?.delete(p);
  }
  p.legendary=null;
}

export function legendaryState(p) {
  const {kind,id,phase,life,start,end,charges,ready}=p.legendary;
  return {kind,id,phase,life,start,end,...(charges!=null?{charges,ready}:{})};
}

export function sphereStates(g) {
  const rows=[];
  for (const p of g.spheres) {
    const {point,start,end}=p.legendary;
    rows.push({id:'s'+point.serial,x:point.x,y:point.y,start,end});
  }
  return rows;
}

export function rooted(p) {
  return p.legendary?.kind==='shinra' && p.legendary.phase==='active';
}

export function protectedByItem(p) {
  const b=p.legendary;
  return b?.phase==='active' && (b.kind==='hourglass'||b.kind==='shinra');
}

export function busy(p) {
  return !!p.legendary?.punch || protectedByItem(p);
}

const reject=reason=>({accepted:false,reason});
const live=e=>e && !e.dead;

// Resolve at receipt on the authority frame. The instance and sequence fences
// keep a queued release from firing on a new pickup, life or resumed socket.
export function activateLegendary(r,g,p,command) {
  const {instanceId,seq,aim}=command, b=p.legendary;
  if (!Number.isSafeInteger(seq)||seq<=(p.receivedLegendarySeq||0)) return reject('OLD_ACTION');
  p.receivedLegendarySeq=seq;
  if (!b || b.id!==instanceId || b.life!==p.lifeSeq || g.frame>=b.end) return reject('STALE_ITEM');
  const s=r.BRRework.state(p);
  if (!p.alive || r.finished || g.paused || p.stunned>0 || r.BRRework.isTimeFrozen(g,p) ||
      live(s.force) || live(s.dash) || p.playerDash || p.dashFrames>0 || p.comboHitsRemaining>0 ||
      (s.lock?.end>g.frame && !s.lock.cancelOnStun && (s.lock.attack||s.lock.skill||s.lock.move)) ||
      busy(p) || (b.phase==='active' && b.kind!=='gauntlet')) return reject('LOCKED');
  if (b.ready>g.frame || b.charges===0) return reject('COOLDOWN');
  let dir,point;
  if (b.kind==='gauntlet'||b.kind==='shinra') {
    const length=Math.hypot(aim?.x,aim?.y);
    if (!Number.isFinite(length)||length<.001) return reject('INVALID_TARGET');
    dir=new r.Vec2(aim.x/length,aim.y/length);
    if (b.kind==='shinra') {
      const d=command.distance??(command.aimPower*L.shinra.range);
      if (!Number.isFinite(d)||d<=0) return reject('INVALID_TARGET');
      point=p.pos.add(dir.mult(Math.min(d,L.shinra.range)));
      if (point.dist(g.center)>g.worldRadius || g.checkWallCollision(point,.01) ||
          g.checkWallBetween(p.pos,point) || r.combatTraceWalls(p.pos,point,0,r.brHostBodyWalls(g))) return reject('INVALID_TARGET');
    }
  }
  if (b.kind==='giant'&&!canGrow(r,g,p)) return reject('NO_SPACE');

  p.lastLegendaryTick=g.frame;
  p.firedLegendarySeq=seq;
  discardActions(r,p);
  if (b.phase==='held') {
    b.phase='active';
    b.start=g.frame;
    b.end=g.frame+L[b.kind].ticks;
  }
  if (b.kind==='giant') startGiant(r,g,p);
  else {
    interruptWindup(r,g,p);
    if (b.kind==='gauntlet') startGauntlet(r,g,p,dir);
    else {
      s.impulse=null;
      if (s.lock?.cancelOnStun) s.lock=null;
      p.vel=new r.Vec2(0,0);
      if (point) {
        g.sphereSerial=(g.sphereSerial||0)+1;
        b.point={x:point.x,y:point.y,serial:g.sphereSerial};
        b.anchor={x:p.pos.x,y:p.pos.y};
        (g.spheres??=new Set()).add(p);
      }
    }
  }
  return {accepted:true};
}

export function tickLegendary(r,g,p) {
  const b=p.legendary;
  if (!p.alive || b.life!==p.lifeSeq) return clearLegendary(r,g,p);
  if (g.frame<b.end || rooted(p)) return;
  if (b.punch) b.shield=0;
  else clearLegendary(r,g,p);
}

// Only active casts enter this loop. The blast uses a fresh query at expiry,
// without a stored victim list or the normal black hole's ticks and stun.
export function stepSpheres(r,g) {
  const cfg=L.shinra;
  for (const p of g.spheres) {
    const b=p.legendary;
    if (!p.alive || b.life!==p.lifeSeq) { clearLegendary(r,g,p); continue; }
    p.pos.x=b.anchor.x;p.pos.y=b.anchor.y;
    p.vel.x=p.vel.y=0;
    if (r.BRRework.isTimeFrozen(g,p) || g.frame-b.start<cfg.pullStart) continue;
    const blast=g.frame>=b.end, radius=blast?cfg.blastRadius:cfg.pullRadius;
    const origin=new r.Vec2(b.point.x,b.point.y), walls=r.brHostBodyWalls(g);
    // Body separation can move a participant into a neighbouring spatial cell.
    // At most four short-lived casts exist; use current coordinates here.
    for (const q of g.activeParticipants) {
      if (q===p || q.id===999 || !q.alive || !r.brCanHostileTarget(q,p)) continue;
      const dx=q.pos.x-origin.x,dy=q.pos.y-origin.y,d=Math.hypot(dx,dy);
      if (d>radius+q.radius || g.checkWallBetween(origin,q.pos) || r.combatTraceWalls(origin,q.pos,0,walls)) continue;
      if (blast) {
        q.takeDamage(cfg.damage,p,false,new r.Vec2(dx,dy),{
          style:'shinra-hit',attackKind:'shinra',actionKind:'legendary',scaled:true,
          wangguiPower:1,returnSupply:1,rw:true
        });
      } else if (d>0 && !r.BRRework.isTimeFrozen(g,q)) {
        const f=-Math.min(cfg.pull,d)/d;
        const moved=r.combatMoveCircle(q.pos,{x:dx*f,y:dy*f},q.radius,walls,true);
        q.pos.x=moved.x;q.pos.y=moved.y;
      }
    }
    if (blast) {
      g.emitStudentFx('explosion',origin,{style:'shinra-burst',size:radius,geometry:{displayMs:300}});
      clearLegendary(r,g,p);
    }
  }
}
