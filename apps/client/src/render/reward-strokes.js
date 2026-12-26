// Cheap shared Canvas/Pixi strokes. No new textures, timelines or particles.
function segments(p,x,y,count,angle,inner,outer,color,alpha,width){
 for(let i=0;i<count;i++){
  const a=angle+Math.PI*2*i/count,dx=Math.cos(a),dy=Math.sin(a);
  p.line(x+inner*dx,y+inner*dy,x+outer*dx,y+outer*dy,color,alpha,width,'round');
 }
}

function visibleCrate(samples,fx){
 for(let i=samples.length-1;i>=0;i--){
  const s=samples[i].state;
  if(s.serverTick>fx.tick)continue;
  if(fx.tick-s.serverTick>9)return false;
  return s.farm?.b?.some(row=>row[0]===fx.geometry.crateId&&row[3]>0&&
    Math.abs(row[1]-fx.x)<=1&&Math.abs(row[2]-fx.y)<=1)===true;
 }
 return false;
}

export function drawRewardContact(renderer,p,fx,pose,tick,width,height,now){
 const {session,cam}=renderer;
 const t=(tick-fx.tick)/9;
 if(t<0||t>=1||!fx.id||fx.preview||now-fx.receivedAt>350)return;
 const x=pose.screenX+(fx.x-cam.x)*pose.zoom,y=pose.screenY+(fx.y-cam.y)*pose.zoom;
 if(x<0||x>width||y<0||y>height)return;
 const crate=fx.style==='farm-break';
 if(crate){
  if(!fx.geometry?.broken||fx.geometry.crateId==null)return;
  fx.crateSeen??=visibleCrate(renderer.timeline.samples,fx);
  if(!fx.crateSeen)return;
 }else{
  const victim=renderer.rewards?.ledger?.victims.get(fx.targetId);
  if(fx.kind!=='elimination'||victim?.tick!==fx.tick||fx.sourceId!==session.playerId||
     renderer.timeline.frameActors.get(fx.targetId)?.lifeSeq!==victim.life)return;
 }
 const small=session.roomMeta?.graphicsPreset==='low';
 const distance=session.reducedMotion?22:12+24*t;
 const z=pose.zoom;
 segments(p,fx.x,fx.y,small?3:5,.42,distance/z,(distance+7)/z,crate?fx.color:'#ffac8a',1-t,2.5/z);
}

export function drawXPPulse(rewards,p,actor,now,z){
 const gain=(now-rewards.xpAt)/160,level=(now-rewards.levelAt)/180;
 if(gain>=1&&level>=1||actor.lifeSeq!==rewards.life||rewards.quiet)return 1;
 if(gain>=0&&gain<1){
  const r=actor.radius+(1-gain)*20/z;
  segments(p,actor.x,actor.y,3,.5,r,r+7/z,'#7affeb',1-gain*.65,2.4/z);
 }
 return level>=0&&level<1?1+.059*Math.sin(Math.PI*level):1;
}
