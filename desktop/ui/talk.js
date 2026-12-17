'use strict';
// Only a complete, explicit command can opt into the user's direct mode.
// Recognition guesses are for a draft only. Never autocorrect a name or message.
function talkDraft(raw,voice=false){
  let input=raw.normalize('NFC').trim();
  const explicit=/^(?:카카오\s*톡|카\s*톡)(?=[\s.,，:。]|에서\s|으로\s|에\s)/u.test(input);
  if(voice)input=input.replace(/^['"“‘][가-힣a-zA-Z0-9 ]{1,25}[아야]['"”’]\s+(?=['"“‘]?(?:하카\s*오|가까오|카카오|카카우|카)\s*톡)/u,'')
    .replace(/^['"“‘]?(?:하카\s*오|가까오|카카오|카카우|카)\s*톡['"”’]?/u,'카카오톡');
  const start=/^(?:카카오\s*톡|카\s*톡)(?:(?:으로|에서|에)(?=\s))?[\s.,:，。]*/u.exec(input);
  const body=input.slice(start?.[0].length||0);
  const action=/(?:(?:\s+이)?라(?:고|구)\s*)?((?:입력|작성|전송|발송|공유)(?:만)?\s*(?:해|하기)?|보내|적어|써|말해)\s*(줘요?|주세\s*요|줄래요?|주라|기)?[.!?。！？]*$/u.exec(body);
  if(!start&&!(voice&&/(?:방|빵)(?:에|의)\s/.test(body)&&/(?:입력|보내|전송|발송|공유)/.test(body)))return null;
  if(!action)return !body||/(?:메시지|메세지|보내|발송|입력해|전송|공유해|방에\s)/u.test(body)?{room:'',text:body,review:true}:null;
  // Attached 이라고 after a final consonant is a quotation marker, as in 안녕이라고.
  // An explicit boundary (같이 라고) or an inner quotation keeps the literal ending.
  let content=body.slice(0,action.index).trim();
  if(/^라[고구]/u.test(action[0])&&!/\s$/u.test(body.slice(0,action.index))&&content.endsWith('이')){
    const before=content.at(-2),code=content.charCodeAt(content.length-2)-0xac00;
    if(/["”’'!?。！？]/u.test(before)||(code>=0&&code<=11171&&code%28))content=content.slice(0,-1);
  }
  const match=/^["“‘'](.+?)["”’']\s*(?:채팅방|대화방|단톡방|방)?\s*(?:에게|한테|에|으로)\s*(.+)$/u.exec(content)||
    /^(.{1,80}?방)\s*(?:에|으로)\s*(.+)$/u.exec(content)||
    (voice&&/^(.{1,80}?(?:방|빵))의\s+(.+)$/u.exec(content))||
    /^(.{1,80}?)(?:한테|에게|에|으로)\s+(.+)$/u.exec(content);
  if(!match)return {room:'',text:content,review:true};
  const room=match[1].trim(),literal=match[2].trim();
  const text=literal.replace(/^["“‘']([\s\S]*)["”’']$/u,'$1');
  const send=/^(?:보내|(?:입력|전송|발송)\s*해)$/u.test(action[1])&&action[2]&&action[2]!=='기';
  const ambiguous=/(?:방[과와]|방하고|보내지|보내고|전송하지|(?:방에|에게|한테|그리고|랑)\s|[,，;→]|[“”‘’"'])/u.test(room)||
    (literal===text&&/(?:보내지|전송하지|하지\s*마|하지\s*말|말고|초안|취소|입력만|(?:여러|두|세|네|몇|\d+)\s*번|반복|일괄|예약|나중에\s*보내|다시\s*보내|방에\s|에게\s|한테\s|보내고|전송하고|입력하고|["“‘'”’])/u.test(text));
  const review=!explicit||!send||ambiguous||room.endsWith('빵')||/방의\s/.test(content)||
    (voice&&literal===text&&/(?:했으|됐으|왔으|갔으)$/u.test(text));
  return {room,text,review,share:action[1].startsWith('공유')};
}
function validTalk({room,text},method){
  if(!['pc','share','practice'].includes(method))throw Error('발송 방식을 다시 선택하세요.');
  if(typeof text!=='string'||!text.trim()||/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(text.replaceAll('\n','')))
    throw Error('보낼 글을 입력하고 숨은 제어 문자를 제거하세요.');
  const limit=method==='share'?200:1000;
  if(text.length>limit)throw Error('이 방식은 '+limit+'자까지 지원합니다. 긴 글은 직접 나눠 주세요.');
  if(method!=='share'&&(typeof room!=='string'||room!==room.trim()||!room||room.length>80||
    /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(room)||/^(?:카카오톡|KakaoTalk)$/i.test(room)))
    throw Error('채팅방 제목을 정확하게 입력하세요.');
}
if(typeof module!=='undefined')module.exports={talkDraft,validTalk};
