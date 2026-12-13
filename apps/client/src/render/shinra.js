import {LEGENDARY} from '../../../../packages/content/src/legendary-config.js';

const rule=LEGENDARY.shinra,tau=2*Math.PI;
const ease=t=>t*t*(3-2*t);
const reduced=r=>r.session.reducedMotion||r.session.roomMeta?.graphicsPreset==='low';

// One static source, shared by every simultaneous cast in Canvas and Pixi.
// Sand and the different layers of ochre are painted in local coordinates.
function sphereTexture(){
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=384;
    const c=canvas.getContext('2d');
    c.translate(192,192);
    c.beginPath();c.arc(0,0,190,0,tau);
    const g=c.createRadialGradient(-64,-89,12,-28,-28,223);
    g.addColorStop(0,'#fff2bd');g.addColorStop(.3,'#f9d18a');
    g.addColorStop(.7,'#dea15b');g.addColorStop(1,'#945126');
    c.fillStyle=g;c.fill();c.strokeStyle='#edb664';c.lineWidth=4;c.stroke();c.clip();
    c.rotate(-.33);
    for(let i=0;i<14;i++){
        const y=-198+i*28;
        c.beginPath();c.moveTo(-196,y);
        c.bezierCurveTo(-50,y+59,98,y+39,196,y-20);
        c.lineWidth=3+(i%4)*3;c.strokeStyle=i%2?'#ffe9b360':'#90411335';c.stroke();
    }
    for(let i=1;i<=600;i++){
        c.fillStyle=i%2?'#84461255':'#fffddd8f';
        c.fillRect(Math.sin(i*8.1)*186,Math.sin(i*5.82)*186,1+i%3,1+i%2);
    }
    return canvas;
}

export function sphereRadius(age){
    if(age<0||age>=rule.ticks)return 0;
    const scale=age<rule.pullStart?.06+.24*ease(age/rule.pullStart)
        :age<rule.crack?.30+.70*ease((age-rule.pullStart)/(rule.crack-rule.pullStart))
        :1-.12*ease(Math.min(1,(age-rule.crack)/(rule.ticks-rule.crack-1)));
    return rule.diameter*.5*scale;
}

// Culling by the hazard disk, never by owner or centre alone.
export function inView(r,x,y,radius,z,width,height){
    const sx=r.cameraPose.screenX+(x-r.cam.x)*z,sy=r.cameraPose.screenY+(y-r.cam.y)*z;
    const dx=Math.max(0,-sx,sx-width),dy=Math.max(0,-sy,sy-height);
    return dx*dx+dy*dy<=(radius*z+4)**2;
}

function cracks(p,x,y,rad,t,z){
    const len=rad*(.47+.5*t);
    for(let i=0;i<6;i++){
        const a=i*tau/6+.22*Math.sin(i*32),dx=Math.cos(a)*len,dy=Math.sin(a)*len;
        const u=x+.58*dx-.13*dy,v=y+.58*dy+.13*dx;
        p.line(x,y,u,v,'#fffdd5',1,Math.max(2/z,rad*.033));
        p.line(u,v,x+dx,y+dy,'#fffdd5',1,Math.max(1.3/z,rad*.024));
    }
}

function boundaries(p,x,y,z,warning){
    p.circle(x,y,rule.blastRadius,'#ed773b',warning?.16:.06);
    p.dashedCircle(x,y,rule.pullRadius,'#71efde',.88,2/z);
    p.circle(x,y,rule.blastRadius,warning?'#ffe7ae':'#ff9b58',1,(warning?4:2.4)/z);
}

// All three paths are stationary in world space. Keep their tessellation
// across frames instead of restroking 24 arcs on a busy Pixi actor layer.
// Each layer shares the frame visibility and disposal path of its sphere.
function layer(r,Graphics,key,x,y){
    let g=r.sprites.get(key);
    if(!g){
        g=new Graphics();
        r.world.addChildAt(g,r.world.getChildIndex(r.g));
        r.sprites.set(key,g);
    }
    g.drawStamp=r.drawStamp;g.visible=true;g.position.set(x,y);
    return g;
}

