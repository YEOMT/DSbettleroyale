import {impactFrameMs,impactFrameActive} from './impact-feel.js';
import {drawRewardContact,drawXPPulse} from './reward-strokes.js';
import {FLASH_MS,markHealthHit,drawStudentHealth,pruneHealthTrails} from './health-feedback.js';
import {drawLegends,legendsRotation,timeStopVisible,legendsEffect} from './legends360.js';
import {clearPortalArt,escapeScene} from './escape-scene.js';
import {drawSupply} from './supplies.js';
import {punchPose} from './gauntlet.js';
import {CrateCache} from './crate-cache.js';
import {prepareActorLayout} from './actor-layout.js';
import {drawEquipment,releaseLegendaryArt} from './legendary.js';
import {drawSphere,drawSandBurst} from './shinra.js';
import {StaticFloor} from './static-floor.js';
import {hostAssetsReady} from './host-projectile.js';
import {captureScene,captureFrameCost} from './capture-scene.js';
import {createHostCanvas} from './host-canvas.js';
import {hostEffects} from './host-effects.js';
import {screenEffects} from './screen-effects.js';
import {drawHostActors} from './host-actors.js';
import {drawRoster10Scene,clearRoster10Scene,roster10Kinds} from './roster10-scene.js';
import {createFx} from './original-fx.js';
import {effectLife} from '../presentation/effect-life.js';
import {createScene} from './original-scene.js';
import {StudentCamera} from './viewport.js';
import {AttackPoses} from './attack-pose.js';
import {signatureForHit} from './visual-signature.js';
import {FrameTurn,requestCombatTurn,cancelCombatTurn} from './frame-turn.js';
import {TransientSprites} from './transient-sprites.js';
import {HostCamera} from './camera.js';
import {manifest} from '../../../../packages/content/src/manifest.js';
import {ObjectiveArrows} from './objectives.js';
import {drawFallback} from './fallback-effects.js';
import {drawProjectile} from './projectile.js';
import {aimGuide,paintGuide} from './aim-guide.js';
import {Application,Container,Graphics,Sprite,Texture,Text} from 'pixi.js';
import {createPainters} from './original-painters.js';
const actorPrefixes=['actor-','name-','level-','glow-','host-info-name-'];
export class Renderer{
 get enabled(){return !!this._enabled;}
 set enabled(value){this._enabled=!!value;this.syncHostHudObserver();if(!value){cancelCombatTurn(this);this.frameTurn?.cancel();if(this.raf!=null)cancelAnimationFrame(this.raf);this.raf=null;}else if(this.renderReady&&this.raf==null&&this.frameTurn?.pending==null){this.last=performance.now();this.raf=requestAnimationFrame(t=>this.frame(t));}}
 constructor(canvas,timeline,session){this.transientSprites=new TransientSprites();this.staticFloor=new StaticFloor();this.camera=new HostCamera();this.studentCamera=new StudentCamera();this.poses=new AttackPoses();this.objectives=new ObjectiveArrows();this.canvas=canvas;this.timeline=timeline;this.session=session;this.paint=createPainters(session);this.scene=createScene(session);this.hostTracks=new Map();this.legendMotions=new Map();this.hostCanvas=createHostCanvas(this);this.canvasFx=createFx(session);this.wallImages=new Map();this.deaths=new Map();this.textures=new Map();this.sprites=new Map();this.labels=new Map();this.tracks=new Map();this.frameTimes=[];this.enabled=false;this.teacher=false;this.cam={x:0,y:0};this.last=performance.now();this.ready=this.init();}
 // Insets only affect the active teacher camera. In particular do not
 // observe music controls disappearing at Results and returning in the lobby.
 syncHostHudObserver(){
  const active=this.enabled&&this.teacher;
  if(!this.hostHudObserver||active===!!this.observingHostHud)return;
  this.observingHostHud=active;
  this.hudInsets=null;
  if(!active){this.hostHudObserver.disconnect();return;}
  for(const element of document.querySelectorAll('#hud-overlay .hud-box,#br-tk-host-bar,#br-music-controls,#br-host-live')){
   this.hostHudObserver.observe(element);
  }
 }
 async init(){
  await hostAssetsReady;
  this.hostHudObserver=new ResizeObserver(()=>{this.hudInsets=null;});
  this.syncHostHudObserver();
  document.addEventListener('dsbr-hud-layout',()=>{this.hudInsets=null;});
  window.visualViewport?.addEventListener('scroll',()=>{this.hudInsets=null;});
  const requested=new URLSearchParams(location.search).get('renderer');
  this.ctx=this.canvas.getContext('2d');
  if(requested==='pixi')await this.enablePixi(true);
  this.resize();addEventListener('resize',()=>this.resize());visualViewport?.addEventListener('resize',()=>this.resize());
  this.renderReady=true;this.enabled=this.enabled;
  if(this.requestedBackend&&!this.enabled)this.selectBackend(this.requestedBackend);
 }
 selectBackend(target){
  this.requestedBackend=target;
  if(!this.renderReady||this.enabled)return;
  if(target==='canvas'){
   if(this.pixi){this.useCanvas();this.resize();}
  }else if(!this.pixi&&!this.startingPixi&&!this.contextFailed)this.enablePixi(false);
 }
 async enablePixi(initial){
  this.startingPixi=true;
  const app=new Application(),fresh=this.canvas.cloneNode(false);
  try{
   await app.init({canvas:fresh,width:innerWidth,height:innerHeight,background:'#07101d',antialias:initial||this.paint.brGraphicsProfile().antialias,resolution:this.scene.resolution(innerWidth,innerHeight,this.paint.brGraphicsProfile().dpr),autoDensity:true,autoStart:false});
   // A fast START or a second selection may beat WebGL initialization.
   if(!initial&&(this.enabled||this.requestedBackend!=='pixi')){app.destroy();return;}
   this.canvas.replaceWith(fresh);this.canvas=fresh;this.ctx=null;this.app=app;
   this.world=new Container();this.base=new Graphics();this.grid=new Graphics();this.smoke=new Graphics();this.danger=new Graphics();this.crateLayer=new Graphics();this.g=new Graphics();this.world.addChild(this.base,this.grid,this.smoke,this.danger,this.crateLayer,this.g);this.fg=new Graphics();this.mapOutline=new Graphics();this.fg.addChild(this.mapOutline);this.world.addChild(this.fg);this.app.stage.addChild(this.world);this.screen=new Graphics();this.app.stage.addChild(this.screen);this.pixi=true;
   fresh.addEventListener('webglcontextlost',event=>{
    if(this.canvas!==fresh)return;
    event.preventDefault();this.useCanvas(new Error('WEBGL_CONTEXT_LOST'));this.resize();
   },{once:true});
   this.resize();
  }catch(error){
   if(this.app===app)this.useCanvas(error);
   else{this.contextFailed=true;try{app.destroy();}catch{}}
   console.warn('Canvas fallback',error.message);
  }finally{this.startingPixi=false;this.onBackendChange?.();}
 }
 useCanvas(error){
  this.crateCache?.clear();this.crateRows=null;this.transientSprites?.clear();clearPortalArt(this);clearRoster10Scene(this);this.staticFloor.reset();const old=this.canvas,fresh=old.cloneNode(false);old.replaceWith(fresh);this.canvas=fresh;this.pixi=false;
  this.poses.clear();this.hpTrails?.clear();this.legendMotions.clear();this.studentCamera.reset();this.camera.reset();this.cameraPose=null;this.controls?.neutral();if(error){this.contextFailed=true;this.lastRenderError=String(error?.message||error);}this.ctx=fresh.getContext('2d');
  try{this.app?.destroy(false,{children:true});}catch{/* Init may have failed before creating a renderer. */}
  this.app=null;this.world=this.base=this.grid=this.mapOutline=this.smoke=this.danger=this.crateLayer=this.g=this.fg=this.screen=this.worldMask=this.smokeMap=this.maskBoundary=null;for(const t of this.textures.values())if(!t.destroyed)t.destroy(true);this.sprites.clear();this.labels.clear();this.textures.clear();this.onBackendChange?.();
 }
 resize(){this.hudInsets=null;if(!this.ctx&&!this.pixi)return;const dpr=this.scene.resolution(innerWidth,innerHeight,this.paint.brGraphicsProfile().dpr);if(this.app)this.app.renderer.resize(innerWidth,innerHeight,dpr);else{this.canvas.width=innerWidth*dpr;this.canvas.height=innerHeight*dpr;this.dpr=dpr;}}
 // Keep world-space circles as vectors. Only their transforms change while
 // radius, zoom, border and team style remain the same.
 rim(a,rad,z,color,detail,own,alpha=1){
  const key='rim-'+a.id;
  let layer=this.sprites.get(key);
  if(!layer){
   // These bounded actor outlines share a material. Auto batching otherwise
   // splits the student view into a separate draw call per multi-ring actor.
   layer=new Graphics();layer.context.batchMode='batch';this.sprites.set(key,layer);
   this.world.addChildAt(layer,this.world.getChildIndex(this.g)+1);
  }
  layer.drawStamp=this.drawStamp;layer.visible=true;layer.position.set(a.x,a.y);
  const old=layer.rimStyle;
  if(old&&old.rad===rad&&old.z===z&&old.color===color&&old.own===own&&old.detail===detail&&old.team===a.team&&old.alpha===alpha)return null;
  layer.rimStyle={rad,z,color,own,detail,team:a.team,alpha};
  return layer.clear();
 }
 texture(source){let texture=this.textures.get(source);if(!texture){texture=Texture.from(source);this.textures.set(source,texture);}return texture;}
 image(source,x,y,r,key,rotation=0,alpha=1,squash=0,axis=null){
  // One axial affine transform of the cached bitmap. Identical coefficients
  // for Canvas and Pixi; no Matrix/filter/sprite allocation for each pose.
  let a=1,b=0,d=1;
  // Pose compression axis is perpendicular to the direction of travel.
  // Smear replaces squash here so the two stretches can never multiply.
  const smear=axis?.smear;
  if(squash||smear){const nx=axis?.axisX||0,ny=axis?.axisY??1,parallel=smear?1-(smear-1)*.38:1-squash,side=smear||1+squash*.55;a=parallel*nx*nx+side*ny*ny;b=(parallel-side)*nx*ny;d=parallel*ny*ny+side*nx*nx;}
  if(this.pixi){
   const texture=this.texture(source);let sprite=this.sprites.get(key);if(!sprite){sprite=(key.startsWith('shot-')||key.startsWith('rw-'))?this.transientSprites?.take(texture)||new Sprite(texture):new Sprite(texture);sprite.anchor.set(.5);this.sprites.set(key,sprite);this.world.addChild(sprite);}
   sprite.texture=texture;sprite.drawStamp=this.drawStamp;sprite.visible=true;sprite.position.set(x,y);
   sprite.width=r*2*(b?Math.hypot(a,b):a);sprite.height=r*2*(b?Math.hypot(b,d):d);
   if(b)sprite.skew.set(Math.atan2(b,d),Math.atan2(b,a));else sprite.skew.set(0,0);
   sprite.rotation=rotation;sprite.alpha=alpha;
  // A diagonal scale is identical in drawImage's destination rectangle. Avoid
  // submitting an extra Canvas transform for neutral/axis-aligned glyphs.
  }else if(!rotation&&!b&&alpha===1&&this.ctx.globalAlpha===1){
   // No per-sprite state mutation for the common upright body. Keep the
   // same destination rectangle, including the axial pose, under the world CTM.
   this.ctx.drawImage(source,x-r*a,y-r*d,r*2*a,r*2*d);
  }else{const c=this.ctx;c.save();c.globalAlpha=alpha;c.translate(x,y);c.rotate(rotation);if(b){c.transform(a,b,b,d,0,0);c.drawImage(source,-r,-r,r*2,r*2);}else c.drawImage(source,-r*a,-r*d,r*2*a,r*2*d);c.restore();}
 }
 glyph(emoji,x,y,r,key,squash=0,alpha=1){this.image(this.paint.brGetEmojiSprite(emoji),x,y,r,key,0,alpha,squash);}
 actorBody(source,a,x,y,rad,key,zoom,now,alpha=1,hit=0){
  let pose=this.poses.sample(a,zoom,this.poseTick,now,this.session.reducedMotion,this.session.roomMeta?.graphicsPreset==='low',this.teacher);
  if(a.alive&&a.gauntlet&&!this.session.reducedMotion&&!pose?.wall&&!pose?.hurt)pose=punchPose(this,a,this.poseTick)||pose;
  // hitStates still owns the existing rim/flash. Body reaction is exclusively
  // the confirmed life-scoped pose, avoiding a second vertical/DOT squash.
  const squash=pose?.squash||0,legendTurn=legendsRotation(a,this.poseTick,now,this.legendMotions,this.timeline.paused);
  if(!this.pixi&&!pose&&!squash&&!legendTurn&&alpha===1){this.ctx.drawImage(source,x-rad,y-rad,2*rad,2*rad);return;}
  this.image(source,x+(pose?.x||0),y+(pose?.y||0),rad,key,(pose?.rotation||0)+legendTurn,alpha,squash,pose);
 }
 hostInsets(){
  if(this.hudInsets)return this.hudInsets;
  const visible=window.visualViewport,originY=visible?.offsetTop||0,visibleEnd=originY+(visible?.height||innerHeight);
  const centreY=(originY+visibleEnd)/2;
  let top=originY+12,bottom=innerHeight-visibleEnd+12;
  for(const element of document.querySelectorAll('#hud-overlay .hud-box,#br-tk-host-bar,#br-music-controls,#br-capture-scoreboard,#br-host-live')){
   const rect=element.getBoundingClientRect();
   if(!rect.width||!rect.height)continue;
   if((rect.top+rect.bottom)/2<centreY)top=Math.max(top,rect.bottom+8);
   else bottom=Math.max(bottom,innerHeight-rect.top+8);
  }
  const left=visible?.offsetLeft||0,right=Math.max(0,innerWidth-left-(visible?.width||innerWidth));
  this.hudInsets={top,bottom,left,right};
  return this.hudInsets;
 }
 reset(){this.rewards?.reset();this.crateCache?.clear();this.frameTimes.length=0;cancelCombatTurn(this);this.legendaryStarts?.clear();this.legendMotions.clear();this.canvas.style.filter='';this.timeStopped=false;this.transientSprites?.clear();this.crateRows=null;this.crateLayer?.clear();this.danger?.clear();clearPortalArt(this);this.escapeLayout=this.escapePoints=this.escapeMiniKey=null;this.escapeMini?.remove();this.escapeMini=null;this.staticFloor.reset();this.grid?.clear();this.mapOutline?.clear();this.actorLayouts?.clear();this.labelGrid=null;clearRoster10Scene(this);this.sandSource=this.legendaryBadges=this.legendaryIcons=this.gloveSource=null;this.hostInfoSources?.clear();this.hostLayouts?.clear();this.smokeMap=null;this.base?.clear();this.smoke?.clear();this.g?.clear();this.fg?.clear();this.screen?.clear();this.actorIds?.clear();this.renderBlocked=false;this.hostNameLabels.clear();this.hostTracks.clear();this.session.capturePerf=null;this.session.captureAutoBalanced=false;this.session.captureDecorReduced=false;this.session.captureHostFPS=this.session.captureHostQuality==='balanced'?30:60;this.lastRendered=0;this.studentCamera.reset();this.poses.clear();this.cameraPose=null;this.hudInsets=null;this.drawAt=null;this.deaths.clear();this.wallImages.clear();this.camera.reset();this.cam={x:0,y:0};this.objectives.hide();this.seenFx=new Set();this.session.hitStates=new Map();this.session.sustainFeedbackAt=new Map();this.session.hitConfirm=null;this.session.killConfirm=null;this.session.studentShake=null;this.session.damageFlash=null;for(const s of this.sprites.values())s.destroy();this.sprites.clear();for(const l of this.labels.values())l.destroy();this.labels.clear();this.tracks.clear();this.hpTrails?.clear();for(const t of this.textures.values())t.destroy(true);this.textures.clear();this.session.nameSpriteCache?.clear();this.paint.BR_ACTOR_EMOJI_CACHE.clear();this.paint.BR_LEVEL_TEXTURES.clear();this.paint.brBulletSources.clear();}
 feedback(view,now){this.session.playerId=view.self?.id;this.seenFx??=new Set();for(const f of view.effects){if(!f.id||this.seenFx.has(f.id))continue;this.seenFx.add(f.id);
   if(f.kind==='hit'){
    // Tier 4 of the original painter also starts a whole-screen shake.
    const feedbackLevel=f.style==='gauntlet-punch'?(f.amount>0&&f.geometry?.confirmed?3:1):f.impactLevel;
    this.paint.brRegisterHitFeedback(f.targetId,f.amount,f.x,f.y,f.sourceId,f.style,true,feedbackLevel,f.geometry||{});
    // A 50ms snapshot interval can consume the contact silhouette's entire
    // life. Match the loss on its own clock, without replaying that contact.
    const level=!this.session.reducedMotion&&this.poses.impactLevel(f,now,view.renderTick,FLASH_MS);
    if(level){
     const source=this.timeline.frameActors.get(f.sourceId);
     if(source?.alive&&source.lifeSeq===f.geometry.lifeSeq&&this.timeline.frameActors.get(f.targetId)?.alive){
      const origin=this.poses.hurts.get(f.targetId).origin;
      if(origin!=null)f.impactOrigin=origin;
      markHealthHit(this,f,now,level,view.renderTick);
      f.impactFrameMs=impactFrameMs(source.abilityId,level);
     }
    }
   }
   if(f.style==='mirror-contact'&&f.sourceId===view.self?.id&&now-(this.session.lastHurtSfxAt??-1000)>110){this.session.lastHurtSfxAt=now;this.paint.brPlaySfx('shield',1);}}while(this.seenFx.size>600)this.seenFx.delete(this.seenFx.values().next().value);}
 name(a,x,y,zoom,own,source=this.paint.brGetNameSprite(a.name,own?'#fde68a':'#f8fafc',own)){const width=Math.min(156,source._labelW||136)/zoom,height=28/zoom,key='name-'+a.id;if(this.pixi){this.image(source,x,y,1,key);const sprite=this.sprites.get(key);sprite.width=width;sprite.height=height;}else this.ctx.drawImage(source,x-width/2,y-height/2,width,height);}
 text(text,x,y,size,color,key,stableSize=false){if(this.pixi){let label=this.labels.get(key);if(!label){label=new Text({text,style:{fontFamily:'sans-serif',fontSize:size,fill:color,stroke:{color:'#06101e',width:3},fontWeight:'bold'}});label.anchor.set(.5);this.labels.set(key,label);this.world.addChild(label);}if(label.text!==text)label.text=text;
  // Camera zoom changes the displayed size continuously. Reuse the glyph
  // raster within 2%; position and exact displayed font size still update now.
  const ratio=size/label.style.fontSize;if(!stableSize||ratio<.98||ratio>1.02){if(label.style.fontSize!==size)label.style.fontSize=size;}label.scale.set(size/label.style.fontSize);
  if(label.style.fill!==color)label.style.fill=color;label.drawStamp=this.drawStamp;label.visible=true;label.position.set(x,y);}else{const c=this.ctx;c.font=`bold ${size}px sans-serif`;c.textAlign='center';c.textBaseline='middle';c.lineWidth=3;c.strokeStyle='#06101e';c.strokeText(text,x,y);c.fillStyle=color;c.fillText(text,x,y);}}
 level(a,x,y,zoom,now){let track=this.tracks.get(a.id);if(!track){track={};this.tracks.set(a.id,track);}if(!this.pixi){this.paint.brLevelCanvasDraw(this.ctx,track,a.level,a.lifeSeq,x,y,zoom,this.teacher);return;}const pose=this.paint.brLevelPose(track,a.level,a.lifeSeq,now,true),source=this.paint.brLevelCanvas(a.level);if(!pose||!source)return;const key='level-'+a.id,texture=this.texture(source);let s=this.sprites.get(key);if(!s){s=new Sprite(texture);s.anchor.set(.5);this.sprites.set(key,s);this.world.addChild(s);}s.texture=texture;s.position.set(x,y);const k=(this.teacher?.8:1)*pose.scale/zoom;s.width=source._levelW*k;s.height=source._levelH*k;s.alpha=pose.alpha;s.drawStamp=this.drawStamp;s.visible=true;}
 combatTurn(event){requestCombatTurn(this,event);}
 frame(now){
  this.raf=null;if(!this.enabled)return;
  // rAF's timestamp belongs to the rendering opportunity, before other
  // callbacks/compositor work. Socket events use performance.now(); sample
  // that same clock here so a fresh event cannot sit behind an old frame time.
  now=performance.now();
  const gap=now-this.last;this.last=now;
  const captureHost=this.teacher&&this.session.roomMeta?.mode==='team-capture';
  const fps=this.session.captureHostFPS||(this.session.captureHostQuality==='balanced'?30:60);
  if(this.enabled&&!this.renderBlocked&&!document.hidden&&(!captureHost||now-(this.lastRendered||0)>=1000/fps-1)){
   this.lastRendered=now;this.frameTimes.push(gap);if(this.frameTimes.length>1800)this.frameTimes.shift();
   try{
    const view=this.timeline.frame(now),map=this.timeline.static;
    if(view&&map&&(!view.capture||map.boundary)){
     if(this.cueTurn&&view.renderTick>=this.cueTurn.tick)cancelCombatTurn(this);
     const started=performance.now(),balanced=this.session.captureAutoBalanced;this.draw(view,now);
     if(this.teacher&&view.capture){captureFrameCost(this.session,performance.now()-started);if(balanced!==this.session.captureAutoBalanced)this.resize();}
    }
   }catch(error){
    if(this.pixi){try{this.useCanvas(error);this.resize();}catch(fallbackError){this.reportFault(fallbackError);}}
    else this.reportFault(error);
   }
  }
  if(this.enabled){
   this.frameTurn??=new FrameTurn(()=>{if(this.enabled&&this.raf==null)this.raf=requestAnimationFrame(t=>this.frame(t));});
   this.frameTurn.request();
  }
 }
 reportFault(error){
  this.renderBlocked=true;this.lastRenderError=error?.name||'RENDER_ERROR';
  document.dispatchEvent(new Event('dsbr-render-fault'));
 }
 drawCrates(p,rows){
  if(!this.pixi){
   if(rows?.length)(this.crateCache??=new CrateCache()).draw(this,p,rows);
   return;
  }
  if(rows===this.crateRows)return;
  const last=this.crateRows;
  this.crateRows=rows;
  // Visibility is student-specific even when the shared farm revision is
  // unchanged. Compare the six wire fields once per received selection.
  if(last&&rows&&last.length===rows.length&&rows.every((b,i)=>b.every((v,k)=>v===last[i][k])))return;
  this.crateLayer.clear();const ink=this.paint.brCombatPainter(this.crateLayer,true);
  for(const b of rows||[])this.paint.brPaintCrate(ink,b);
 }
 draw(view,now){
  const stopped=timeStopVisible(view.actors);if(stopped!==this.timeStopped){this.timeStopped=stopped;this.canvas.style.filter=stopped?'invert(1)':'';}
  this.rewards?.advance(now);
  this.feedback(view,now);const map=this.timeline.static,self=view.actors.find(a=>a.id===view.self?.id),w=innerWidth,h=innerHeight;
  const dt=Math.max(0,now-(this.drawAt??now-1000/60));this.drawAt=now;this.poseTick=view.renderTick;
  this.poses.renderedTick=view.renderTick;
  const pose=this.teacher?this.camera.update(view,map,w,h,!!this.focus,dt,this.hostInsets()):this.studentCamera.update(self,this.controls?.lastMove,w,h,dt);
  const zoom=pose.zoom;this.cam={x:pose.x,y:pose.y};this.cameraPose=pose;
  if(this.teacher&&!view.capture&&pose.lod!=='performance'&&!this.session.reducedMotion){const e=view.hostEffects||{};this.cam.x-=(Math.random()-.5)*(e.shakeAmount||0)+(e.cameraKick?.x||0);this.cam.y-=(Math.random()-.5)*(e.shakeAmount||0)+(e.cameraKick?.y||0);}
  const aiming=this.controls?.gestures.size||this.controls?.mousePoint||this.controls?.legendary?.drag?.cursor;
  const shake=this.session.studentShake,ratio=shake&&!aiming&&!this.session.reducedMotion?Math.max(0,(shake.until-now)/shake.duration):0;if(ratio){this.cam.x-=Math.sin(now*.17+shake.seed)*shake.strength*ratio/zoom;this.cam.y-=Math.sin(now*.23+shake.seed*1.7)*shake.strength*.55*ratio/zoom;}
  // Changing Pixi visibility invalidates its entire instruction set. Stamp
  // submitted objects and hide only the ones missing from this frame.
  this.drawStamp=(this.drawStamp||0)+1;
  let p;if(this.pixi){this.danger.clear();this.g.clear();this.fg.clear();this.world.position.set(pose.screenX-this.cam.x*zoom,pose.screenY-this.cam.y*zoom);this.world.scale.set(zoom);p=this.paint.brCombatPainter(this.g,true);}
  else{const c=this.ctx;c.setTransform(this.dpr,0,0,this.dpr,0,0);c.fillStyle=this.teacher?'#101a30':'#07101d';c.fillRect(0,0,w,h);c.translate(pose.screenX,pose.screenY);c.scale(zoom,zoom);c.translate(-this.cam.x,-this.cam.y);p=this.paint.brCombatPainter(c,false);}
  if(this.pixi){this.app.renderer.background.color=this.teacher?'#101a30':'#07101d';if(map.boundary){this.worldMask??=new Graphics();if(!this.worldMask.parent)this.world.addChild(this.worldMask);const b=map.boundary;if(this.maskBoundary!==b){this.worldMask.clear().rect(b.minX,b.minY,b.maxX-b.minX,b.maxY-b.minY).fill(0xffffff);this.maskBoundary=b;}this.world.mask=this.worldMask;}else this.world.mask=null;}else{this.ctx.save();if(map.boundary){const b=map.boundary;this.ctx.beginPath();this.ctx.rect(b.minX,b.minY,b.maxX-b.minX,b.maxY-b.minY);this.ctx.clip();}else if(!this.teacher){this.ctx.beginPath();this.ctx.arc(0,0,map.worldRadius,0,Math.PI*2);this.ctx.clip();}}
  const foreground=this.pixi?this.paint.brCombatPainter(this.fg,true):p;
  const field=this.staticFloor.field,themed=field.begin(this,map,pose,w,h,Sprite,Texture);
  this.staticFloor.floor(this,map,this.teacher);
  if(!themed){
   const grid=view.capture&&this.teacher?240:this.teacher?(pose.lod==='performance'?400:200):160;
   this.staticFloor.grid(this,this.cam,w,h,zoom,grid,!(this.teacher&&view.capture&&!this.pixi));
   if(this.pixi){if(this.smokeMap!==map){this.smokeMap=map;this.smoke.clear();const painter=this.paint.brCombatPainter(this.smoke,true);for(const s of map.smokes)this.paint.brPaintSmoke(painter,s.x,s.y,s.radius,3);}}
   else for(const s of map.smokes)this.paint.brPaintSmoke(p,s.x,s.y,s.radius,3);
  }
  if(!view.capture&&view.ring){const ring=view.ring;if(this.pixi&&ring.radius<map.worldRadius)this.danger.circle(ring.cx,ring.cy,map.worldRadius).fill({color:0xc02648,alpha:.28}).circle(ring.cx,ring.cy,Math.max(0,ring.radius)).cut();else if(!this.pixi)this.scene.dangerFill(this.ctx,ring.cx,ring.cy,ring.radius,map.worldRadius);}
  if(themed)field.walls(this,view.movingWalls);
  else for(const [i,wall]of map.walls.entries()){if(wall.terrain)continue;const angle=view.movingWalls?.find(r=>r[0]===i)?.[1]??wall.angle;if(!this.pixi){if(this.teacher)this.scene.hostWall(this.ctx,{...wall,angle});else this.scene.wall(this.ctx,[wall.x,wall.y,wall.w,wall.h,angle,wall.kind]);}else{const key=[wall.kind,wall.w,wall.h].join(':');let source=this.wallImages.get(key);if(!source){source=document.createElement('canvas');source.width=Math.ceil(wall.w+8);source.height=Math.ceil(wall.h+8);const c=source.getContext('2d');c.translate(source.width/2,source.height/2);this.scene.wall(c,[0,0,wall.w,wall.h,0,wall.kind]);this.wallImages.set(key,source);}this.image(source,wall.x,wall.y,1,'wall-'+i,angle);const sprite=this.sprites.get('wall-'+i);sprite.width=source.width;sprite.height=source.height;}}

  this.drawCrates(p,view.farm?.b);
  for(const d of view.farm?.x||[]){const heal=d[4]===2,radius=heal?28:d[4]?26:20,x=d[1],y=d[2];if(heal){p.circle(x,y,radius,'#dcfce7',1);p.circle(x,y,radius,'#22c55e',1,2);p.rect(x-4,y-13,8,26,'#16a34a',1);p.rect(x-13,y-4,26,8,'#16a34a',1);}else{const points=[[x,y-radius],[x+radius,y],[x,y+radius],[x-radius,y]];p.polygon(points,d[4]?'#c4b5fd':'#67e8f9',1);p.polygon(points,'#ecfeff',1,2);}if(zoom>.20)this.text(heal?'HP 20%':'XP ×'+d[3],x,y+radius+15,17,heal?'#bbf7d0':'#ecfeff','drop-'+d[0]);}
  drawSupply(this,p,view.farm?.s,zoom,!!map.escapeMap);
  if(view.farm?.c)drawSupply(this,p,view.farm.c,zoom,true,view.effectTick);

  if(view.capture&&map.captureMap)captureScene(this,view,map,zoom);
  escapeScene(this,p,view,map,zoom);

  for(const z of view.zones||[])if(z.meta.endFrame>view.effectTick)this.paint.brPaintGround(p,z.x,z.y,z.radius,z.color,z.type,zoom,false,{...z.meta,tick:view.effectTick});
  if(view.spheres)for(const sphere of view.spheres)drawSphere(this,p,sphere,view.effectTick,zoom,w,h,Graphics);
  for(const fx of view.effects)if(fx.style==='shinra-burst')drawSandBurst(this,p,fx,view.renderTick,zoom,w,h);
  for(const [i,t]of (view.turrets||[]).entries()){if(this.pixi&&this.teacher){p.circle(t.x,t.y,23,t.golden?'#fbbf24':'#64748b',1);p.circle(t.x,t.y,24,'#fff',1,2);}else{const radius=Math.max(15,5/zoom);p.rect(t.x-radius*.8,t.y+radius*.45,radius*1.6,radius*.38,t.golden?'#fbbf24':'#94a3b8',1);this.glyph(t.emoji||'🗼',t.x,t.y,radius,'turret-'+i);}}
  if(this.teacher&&!this.pixi&&pose.lod!=='performance'&&!view.capture)hostEffects(this.ctx,view.hostEffects,'ground');
  drawRoster10Scene(this,p,view,zoom);
  const rw=view.shots.filter(s=>!s.native&&!roster10Kinds.has(s.kind));
  this.paint.brPaintReworkEntities(p,rw,view.effectTick,zoom,(emoji,x,y,diameter,id)=>this.glyph(emoji,x,y,diameter/2,'rw-'+id));
  for(const shot of view.shots.filter(s=>s.native))drawProjectile(this,p,shot,zoom);
  this.aimGuide=null;
  if(!this.teacher&&self?.alive&&this.controls?.enabled){
   const logical=this.timeline.predicted,c=this.controls;
   const show=(kind,raw,power,tap)=>{
    if(!c.state(kind,logical).canAim)return;
    const aim=c.assist.preview(kind,raw,power,tap).aim;
    const guide=aimGuide(logical,kind,{aim,power},map,this.timeline.kernel,this.timeline.collisionWalls(view),view.actors,view.shots,this.session.roomMeta?.mode==='solo'?view.ring:null);
    if(guide){this.aimGuide=guide;paintGuide(foreground,logical,guide,zoom);}
   };
   const special=c.legendary?.target();
   if(special&&c.legendary.current()){
    const guide=aimGuide(logical,'legendary',special,map,this.timeline.kernel,this.timeline.collisionWalls(view),view.actors);
    if(guide){this.aimGuide=guide;paintGuide(foreground,logical,guide,zoom);}
   }else if(!c.legendary?.drag){
   for(const [kind,g] of c.gestures)show(kind,c.gestureAim(kind,g),g.power,kind==='attack'&&!g.moved&&now-g.at<=220);
   if(c.heldSkill&&!c.gestures.has('skill'))show('skill',c.aim,1,false);
   if(!c.gestures.size&&!c.heldSkill&&c.mousePoint){const mouse=c.cursorAim();if(mouse)show('skill',mouse.direction,c.cursorPower(logical.aimProfiles?.skill,mouse),false);}
   }
  }
  if(!this.teacher&&self?.alive){const speed=Math.hypot(self.vx||0,self.vy||0);if(speed>3.2){const ux=self.vx/speed,uy=self.vy/speed;for(let i=0;i<3;i++){const side=(i-1)*42/zoom,phase=((now*.12+i*29)%52)/zoom,x=self.x-ux*(58/zoom+phase)-uy*side,y=self.y-uy*(58/zoom+phase)+ux*side;p.line(x,y,x-ux*(24+i*3)/zoom,y-uy*(24+i*3)/zoom,'#bfdbfe',Math.min(.42,(speed-3)*.065),Math.max(1.5,2.2/zoom),'round');}}}
  prepareActorLayout(this,view,self,pose,now,w,h);
  if(this.teacher){if(this.pixi)drawHostActors(this,p,foreground,view,pose,now);else this.hostCanvas(view,pose,now);}
  for(const a of (this.teacher?[]:view.actors)){let death=1;if(!a.alive){if(!this.deaths.has(a.id))this.deaths.set(a.id,now+750);death=Math.max(0,(this.deaths.get(a.id)-now)/750);if(death<=0)continue;}else this.deaths.delete(a.id);const color=a.team?this.paint.brTeamKillColor(a.team):({S:'#ff3859',A:'#facc15',B:'#60a5fa',C:'#34d399',F:'#cbd5e1'}[a.tier]);
   const hit=this.session.hitStates?.get(a.id),hitRatio=hit?Math.max(0,(hit.until-now)/hit.duration):0;if(hit&&!hitRatio)this.session.hitStates.delete(a.id);const own=a.id===self?.id&&!this.teacher,scale=a.alive?1:.42+.58*death,rad=a.radius*scale;
   // Pixi otherwise triangulates every unchanged round stroke on every submit.
   // Cache only the rigid frame. Hit pulses, pose and all timed effects stay live.
   let rim=p,x=a.x,y=a.y;
   if(this.pixi&&a.alive){
    const layer=this.rim(a,rad,zoom,color,this.session.roomMeta?.graphicsPreset!=='low',own);
    rim=layer&&this.paint.brCombatPainter(layer,true);x=y=0;
   }
   if(rim){
     if(own&&a.alive&&!a.team)rim.dashedCircle(x,y,Math.max(rad*1.4,26/zoom),'#fde047',.7,2/zoom);
    if(!a.team&&rim.disc)rim.disc(x,y,rad-1.5,'#060c18',.78*death,own?'#fde047':color,death,own?6:3);
    else{
     rim.circle(x,y,a.team?rad:rad-1.5,'#060c18',(a.team?.82:.78)*death);
     if(!a.team)rim.circle(x,y,rad-1.5,own?'#fde047':color,death,own?6:3);
    }
    if(this.session.roomMeta?.graphicsPreset!=='low'&&!a.team)rim.circle(x,y,rad*1.04,'#fff',own?.42:.24,Math.max(.7/zoom,1.1));
   }
   if(a.alive&&a.flags&64)p.circle(a.x,a.y,rad*(1.42+.05*Math.sin(now*.01)),'#ff8a32',.84,Math.max(3,5/zoom));
   if(a.alive&&a.flags&24)p.circle(a.x,a.y,rad*1.36,a.flags&16?'#fbbf24':'#67e8f9',.78,Math.max(2,4/zoom));
   const bodyScale=own&&a.alive&&this.rewards?drawXPPulse(this.rewards,p,a,now,zoom):1;
   this.actorBody(this.paint.brGetEmojiSprite(a.emoji),a,a.x,a.y,rad*bodyScale,'actor-'+a.id,zoom,now,(a.flags&32?.42:1)*death,hitRatio*(hit?.squash||0));
   if(a.team)p.circle(a.x,a.y,rad,color,death,(this.teacher?3.25:4.75)/Math.max(.05,zoom));if(own&&a.team&&a.alive)p.circle(a.x,a.y,rad+9/zoom,'#fde047',1,1.5/zoom);
   if(!a.alive)continue;if(hitRatio)foreground.circle(a.x,a.y,rad*1.08,'#fff',hitRatio*hit.flash);
  }
  if(!this.teacher)for(const a of view.actors){
   if(!a.alive)continue;
   const l=this.actorLayouts.get(a.id);
   drawStudentHealth(this,foreground,a,zoom,now);
   if(l.nameVisible)this.name(a,l.name.x,l.name.y,zoom,a===self,l.nameSource);
   if(l.levelVisible)this.level(a,l.level.x,l.level.y,zoom,now);
   this.paint.brPaintReworkStatus(p,a.x,a.y,a.radius,zoom,a.rw,a.statusTick??view.renderTick,a.maxHp);
  }
  if(this.pixi&&self?.alive){
   const label=this.sprites.get('level-'+self.id);
   if(label?.drawStamp===this.drawStamp&&this.world.getChildIndex(label)<this.world.children.length-2)this.world.setChildIndex(label,this.world.children.length-1);
  }
  drawLegends(this,foreground,view,zoom);
  let gold=3,accents=this.session.roomMeta?.graphicsPreset==='low'?1:2;
  for(const fx of view.effects){
   if(fx.style==='farm-break'||fx.kind==='elimination')drawRewardContact(this,foreground,fx,pose,view.renderTick,w,h,now);
   // The existing damage rim and life-scoped poses own these contacts. Do
   // not play the original character's signature or fallback particles too.
   if(fx.style==='gauntlet-punch'&&gold>0&&fx.geometry?.confirmed&&fx.amount>0&&!fx.preview&&!this.session.reducedMotion){
    const source=this.timeline.frameActors.get(fx.sourceId),target=this.timeline.frameActors.get(fx.targetId);
    if(source?.alive&&target?.alive&&source.lifeSeq===fx.geometry.lifeSeq&&target.lifeSeq===fx.geometry.targetLife&&
       this.poses.impactLevel(fx,now,view.renderTick,FLASH_MS)){
     const angle=Math.atan2(fx.dy||0,fx.dx||0),scale=Math.max(6/zoom,Math.min(28,target.radius*.36));
     for(let i=-1;i<=1;i++){
      const dx=Math.cos(angle+i*.73),dy=Math.sin(angle+i*.73);
      foreground.line(fx.x+dx*scale*.35,fx.y+dy*scale*.35,fx.x+dx*scale*1.6,fx.y+dy*scale*1.6,
       i?'#ffc039':'#fff5ba',.95,2.5/zoom,'round');
     }
     gold--;
    }
   }
   if(fx.style==='gauntlet-wall'||fx.style==='gauntlet-punch'||fx.style==='shinra-burst')continue;
   const age=view.renderTick-(fx.displayTick??fx.tick),alpha=Math.max(0,1-age/Math.max(6,effectLife(fx)*.06));if(fx.style==='sniper-critical'&&age>=0&&age<=16)this.text('CRITICAL!',fx.x,fx.y-35,20,'#fde047','sniper-critical',true);const row=['',fx.kind,fx.x,fx.y,fx.dx,fx.dy,fx.size,fx.color,fx.amount,0,fx.style,0,fx.impactLevel,fx.geometry];
   // Reuse Timeline's current-life actor index; no per-frame map or actor scan.
   // Unknown or retired sources retain the original contact instead of guessing.
   const source=this.timeline.frameActors.get(fx.sourceId),signature=fx.kind==='hit'&&source&&source.lifeSeq===fx.geometry?.lifeSeq?signatureForHit(source.abilityId,fx.style,fx.geometry):null;
   if(signature&&fx.impactFrameMs){
    const sx=pose.screenX+(fx.x-this.cam.x)*zoom,sy=pose.screenY+(fx.y-this.cam.y)*zoom;
    if(accents&&!this.session.reducedMotion&&sx>=0&&sx<w&&sy>=0&&sy<h&&impactFrameActive(fx,now,view.renderTick)&&
       source.alive&&this.timeline.frameActors.get(fx.targetId)?.alive&&this.poses.impactLevel(fx,now,view.renderTick)){
     row[14]=true;accents--;
    }else fx.impactFrameMs=0; // skip, never queue an accent behind a busy frame
   }
   if(!legendsEffect(foreground,fx,alpha,zoom,source,this.timeline.frameActors.get(fx.targetId))&&!this.paint.brPaintAttack(foreground,row,alpha,zoom,signature)){if(this.pixi)drawFallback(this,foreground,fx,alpha,zoom);else this.canvasFx(this.ctx,row,age/0.06,effectLife(fx),zoom);}}
  if(this.teacher&&!this.pixi&&pose.lod!=='performance'&&!view.capture)hostEffects(this.ctx,view.hostEffects,'over');
  if(!view.capture&&view.ring){const ring={...view.ring,calibrated:true,running:!this.timeline.paused,stale:now-(this.timeline.samples.at(-1)?.at||now)>750};this.scene.boundary(foreground,ring,zoom);this.scene.preview(foreground,ring,zoom);if(self&&!this.teacher){const displaySelf={...self,row:{7:self.alive}};this.scene.self(foreground,displaySelf,ring,zoom);this.scene.ringHud(displaySelf,{_ring:ring},now);}}
  if(!this.teacher&&self?.alive)this.objectives.draw(map.captureMap,view.capture,this.cam,w,h,zoom,this.paint.brTeamKillColor);else this.objectives.hide();
  const ids=this.actorIds??=new Set();ids.clear();
  for(const a of view.actors){
   ids.add(a.id);
   drawEquipment(this,foreground,a,view,zoom);
  }
  for(const map of [this.tracks,this.deaths,this.hostTracks,this.legendMotions])for(const id of map.keys())if(!ids.has(id))map.delete(id);
  if(this.pixi){for(const [key,s]of this.sprites){
   if(s.drawStamp!==this.drawStamp)s.visible=false;
   let prefix;for(const p of actorPrefixes)if(key.startsWith(p)){prefix=p;break;}
   const label=prefix==='name-'||prefix==='host-info-name-'||prefix==='level-';
   if(prefix&&!(label?this.actorLayouts:ids).has(key.slice(prefix.length))||!s.visible&&(key.startsWith('rim-')||key==='combat-supply'||key.startsWith('legendary-')||key.startsWith('glove-')||key.startsWith('sand-')||key.startsWith('supply-buff-'))){
    s.destroy();this.sprites.delete(key);
   }
  }
   for(const [key,l]of this.labels){
    if(l.drawStamp!==this.drawStamp)l.visible=false;
    if(key.startsWith('host-name-')&&!ids.has(key.slice(10))){l.destroy();this.labels.delete(key);}
   }
  }
  for(const [id,entry]of this.hostInfoSources||[])if(!this.actorLayouts.has(id)){const t=this.textures.get(entry.source);if(t){t.destroy(true);this.textures.delete(entry.source);}this.hostInfoSources.delete(id);}
  releaseLegendaryArt(this,view);
  pruneHealthTrails(this,now);
  for(const [id,track]of this.tracks)if(!this.actorLayouts.has(id))this.paint.brLevelPose(track,0,0,now,false);
  if(this.session.killConfirm&&now>=this.session.killConfirm.until)this.session.killConfirm=null;
  const hit=this.session.killConfirm||this.session.hitConfirm;if(hit&&now<hit.until){const ratio=Math.min(1,(hit.until-now)/hit.duration),r=(hit.heavy?19:14)*(1+(1-ratio)*.35)/zoom,col=hit.elimination?'#fb7185':hit.heavy?'#fde047':'#fff';for(let i=0;i<4;i++){const a=Math.PI/4+i*Math.PI/2;foreground.line(this.cam.x+Math.cos(a)*r*.42,this.cam.y+Math.sin(a)*r*.42,this.cam.x+Math.cos(a)*r,this.cam.y+Math.sin(a)*r,col,Math.min(1,ratio*1.7),(hit.heavy?4:3)/zoom,'round');}if(hit.elimination&&this.rewards?.chip.hidden)this.text('K.O.',this.cam.x,this.cam.y+32/zoom,18/zoom,'#ffe4e6','ko');}
  if(!this.pixi)this.ctx.restore();this.staticFloor.outline(this,map,!!(view.capture&&map.boundary));
  screenEffects(this,view,pose,self,w,h,now);
  if(this.pixi){this.world.setChildIndex(this.fg,this.world.children.length-1);this.app.render();for(const [key,l]of this.labels)if(!l.visible&&(key.startsWith('fx-')||key.startsWith('drop-'))){l.destroy();this.labels.delete(key);}for(const [key,s]of this.sprites)if(!s.visible&&(key.startsWith('shot-')||key.startsWith('rw-'))){this.transientSprites.release(s);this.sprites.delete(key);}}
 }
}
