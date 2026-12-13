import {manifest} from '../../../../packages/content/src/manifest.js';

// A fresh teacher tab receives room settings, never the stored answer bank.
// Leave quizText absent until the teacher deliberately picks another bank.
export function restoreQuizLobby(config,element,{settingsOnly=false}={}){
 for(const [id,key] of [['br-mode','mode'],['br-team-count','teamCount'],['br-match-seconds','matchSeconds'],
   ['br-quiz-seconds','quizSeconds'],['br-graphics-preset','graphicsPreset'],['br-draw-rule','drawRule']]){
  element(id).value=String(config[key]);
 }
 element('br-map').value=config.mapIndex===-1?'random':String(config.mapIndex);
 if(settingsOnly)return;
 const bank=element('br-question-bank');
 bank.value='';
 bank.placeholder='이 방에 저장된 퀴즈를 유지합니다. 교체하려면 새 문제를 입력하세요.';
 element('br-quiz-file-status').textContent='이 방에 저장된 퀴즈를 사용합니다.';
 element('br-quiz-preview').replaceChildren();
}

export function quizRerolls(score,{mode,rerollEvery},cap){
 const earned=Math.floor(score/rerollEvery);
 return remainingRerolls(earned,{mode},cap);
}
export function remainingRerolls(earned,{mode},cap){
 return ['team-capture','team-respawn'].includes(mode)?Math.min(cap,earned)+'/'+cap:String(earned);
}

const toText=rows=>rows.map(q=>q.join(' | ')).join('\n');
const settings=['br-mode','br-draw-rule','br-team-count','br-map','br-match-seconds','br-quiz-seconds','br-graphics-preset'];

// A lobby owns at most one pending quiz transaction. Never retain its answer
// bank outside the teacher editor or put a recovered bank on the wire.
export class QuizLobby {
 constructor(ui,get){
  this.ui=ui;this.get=get;
  const file=get('br-quiz-file'),bank=this.bank=get('br-question-bank');
  this.status=get('br-quiz-file-status');
  this.defaultBank();
  get('br-start-quiz').onclick=()=>this.submit('start');
  get('br-quiz-default').onclick=()=>this.submit('default');
  file.onchange=()=>{const f=file.files[0];file.value='';if(f)this.submit('file',f);};
  bank.oninput=()=>{
   this.dirty=true;
   ui.original.quizImport(ui.original.validateQuiz(bank.value),'직접 편집',false);
   this.status.textContent='저장 전 초안 · '+this.status.textContent;
  };
  for(const id of settings)get(id).onchange=()=>{
   ui.modeControls();
   if(this.available())ui.run(()=>ui.net.command('CONFIGURE',ui.config()));
  };
 }
 defaultBank(){
  this.bank.value=toText(manifest.questions);this.dirty=false;
  this.ui.original.quizImport({questions:manifest.questions,errors:[]},'',true);
 }
 sync(room,restored){
  const {net}=this.ui,scope=net.scope;
  if(room.self.role!=='host'||room.id!==scope.roomInstanceId||room.matchId!==scope.matchId)return;
  const same=this.room===room.id;
  if(same&&this.epoch===scope.connectionEpoch&&this.match===room.matchId)return;
  const recover=restored||net.restoring||scope.connectionEpoch>1;
  const unknown=this.unknown||this.pending?.writing;
  const keep=same&&!unknown;
  this.room=room.id;this.epoch=scope.connectionEpoch;this.match=room.matchId;
  this.pending=null;this.unknown=false;
  restoreQuizLobby(room.config,this.get,{settingsOnly:keep});
  if(!keep){
   this.dirty=false;
   if(!same&&!recover)this.defaultBank();
   else this.status.className='br-file-status';
  }
  this.ui.modeControls();
 }
 available(){
  const {room,net}=this.ui;
  return !this.pending&&!net.restoring&&room?.phase==='LOBBY'&&!room.countdown&&room.self.role==='host'&&
   this.room===net.scope.roomInstanceId&&this.epoch===net.scope.connectionEpoch&&this.match===net.scope.matchId;
 }
 refresh(){
  const locked=!this.available();
  for(const id of ['br-start-quiz','br-quiz-default','br-quiz-file','br-question-bank'])this.get(id).disabled=locked;
  if(!locked&&this.ui.room.players.filter(p=>p.connected).length<2)this.get('br-start-quiz').disabled=true;
  for(const id of settings)this.get(id).disabled=locked;
  if(!locked)this.ui.modeControls();
 }
 disconnected(){
  if(this.pending?.writing)this.unknown=true;
  if(this.pending&&!this.unknown)this.status.textContent=this.pending.old;
  this.pending=null;this.refresh();
 }
 submit(type,file){
  if(!this.available())return;
  const {ui,bank,status}=this,start=type==='start',defaults=type==='default';
  if(start){ui.audio.prime();ui.audio.controller.ensure();}
  const op=this.pending={},current=()=>this.pending===op&&this.room===ui.net.scope.roomInstanceId&&
   this.epoch===ui.net.scope.connectionEpoch&&this.match===ui.net.scope.matchId&&!ui.net.restoring;
  const old=op.old=status.textContent;
  this.refresh();
  ui.run(async()=>{
   try{
    const payload=start?ui.config():{};
    let parsed;
    if(defaults)payload.quizText=toText(manifest.questions);
    if(file||start&&this.dirty){
     const error=file&&(!/\.txt$/i.test(file.name)?'TXT 파일만 업로드할 수 있습니다.':
       file.size>200000?'문제 파일은 200 KB 이하여야 합니다.':'');
     if(file)status.textContent='문제 파일을 확인하고 있습니다.';
     const raw=error?'':file?await file.text():bank.value;
     if(!current())return;
     parsed=error?{questions:[],errors:[{line:0,message:error}]}:ui.original.validateQuiz(raw);
     if(!parsed.questions.length||!file&&parsed.errors.length){
      ui.original.quizImport(parsed,file?.name||'직접 편집',false);
      status.textContent+=' · 저장하지 않았습니다.';
      return;
     }
     payload.quizText=toText(parsed.questions);
    }
    op.writing=Object.hasOwn(payload,'quizText');
    if(op.writing)status.textContent='퀴즈를 저장하고 있습니다.';
    await ui.net.command('CONFIGURE',payload);
    if(!current())return;
    if(op.writing){
     op.writing=false;this.dirty=false;
     if(defaults)this.defaultBank();
     else {bank.value=payload.quizText;ui.original.quizImport(parsed,file?.name||'직접 편집',false);}
     status.textContent+=' · 저장 완료';
    }
    if(start)await ui.net.command('START_QUIZ');
   }catch(err){
    if(!current())return;
    if(op.writing||file){
     status.className='br-file-status error';
     status.textContent=err.message.includes('QUIZ_TEXT_TOO_LONG')
      ?'저장 확인 실패 · 각 칸을 1,000자 이내로 작성하세요. 기존 단어장을 유지합니다.'
      :'저장 확인 실패 · 연결과 문제 형식을 확인하세요.';
    }
    if(op.writing&&err.message.includes('응답을 확인')){
     this.unknown=true;
     ui.net.ws?.close(4007,'REFRESH_QUIZ');
    }
    throw err;
   }finally{
    if(this.pending===op){this.pending=null;this.refresh();}
   }
  });
 }
}
