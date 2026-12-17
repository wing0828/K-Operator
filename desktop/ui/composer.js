'use strict';
let talkMethod='practice',talkBusy=false,countdown;
const methods=[...document.querySelectorAll('#talkMethods button')];
function talkMessage(line,error=false){
  $('talkStatus').textContent=line;
  $('talkStatus').classList.toggle('error',error);
}
function canUseTalk(){
  return mode==='act'&&$('provider').value==='local'&&$('source').value!=='practice';
}
function talkInputs(){
  const share=talkMethod==='share',pc=talkMethod==='pc',blocked=talkMethod!=='practice'&&!canUseTalk();
  methods[0].title=available?.os==='Windows'?'Windows 카카오톡 별도 채팅창':'PC 카톡 연결은 Windows용입니다.';
  for(const b of methods){
    b.setAttribute('aria-pressed',String(b.dataset.method===talkMethod));
    b.disabled=talkBusy||(b.dataset.method==='pc'&&available?.os!=='Windows');
  }
  $('roomBox').hidden=share;
  $('shareSetup').hidden=!share;
  $('talkSize').textContent=$('talkText').value.length+' / '+(share?200:1000);
  $('talkHint').textContent=blocked?'실제 전송은 기본 화면과 로컬 인식, 해줘를 선택한 뒤 사용할 수 있습니다.':
    share?'브라우저에서 친구나 채팅방을 직접 고르세요. 글과 웹 링크가 공유 카드에 표시됩니다.':
    pc?'창 제목이 일치하는 방을 찾습니다. 방을 열면 읽음으로 표시될 수 있습니다. 카톡의 Enter 전송 설정이 필요합니다.':
    '가상 채팅방에서 연습합니다. 실제 카톡을 열거나 메시지를 보내지 않습니다.';
  $('talkGo').textContent=talkBusy?'처리 중…':share?'공유 화면 열기 ↗':pc?'방 열고 한 번 보내기':'연습으로 한 번 보내기';
  $('talkGo').disabled=talkBusy||blocked;
  $('talkGo').hidden=Boolean(countdown);
  $('talk').toggleAttribute('data-pending',Boolean(countdown));
  $('talkBack').textContent=countdown?'전송 취소 · Esc':'취소';
  for(const id of ['talkRoom','talkText','shareKey','shareLink'])$(id).readOnly=talkBusy;
}
function openComposer(draft={},auto=false){
  interrupt();settings();
  talkMethod=canUseTalk()?(draft.share||available?.os!=='Windows'?'share':'pc'):'practice';
  $('talkRoom').value=draft.room||'';
  $('talkText').value=draft.text||'';
  if(draft.room||draft.text)$('ask').value='';
  $('shareSetup').open=!$('shareKey').value||!$('shareLink').value;
  talkMessage(draft.review?'바로 보내지 않았습니다. 채팅방과 보낼 글을 확인하세요.':'',!!draft.review);
  talkInputs();$('talk').showModal();
  if(auto&&!draft.review&&draft.room&&draft.text&&talkMethod!=='share'){
    try{validTalk(draft,talkMethod)}catch(error){talkMessage(error.message,true);return}
    const limit=Date.now()+3000;
    talkBusy=true;
    let shown=0;
    const tick=()=>{
      const left=limit-Date.now();
      if(left<=0){
        clearInterval(countdown);countdown=null;talkBusy=false;
        if(left < -1000||!direct()||!$('talk').open||$('talkRoom').value!==draft.room||$('talkText').value!==draft.text){
          talkInputs();talkMessage('대기가 끝나 전송을 취소했습니다.',true);return;
        }
        talkInputs();void talkAction(true);return;
      }
      const seconds=Math.ceil(left/1000);
      if(seconds===shown)return;
      shown=seconds;
      talkMessage(seconds+'초 뒤 '+(talkMethod==='pc'?'위 채팅방에 한 번 보냅니다.':'연습 전송을 진행합니다.')+' Esc로 취소할 수 있어요.');
    };
    countdown=setInterval(tick,100);
    tick();talkInputs();$('talkBack').focus();
  }
}
async function talkAction(auto=false){
  if(talkBusy||!$('talk').open||$('talkGo').disabled)return;
  const g=generation,method=talkMethod;
  const data={method,mode,id:$('source').value,provider:$('provider').value,
    room:$('talkRoom').value.trim().normalize('NFC'),text:$('talkText').value};
  try{
    validTalk(data,method);
    talkBusy=true;talkInputs();
    if(method==='share'){
      const key=$('shareKey').value.trim(),link=$('shareLink').value.trim();
      if(!key||!link){$('shareSetup').open=true;throw Error('공유 설정에 JavaScript 키와 등록 링크를 입력하세요.')}
      await api.talkShare({...data,room:undefined,key,link});
      if(g===generation)talkMessage('브라우저에서 글을 확인하고 대상을 선택하세요. 아직 전송 결과는 확인되지 않았습니다.');
      return;
    }
    talkMessage(method==='pc'?'채팅방을 찾고 있습니다. 마우스와 키보드를 잠시 놓아 주세요.':'가상 채팅방에서 연습합니다.');
    const result=await api.talkSend(data);
    if(g!==generation||!$('talk').open)return;
    if(auto){$('talk').close();message(result);return}
    talkMessage(result);
    $('talkText').value='';
  }catch(error){
    if(g===generation)talkMessage(describe(error),true);
  }finally{
    if(g===generation){talkBusy=false;talkInputs()}
  }
}
function closeComposer(){
  clearInterval(countdown);countdown=null;
  if(talkBusy){
    void api.cancel();
    message(talkMethod==='pc'&&!$('talkGo').hidden?
      '중단했습니다. 이미 전송 키를 눌렀을 수 있습니다. 카톡에서 직접 확인하세요.':'전송을 취소했습니다.');
  }
  talkBusy=false;generation++;
  $('talkText').value='';$('talkRoom').value='';
}
$('talkButton').onclick=()=>openComposer();
$('talkClose').onclick=$('talkBack').onclick=()=>$('talk').close();
$('talk').onclose=closeComposer;
window.addEventListener('blur',()=>{if(countdown)$('talk').close()});
$('talkGo').onclick=()=>talkAction();
for(const b of methods)b.onclick=()=>{talkMethod=b.dataset.method;talkMessage('');talkInputs()};
for(const id of ['talkText','talkRoom','shareLink','shareKey'])$(id).oninput=()=>{
  if(!talkBusy){talkMessage('');talkInputs()}
};
