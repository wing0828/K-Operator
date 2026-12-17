'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fixed,intent,allowAction,requests,objectSuffix}=require('../lib/language.cjs');
const {clean,grid,changedCells,stable,candidates,coalesce,mark}=require('../lib/perception.cjs');
const {newPlan,act,pointForDisplay,platformInfo}=require('../lib/guard.cjs');
const {validate}=require('../lib/codex.cjs');
const {decode,regions}=require('../lib/paddle.cjs');
const {counts}=require('../lib/count.cjs');
const {monthOf,days,offline}=require('../lib/holidays.cjs');
const {VoiceGate,callRequest}=require('../ui/speech.js');
const point={x:.5,y:.4,label:'문서함',confidence:.98};
function screen(id='desk'){
  const f={id,width:512,height:320,pixels:Buffer.alloc(512*320*4)};
  return {...f,grid:grid(f)};
}
const word=(text,left,top=16,confidence=.99)=>({text,confidence,rect:{left,right:left+18,top,bottom:top+18}});
test('Korean variants and English labels',()=>{
  for(const [request,label] of [
    ['설정 버튼 찾아줘.','설정'],['문서함 열어 줘','문서함'],['여기서 도움말은 어디 있어요?','도움말'],
    ['설정을 눌러 줘','설정'],['화면에서 새로운 문서 버튼을 찾아 주세요','새로운 문서'],
    ['검색 클릭해줘','검색'],['다음을 선택해 주세요','다음'],['Help 메뉴 알려줘','Help'],['설정 어디야?','설정'],
    ['카카오톡을 열어줘','카카오톡'],['플레이 찾아줘','플레이'],['와이파이 버튼 어디 있어?','와이파이']
  ])assert.equal(intent(request).target,label,request);
  assert.equal(objectSuffix('설정'),'을');assert.equal(objectSuffix('메뉴'),'를');
  assert.equal(intent('검색 눌러'+'해줘'.repeat(200)+'x').kind,'find');
  assert.equal(clean('오 픈!'.normalize('NFD')),'오픈');
  assert.throws(()=>intent(' '));assert.throws(()=>intent({}));
});
test('Korean steps are revalidated, with no repeated or sensitive targets',()=>{
  const steps=requests('설정 열고 도움말 찾아줘','act','local');
  assert.deepEqual(steps.map(s=>s.target),['설정','도움말']);
  assert.equal(steps[1].guideOnly,true);
  assert.equal(allowAction(steps[1],[point],'act'),false);
  assert.equal(requests('설정 → 도움말','act','codex').length,1);
  for(const t of ['설정 → 결제','설정 → 설정','문서함 열고 멈춰','가나;다라;마바;사아;자차;카타'])assert.throws(()=>requests(t,'act','local'));
});
test('a device nickname is optional, matches only at the start and never grants approval',()=>{
  assert.equal(callRequest('보리야, 문서함 찾아줘','보리'),'문서함 찾아줘');
  assert.equal(callRequest('하 늘 아 설정 버튼 찾아줘','하늘'),'설정 버튼 찾아줘');
  assert.equal(callRequest('Dori! 검색 열고 도움말 찾아줘','dori'),'검색 열고 도움말 찾아줘');
  assert.equal(callRequest('내 도우미, 취소해','내 도우미'),'취소해');
  assert.equal(callRequest('보리야','보리'),'');
  for(const text of ['보리차 찾아줘','이름은 보리야','보리 찾아줘','일모아야 멈춰','코리아시바유즈야 멈춰'])
    assert.equal(callRequest(text,'보리'),null,text);
  assert.equal(callRequest('보리야 멈춰',''),null);
  assert.equal(callRequest('보리야 멈춰','.*'),null);
  assert.equal(fixed('일모아야 멈춰'),null);
  assert.equal(fixed(callRequest('보리야, 지금 멈춰 줘','보리')),'stop');
  assert.equal(fixed(callRequest('보리야, 승인','보리')),null);
  assert.equal(intent(callRequest('하늘아, 삭제 버튼 눌러줘','하늘')).risky,true);
});
test('stop words are whole requests only',()=>{
  for(const text of ['멈춰!','지금 멈춰 주세요','그만해 줘','취소해','중단','STOP'])assert.equal(fixed(text),'stop',text);
  assert.equal(fixed('중단 버튼을 찾아줘'),null);
  assert.equal(fixed('처음부터 다시'),'reset');
  assert.equal(fixed('화살표 지워 줘'),'clear');
  assert.equal(fixed('예'),null);
});
test('only unambiguous, local non-sensitive targets can be armed',()=>{
  for(const text of ['메시지 보내줘','결제','인증번호','회원가입 동의','삭제','다운로드','전 송','SIGN IN','YES 승인','Submit','로그인','비밀번호','송금','URL 공유','예약','확인'])
    assert.equal(allowAction(intent(text),[point],'act'),false,text);
  const req=intent('문서함');
  assert.ok(allowAction(req,[point],'act'));
  for(const pts of [[],[point,point],[{...point,confidence:.77}],[{...point,x:NaN}],[{...point,origin:'model'}],[{...point,partial:true}],[{...point,label:'삭제'}]])
    assert.equal(allowAction(req,pts,'act'),false);
  assert.equal(allowAction(req,[point],'guide'),false);
  for(const label of ['결제','삭제','보내기','전송','로그인','확인','공유','입금하기','회원탈퇴','동의','Delete','Send','SIGN IN']){
    assert.equal(allowAction(intent(label),[{...point,label}],'act'),false,label);
  }
});
test('OCR matches split Korean characters but preserves ambiguity',()=>{
  const words=[word('문',1),word('서',21),word('함',41),word('문서함',130),word('문서함',130,80)];
  const matches=candidates(words,'문서함',200,110);
  assert.equal(matches.length,3);assert.equal(matches[0].x,.15);
  assert.equal(coalesce([...matches,...matches],200,110).length,3);
  const parts=candidates([word('설정',5),word('값',24)],'설정',90,60);
  assert.equal(parts[0].partial,true);
  assert.deepEqual(candidates([word('설',1),word('정',64)],'설정',90,60),[]);
  assert.deepEqual(candidates([word('설',1),word('정',20,60)],'설정',90,90),[]);
  assert.equal(candidates([word('설정',12,10,.2)],'설정',90,60).length,0);
});
test('frame gate checks identity, sparse changes, dense target pixels',()=>{
  const a=screen(),b=screen();
  assert.ok(stable(a,b,point));assert.equal(changedCells(a.grid,b.grid),0);
  assert.ok(!stable(a,screen('elsewhere'),point));
  assert.ok(!stable(a,b,{...point,x:NaN}));
  b.pixels[(128*512+256)*4]=255;
  assert.ok(!stable(a,b,point));
  b.pixels.fill(0);b.pixels[(128*512+330)*4]=255;
  assert.equal(stable(a,b,{...point,w:.32}),false);
  b.pixels.fill(200);b.grid=grid(b);
  assert.equal(changedCells(a.grid,b.grid),40960);
  assert.equal(stable(a,b,point),false);
  assert.throws(()=>grid({pixels:[],width:0,height:0}));
});
test('approved click is one-shot, with before and after observations',async()=>{
  const frame=screen(),plan=newPlan(intent('문서함'),'act',frame,[point]);
  let n=0,clicks=0;
  const io={observe:()=>{n++;return frame},stopped:()=>false,click:()=>{clicks++}};
  assert.match((await act(plan,io)).message,/재시도하지/);
  await assert.rejects(act(plan,io));
  assert.equal(n,2);assert.equal(clicks,1);
});
test('no click on drift, interrupt, expired, risky, or duplicate',async()=>{
  const frame=screen();
  let count=0;
  for(const kind of ['drift','interrupt','expired','risky','duplicate']){
    const plan=newPlan(intent(kind==='risky'?'로그인':'문서함'),'act',frame,kind==='duplicate'?[point,point]:[point],kind==='expired'?1:Date.now());
    await assert.rejects(act(plan,{observe:()=>kind==='drift'?screen('other'):frame,stopped:()=>kind==='interrupt',click:()=>{count++}}));
  }
  assert.equal(count,0);
});
test('failed after-frame must never trigger a retry',async()=>{
  const f=screen();let clicks=0;
  assert.match((await act(newPlan(intent('문서함'),'act',f,[point]),{
    observe:()=>{if(clicks)throw Error();return f},stopped:()=>false,click:()=>{clicks++}
  })).message,/직접 확인/);
  assert.equal(clicks,1);
});
test('Windows and Linux physical coordinates, macOS points, Wayland guidance',()=>{
  const display={bounds:{x:0,y:0,width:1280,height:720},scaleFactor:1.5};
  for(const os of ['win32','linux'])assert.deepEqual(pointForDisplay(display,point,os),{x:960,y:432,width:1920,height:1080});
  assert.deepEqual(pointForDisplay(display,point,'darwin'),{x:640,y:288,width:1280,height:720});
  assert.throws(()=>pointForDisplay(display,{x:0,y:.2},'win32'));
  assert.throws(()=>pointForDisplay({...display,bounds:{...display.bounds,x:-10}},point,'win32'));
  assert.equal(platformInfo('linux','wayland','arm64').wayland,true);
  assert.equal(platformInfo('darwin',null,'arm64').supported,true);
  assert.match(mark(960,540,point).path,/^M .+ C .+ L .+ L /);
});
test('GNOME portal converts a selected stream to logical coordinates',()=>{
  const {logicalPoint}=require('../lib/portal.cjs');
  const monitor={x:-1920,y:12,width:1920,height:1080};
  assert.deepEqual(logicalPoint(monitor,point),{x:-960,y:444});
  assert.throws(()=>logicalPoint(monitor,{...point,x:NaN}));
  assert.throws(()=>logicalPoint({},point));
  assert.throws(()=>logicalPoint(monitor,{...point,x:.999999}));
});
test('Codex answers can only supply validated guidance',()=>{
  const response=validate({message:'상단을 보세요.',found:true,x:480,y:200});
  assert.equal(response.points[0].x,.48);assert.equal(response.points[0].origin,'model');
  assert.ok(!allowAction(intent('문서함'),response.points,'act'));
  for(const x of [-1,1001,1.9,NaN,'4'])assert.throws(()=>validate({message:'안내',found:true,x,y:1}));
  assert.throws(()=>validate({message:' ',found:false,x:0,y:0}));
});
test('Ollama rejects cloud, changed capabilities, invalid models and redirects before any image',async()=>{
  const {verify,guide}=require('../lib/ollama.cjs');
  const signal=new AbortController().signal;
  const names=['cloud:foo','team/name:remote','../abc','https://model','model:7b?x',''];
  const noFetch=()=>assert.fail('no request expected');
  for(const n of names)await assert.rejects(verify(n,signal,noFetch),/모델 이름/);
  const calls=[];
  let info={capabilities:['vision']};
  const request=async(url,opts)=>{
    assert.equal(opts.redirect,'error');
    assert.equal(opts.credentials,'omit');
    const body=JSON.parse(opts.body);
    calls.push([url,body]);
    return {ok:true,json:async()=>url.endsWith('/show')?info:{message:{content:JSON.stringify({message:'설정',x:12,y:35,found:true})}}};
  };
  await verify('demo:4b',signal,request);
  for(const props of [{remote_host:'elsewhere',capabilities:['vision']},{remote_model:'outside',capabilities:['vision']},{capabilities:['text']}]){
    info=props;
    await assert.rejects(guide(Buffer.from('synthetic'),'설정','demo:4b',signal,request));
  }
  assert.ok(calls.every(([u,b])=>u==='http://127.0.0.1:11434/api/show'&&Object.keys(b).length===1));
  info={capabilities:['vision']};
  const answer=await guide(Buffer.from('synthetic'),'설정','demo:4b',signal,request);
  assert.equal(answer.points[0].origin,'model');
  assert.ok(!allowAction(intent('설정'),answer.points,'act'));
  assert.equal(calls.at(-1)[1].messages[0].images[0],Buffer.from('synthetic').toString('base64'));
});
test('Korean character count graphemes, NEIS and line breaks',()=>{
  const result=counts('한글\nA');
  assert.equal(result.characters,4);assert.equal(result.characters_without_whitespace,3);
  assert.equal(result.bytes_neis,9);assert.equal(result.bytes_utf8,8);
  assert.equal(counts('가'.normalize('NFD')+'\r\n').bytes_neis,5);
  assert.equal(counts('👩‍💻').characters,1);
});
test('holiday parameters contain a single month and filter upstream records',()=>{
  for(const s of ['2026-00','2026-01&key=x','2026-13',' 2026-12','2020-1',null])assert.throws(()=>monthOf(s));
  const rows=[{locdate:20260301,dateName:'삼일절',isHoliday:'Y'},{locdate:20260302,dateName:'대체공휴일',isHoliday:'Y'}];
  const data={items:[...rows,rows[0],{...rows[0],locdate:20260332},{...rows[0],locdate:20260401},{...rows[0],locdate:20260303,isHoliday:'N'}]};
  assert.deepEqual(days(data,'2026-03'),['01일  삼일절','02일  대체공휴일']);
  assert.throws(()=>days({error:'timeout'},'2026-03'));
  assert.throws(()=>days({response:{header:{resultCode:'99'},body:{totalCount:0}}},'2026-03'));
  assert.throws(()=>days({items:[{}]},'2026-03'));
});
test('local calendar distinguishes an empty month from an unsupported year',()=>{
  assert.equal(offline('2028-01'),null);assert.deepEqual(offline('2026-04'),[]);
  assert.deepEqual(offline('2026-07'),['17일  제헌절']);
  assert.deepEqual(offline('2027-12'),['25일  성탄절','27일  대체공휴일']);
  assert.throws(()=>offline('2026-13'));
  for(const [year,total] of [[2026,22],[2027,24]]){
    const months=Array.from({length:12},(_,i)=>offline(year+'-'+String(i+1).padStart(2,'0')));
    assert.equal(months.flat().length,total);
  }
});
test('voice activity needs multiple frames and stops on silence or maximum',()=>{
  const voice=new Float32Array(480).fill(.05),silence=new Float32Array(480);
  const gate=new VoiceGate();
  for(let i=0;i<20;i++)assert.ok(!gate.push(silence).done);
  assert.ok(!gate.push(voice).speech);assert.ok(!gate.push(voice).speech);assert.ok(gate.push(voice).speech);
  for(let i=0;i<23;i++)assert.equal(gate.push(silence).done,false);
  assert.equal(gate.push(silence).done,true);
  const silent=new VoiceGate();
  for(let i=0;i<266;i++)assert.ok(!silent.push(silence).done);
  assert.ok(silent.push(silence).done);
});
test('Paddle CTC merges repeated predictions and drops blanks',()=>{
  const data=Float32Array.from([0,.9,0, 0,.8,0, 1,0,0, 0,.95,0, 0,0,.98]);
  const r=decode(data,0,5,3,['','가','방']);
  assert.equal(r.text,'가가방');assert.ok(Math.abs(r.confidence-.9)<.001);
  assert.throws(()=>decode(data,0,5,3,['']));
  const mask=new Float32Array(32*32);
  for(let y=3;y<10;y++)mask.fill(.98,y*32+2,y*32+19);
  assert.equal(regions(mask,32,32,{width:320,height:320}).length,1);
});
