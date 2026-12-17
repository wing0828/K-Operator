'use strict';
const $=id=>document.getElementById(id),api=window.ilmoa;
let callName='',agentDraft=false,advanceTimer;
function direct(){return mode==='act'&&$('provider').value==='local'&&$('direct').checked&&!agentDraft&&!live}
let mode='guide',generation=0,proposal,recording,erase,available,accepted=false,live;
function endLive(){
  if(!live)return;
  clearTimeout(live.deadline);clearTimeout(live.next);live=null;
  $('live').setAttribute('aria-pressed','false');$('live').textContent='연속 안내';
  $('liveState').hidden=true;
}
function startLive(){
  if(live)return stop();
  if(!available?.voice){message('음성 모델을 설치한 뒤 연속 안내를 시작하세요.','error');return}
  interrupt();
  mode='guide';$('provider').value='local';settings();
  live={used:0,deadline:setTimeout(()=>{stop();message('90초가 지나 연속 안내를 종료했습니다.')},90000)};
  $('live').setAttribute('aria-pressed','true');$('live').textContent='연속 안내 끄기';
  $('liveState').hidden=false;
  void microphone(true);
}
function queueNext(){
  if(!live)return;
  if(proposal||live.used>=5){
    endLive();$('detail').textContent+=' 연속 안내가 끝났습니다.';return;
  }
  const session=live;
  $('liveState').textContent='연속 안내 중 · 답변이 끝나면 다음 요청을 듣습니다. 중단은 Esc';
  const resume=()=>{
    if(session!==live)return;
    if(speechSynthesis.speaking||speechSynthesis.pending){live.next=setTimeout(resume,300);return}
    void microphone(true);
  };
  live.next=setTimeout(resume,$('source').value==='practice'?1000:4200);
}
function message(text,kind=''){
  $('message').textContent=text;
  $('message').className=kind;
  $('detail').textContent='';
}
function describe(error){
  return String(error?.message||error).replace(/^Error invoking remote method .*?: (?:Error: )?/,'');
}
function busy(on){$('run').disabled=on;$('ask').setAttribute('aria-busy',String(on))}
function clearImage(){
  clearTimeout(erase);
  $('closeup').hidden=true;$('closeup').removeAttribute('src');
  $('shot').hidden=true;$('shot').removeAttribute('src');$('pointer').replaceChildren();$('empty').hidden=false;
}
function revoke(){
  clearTimeout(advanceTimer);proposal=undefined;
  $('approve').hidden=true;
  $('route').hidden=true;$('route').replaceChildren();
}
function releaseAudio(){
  const mic=recording;
  recording=null;
  if(mic){
    clearTimeout(mic.timer);
    mic.stream?.getTracks().forEach(t=>t.stop());
    mic.node?.disconnect();mic.source?.disconnect();mic.ctx?.close().catch(()=>{});
  }
  $('audio').hidden=true;$('mic').classList.remove('active');
  $('mic').setAttribute('aria-pressed','false');
}
function interrupt(clear=true,continuous=false){
  if(!continuous)endLive();
  generation++;releaseAudio();revoke();busy(false);
  speechSynthesis.cancel();
  if(clear)clearImage();
  void api.cancel();
  return generation;
}
function stop(control){
  interrupt();
  $('direct').checked=false;
  if(control==='reset'){
    agentDraft=false;$('source').value='practice';$('provider').value='local';$('ask').value='문서함 찾아줘';
    $('ktext').value='';$('days').textContent='';$('speak').checked=false;
    mode='guide';
    $('ktext').dispatchEvent(new Event('input'));
  }
  settings();
  message(control==='reset'?'연습 화면으로 돌아왔습니다.':control==='clear'?'표시를 지웠습니다.':'중단했습니다. 바로 실행을 껐습니다.');
}
function read(text){
  if(!$('speak').checked)return;
  const ko=speechSynthesis.getVoices().find(v=>v.localService&&v.lang.toLowerCase().startsWith('ko'));
  if(!ko){
    $('detail').textContent+=' 한국어 읽기 음성을 기기에 설치해 주세요.';
    $('speak').checked=false;return;
  }
  const utterance=new SpeechSynthesisUtterance(text);
  utterance.voice=ko;utterance.lang=ko.lang;
  speechSynthesis.speak(utterance);
}
function settings(){
  const provider=$('provider').value,demo=$('source').value==='practice',ai=provider!=='local';
  const name=provider==='codex'?'Codex':'Ollama';
  if(ai)mode='guide';
  $('modelRow').hidden=provider!=='ollama';
  $('act').disabled=ai;
  if(mode!=='act')$('direct').checked=false;
  $('directBox').hidden=mode!=='act';
  $('live').hidden=mode==='act';
  $('directBox').title=demo?'연습 화면에서만 자동 진행합니다.':available?.os==='Windows'?'직접 요청한 클릭과 PC 카톡 전송을 추가 확인 없이 실행합니다.':'직접 요청한 클릭을 추가 확인 없이 실행합니다.';
  $('live').disabled=ai||mode==='act';
  for(const id of ['guide','act'])$(id).setAttribute('aria-pressed',String(mode===id));
  $('run').textContent=ai?'전송 전 확인 ↗':mode==='act'?(direct()?'바로 실행 ↗':'위치 확인 ↗'):'위치 찾기 ↗';
  $('viewTitle').textContent=$('source').selectedOptions[0].textContent;
  $('privacy').textContent=ai?'승인 시 '+name+'로 전송':'기기 안에서 처리';
  $('privacy').classList.toggle('remote',ai);
  $('lead').textContent=ai?'화면과 요청을 먼저 검토하세요. '+name+'에서 다음 단계를 안내합니다.':
    direct()?(demo?'연습만 진행합니다. “검색 열고 도움말 찾아줘”라고 말해 보세요.':
      available?.os==='Windows'?'바로 실행 중 · 클릭은 자동으로, PC 카톡은 3초 뒤 한 번 전송합니다.':'바로 실행 중 · 직접 요청한 클릭을 차례로 실행합니다.'):
    demo?mode==='act'?'바로 실행을 켜면 연습 화면에서 여러 단계를 한 번에 진행합니다.':'연습 화면에서 “문서함 찾아줘”라고 말해 보세요.':
    mode==='guide'?($('source').value==='portal'?'선택한 화면의 미리보기에 위치를 표시합니다.':'버튼 이름을 말하면 위치를 찾아 4초간 가리킵니다.'):available?.os==='Windows'?'바로 실행을 켜면 클릭과 PC 카톡 전송을 추가 확인 없이 진행합니다.':'바로 실행을 켜면 클릭을 추가 확인 없이 진행합니다.';
  message(demo?'연습 중에는 실제 화면이나 마우스를 사용하지 않습니다.':'요청할 때와 위치를 확인할 때 선택한 화면을 읽습니다. 민감한 창은 먼저 가려 주세요.');
}
function paint(result){
  clearImage();
  if(!result.png)return;
  const {width,height,points}=result;
  if(result.closeup){$('closeup').src=result.closeup;$('closeup').hidden=false}
  $('shot').src=result.png;$('shot').hidden=false;$('empty').hidden=true;
  $('pointer').setAttribute('viewBox',[0,0,width,height].join(' '));
  function draw(tag,attrs){
    const shape=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [key,value] of Object.entries(attrs))shape.setAttribute(key,String(value));
    $('pointer').appendChild(shape);
  }
  for(const p of points){
    draw('path',{d:p.path});
    draw('ellipse',{cx:p.x,cy:p.y,rx:p.rx,ry:p.ry});
  }
  if($('source').value!=='practice')erase=setTimeout(clearImage,60000);
}
function deliver(result,auto){
  busy(false);revoke();
  if(result.control)return stop(result.control);
  paint(result);message(result.message);
  if(result.steps){
    const {targets,index}=result.steps;
    $('route').hidden=false;
    for(const [i,label] of targets.entries()){
      const step=document.createElement('span');
      step.textContent=(i+1)+'  '+label;
      if(i===index)step.setAttribute('aria-current','step');
      $('route').appendChild(step);
    }
  }
  if(result.op){
    proposal={op:result.op,token:result.token};
    $('approve').textContent=result.op==='next'?'다음 위치 찾기':result.op==='send'?($('provider').value==='codex'?'Codex로 보내기':'Ollama로 보내기'):$('source').value==='practice'?'연습 버튼 클릭':'한 번 클릭';
    if(auto&&direct()&&result.op!=='send'){
      const current=proposal;
      busy(true);
      $('detail').textContent='바로 실행 중 · Esc로 중단할 수 있습니다.';
      advanceTimer=setTimeout(()=>{
        if(proposal===current&&direct())void advance(true);
      },result.op==='next'?250:650);
      return;
    }
    $('approve').hidden=false;
    $('detail').textContent=(result.prompt?'보낼 요청 · '+result.prompt+'  /  ':'')+(result.op==='next'?'다음 단계에서 화면을 새로 읽습니다.':'45초 안에 직접 승인하세요. Esc로 취소할 수 있습니다.');
  }
  read(result.message);
  queueNext();
}
function fail(error,g){
  if(g!==generation)return;
  interrupt();message(describe(error),'error');
}
async function run(continuous=false,voice=false){
  if(!accepted||document.querySelector('dialog[open]'))return;
  const auto=direct()&&!continuous;
  const draft=talkDraft($('ask').value,voice);
  if(draft){openComposer(draft,auto);agentDraft=false;return}
  const g=interrupt(true,continuous===true);
  const payload={text:$('ask').value,id:$('source').value,mode,direct:auto,provider:$('provider').value,model:$('model').value.trim()};
  busy(true);message(payload.provider!=='local'?'보낼 화면을 준비하고 있어요.':'버튼을 찾고 있어요.','busy');
  try{
    const result=await api.find(payload);
    if(g===generation)deliver(result,auto);
  }catch(error){fail(error,g)}
}
$('approve').onclick=()=>advance(false);
async function advance(auto){
  if(!proposal)return;
  const {op,token}=proposal,g=generation;
  revoke();busy(true);
  message(op==='next'?'새 화면에서 다음 위치를 찾고 있어요.':op==='send'?'화면에서 다음 단계를 확인하고 있어요.':'클릭하기 전에 화면을 다시 확인하고 있어요.','busy');
  try{
    const result=await (op==='next'?api.next(token):op==='send'?api.send(token):api.apply(token));
    if(g===generation)deliver(result,auto);
  }catch(error){fail(error,g)}
}
async function microphone(continuous=false){
  if(!accepted||document.querySelector('dialog[open]'))return;
  if(recording)return stop();
  const g=interrupt(continuous!==true,continuous===true);
  if(live)$('liveState').textContent='연속 안내 '+(live.used+1)+' / 5 · 마이크와 화면 인식 사용 · “멈춰” 또는 Esc로 종료';
  if(!available?.voice){endLive();message('로컬 한국어 음성 모델을 먼저 준비하세요. 설치 명령은 npm run voice 입니다.','error');return}
  const mic=recording={};
  $('mic').classList.add('active');$('mic').setAttribute('aria-pressed','true');
  message('마이크를 준비합니다. 한 문장만 말씀해 주세요.','busy');
  busy(true);
  try{
    if(!await api.listen()||g!==generation){if(g===generation)stop();return}
    const stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true,noiseSuppression:true},video:false});
    if(g!==generation){stream.getTracks().forEach(t=>t.stop());return}
    mic.stream=stream;
    const ctx=mic.ctx=new AudioContext({sampleRate:16000});
    await ctx.audioWorklet.addModule('mic.js');
    if(g!==generation)return;
    const gate=new VoiceGate(),samples=new Float32Array(480*490);
    let used=0;
    mic.node=new AudioWorkletNode(ctx,'ilmoa-mic');
    mic.source=ctx.createMediaStreamSource(stream);
    mic.node.port.onmessage=async({data})=>{
      if(g!==generation||mic!==recording)return;
      samples.set(data,used);used+=data.length;
      const state=gate.push(data);
      $('volume').value=state.level;
      if(!state.done)return;
      releaseAudio();
      if(!state.speech){endLive();busy(false);message('목소리를 듣지 못했습니다. 마이크를 다시 눌러 주세요.');return}
      message('기기에서 한국어를 인식하고 있어요.','busy');
      try{
        const result=await api.transcribe(samples.slice(0,used));
        if(g!==generation)return;
        await spoken(result);
      }catch(error){fail(error,g)}
    };
    mic.source.connect(mic.node);mic.node.connect(ctx.destination);
    await ctx.resume();
    if(g!==generation||mic!==recording)return;
    mic.timer=setTimeout(()=>fail(Error('마이크에서 소리를 받지 못해 녹음을 종료했습니다.'),g),16500);
    $('audio').hidden=false;message('듣고 있습니다. 멈추려면 Esc를 누르세요.','busy');
  }catch(error){
    fail(Error(error.name==='NotAllowedError'?'기기 설정에서 마이크 권한을 확인하세요.':'마이크를 시작하지 못했습니다. 입력 장치와 권한을 확인하세요.'),g);
  }
}
async function spoken({text,control}){
  if(control)return stop(control);
  // Prefer stopping over a screen lookup even if speech recognition missed the name.
  if(callName&&/(?:^|[\s,，])(?:멈춰(?:\s*줘|\s*주세요|요)?|중단(?:해\s*줘)?|스톱|stop)[.?!。！\s]*$/i.test(text))return stop();
  const command=callRequest(text,callName)??text;
  if(!command){
    endLive();busy(false);
    message(text?'마이크를 누르고 이름 뒤에 요청도 함께 말해 주세요.':'한 번 더 말해 주세요.');
    return;
  }
  agentDraft=false;$('ask').value=command;
  if(live)live.used++;
  await run(Boolean(live),true);
}
$('live').onclick=startLive;
$('mic').onclick=()=>microphone();
$('stop').onclick=()=>stop();
$('run').onclick=()=>run();
$('ask').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing&&!$('run').disabled)run()});
$('ask').oninput=e=>{if(e.isTrusted&&agentDraft){agentDraft=false;settings()}if(live||proposal||recording||$('run').disabled||!$('shot').hidden){interrupt();settings()}};
$('model').oninput=()=>{interrupt();settings()};
$('speak').onchange=()=>{if(!$('speak').checked)speechSynthesis.cancel();else read('한국어로 읽어 드릴게요.')};
$('direct').onchange=()=>{interrupt();settings()};
for(const key of ['source','provider'])$(key).onchange=()=>{interrupt();$('direct').checked=false;settings()};
for(const key of ['guide','act'])$(key).onclick=()=>{interrupt();mode=key;settings()};
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||!accepted||document.querySelector('dialog[open]'))return;
  e.preventDefault();stop();
});
api.command(key=>{
  if(!accepted)return;
  if(key==='stop'){if($('talk').open)$('talk').close();stop()}
  if(key==='mic')microphone();
  if(key==='expire'&&proposal){revoke();clearImage();message('승인 시간이 끝났습니다. 필요한 경우 다시 찾아 주세요.')}
});
$('terms').oncancel=e=>{if(!accepted)e.preventDefault()};
$('license').onclick=()=>{
  interrupt();settings();
  $('accept').textContent='닫기';$('licenseBox').open=true;$('terms').showModal();
};
$('accept').onclick=async()=>{
  if(accepted){$('terms').close();return}
  const {draft}=await api.agree();
  try{callName=localStorage.getItem('callName')||''}catch{callName=''}
  nameButton();
  accepted=true;$('terms').close();$('workspace').hidden=false;settings();
  const status=api.status();
  if(draft){
    agentDraft=true;$('ask').value=draft;
    message('다른 에이전트에서 받은 요청입니다. 내용을 확인한 뒤 화면을 선택하고 직접 시작하세요.');
  }else void run();
  const s=available=await status;
  for(const d of s.displays)$('source').add(new Option(d.name,d.id));
  $('os').textContent=s.os;
  $('models').textContent=[s.ocr?'한국어 OCR':'기본 OCR',s.voice?'음성 준비됨':'음성 모델 미설치',s.codex?'Codex 로그인됨':'Codex 미연결'].join(' · ');
  const mod=s.os==='macOS'?'⌘':'Ctrl';
  $('shortcuts').textContent=[s.hotkey?mod+'+Shift+Space 음성':'',s.stopkey?mod+'+Shift+Backspace 중단':'Esc 중단'].filter(Boolean).join(' · ');
};
function nameButton(){
  $('editName').textContent=callName?'호출명 · '+callName:'호출명 설정';
  $('editName').title=callName?'호출명 변경 · '+callName:'호출명 설정';
}
function nameExample(){
  const name=$('callName').value.trim().normalize('NFC');
  const valid=/^[가-힣a-z0-9 ]{0,24}$/i.test(name);
  const code=name.charCodeAt(name.length-1)-0xac00;
  const ending=code>=0&&code<=11171?(code%28?'아':'야'):'';
  $('nameExample').classList.toggle('error',!valid);
  $('nameExample').textContent=!valid?'한글, 영문, 숫자와 공백만 사용할 수 있어요.':
    name?'“'+name+ending+', 문서함 찾아줘”':'호출명 없이 “문서함 찾아줘”';
  $('clearName').disabled=!name;
  return valid?name:null;
}
$('editName').onclick=()=>{
  interrupt();settings();$('callName').value=callName;
  nameExample();$('nameDialog').showModal();$('callName').select();
};
$('callName').oninput=nameExample;
$('cancelName').onclick=()=>$('nameDialog').close();
$('clearName').onclick=()=>{$('callName').value='';nameExample();$('callName').focus()};
$('nameForm').onsubmit=e=>{
  e.preventDefault();
  const name=nameExample();
  if(name===null){$('callName').focus();return}
  try{
    if(name)localStorage.setItem('callName',name);else localStorage.removeItem('callName');
  }catch{
    $('nameExample').textContent='호출명을 저장하지 못했습니다. 기기의 저장 공간을 확인하세요.';return;
  }
  callName=name;nameButton();$('nameDialog').close();
  message(name?'호출명을 “'+name+'”로 저장했습니다. 마이크를 누르고 불러 보세요.':'호출명 없이 사용할 수 있습니다.');
};
$('tools').onclick=()=>{interrupt();settings();$('ktools').showModal();void localCalendar()};
$('closeTools').onclick=()=>$('ktools').close();
$('document').onclick=()=>{$('ktools').close();void api.document()};
$('ktext').oninput=async()=>{
  const text=$('ktext').value,c=await api.count(text);
  if(text!==$('ktext').value)return;
  $('counts').textContent=c.characters+'자 · 공백 제외 '+c.characters_without_whitespace+'자 · UTF-8 '+c.bytes_utf8+'B · 나이스 '+c.bytes_neis+'B';
};
$('month').value=new Intl.DateTimeFormat('sv-SE',{year:'numeric',month:'2-digit',timeZone:'Asia/Seoul'}).format(new Date());
async function localCalendar(){
  const month=$('month').value;
  $('days').textContent='';$('calendar').textContent='';
  if(!month||!$('month').validity.valid)return;
  const rows=await api.calendar(month);
  if(month!==$('month').value)return;
  $('calendar').textContent=rows?'기기 내 월력요항 참고용 · '+(rows.join(' / ')||'별도 공휴일 없음')+'\n일요일과 추후 지정일은 별도로 확인하세요.':'이 연도는 온라인 조회만 가능합니다.';
}
$('month').onchange=localCalendar;
$('holiday').onclick=async()=>{
  const month=$('month').value;
  $('holiday').disabled=true;$('days').textContent='조회 중입니다.';
  try{
    const days=await api.holidays(month);
    if($('month').value===month)$('days').textContent='온라인 조회 · '+(days.join(' / ')||'해당 월에 조회된 공휴일이 없습니다.');
  }catch(error){if($('month').value===month)$('days').textContent=describe(error)}
  finally{$('holiday').disabled=false}
};
speechSynthesis.getVoices();
$('terms').showModal();
api.license().then(text=>{$('licenseText').textContent=text});
