import {FIELD_TILE,fieldArt,themeOf} from './field-art.js';

// Limits count actual RGBA pixels, including the two-texel gutters. Pixi
// uploads the same surfaces without registering them in its global cache.
const TILE_BYTES=12*1024*1024, STAMP_BYTES=8*1024*1024;
export const FIELD_LIMITS={tiles:48,stamps:96,bytes:TILE_BYTES+STAMP_BYTES};
const pad=80;
// Enter 48 units before the screen edge, retire at the original 80. A
// reversal inside this band must not upload the same offscreen art again.
const inset=32;

function stampScale(map,scale){
 // Preflight all stamps so even a full-map observer cannot exhaust the
 // budget. Terrain blocks remain vector geometry at every magnification.
 for(;scale>=.125;scale*=.75){
  let bytes=0,count=0;
  for(const wall of map.walls)if(!wall.terrain){
   count++;bytes+=4*Math.ceil((wall.w+12)*scale)*Math.ceil((wall.h+12)*scale);
  }
  for(const cloud of map.smokes){
   count++;bytes+=4*Math.ceil((cloud.radius*2+8)*scale)**2;
  }
  if(bytes<=STAMP_BYTES&&count<=FIELD_LIMITS.stamps)return scale;
 }
 return 0;
}

function dispose(entry){
 entry.sprite?.destroy();
 entry.texture?.destroy(true);
 entry.canvas.width=entry.canvas.height=0;
}

