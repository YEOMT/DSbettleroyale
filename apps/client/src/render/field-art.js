// Field Lab 02 | Optional Canvas 2D painters for DS Battle Royale.
// Supply the engine's getStaticState() result. Zero DOM, network or game RNG.
// Bake floor tiles and local-space wall/smoke stamps outside the frame loop.
// Coordinate system: world units. Caller retains the play-area clip, screen
// transform, culling, cache lifecycle, terrain z-order and combat rules.
const names = ['유동 폐허', '십자로', '연막 폐허', '네 갈래 광장', '화물 기지'];
export const FIELD_TILE = 640;
export function themeOf(scene) {
  if (scene?.captureMap) return 5;
  const name = String(scene?.mapName || '').trim();
  return names.findIndex(n => name === n || name.endsWith(' ' + n));
}

const palettes=[['#242032','#4e4568','#9b90af','#bb9173'],['#182431','#3f5567','#879aaa','#e0ba78'],['#122d34','#35545c','#7a9897','#81b78d'],['#31272a','#76584e','#be9880','#e6bd70'],['#14253c','#38576c','#92a5b1','#d9a459'],['#132431','#33495a','#91aabb','#80aaa9']];
export function fieldColors(scene){return palettes[themeOf(scene)];}

// Independent of the field preference. The same supplied silhouette is
// available for pickups, equipment and minimap icons on legacy terrain.
export function drawGlove(c,x,y,s=1,rot=0){
  function rect(x,y,w,h,col,r){c.fillStyle=col;c.beginPath();c.roundRect(x,y,w,h,r);c.fill();}
  c.save();c.translate(x,y);c.rotate(rot);c.scale(s,s);
  rect(-19,3,38,28,'#522e15',6);rect(-15,4,30,23,'#d48626',4);rect(-16,13,32,8,'#ffe29a',2);
  rect(-26,-22,51,39,'#4d2b15',10);rect(-22,-20,44,32,'#d68519',8);
  for(let j=0;j<4;j++){const u=-23+j*11,v=[-23,-29,-27,-22][j];rect(u,v,12,26,'#603817',4);rect(u+1,v+2,10,20,'#f1ab35',3);rect(u+2,v+3,8,7,'#fff2b7',3);}
  rect(-29,-8,28,20,'#723919',7);rect(-27,-6,24,14,'#ffbf47',5);rect(-24,-5,18,5,'#ffe5a2',2);
  c.restore();
}

