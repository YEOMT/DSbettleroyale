import {LEGENDARY,LEGENDARY_KINDS} from '../../../../packages/content/src/legendary-config.js';
import {badgeSource,supplyTypes} from './supplies.js';
import {hostDisplayRadius} from './host-layout.js';
import {drawGauntlet} from './gauntlet.js';

const tau=2*Math.PI, top=-Math.PI/2, mint='#6cf4de', gold='#ffd37a';

// Work in CSS pixels. Leave a gap below the name/level and above HP, even
// on small overview actors. The time ring is outside the fixed-size disk.
export function badgeLayout(a,radius,z,host,haste,aim,layouts){
    const body=radius*z, size=host?Math.min(12,Math.max(7,body*.48)):12;
    const outer=size+4, distance=body+outer+2;
    const dy=Math.max(0,Math.min(.69*distance,body+(host?3:10)-outer));
    const dx=Math.sqrt(distance*distance-dy*dy);
    const touches=(x,y,r)=>Math.hypot(x*z-dx,y*z+dy)<outer+r*z;
    let left=haste && touches(radius+haste/2,0,haste+4/z);
    if(aim){
        // Project the default anchor on the actually painted guide segment.
        const along=dx*aim.dx-dy*aim.dy;
        if(along>0&&along<=(aim.range||0)*z+outer){
            const dist=Math.abs(dx*aim.dy+dy*aim.dx);
            if(dist<outer+Math.max(2,(aim.width||0)*z*.5))left=true;
        }
    }
    // The overview can place the right-hand seal directly on a neighbour.
    // Compare the two anchors against this frame's existing screen bounds.
    if(host&&!left&&layouts?.size){
        const cy=a.y-dy/z;
        let rightCost=0,leftCost=0;
        for(const [id,other] of layouts){
            if(id===a.id)continue;
            const {hp,level,name,nameVisible}=other;
            const bottom=hp.y+hp.h;
            if(cy-outer/z>bottom||cy+outer/z<(nameVisible?name.top:level.top))continue;
            const halfWidth=Math.max(hp.w,level.w,nameVisible?name.w:0)*.5*z;
            const center=(hp.x+hp.w/2-a.x)*z;
            rightCost+=Math.max(0,outer+halfWidth-Math.abs(center-dx));
            leftCost+=Math.max(0,outer+halfWidth-Math.abs(center+dx));
        }
        left=leftCost<rightCost;
    }
    return {x:a.x+(left?-dx:dx)/z,y:a.y-dy/z,size:size/z};
}

// A snapshot restores persistent state. A pickup glint or dust puff is
// eligible only on a visible, new instance in an uninterrupted stream.
function onset(r,a,item,tick){
    const age=tick-item.start;
    if(age>=18||age<0||r.session.reducedMotion)return 0;
    const ledger=r.legendaryStarts??=new Map(),key=item.id+':'+item.phase;
    let cue=ledger.get(key);
    if(!cue){
        const samples=r.timeline.samples;
        const prev=samples.findLast(s=>s.state.serverTick<item.start);
        const visible=prev?.state.actors.some(v=>v.id===a.id&&v.lifeSeq===a.lifeSeq&&v.alive);
        cue={show:!!visible,last:tick,start:item.start,actor:a.id,life:a.lifeSeq};
        ledger.set(key,cue);
        if(ledger.size>LEGENDARY.limit*2)ledger.delete(ledger.keys().next().value);
    }
    if(tick<cue.last||tick-cue.last>6)cue.show=false;
    cue.last=tick;
    return cue.show?Math.max(0,1-(tick-cue.start)/18):0;
}

// The cache is per renderer. Keep art shared by simultaneous uses, then
// retire it once the corresponding visible sprites have been removed.
function releaseSource(r,src){
    const t=r.textures.get(src);
    if(t){t.destroy(true);r.textures.delete(src);}
}
export function releaseLegendaryArt(r,view){
    if(r.sandSource&&!view.spheres?.length){
        releaseSource(r,r.sandSource);r.sandSource=null;
    }
    if(r.legendaryStarts?.size)for(const [key,cue] of r.legendaryStarts){
        if(view.effectTick>=cue.start+18||!r.actorLayouts.has(cue.actor))r.legendaryStarts.delete(key);
    }
    if(!r.legendaryBadges&&!r.gloveSource&&!r.legendaryIcons)return;
    // Four kinds and at most two badge variants per kind.
    const drop=view.farm?.c?.[3];
    for(const key in r.legendaryBadges){
        if(view.actors.some(a=>{
            const item=a.legendary;
            return a.alive&&item&&item.life===a.lifeSeq&&key===item.kind+(item.phase==='active'?'-active':'');
        }))continue;
        releaseSource(r,r.legendaryBadges[key]);delete r.legendaryBadges[key];
    }
    for(const kind in r.legendaryIcons){
        if(kind===drop||r.legendaryBadges?.[kind]||r.legendaryBadges?.[kind+'-active'])continue;
        releaseSource(r,r.legendaryIcons[kind]);delete r.legendaryIcons[kind];
    }
    if(r.gloveSource&&drop!=='gauntlet'&&!view.actors.some(a=>a.gauntlet||a.legendary?.kind==='gauntlet')){
        releaseSource(r,r.gloveSource);r.gloveSource=null;
    }
}