// A static-state object is one generation. Its immutable wall/smoke index
// determines its size, material and pattern variant. The only live change
// for rotating walls is the transform of the already baked stamp.
export class FieldLayers {
 constructor(enabled=new URLSearchParams(globalThis.location?.search).get('fieldArt')!=='off'){
  this.enabled=enabled;
  this.tiles=new Map();this.stamps=new Map();
  this.stats={bytes:0,builds:0,tiles:0,stamps:0};
  this.reset();
 }
 reset(){
  for(const t of this.tiles.values())dispose(t);
  for(const s of this.stamps.values())dispose(s);
  this.tiles.clear();this.stamps.clear();
  this.stats.bytes=this.stats.tiles=this.stats.stamps=0;
  this.theme=-1;this.map=null;this.tilePixels=null;this.quality=null;
 }
 begin(r,map,pose,width,height,Sprite,Texture){
  const quality=r.session.roomMeta?.graphicsPreset||'balanced';
  const {zoom,screenX,screenY}=pose;
  const spanX=width/zoom+2*pad,spanY=height/zoom+2*pad;
  const count=(Math.ceil(spanX/FIELD_TILE)+1)*(Math.ceil(spanY/FIELD_TILE)+1);
  // Hysteresis keeps zoom easing at a bucket boundary from rebuilding both
  // detail and overview surfaces on successive frames.
  const overview=zoom<(this.overview ? .32 : .27)||count>FIELD_LIMITS.tiles-(this.overview?6:0);
  if(this.map!==map||this.quality!==quality||this.overview!==overview||this.on!==this.enabled){
   this.reset();this.map=map;this.quality=quality;this.overview=overview;this.on=this.enabled;
   this.theme=this.enabled?themeOf(map):-1;
   if(this.theme>=0){
    this.scale=stampScale(map,overview ? .375 : quality==='low' ? .625 : 1);
    if(!this.scale)this.theme=-1;
   }
   this.Sprite=Sprite;this.Texture=Texture;
   if(r.pixi){
    r.grid.clear();r.grid.visible=true;r.smoke.visible=this.theme<0;
   }
   r.staticFloor.gridKey=r.staticFloor.floorKey=null;
  }
  if(this.theme<0)return false;
  this.left=r.cam.x-screenX/zoom-pad;this.top=r.cam.y-screenY/zoom-pad;
  this.right=this.left+spanX;this.bottom=this.top+spanY;
  // Choose a bucket using the worst possible coverage, not the number
  // visible at this exact camera offset. Subpixel pans keep the same keys.
  const limit=Math.floor(Math.sqrt(TILE_BYTES/(4*count)))-4;
  const desired=Math.min(limit,quality==='low'?320:640,FIELD_TILE*zoom*(r.app?.renderer?.resolution||r.dpr||1));
  let pixels=overview?768:desired>=640?640:desired>=480?480:desired>=320?320:desired>=240?240:160;
  if(!overview&&this.tilePixels<=limit&&this.tilePixels>pixels&&desired>this.tilePixels*.88)pixels=this.tilePixels;
  if(this.tilePixels!==pixels){
   for(const t of this.tiles.values())this.drop(t);
   this.tiles.clear();this.tilePixels=pixels;
  }
  return true;
 }
 drop(entry){this.stats.bytes-=entry.bytes;dispose(entry);}
 outside(x,y,r,cached){
  const margin=cached?0:inset;
  return x+r<this.left+margin||x-r>this.right-margin||y+r<this.top+margin||y-r>this.bottom-margin;
 }
 bake(r,before,x,y,w,h,scale,paint){
  const canvas=document.createElement('canvas');
  canvas.width=Math.ceil(w*scale);canvas.height=Math.ceil(h*scale);
  const c=canvas.getContext('2d');
  c.scale(canvas.width/w,canvas.height/h);
  paint(c,fieldArt(c,this.map,this.quality==='low'||this.overview));
  const entry={canvas,x,y,w,h,bytes:canvas.width*canvas.height*4};
  this.stats.builds++;this.stats.bytes+=entry.bytes;
  if(r.pixi){
   entry.texture=this.Texture.from(canvas,true);
   const sprite=entry.sprite=new this.Sprite(entry.texture);
   sprite.anchor.set(.5);sprite.position.set(x,y);sprite.width=w;sprite.height=h;
   r.world.addChildAt(sprite,r.world.getChildIndex(before));
  }
  return entry;
 }
 show(r,t,angle=0){
  if(t.sprite){t.sprite.rotation=angle;return;}
  const c=r.ctx;
  if(!angle){c.drawImage(t.canvas,t.x-t.w/2,t.y-t.h/2,t.w,t.h);return;}
  c.save();c.translate(t.x,t.y);c.rotate(angle);c.drawImage(t.canvas,-t.w/2,-t.h/2,t.w,t.h);c.restore();
 }
 floor(r){
  const {map,tiles}=this,b=map.boundary,radius=b?Math.max(-b.minX,b.maxX,-b.minY,b.maxY):map.worldRadius;
  const min=this.overview?0:Math.floor(Math.max(-radius,this.left)/FIELD_TILE);
  const max=this.overview?0:Math.ceil(Math.min(radius,this.right)/FIELD_TILE)-1;
  const top=this.overview?0:Math.floor(Math.max(-radius,this.top)/FIELD_TILE);
  const bottom=this.overview?0:Math.ceil(Math.min(radius,this.bottom)/FIELD_TILE)-1;
  for(const [key,t] of tiles)if(t.i<min||t.i>max||t.j<top||t.j>bottom){
   this.drop(t);tiles.delete(key);
  }
  for(let i=min;i<=max;i++)for(let j=top;j<=bottom;j++){
   const key=i*1024+j;
   let t=tiles.get(key);
   if(!t){
    const span=this.overview?radius*2:FIELD_TILE,scale=this.tilePixels/span;
    const bleed=this.overview?0:2/scale,size=span+2*bleed;
    const x=this.overview?0:(i+.5)*span,y=this.overview?0:(j+.5)*span;
    if(!this.overview&&this.outside(x,y,span/2,false))continue;
    if(!b&&Math.hypot(Math.max(0,Math.abs(x)-size/2),Math.max(0,Math.abs(y)-size/2))>radius)continue;
    t=this.bake(r,r.grid,x,y,size,size,scale,(c,art)=>{
     c.beginPath();
     if(b)c.rect(size/2-x+b.minX,size/2-y+b.minY,b.maxX-b.minX,b.maxY-b.minY);
     else c.arc(size/2-x,size/2-y,radius,0,Math.PI*2);
     c.clip();
     if(this.overview) {c.translate(radius,radius);art.overview(radius);}
     else {c.translate(bleed,bleed);art.floorTile(i,j,bleed);}
    });
    t.i=i;t.j=j;tiles.set(key,t);
   }
   this.show(r,t);
  }
  this.stats.tiles=tiles.size;
 }
 smoke(r){
  const {smokes}=this.map;
  for(let i=0;i<smokes.length;i++){
   const z=smokes[i],key=~i;
   let t=this.stamps.get(key);
   if(this.outside(z.x,z.y,z.radius+4,t)){
    if(t){this.drop(t);this.stamps.delete(key);}
    continue;
   }
   if(!t){
    const d=z.radius*2+8;
    t=this.bake(r,r.danger,z.x,z.y,d,d,this.scale,(_,art)=>art.smoke({x:d/2,y:d/2,radius:z.radius}));
    this.stamps.set(key,t);
   }
   this.show(r,t);
  }
 }
 walls(r,moving){
  const {walls}=this.map;
  for(let i=0;i<walls.length;i++){
   const wall=walls[i];if(wall.terrain)continue;
   let t=this.stamps.get(i);
   if(this.outside(wall.x,wall.y,(wall.w+wall.h)/2+6,t)){
    if(t){this.drop(t);this.stamps.delete(i);}
    continue;
   }
   if(!t){
    const w=wall.w+12,h=wall.h+12;
    t=this.bake(r,r.crateLayer,wall.x,wall.y,w,h,this.scale,(_,art)=>art.wall({...wall,x:w/2,y:h/2,angle:0},i));
    this.stamps.set(i,t);
   }
   let angle=wall.angle;
   if(moving)for(const row of moving)if(row[0]===i){angle=row[1];break;}
   this.show(r,t,angle);
  }
  this.stats.stamps=this.stamps.size;
 }
}
