'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {talkDraft,validTalk}=require('../ui/talk.js');
const {sendTalk}=require('../lib/talk.cjs');
const {sharePage,openShare}=require('../lib/kakao-share.cjs');
const {callRequest}=require('../ui/speech.js');
const {allowAction,intent,requests}=require('../lib/language.cjs');
const {get}=require('node:http'),{once}=require('node:events'),{text}=require('node:stream/consumers');
const draft={room:'친구모임방',text:'오늘뭐해?',method:'pc'};
const share={text:'오늘 뭐 해?\n좋은 날 🌿',key:'a'.repeat(32),link:'https://example.org/hello'};
const signal=new AbortController().signal;

test('Korean talk requests preserve both the actual name and dictated punctuation',()=>{
  for(const [raw,room,text] of [
    ['카카오톡 친구모임방에 오늘뭐해? 라고입력해줘','친구모임방','오늘뭐해?'],
    ['카톡 친구 모임방에 “오늘 뭐 해?”라고 보내 줘','친구 모임방','오늘 뭐 해?'],
    ['카카오톡 "친구모임" 방에 “오늘뭐해?”라고 입력해 줘','친구모임','오늘뭐해?'],
    ['카톡 엄마한테 도착했어 라고 보내줘','엄마','도착했어'],
    ['카카오톡 친구모임방에 오늘 뭐 해?라고 입력해 주세요.','친구모임방','오늘 뭐 해?'],
    ['카톡 가족방에 안녕이라고 보내줘','가족방','안녕'],
    ['카톡 가족방에 같이 라고 보내줘','가족방','같이'],
    ['카톡 가족방에 “같이”라고 보내줘','가족방','같이'],
    ['카톡 가족방에 "금요일"이라고 보내 줘','가족방','금요일'],
    ['카톡 가족방에 저녁 먹었어? 보내줘','가족방','저녁 먹었어?'],
    ['카카오톡 가족방에 “보내지 말고 기다려”라고 입력해줘','가족방','보내지 말고 기다려'],
    ['카톡 운동방에 “그리고 멈춰”라고 보내줘','운동방','그리고 멈춰'],
    ['카톡 산책방에 “내일 세 시에 보자!”라고 보내줘','산책방','내일 세 시에 보자!']
  ]){
    const value=talkDraft(raw);
    assert.equal(value.room,room,raw);assert.equal(value.text,text,raw);
    assert.equal(value.review,false,raw);
  }
  assert.equal(talkDraft('카톡 친구모임방에 같이 라고 보내줘').text,'같이');
  assert.equal(talkDraft('카톡 가족방에 "안녕"이라고 보내줘').text,'안녕');
  assert.equal(talkDraft('카톡 가족방에 오늘 같이 가자라고 공유해줘').share,true);
  assert.equal(talkDraft(callRequest('보리야, 카톡 가족방에 봐요 라고 보내줘','보리'),true).room,'가족방');
  assert.ok(talkDraft('하카오 톡 친구 모임방의 오늘 뭐해라고 입력해줘.',true).review);
  assert.ok(talkDraft('가족 방에 도착했으라고 보내줘.',true).review);
  for(const plain of ['문서함 찾아줘','설정 열고 검색 눌러줘','카카오톡을 열어줘','카톡 설정 버튼 찾아 줘','멈춰','친구모임방에 오늘뭐해? 라고 입력해줘'])
    assert.equal(talkDraft(plain),null,plain);
  assert.ok(!talkDraft('카톡 보내줘').room);
  assert.equal(talkDraft('카카오톡. 친구모임방에 오늘 뭐 해? 라고 입력해줘.',true).room,'친구모임방');
  assert.ok(talkDraft('하카 오톡에서 친구 모임빵의 오늘 뭐해? 라고 입력해줘',true).review);
  assert.equal(allowAction(intent('카톡 전송'),[{label:'전송',x:.5,y:.5,confidence:1}],'act'),false);
});
test('invalid, empty, oversized, reserved and misleading values fail before opening anything',async()=>{
  for(const invalid of [{room:''},{room:'카카오톡'},{room:'KakaoTalk'},{room:'a'.repeat(81)},{room:'  '},{room:'\ntest'},{room:'abc\u202Edef'},
    {text:' '},{text:'x'.repeat(1001)},{text:'\0'},{text:'x\u202e'},{text:0},{method:'send'}]){
    let calls=0;
    await assert.rejects(sendTalk({...draft,...invalid},signal,()=>calls++));assert.equal(calls,0);
  }
  assert.throws(()=>validTalk({text:'가'.repeat(201)},'share'));
  assert.doesNotThrow(()=>validTalk({text:'가'.repeat(200)},'share'));
});
test('uncertain speech, requests to draft only, and ambiguous recipients do not authorize direct sending',()=>{
  for(const sentence of [
    '카톡 가족방에 안녕이라고 두 번 보내줘','카톡 가족방에 안녕이라고 2번 보내줘',
    '카톡 가족방에 새벽 2시에 안녕이라고 예약 전송해줘','카톡 가족방에 오늘 안녕이라고 반복 전송해 줘',
    '카톡 친구모임방에 오늘뭐해? 라고 입력만 해줘','카톡 친구모임방에 오늘뭐해? 라고 작성해 줘',
    '카톡 친구모임방에 오늘뭐해? 라고 입력해줘 보내지 마','카톡 가족방에 보내지 말고 입력해줘',
    '카톡 가족방과 회사방에 도착했어 라고 보내줘','카톡 친구방에 오늘 뭐 해? 보내고 회사방에 안녕 보내줘',
    '카톡 가족방에 안녕 공유해줘','카톡 가족방에 잘 도착했으라고 보내줘','카톡 엄마랑 아빠한테 안녕 보내줘',
    '카톡 영희한테 도착 전송','하카오 톡 친구 모임방에 오늘 뭐 해? 라고 입력해줘.',
    '카톡 친구모임방의 오늘 뭐해?라고 입력해 줘','친구 모임방에 오늘뭐해? 라고 보내줘'
  ])assert.equal(talkDraft(sentence,true)?.review,true,sentence);
  assert.equal(talkDraft('카카오톡 가족방에 내일 아침 9시에 만나자라고 보내줘.',true).review,false);
});
test('one direct request starts a single operation and never retries ambiguous failures',async()=>{
  const calls=[];
  const result=await sendTalk(draft,signal,async r=>{calls.push(r);return {cleared:true}});
  assert.equal(calls.length,1);assert.equal(calls[0].room,draft.room);assert.equal(calls[0].text,draft.text);
  assert.ok(calls[0].expires-Date.now()<=12000);
  assert.match(result,/도착 여부/);
  let count=0;
  await assert.rejects(sendTalk(draft,AbortSignal.abort(),()=>count++));
  assert.equal(count,0);
  await assert.rejects(sendTalk(draft,signal,async()=>{count++;throw Error('unknown')}),/unknown/);
  assert.equal(count,1);
  assert.match(await sendTalk(draft,signal,async()=>({cleared:false})),/재시도하지/);
});
test('local direct actions require explicit action verbs and still respect the click guard',()=>{
  const allowed=s=>requests(s,'act','local',true).map(r=>allowAction(r,[{label:r.target,x:.5,y:.5,confidence:.99}],'act'));
  assert.deepEqual(allowed('검색 열고 도움말 찾아줘'),[true,false]);
  assert.deepEqual(allowed('설정 열고 도움말 눌러줘'),[true,true]);
  for(const text of ['검색','검색 찾아줘','전송 눌러줘','보내기 클릭해줘','삭제 눌러줘','결제 선택해줘','도움말 어디 있어?','저장 누르지 마'])
    assert.deepEqual(allowed(text),[false],text);
});
test('practice never reaches a real desktop, official sharing never auto-selects a room',async()=>{
  const deny=()=>assert.fail('unexpected external action');
  assert.match(await sendTalk({...draft,method:'practice'},signal,deny),/연습/);
  await assert.rejects(sendTalk({...draft,method:'share'},signal,deny));
  const page=sharePage({...share,room:'private-room',text:'</script><img src=x onerror=alert(1)>'});
  assert.doesNotMatch(page.html,/private-room|<img|onload="|<script>alert/);
  assert.match(page.html,/Kakao\.Share\.sendDefault\(payload\)/);
  assert.match(page.policy,/frame-ancestors 'none'/);
  for(const invalid of [{key:'malformed'},{link:'javascript:alert(0)'},{link:'http://not-encrypted'},{link:'https://a:b@example.org'}])
    assert.throws(()=>sharePage({...share,...invalid}));
});
async function readLocal(url,host='localhost:4000'){
  const req=get({hostname:'127.0.0.1',port:4000,path:new URL(url).pathname,headers:{host,Connection:'close'}});
  const [res]=await once(req,'response');
  return {body:await text(res),status:res.statusCode,headers:res.headers};
}
test('browser handoff is local, random, bound to Host and consumable only once',async()=>{
  const controller=new AbortController();
  let address;
  try{
    await openShare(share,async url=>{address=url},controller.signal);
    assert.match(address,/^http:\/\/localhost:4000\/[0-9a-f]{48}$/);
    assert.equal((await readLocal(address,'outside.example')).status,404);
    assert.equal((await readLocal(address+'bad')).status,404);
    const result=await readLocal(address);
    assert.equal(result.status,200);assert.equal(result.headers['cache-control'],'no-store');
    assert.ok(result.body.includes(JSON.stringify(share.text)));
    const replay=await readLocal(address).catch(()=>({status:0}));
    assert.notEqual(replay.status,200);
  }finally{controller.abort()}
});
