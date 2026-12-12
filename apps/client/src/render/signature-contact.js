// A replacement contact silhouette, not another effect layer or damage area.
// Uses the existing life-scoped confirmed hit, position, direction and lifetime.
// At most five existing painter primitives; no particles, textures or retained state.
export function paintSignatureContact(p,row,alpha,zoom,profile){
 const g=row[13];
 if(!profile||row[1]!=='hit'||g?.shape!=='contact'||!g.confirmed||g.periodic||!(row[8]>0)||!(alpha>0))return false;
 const z=Math.max(.18,zoom),level=Math.max(1,Math.min(4,Math.round(row[12]||1)));
 const size=Math.min(g.heavy?26:38,[0,10,18,28,38][level])/z;
 const x=row[2],y=row[3],n=Math.hypot(row[4]||0,row[5]||0)||1,dx=(row[4]||0)/n,dy=(row[5]||0)/n;
 const ux=dx||dy?dx:1,uy=dy,px=-uy,py=ux,angle=Math.atan2(uy,ux),a=alpha*alpha;
 const color=profile.color||row[7]||'#fff',width=Math.max(1.5,level*.8)/z;
 const motif=profile.contact||profile.impact;
 // The original partial-absorption cue remains cyan; full shields take the
 // original painter path and never become an HP contact or hurt animation.
 const c=g.absorbed>0?'#67e8f9':color;
 if(row[14]&&level>=3){
  // Replace the contact itself. Four primitives even for a full arena.
  const cut=motif==='soul-arc'||motif==='cut'||motif==='slash';
  const radius=size*(cut?.28:motif==='fist'?.53:.44);
  p.circle(x,y,radius,'#101526',a);
  p.circle(x,y,radius*.72,'#ffffff',a);
  if(cut){
   p.line(x-px*size-ux*size*.25,y-py*size-uy*size*.25,x+px*size+ux*size*.25,y+py*size+uy*size*.25,c,a,width);
   p.line(x-px*size*.62,y-py*size*.62,x+px*size*.62,y+py*size*.62,'#ffffff',a,width*.7);
  }else{
   p.arc(x,y,radius*1.45,angle-1.25,angle+1.25,c,a,width*1.2);
   p.arc(x,y,radius*1.26,angle+2.5,angle+3.78,c,a,width*.72);
  }
  return true;
 }
 switch(motif){
  case 'silver-cut': case 'cut': case 'slash':
   p.line(x-px*size*.68-ux*size*.20,y-py*size*.68-uy*size*.20,x+px*size*.68+ux*size*.20,y+py*size*.68+uy*size*.20,'#fff',a,width*1.2);
   p.line(x-px*size*.48-ux*size*.34,y-py*size*.48-uy*size*.34,x+px*size*.48-ux*size*.06,y+py*size*.48-uy*size*.06,c,a*.75,width);
   break;
  case 'needle':
   p.line(x-ux*size,y-uy*size,x+ux*size*.28,y+uy*size*.28,c,a,width);
   p.line(x-px*size*.35,y-py*size*.35,x+px*size*.35,y+py*size*.35,'#fff',a,width*.7);
   break;
  case 'soul-arc':
   p.arc(x-ux*size*.24,y-uy*size*.24,size*.65,angle-1.1,angle+1.1,c,a,width);
   p.line(x-px*size*.56,y-py*size*.56,x+px*size*.56+ux*size*.22,y+py*size*.56+uy*size*.22,'#fff',a*.9,width);
   break;
  case 'fist': case 'weight': case 'impact':
   p.arc(x-ux*size*.20,y-uy*size*.20,size*.62,angle-.95,angle+.95,c,a,width*1.8);
   p.line(x-ux*size*.8,y-uy*size*.8,x+ux*size*.2,y+uy*size*.2,'#fff',a,width*1.5);
   break;
  case 'mass':
   p.arc(x-ux*size*.16,y-uy*size*.16,size*.72,angle-1.15,angle+1.15,c,a,width*2);
   p.line(x-px*size*.48,y-py*size*.48,x+px*size*.48,y+py*size*.48,'#fff',a,width*1.6);
   break;
  case 'plow': case 'charge':
   p.line(x-px*size*.65,y-py*size*.65,x+px*size*.65,y+py*size*.65,c,a,width*1.9);
   p.line(x-ux*size*.8-px*size*.3,y-uy*size*.8-py*size*.3,x-px*size*.3,y-py*size*.3,'#fff',a,width);
   p.line(x-ux*size*.8+px*size*.3,y-uy*size*.8+py*size*.3,x+px*size*.3,y+py*size*.3,'#fff',a,width);
   break;
  case 'sight': case 'bullet':
   p.line(x-ux*size,y-uy*size,x+ux*size*.20,y+uy*size*.20,c,a,width);
   p.line(x-px*size*.26,y-py*size*.26,x+px*size*.26,y+py*size*.26,'#fff',a,width*.7);
   break;
  case 'barb':
   p.line(x-ux*size,y-uy*size,x,y,c,a,width);
   p.line(x-ux*size*.35-px*size*.35,y-uy*size*.35-py*size*.35,x,y,'#fff',a,width);
   p.line(x-ux*size*.35+px*size*.35,y-uy*size*.35+py*size*.35,x,y,'#fff',a,width);
   break;
  case 'spin': case 'rebound':{
   const turn=angle+(1-alpha)*(motif==='spin'?1.2:-.8),r=size*(.62-.20*(1-alpha));
   p.arc(x,y,r,turn-.8,turn+1.1,c,a,width*1.2);
   p.arc(x,y,r*.74,turn+2.3,turn+4.0,'#fff',a*.8,width);
   break;
  }
  case 'crystal':
   p.line(x-ux*size*.65,y-uy*size*.65,x+px*size*.32,y+py*size*.32,c,a,width);
   p.line(x+px*size*.32,y+py*size*.32,x+ux*size*.65,y+uy*size*.65,'#fff',a,width);
   p.line(x+ux*size*.65,y+uy*size*.65,x-px*size*.32,y-py*size*.32,c,a,width);
   p.line(x-px*size*.32,y-py*size*.32,x-ux*size*.65,y-uy*size*.65,'#fff',a,width);
   break;
  case 'bubble': case 'elastic':
   p.circle(x,y,size*(.4+.22*(1-alpha)),c,a,width);
   p.arc(x,y,size*.32,angle-2.7,angle-1.3,'#fff',a*.8,width);
   break;
  case 'rhythm':
   p.line(x-px*size*.6-ux*size*.18,y-py*size*.6-uy*size*.18,x+px*size*.6-ux*size*.18,y+py*size*.6-uy*size*.18,c,a,width);
   p.line(x-px*size*.3+ux*size*.18,y-py*size*.3+uy*size*.18,x+px*size*.3+ux*size*.18,y+py*size*.3+uy*size*.18,'#fff',a,width);
   break;
  case 'flare': case 'burst': case 'explosion':
   p.arc(x,y,size*(.35+.35*(1-alpha)),angle-1.35,angle+1.35,c,a,width*1.5);
   p.arc(x,y,size*.33,angle+1.8,angle+4.5,'#fff',a*.8,width);
   break;
  case 'arcane': case 'energy': case 'support':
   p.arc(x,y,size*.55,angle-.9,angle+1.1,c,a,width);
   p.arc(x,y,size*.38,angle+2.2,angle+4.1,'#fff',a*.8,width);
   break;
  default:return false;
 }
 p.circle(x,y,Math.min(3.5/z,size*.18),'#fff',a*.7);
 return true;
}