export function fieldArt(c, scene, simple=false) {
  const mid = themeOf(scene);
  if (mid < 0) return null;  // Call the existing default painter.
  const tau = Math.PI * 2;
  const cargo = mid === 4
    ? (scene.walls || []).filter(w => w.kind === 'crate' && w.w > 420)
    : [];

  let seed=0;function random(){seed=(1664525*seed+1013904223)>>>0;return seed/4294967296}
  function rect(x,y,w,h,col,r=0){c.fillStyle=col;if(r){c.beginPath();c.roundRect(x,y,w,h,r);c.fill()}else c.fillRect(x,y,w,h)}
  function stroke(x,y,w,h,col,l=2,r=0){c.strokeStyle=col;c.lineWidth=l;c.beginPath();c.roundRect(x,y,w,h,r);c.stroke()}
  function line(x,y,u,v,col,l=2){c.strokeStyle=col;c.lineWidth=l;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()}
  function circle(x,y,r,col,border,l=2){c.beginPath();c.arc(x,y,r,0,tau);if(col){c.fillStyle=col;c.fill()}if(border){c.strokeStyle=border;c.lineWidth=l;c.stroke()}}
  function poly(coords,fill,col,l=2){c.beginPath();for(let j=0;j<coords.length;j+=2)c.lineTo(coords[j],coords[j+1]);c.closePath();if(fill){c.fillStyle=fill;c.fill()}if(col){c.strokeStyle=col;c.lineWidth=l;c.stroke()}}
  function local(x,y,a,draw){c.save();c.translate(x,y);c.rotate(a);draw();c.restore()}

  function floor(tx,ty,span=FIELD_TILE,overview=false){
   const left=tx-160,top=ty-160,right=tx+span+160,bottom=ty+span+160;
   const bg=palettes[mid][0];
   rect(left,top,right-left,bottom-top,bg);
   const step=overview?320:160;
    if(!overview)for(let x=Math.floor(left/160)*160;x<right;x+=160)for(let y=Math.floor(top/160)*160;y<bottom;y+=160){
     seed=(Math.imul(x/160,73856093)^Math.imul(y/160,19349663)^Math.imul(mid+1,83492791))>>>0;
     random();
     if(mid===0)for(let i=0;i<3;i++)rect(x+random()*60,y+42+i*8,random()*94,3,'#ad96cb17');
     const stone=mid===2||mid===3;
     rect(x+1,y+1,158,158,'rgba(161,201,214,'+(random()*(stone?.062:.03))+')',stone?8:0);
     if(stone){line(x+6,y+1,x+150,y+1,'#accfd31c',2);line(x+1,y+8,x+1,y+152,'#05141e4a',3)}
     if(mid===2||mid===0){let a=x+random()*140,b=y+random()*140;for(let k=0;k<5;k++){const u=a+random()*44-19,v=b+random()*24;line(a,b,u,v,'#080e1f43',1+random()*2);a=u;b=v}}
     if(mid===2){for(let j=0;j<7;j++){const x2=x+random()*160,y2=y+random()*10-5;rect(x2,y2,random()*24,random()*6,'#83aa6723',3)}}
     if(mid===3&&((x/160+y/160)%3==0))local(x+80,y+80,Math.PI/4,()=>{stroke(-27,-27,54,54,'#f6bf7c10',5);rect(-8,-8,16,16,'#f6bf7c14')});
    }
    if(overview&&(mid===0||mid===2)){
     for(let x=Math.floor(left/640)*640;x<right;x+=640)for(let y=Math.floor(top/640)*640;y<bottom;y+=640){
      line(x+120,y+80,x+180,y+170,mid===0?'#ad96cb24':'#83aa6724',10);
      line(x+180,y+170,x+138,y+230,'#09132849',8);
     }
    }
    if(mid===5){
     for(let rot of [Math.PI/4,-Math.PI/4])local(0,0,rot,()=>{
      for(let d of [-1,1]){line(-2020,d*418,2020,d*418,'#94bfcb26',6);line(-2020,d*442,2020,d*442,'#94bfcb18',4)}
     });
     for(let r of [100,125])circle(0,0,r,null,'#adbdc826',4);
    }
    if(mid===4){for(let w of cargo){
     let x=w.x-w.w/2-27,y=w.y-w.h/2-27;
     stroke(x,y,w.w+54,w.h+54,'#a7bacd32',4,6);
     for(let j of [-1,1]){let a=w.x+j*(w.w*.5+85);for(let k=0;k<10;k++)rect(a,w.y-460+100*k,8,49,'#c4d1d725')}
     for(let j=0;j<5;j++){let a=x+8+34*j;line(a,y-13,a+14,y-28,'#dbb27232',10);line(a,y+w.h+66,a+14,y+w.h+81,'#dbb27232',10)}
    }}
    if(mid===1){for(let a of [0,Math.PI/2])local(0,0,a,()=>{for(let side of [-1,1]){line(-1100,side*297,1100,side*297,'#7896ac2b',7);for(let k=0;k<6;k++){rect(side*(390+k*119),-3,57,6,'#d4bc8736');rect(side*340,-231+k*84,37,53,'#c3cfd432')}}});stroke(-282,-282,564,564,'#bcaa7724',4,12)}
    if(mid===3){
     poly([0,-235,235,0,0,235,-235,0],null,'#e6bd7020',7);
     for(let sx of [-1,1])for(let sy of [-1,1])local(sx*961,sy*950,0,()=>{stroke(-455,-460,910,920,'#efca8422',8,28);stroke(-435,-441,870,882,'#efca8418',3,24);for(let a=0;a<4;a++)local(0,0,a*Math.PI*.5,()=>{poly([-30,-50,0,-128,30,-50,0,-70],'#ebbe7a18')});poly([0,-43,43,0,0,43,-43,0],null,'#fae4b31f',6)})
    }
   const grid='#92aec613';
   for(let x=Math.floor(left/step)*step;x<=right;x+=step)line(x,top,x,bottom,grid,overview?4:1.4);
   for(let y=Math.floor(top/step)*step;y<=bottom;y+=step)line(left,y,right,y,grid,overview?4:1.4);
  }

  function panel(w,i){
   const {w:a,h:b,kind:k}=w,[,face,rim,accent]=palettes[mid],x=-a/2,y=-b/2,r=k==='rock'?Math.min(20,b*.4):0;
   local(w.x,w.y,w.angle||0,()=>{
    let cargo=mid===4&&k==='crate',stone=mid===2||mid===3;
    let body=cargo?['#296471','#4d6083','#765156','#50658a'][i%4]:face;
    rect(x,y+5,a,b,'#06101a6b',r);rect(x,y,a,b,'#13202e',r);rect(x+2,y+2,a-4,b-5,body,r);stroke(x+1.5,y+1.5,a-3,b-3,rim,3,r);
    c.save();c.beginPath();c.roundRect(x+3,y+3,a-6,b-6,r);c.clip();
    if(cargo){
     for(let j=x+23;j<a/2-19;j+=19){rect(j,y+7,10,b-16,'#11223657',2);rect(j+10,y+7,3,b-16,'#c0e8fe32',1)}
     for(let j of [x+4,a/2-19]){rect(j,y,15,b,'#162b41');for(let v=y+10;v<b/2-18;v+=23)poly([j,v,j+15,v+11,j+15,v+22,j,v+11],accent)}
     for(let v of [y+3,b/2-12]){rect(x+2,v,a-4,8,'#243c50');rect(x+2,v,a-4,2,'#b8ccd5ab')}
    }else if(stone){
     seed=i+7002;
     const l=Math.min(15,b*.22);rect(x+2,b*.5-l,a,l,'#101a2d70');line(x+6,y+5,-x-6,y+5,'#e4fffb66',3);
     for(let j=x+45;j<-x-9;j+=50+random()*36){let m=j+random()*18-9;line(j,y,m,0,'#101a2d70',3);line(m,0,j+4,b*.5,'#101a2d70',3)}
     if(mid===2){for(let j=0;j<Math.ceil(a/6);j++){let u=x+random()*a,v=y+random()*Math.min(b*.5,18);local(u,v,random()*tau,()=>{rect(-8,-3,16,7,random()<.6?'#527968':'#789264',4)})}}
     else if(a>=120&&b>=26)for(let j=x+20;j<-x-12;j+=32){poly([j,-9,j+9,0,j,9,j-9,0],null,'#ecd2a389',2)}
    }else{
     rect(x+6,y+5,a-12,b-11,'#09132849',3);
     for(let j=x+24;j<-x-10;j+=45)line(j,y+2,j-11,b/2-2,'#18233699',6);
     for(let j of [x+8,-x-25])rect(j,y+4,17,b-8,accent,2);
    }
    c.restore();
    if(!stone&&a>35&&b>=22)for(let u of [x+9,-x-9])for(let v of [y+8,-y-8]){rect(u-6,v-6,12,12,'#748599',2);circle(u,v,3.5,'#122331')}
   });
  }

  function smoke(z){
   const {x,y,radius:r}=z;
    const mist=['#c5bddf','#b9c9df','#aad7d5','#e6cdbd','#b9cce6','#c3d3e3'][mid];
    local(x,y,0,()=>{
     circle(0,0,r,mist+'32','#bacbddc2',3);
     c.save();c.beginPath();c.arc(0,0,r-3,0,tau);c.clip();
     for(let k=0;k<6;k++){
      const a=k*1.047+mid*.38;
      circle(r*.34*Math.cos(a),r*.32*Math.sin(a),r*(k%2?.53:.44),mist+'0e');
     }
     // Fine marks inside the boundary only. The central wisp sign stays readable at game scale.
     c.lineCap='round';
     if(!simple)for(let d of [-1,1]){
      local(d*.47*r,d*.52*r,0,()=>{
       const a=mist+'49',u=r*.1;
       if(mid===0){c.strokeStyle=a;c.lineWidth=2.6;c.beginPath();c.arc(0,0,u*1.25,-.7,3.9);c.stroke();circle(0,0,2.2,a)}
       if(mid===1){for(let k of [-1,0,1])line(u*k*.8-u*.24,0,u*k*.8+u*.24,0,a,3)}
       if(mid===2){for(let k of [-1,1])local(k*u*.51,0,k*.52,()=>poly([0,-u*.71,u*.26,0,0,u*.71,-u*.26,0],a))}
       if(mid===3)poly([-u*.75,0,0,-u*.75,u*.75,0,0,u*.75],null,a,2.6);
       if(mid===4){for(let k of [-1,0,1])line(u*k*.7-u*.24,u*.4,u*k*.7+u*.24,-u*.4,a,3)}
       if(mid===5){for(let k of [-1,1])line(-u*.53,k*u*.53,u*.53,-k*u*.53,a,2.7)}
      })
     }

     for(let k=-1;k<=1;k++){
      const y0=k*r*.21,x0=(k===0?-.51:-.31)*r,ex=k===0?.42*r:.31*r;
      c.strokeStyle=mist+'77';c.lineWidth=4;c.beginPath();c.moveTo(x0,y0);c.bezierCurveTo(-r*.1,y0-r*.19,r*.13,y0+r*.19,ex,y0);c.stroke();
     }
     c.restore();
    });
  }

  function glove(x,y,s=1,rot=0){
   drawGlove(c,x,y,s,rot);
  }

  // Clear/scale the target canvas before calling this. Tile indices can be negative.
  function floorTile(ix, iy, bleed=0) {
    if (!Number.isInteger(ix) || !Number.isInteger(iy)) throw new TypeError('Integer tile coordinates required');
    const x = ix * FIELD_TILE, y = iy * FIELD_TILE;
    c.save();
    try {
      c.beginPath();
      c.rect(-bleed, -bleed, FIELD_TILE+2*bleed, FIELD_TILE+2*bleed);
      c.clip();
      c.translate(-x, -y);
      floor(x, y);
    } finally { c.restore(); }
  }

  // For Pixi wall textures, bake with x=y=angle=0 translated to the stamp
  // centre. Keep transform, angle and position on the live sprite.
  function wall(w, index = 0) {
    if (w.terrain) {
      // The arena mask clips the four large capture blocks. Do not allocate
      // textures at block size. The host can also draw these as flat geometry.
      local(w.x, w.y, w.angle || 0, () => {
        rect(-w.w/2, -w.h/2, w.w, w.h, '#233646');
        stroke(-w.w/2, -w.h/2, w.w, w.h, '#64748b', 12);
        stroke(-w.w/2+46, -w.h/2+46, w.w-92, w.h-92, '#435b6e', 8);
      });
      return;
    }
    panel(w, index);
  }
  function overview(radius){floor(-radius,-radius,radius*2,true);}
  return Object.freeze({ theme:mid, floorTile, overview, wall, smoke, glove });
}
