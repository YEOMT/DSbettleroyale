import {hostDisplayRadius,measureHostInfo} from './host-layout.js';
import {badgeLayout} from './legendary.js';
import {LEGENDARY} from '../../../../packages/content/src/legendary-config.js';

// CSS pixel bounds only. Reuse the bucket arrays and rects, never retain actor
// objects in the index. The camera translation is common to all world boxes.
class LabelGrid {
 // Bounded hash table. Cells 4096 CSS px apart can share a bucket.
 // The exact rectangle test below still decides every intersection.
 cells=new Array(4096); bins=[]; boxes=[]; labels=[]; used=0; next=0;
 begin(){
  for(let k=0;k<this.used;k++)this.cells[this.bins[k].key]=undefined;
  this.used=this.count=0;
  // Don't keep labels, badges or borrowed canvas sources from a previous life.
  for(let k=0;k<this.next;k++){
   const row=this.labels[k];row.nameSource=row.badge=row.hasteX=undefined;
  }
  this.next=0;
 }
 reserve(x,y,w,h){
  const box=this.boxes[this.count]??={};this.count++;
  box.l=x-w/2;box.t=y-h/2;box.r=x+w/2;box.b=y+h/2;
  for(let j=Math.floor(box.t/64);j<=Math.floor(box.b/64);j++)
   for(let i=Math.floor(box.l/64);i<=Math.floor(box.r/64);i++){
    const key=((j&63)<<6)|(i&63);
    let bin=this.cells[key];
    if(!bin){bin=this.bins[this.used]??=[];this.used++;bin.length=0;bin.key=key;this.cells[key]=bin;}
    bin.push(box);
   }
 }
 hits(x,y,w,h){
  const l=x-w/2-1,r=x+w/2+1,t=y-h/2-1,b=y+h/2+1;
  for(let j=Math.floor(t/64);j<=Math.floor(b/64);j++)
   for(let i=Math.floor(l/64);i<=Math.floor(r/64);i++){
    const bin=this.cells[((j&63)<<6)|(i&63)];
    if(bin)for(const q of bin)if(l<q.r&&r>q.l&&t<q.b&&b>q.t)return true;
   }
  return false;
 }
}

function studentInfo(a,z,grid){
 const w=Math.max(a.radius*1.65,64/z);
 const l=grid.labels[grid.next++]??={hp:{},level:{},name:{}};
 const h=l.hp,f=l.level,b=l.name;
 h.x=a.x-w/2;h.y=a.y+a.radius+15/z;h.w=w;h.h=8/z;
 f.x=b.x=a.x;f.y=a.y-a.radius-(a.stunned||a.rw?.capture?70:55)/z;
 f.w=64/z;f.h=26/z;
 b.y=a.y-a.radius-23/z;b.w=undefined;b.h=28/z;
 return l;
}

function avoidGuide(guide,self,x,y,half,z){
 if(!guide||!self)return false;
 const dx=x-self.x*z,dy=y-self.y*z;
 if(guide.shape==='target'&&Math.hypot(x-guide.x*z,y-guide.y*z)<half+(guide.radius||0)*z)return true;
 const along=dx*guide.dx+dy*guide.dy;
 return along>=-half&&along<=guide.range*z+half&&Math.abs(dx*guide.dy-dy*guide.dx)<half+(guide.width||0)*z*.5;
}

function reserveEquipment(r,a,l,z,tick,grid,own){
 const rad=l.radius,haste=a.supply==='haste'&&a.supplyEnd>tick?Math.max(8/z,Math.min(14/z,rad*.34)):0;
 const item=a.legendary;
 if(haste){
  const d=(rad+haste*.5)*z,w=2*haste*z+8;
  l.hasteX=a.x+(grid.hits(a.x*z+d,a.y*z,w,w)?-d:d)/z;
  grid.reserve(l.hasteX*z,a.y*z,w,w);
 }
 if(!item||item.life!==a.lifeSeq||tick<item.start||tick>=item.end)return;
 const punch=a.gauntlet,guide=punch&&punch.phase!=='idle'?{...punch,range:LEGENDARY.gauntlet.range}:own?r.aimGuide:null;
 const b=l.badge=badgeLayout(a,rad,z,r.teacher,haste,guide),w=2*b.size*z+8;
 // Try the opposite side or a neighbouring shoulder, never detach a seal.
 const x=a.x*z,y=a.y*z,dx=b.x*z-x,dy=b.y*z-y;
 const nearName=!r.teacher&&Math.abs(dx)<(l.nameSource?._labelW??156)/2+w/2&&Math.abs(y+dy-l.name.y*z)<14+w/2+1;
 if(nearName||grid.hits(x+dx,y+dy,w,w)){
  const d=Math.hypot(dx,dy);
  for(const side of [Math.sign(dx)*d,-Math.sign(dx)*d,-dx]){
   const yOffset=side===-dx?dy:0;
   if(!grid.hits(x+side,y+yOffset,w,w)&&!avoidGuide(guide,a,x+side,y+yOffset,w/2,z)){
    b.x=a.x+side/z;b.y=a.y+yOffset/z;break;
   }
  }
 }
 grid.reserve(b.x*z,b.y*z,w,w);
}

