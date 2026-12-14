import test from 'node:test';
import assert from 'node:assert/strict';
import {prepareActorLayout} from '../../apps/client/src/render/actor-layout.js';
import {releaseLegendaryArt} from '../../apps/client/src/render/legendary.js';

function scene(n,zoom,width,height){
 const r={cam:{x:0,y:0},paint:{brGetNameSprite:()=>({_labelW:100})}};
 const view={effectTick:1,actors:Array.from({length:n},(_,i)=>({id:'a'+i,name:'test',alive:true,level:1,lifeSeq:1,
  x:(i%6-3)*110,y:(Math.floor(i/6)-2)*110,radius:45}))};
 const self=view.actors.at(-1);self.x=self.y=0;
 self.legendary={kind:'giant',start:0,end:480,life:1,phase:'active'};
 const place=()=>prepareActorLayout(r,view,self,{screenX:width/2,screenY:height/2,zoom},1,width,height);
 return {r,view,self,place};
}

for(const n of [6,20,30])for(const [width,height,z] of [[680,480,.45],[1024,700,.85]]){
 test('v36.3.1 student labels protect own health, level and seals '+[n,width,height],()=>{
  const {r,view,self,place}=scene(n,z,width,height);
  const before=structuredClone(view);
  place();
  assert.deepEqual(view,before);
  const rows=r.actorLayouts,own=rows.get(self.id);
  assert.equal(rows.size,n);
  assert.equal(rows.keys().next().value,self.id);
  assert.ok(own.levelVisible&&own.badge);
  assert.equal(own.hp.w,Math.max(64/z,self.radius*1.65));
  const names=[];
  for(const l of rows.values()){
   if(!l.nameVisible)continue;
   const a=l.name;
   const separate=(x,y,w,h)=>Math.abs(a.x-x)>=(a.w+w)/2||Math.abs(a.y-y)>=(a.h+h)/2;
   for(const {hp,level,levelVisible,badge}of rows.values()){
    assert.ok(separate(hp.x+hp.w/2,hp.y+hp.h/2,hp.w,hp.h));
    if(levelVisible)assert.ok(separate(level.x,level.y,level.w,level.h));
    if(badge)assert.ok(separate(badge.x,badge.y,badge.size*2,badge.size*2));
   }
   for(const b of names)assert.ok(separate(b.x,b.y,b.w,b.h));
   names.push(a);
  }
  assert.ok(names.length<n);
  const bins=r.labelGrid.bins.length;
  for(let i=0;i<120;i++)place();
  assert.equal(r.labelGrid.bins.length,bins);
  view.actors=[self];place();assert.equal(rows.size,1);assert.equal(rows.get(self.id).nameVisible,true);
  self.alive=false;place();assert.equal(rows.size,0);
 });
}

test('v36.3.1 a reused slot never borrows the previous life or another bucket occupant',()=>{
 const {r,view,self,place}=scene(2,1,1024,700);
 self.supply='haste';self.supplyEnd=180;
 view.actors=[self];place();
 const row=r.actorLayouts.get(self.id);
 assert.ok(row.nameSource&&row.badge&&row.hasteX===undefined);
 const other={id:'replacement',name:'next',alive:true,lifeSeq:2,x:4096,y:0,radius:22};
 view.actors=[other];place();
 assert.equal(r.actorLayouts.has(self.id),false);
 assert.equal(r.actorLayouts.get(other.id),row);
 assert.equal(row.nameSource,undefined);assert.equal(row.badge,undefined);assert.equal(row.hasteX,undefined);
 assert.equal(row.nameVisible,false);
 view.actors=[self,other];place();
 assert.equal(r.actorLayouts.get(self.id).nameVisible,true);
 assert.equal(r.actorLayouts.get(other.id).hpVisible,true);
 view.actors=[];place();
 assert.ok(r.labelGrid.labels.every(l=>!l.nameSource&&!l.badge&&!l.hasteX));
 assert.equal(r.actorLayouts.size,0);
});

test('v36.3.1 aim segment blocks secondary names and expired art releases once over four waves',()=>{
 const {r,view,self,place}=scene(2,1,1024,700);
 view.actors[0].x=230;view.actors[0].y=68;place();
 assert.equal(r.actorLayouts.get('a0').nameVisible,true);
 r.aimGuide={dx:1,dy:0,range:400,width:15};
 place();assert.equal(r.actorLayouts.get('a0').nameVisible,false);
 let destroyed=0;
 r.textures=new Map();
 for(let i=0;i<4;i++){
  const sand={},badge={},icon={};
  for(const src of [sand,badge,icon])r.textures.set(src,{destroy:()=>destroyed++});
  r.sandSource=sand;r.legendaryBadges={'giant-active':badge};r.legendaryIcons={giant:icon};
  releaseLegendaryArt(r,{...view,spheres:[{}]});assert.equal(r.textures.size,3);
  releaseLegendaryArt(r,{actors:[],spheres:[]});assert.equal(r.textures.size,0);
 }
 assert.equal(destroyed,12);
});
