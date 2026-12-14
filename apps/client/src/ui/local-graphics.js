const names={low:'저사양',balanced:'균형',high:'고품질'};
const get=id=>document.getElementById(id);
export function effectivePreset(room,local){
 return room.self.role==='student'&&local==='low'?'low':room.config.graphicsPreset;
}
export function localGraphics(ui){
 const r=ui.renderer,choice=get('br-local-quality'),backend=get('br-local-backend');
 const forced=new URLSearchParams(location.search).get('renderer');
 for(const control of [choice,backend]){
  try{const value=localStorage.getItem(control.id);if([...control.options].some(o=>o.value===value))control.value=value;}catch{}
  control.onchange=()=>{
   if(ui.room?.phase!=='LOBBY'||ui.room.countdown)return;
   try{localStorage.setItem(control.id,control.value);}catch{}
   sync(ui.room);
  };
 }
 const report=()=>{
  if(!ui.room)return;
  const text=names[r.session.roomMeta.graphicsPreset]+' · '+(!r.renderReady?'준비 중':r.pixi?'Pixi':'Canvas');
  for(const id of ['br-local-status','br-host-status']){
   const node=get(id);if(node.textContent!==text)node.textContent=text;
  }
 };
 r.onBackendChange=report;
 function sync(room){
  const preset=effectivePreset(room,choice.value);
  r.session.roomMeta.graphicsPreset=preset;
  const eligible=room.phase==='LOBBY'&&!room.countdown;
  choice.disabled=!eligible;
  backend.disabled=!eligible||forced==='canvas'||forced==='pixi';
  const requested=room.self.role==='student'?backend.value:'auto';
  const target=['canvas','pixi'].includes(forced)?forced:requested==='auto'?(preset==='low'?'canvas':'pixi'):requested;
  if(eligible)r.selectBackend(target);
  if(r.appliedQuality!==preset){r.appliedQuality=preset;r.resize();}
  report();
 }
 r.ready.then(report);
 return sync;
}
