import {gauntletGuide,paintGuide} from './aim-guide.js';
import {hostDisplayRadius} from './host-layout.js';
import {gloveSource,supplyTypes} from './supplies.js';
import {LEGENDARY} from '../../../../packages/content/src/legendary-config.js';

function windup(actor,tick){
 const phaseTick=actor.rw?.frozen?actor.rw.sourceTick:(actor.statusTick??tick);
 const t=Math.max(0,Math.min(1,1-(actor.gauntlet.phaseEnd-phaseTick)/LEGENDARY.gauntlet.windup));
 return t*t*(3-2*t);
}

// Reuse the renderer's axial transform. These offsets never move the actor,
// its hit circle, HUD, or the origin used by the aim guide.
export function punchPose(renderer,actor,tick){
 const {phase,dx,dy}=actor.gauntlet;
 if(phase==='idle')return null;
 const dash=phase==='dash',pull=dash?0:windup(actor,tick);
 const pose=renderer.punchPose??={};
 pose.axisX=dash?-dy:dx;pose.axisY=dash?dx:dy;
 pose.x=-dx*actor.radius*.12*pull;pose.y=-dy*actor.radius*.12*pull;
 pose.squash=.16*pull;pose.smear=dash?1.25:0;
 return pose;
}

export function drawGauntlet(r,p,a,view,z){
 const g=a.gauntlet,tick=a.statusTick??view.effectTick;
 const radius=r.teacher?hostDisplayRadius(a.radius,z,innerWidth,innerHeight):a.radius;
 const gold=supplyTypes.gauntlet,remaining=Math.min(1,(g.end-tick)/gold.duration);
 const source=gloveSource(r),size=radius*.59,left='glove-left-'+a.id,right='glove-right-'+a.id;
 if(g.phase==='windup'){
  const guide=gauntletGuide(a,g.dx,g.dy,r.timeline.static,r.timeline.kernel,r.timeline.collisionWalls(view),view.actors);
  paintGuide(p,a,guide,z);
 }else if(g.phase==='dash'){
  p.line(a.x+g.dx*radius,a.y+g.dy*radius,a.x+g.dx*radius*2.1,a.y+g.dy*radius*2.1,gold.color,.92,2/z);
 }
 if(remaining>0){
  p.arc(a.x,a.y,radius*1.12,-Math.PI/2,-Math.PI/2+Math.PI*2*remaining,gold.color,.95,2/z);
  if(g.shield>0)p.arc(a.x,a.y,radius*1.25,-Math.PI/2,-Math.PI/2+Math.PI*2*Math.min(1,g.shield/100),'#38bdf8',.95,3/z);
 }
 if(g.phase==='idle'){
  r.image(source,a.x-radius*1.12,a.y+radius*.12,size,left,-.71);
  r.image(source,a.x+radius*1.12,a.y+radius*.12,size,right,.15);
 }else{
  const offset=radius*(g.phase==='dash'?1.57:1.24-.31*windup(a,tick));
  const rotation=Math.atan2(g.dy,g.dx)+Math.PI/2-.28;
  r.image(source,a.x-g.dx*radius,a.y-g.dy*radius,size,left,rotation);
  r.image(source,a.x+g.dx*offset,a.y+g.dy*offset,size*1.22,right,rotation);
 }
}