export function prepareActorLayout(r,view,self,pose,now,width,height){
 const z=pose.zoom,grid=r.labelGrid??=new LabelGrid(),rows=r.actorLayouts??=new Map();
 grid.begin();rows.clear();
 if(r.teacher)r.hostLayouts=rows;
 const focus=r.teacher?r.camera.pair:null;
 let centre,nearest=Infinity;
 // Reserve the centre of nearby faces before placing secondary bars.
 for(const a of view.actors)if(a.alive&&!a.clone){
  const core=(r.teacher?hostDisplayRadius(a.radius,z,width,height):a.radius)*z;
  if(r.teacher&&!focus){
   const d=(a.x-r.cam.x)**2+(a.y-r.cam.y)**2;
   if(d<nearest){nearest=d;centre=a;}
  }
  grid.reserve(a.x*z,a.y*z,core,core);
 }
 // One deterministic priority order for both backends. Never sort the view.
 for(let pass=0;pass<3;pass++)for(const a of view.actors){
  if(!a.alive||(r.teacher&&a.clone))continue;
  const priority=a===self||a===centre||a.id===focus?.first||a.id===focus?.second;
  if(pass!==(priority?0:a.legendary?1:2))continue;
  const rad=r.teacher?hostDisplayRadius(a.radius,z,width,height):a.radius;
  const l=r.teacher?measureHostInfo(r,a,rad,z,now):studentInfo(a,z,grid);
  rows.set(a.id,l);l.radius=rad;l.priority=priority;
  const hp=l.hp,x=a.x*z,y=(hp.y+hp.h*.5)*z;
  l.hpVisible=true;
  if(!priority&&grid.hits(x,y,hp.w*z,hp.h*z)){
   // Keep the centre and gap fixed. Only compact crowded secondary bars.
   hp.w=Math.min(hp.w,Math.max(r.teacher?14:32,rad*z)/z);hp.x=a.x-hp.w/2;
   if(grid.hits(x,y,hp.w*z,hp.h*z)){
    // Keep bars attached, even when two silhouette centres nearly coincide.
    // Never draw a second bar across the local level or an occupied bar.
    const shift=Math.min(hp.w*.4,rad*.55);
    if(!grid.hits(x+shift*z,y,hp.w*z,hp.h*z))hp.x+=shift;
    else if(!grid.hits(x-shift*z,y,hp.w*z,hp.h*z))hp.x-=shift;
    else if(!r.teacher&&!grid.hits(x,y-9,hp.w*z,hp.h*z))hp.y-=9/z;
    else l.hpVisible=false;
   }
  }
  if(l.hpVisible)grid.reserve((hp.x+hp.w*.5)*z,(hp.y+hp.h*.5)*z,hp.w*z,hp.h*z);
  else grid.reserve(x,y,hp.w*z,hp.h*z);
  if(a===self)grid.reserve(x,l.level.y*z,70,29);
  if(a.rw?.shield>0)grid.reserve(x,a.y*z+rad*z+(r.teacher?13.5:27.5),rad*2*z,4);
 }
 for(const a of view.actors){
  const l=rows.get(a.id);if(!l)continue;
  const d=2*l.radius*z;
  grid.reserve(a.x*z,a.y*z,d,d);
  if(a.rw?.mark||a.rw?.bleed||a.rw?.stunEnd>view.renderTick)grid.reserve(a.x*z+d/2+8,a.y*z,16,d+12);
 }
 for(const [id,l]of rows){
  const b=l.level;
  if(r.teacher&&!l.priority&&grid.hits(b.x*z,b.y*z,b.w*z,b.h*z)){
   const shift=Math.min(l.radius,b.w*.52);
   if(!grid.hits((b.x+shift)*z,b.y*z,b.w*z,b.h*z))b.x+=shift;
   else if(!grid.hits((b.x-shift)*z,b.y*z,b.w*z,b.h*z))b.x-=shift;
   else l.levelAlpha*=.38;
  }
  l.levelVisible=r.teacher||l.priority||!grid.hits(b.x*z,b.y*z,b.w*z,b.h*z);
  if(l.levelVisible)grid.reserve(b.x*z,b.y*z,b.w*z,b.h*z);
 }
 for(const a of view.actors){
  const l=rows.get(a.id);
  if(l&&(a.supply||a.legendary))reserveEquipment(r,a,l,z,a.statusTick??view.effectTick,grid,a===self);
 }
 for(const a of view.actors){
  const l=rows.get(a.id);if(!l)continue;
  const b=l.name,x=b.x*z,y=b.y*z;
  const sx=x+pose.screenX-r.cam.x*z,sy=y+pose.screenY-r.cam.y*z;
  l.nameVisible=false;
  if(!l.hpVisible||!l.levelVisible||sx<0||sx>width||sy<0||sy>height)continue;
  if(!r.teacher){
   if(sy<125&&(sx<300||sx>width-235)||sy>height-188&&(sx<210||sx>width-245))continue;
   l.nameSource=r.paint.brGetNameSprite(a.name,a===self?'#fde68a':'#f8fafc',a===self);
   b.w=Math.min(156,l.nameSource._labelW||136)/z;
   if(avoidGuide(r.aimGuide,self,x,y,b.w*z/2+10,z))continue;
  }
  if(!grid.hits(x,y,b.w*z,b.h*z)){
   l.nameVisible=true;grid.reserve(x,y,b.w*z,b.h*z);
  }
 }
}