function grains(p,x,y,reach,rotation,unit){
    for(let i=0;i<6;i++){
        const angle=i*tau/6+rotation,dist=(1-i%3*.15)*reach;
        const color=i%2?'#ffefbf':'#e7a253';
        if(i%3===0)p.arc(x,y,dist,angle,angle+.58,color,.71,2*unit);
        p.circle(x+Math.cos(angle)*dist,y+Math.sin(angle)*dist,(1.6+i%3*.55)*unit,color,.92);
    }
}

export function drawSphere(r,p,s,tick,z,w,h,Graphics){
    const {x,y}=s,age=tick-s.start,rad=sphereRadius(age);
    if(!rad||tick>=s.end||!inView(r,x,y,rule.pullRadius,z,w,h))return;
    const lite=reduced(r),warning=age>=rule.crack;
    const start=Math.min(1,age/rule.pullStart);
    const cy=y-rad*.24*start;
    const key='sand-orb-'+s.id;
    const fresh=r.pixi&&!r.sprites.has(key);
    p.ellipse(x,y+rad*.79,rad*.83,rad*.23,'#211509',.42);
    r.image(r.sandSource??=sphereTexture(),x,cy,rad,key,0,.97);
    // Dynamic Pixi images normally stack above actors. Put this bitmap
    // under gameplay graphics once, leaving bodies, HP and rings readable.
    if(fresh)r.world.setChildIndex(r.sprites.get(key),r.world.getChildIndex(r.g));
    if(r.pixi){
        const floor=layer(r,Graphics,'sand-rings-'+s.id,x,y);
        if(floor.warning!==warning||Math.abs(floor.inkZoom/z-1)>.05){
            boundaries(r.paint.brCombatPainter(floor.clear(),true),0,0,z,warning);
            floor.warning=warning;floor.inkZoom=z;
        }
    }else boundaries(p,x,y,z,warning);
    if(!lite){
        for(let i=0;i<2;i++){
            const phase=age<rule.pullStart?start:((age-rule.pullStart)/44+i*.5)%1;
            const scale=(rad+(rule.blastRadius-rad)*(1-phase)*.96)/rule.blastRadius;
            const rotation=i*.52+age*.027+phase*1.3;
            if(r.pixi){
                const band=layer(r,Graphics,'sand-band-'+s.id+'-'+i,x,y);
                if(!band.inkZoom||Math.abs(band.inkZoom/z-1)>.05){
                    grains(r.paint.brCombatPainter(band.clear(),true),0,0,rule.blastRadius,0,1.45/z);
                    band.inkZoom=z;
                }
                band.rotation=rotation;band.scale.set(scale);
            }else grains(p,x,y,rule.blastRadius*scale,rotation,1.45*scale/z);
        }
    }
    if(warning)cracks(p,x,cy,rad,(age-rule.crack)/(rule.ticks-rule.crack),z);
    if(age>=rule.pullStart)r.controls?.audio?.sand(s.id,Math.floor((age-rule.pullStart)/12));
}

// This is reached only for the authoritative terminal FX. A disappearance
// (death, match end, cancellation) cannot manufacture a burst or its sound.
export function drawSandBurst(r,p,fx,tick,z,w,h){
    const {x,y,size}=fx,t=(tick-fx.tick)/18;
    if(t<0||t>=1||!inView(r,x,y,size,z,w,h))return;
    const radius=size*(1-(1-Math.min(1,t*1.65))**3);
    p.circle(x,y,radius,'#ffd495',1-t,Math.max(2,7*(1-t))/z);
    if(!reduced(r))for(let i=0;i<12;i++){
        const angle=i*2.4,far=size*(.24+.67*t)*(1-i%3*.13);
        const dx=Math.cos(angle),dy=Math.sin(angle);
        p.line(x+dx*far,y+dy*far,x+dx*(far+25),y+dy*(far+25),'#ffdf9c',1-t,3/z);
    }
    r.controls?.audio?.sand(fx.id,'burst');
}