function protection(p,a,radius,z,age,hourglass,lite){
    const {x,y}=a;
    if(hourglass){
        p.circle(x,y,radius,'#ffd036',.34);
        p.circle(x,y,radius+2/z,'#fff3b1',1,1.8/z);
        if(!lite)for(let i=0;i<8;i++){
            const h=((age+13*i)%42)/42;
            const px=x+Math.sin(i*4.2)*radius*.84,py=y+(2*h-1)*radius;
            p.line(px,py,px,py+radius*.11,'#ffea8b',Math.sin(h*Math.PI)*.94,1.8/z);
        }
    }else{
        p.circle(x,y,radius+3/z,'#ffdc8a',.94,2/z);
        p.arc(x,y,radius+6/z,-2.5,-1.2,'#fff7e2',.85,2/z);
        p.ellipse(x,y+.75*radius,radius,.16*radius,gold,.92,1.8/z);
    }
}

function badge(r,p,a,item,radius,z,haste,tick,guide){
    const active=item.phase==='active',age=tick-item.start;
    const lite=r.session.roomMeta?.graphicsPreset==='low'||r.session.reducedMotion;
    const {x,y,size}=r.actorLayouts?.get(a.id)?.badge??badgeLayout(a,radius,z,r.teacher,haste,guide,r.hostLayouts);
    if(active){
        if(item.kind==='hourglass'||item.kind==='shinra')
            protection(p,a,radius,z,age,item.kind==='hourglass',lite);
        if(item.kind==='giant'&&!lite){
            const fade=onset(r,a,item,tick);
            if(fade)for(let i=0;i<7;i++){
                const dx=(i-3)/3;
                p.circle(a.x+dx*(1.35-fade*.65)*radius,a.y+(.87-.21*Math.abs(dx))*radius,
                    radius*(.19-.12*fade),'#efcd97',.59*fade);
            }
        }
    }
    r.image(badgeSource(r,item.kind,active),x,y,size,'legendary-'+a.id);
    if(!active){
        const flash=onset(r,a,item,tick);
        if(flash)p.circle(x,y,size+(6-4*flash)/z,'#fff2b9',flash,2/z);
        return;
    }
    const remaining=item.end-tick;
    const angle=top+tau*(1-Math.min(1,remaining/LEGENDARY[item.kind].ticks));
    const ring=size+2/z;
    p.circle(x,y,ring,'#071727',.95,3/z);
    p.arc(x,y,ring,angle,top+tau,mint,1,2/z);
    if(remaining<=60){
        const pulse=lite?0:Math.max(0,1-Math.abs(remaining-54)/6);
        p.circle(x+Math.cos(angle)*ring,y+Math.sin(angle)*ring,(1.7+1.5*pulse)/z,'#fffcd4',1);
    }
    if(item.kind==='gauntlet'){
        for(let i=0;i<LEGENDARY.gauntlet.charges;i++){
            const px=x+(i-1)*size*.5,py=y+size*.42;
            p.circle(px,py,size*.22,'#0c1c2f',1);
            if(i<item.charges)p.circle(px,py,size*.14,mint,1);
        }
    }
}

// Iterate only actors already authorized by the recipient's snapshot.
export function drawEquipment(r,p,a,view,z){
    if(!a.alive||(!a.supply&&!a.legendary&&!a.gauntlet))return;
    const tick=a.statusTick??view.effectTick;
    const radius=r.teacher?hostDisplayRadius(a.radius,z,innerWidth,innerHeight):a.radius;
    const speed=a.supply==='haste'&&a.supplyEnd>tick;
    const haste=speed?Math.max(8/z,Math.min(14/z,radius*.34)):0;
    const item=a.legendary;
    if(haste){
        const x=r.actorLayouts?.get(a.id)?.hasteX??a.x+radius+haste*.5, type=supplyTypes.haste;
        r.glyph(type.icon,x,a.y,haste,'supply-buff-'+a.id);
        p.arc(x,a.y,haste+3/z,top,top+tau*Math.min(1,(a.supplyEnd-tick)/type.duration),type.color,1,2/z);
    }
    if(!item||item.life!==a.lifeSeq||!LEGENDARY_KINDS.includes(item.kind)||tick<item.start)return;
    const punching=item.kind==='gauntlet'&&item.phase==='active'&&a.gauntlet;
    if(punching&&(tick<item.end||punching.phase!=='idle'))
        drawGauntlet(r,p,a,view,z);
    if(tick>=item.end)return;
    const guide=punching&&punching.phase!=='idle'?{...punching,range:LEGENDARY.gauntlet.range}
        :view.self?.id===a.id?r.aimGuide:null;
    badge(r,p,a,item,radius,z,haste,tick,guide);
}
