'use strict';
// localdive (Apache-2.0), voice/commands.py: Korean whole-request stop, clear,
// reset. Ported to Node and expanded polite forms. No spoken approvals.
const {clean}=require('./perception.cjs');
const stop=new Set('멈춰|멈춰요|멈춰줘|멈춰주세요|그만|그만해|그만해줘|취소|취소해|취소해줘|잠깐|잠깐만|기다려|정지|중지|중단|스톱|stop|cancel|정지해|정지해줘|하지마|중단해줘'.split('|'));
function fixed(text){
  const t=clean(text).replace(/^(?:제발|지금|바로)/u,'');
  if(stop.has(t))return 'stop';
  if(/^(?:클리어|화면정리해|화면지워|그림지워|표시지워|화살표지워)(?:줘|주세요)?$/.test(t))return 'clear';
  if(/^(?:처음부터|처음부터다시|처음부터다시시작해|새대화|새로운대화)$/.test(t))return 'reset';
  return null;
}
const blocked=/삭제|지우기|지워|비우기|폐기|종료|로그아웃|영구|취소|환불|등록|차단|초대|신고|해지|되돌리기|결제|구매|송금|입금|출금|충전|정산|출력|가입|인증|보안|로그인|비밀번호|비번|제출|주소록|탈퇴|업로드|게시|전송|보내|공유|동의|설치|승인|허용|서명|이체|발송|구독|초기화|주문|예약|확정|확인|실행|붙여넣|다운로드|delete|trash|discard|clearall|wipe|reset|quit|shutdown|logout|revoke|grant|buy|pay|submit|password|send|share|install|sign|allow|confirm|transfer|checkout|publish|download|remove|upload|agree|accept|order|subscribe|authorize|approve|login|powershell|terminal|터미널|명령프롬프트|2fa|otp/i;
function intent(raw){
  if(typeof raw!=='string'||raw.length>500)throw Error('요청을 500자 이내로 입력하세요.');
  const text=raw.normalize('NFC').trim();
  const control=fixed(text);if(control)return {kind:control};
  if(!text)throw Error('화면에서 찾을 이름을 말하거나 입력하세요.');
  const phrase=text.replace(/^(?:화면에서|화면에|여기서|저기있는|저기|지금)\s*/,'').replace(/[\s.!?？。]+$/u,'');
  const label=phrase.replace(/\s*(?:어디(?:에|야|예요|에요)?(?:\s*있(?:어요|어|지|나요|는지))?|위치|찾아|눌러|클릭|선택|보여|알려|가리켜|열어)(?:\s*(?:알려|해|줘|주세요|요|봐|줄래)){0,4}$/u,'').trim();
  let target=label||phrase;
  if(label&&label!==phrase){
    // Keep vowel-ending labels such as 플레이 and 와이파이 intact.
    target=label.replace(/(.{2,})(을|를|이|가|은|는)$/u,(all,base,suffix)=>{
      const code=base.charCodeAt(base.length-1)-0xac00;
      if(code<0||code>11171)return /[을를은는]/u.test(suffix)?base:all;
      return Boolean(code%28)===/[을이은]/u.test(suffix)?base:all;
    }).trim();
  }
  target=target.replace(/(.+?)\s*(?:버튼|메뉴|링크|탭)(?:을|를|이|가|은|는)?\s*$/u,'$1').replace(/^["'“‘]|["'”’]$/gu,'').trim();
  if(!clean(target))throw Error('버튼 이름을 함께 말해 주세요. 예를 들어 “설정 버튼 찾아줘”');
  return {kind:'find',text,target,risky:blocked.test(clean(text))||clean(target).length<2};
}
// Opendive workflows.ts adapted for transient, Korean-only sequences.
// A workflow never launches a program or supplies coordinates or arbitrary keys.
function requests(text,mode,provider,direct=false){
  const original=intent(text);
  if(original.kind!=='find'||provider!=='local')return [original];
  const chunks=original.text.replace(/(?:열고|누르고|눌러서|선택하고|클릭하고|클릭한\s*뒤|연\s*다음)\s+/gu,' 눌러줘 → ')
    .split(/\s*(?:→|->|그리고|그\s*다음에?|[;\n])\s*/u).filter(Boolean);
  // Without a deliberate action verb, direct mode only points.
  const guideOnly=r=>/어디|찾아|알려|보여|가리켜/.test(r.text)||
    (direct&&!/(?:눌러|클릭|선택|열어)(?:\s*(?:해|줘|주세요|요|봐|줄래)){0,4}[\s.!?？。]*$/u.test(r.text));
  if(chunks.length<=1){
    if(direct)original.guideOnly=guideOnly(original);
    return [original];
  }
  if(chunks.length>5)throw Error('한 번에 다섯 단계까지만 요청하세요.');
  const list=chunks.map(intent);
  if(list.some(r=>r.kind!=='find'))throw Error('중단이나 초기화는 별도로 요청하세요.');
  if(list.some(r=>r.risky))throw Error('민감한 단계가 포함되어 있습니다. 한 단계씩 직접 확인하세요.');
  const seen=new Set();
  for(const item of list){
    const key=clean(item.target);
    if(seen.has(key))throw Error('같은 위치를 반복하는 단계는 하나씩 확인하세요.');
    seen.add(key);
    item.guideOnly=mode==='guide'||guideOnly(item);
  }
  return list;
}
function allowAction(request,points,mode){
  return mode==='act'&&!request.guideOnly&&request.kind==='find'&&!request.risky&&points.length===1&&
    clean(points[0].label)===clean(request.target)&&!points[0].partial&&points[0].confidence>=.78&&points[0].confidence<=1&&points[0].origin!=='model'&&
    !blocked.test(clean(points[0].label))&&[points[0].x,points[0].y].every(n=>Number.isFinite(n)&&n>0&&n<1);
}
function objectSuffix(text){
  const last=text.trim().normalize('NFC').slice(-1);
  if(!/[가-힣]/u.test(last))return '을(를)';
  return (last.charCodeAt(0)-0xac00)%28?'을':'를';
}
module.exports={fixed,intent,allowAction,requests,objectSuffix};
