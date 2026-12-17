'use strict';
const $=id=>document.getElementById(id);
const {today,label,analyze,mask}=KoreanWork;
const samples={
 support:['동네상점 홍보 지원사업','--------------- 2026년 12월 17일 목요일 ---------------\n[매니저] [오전 9:12] 내일 오후 3시까지 서류 모아 주세요.\n[매니저] [오전 9:13] 접수 마감은 공고문을 확인해 주세요.','동네상점 홍보 지원사업 공고 (가상 예시)\n접수 마감: 2026. 12. 18.(금) 18:00\n제출서류: 신청서 1부, 사업자등록증 사본, 견적서 1부','업무용'],
 sale:['매장 간판 견적 회신','[거래처] [오전 10:20] 다음 주 월요일 오전 11시까지 견적서 부탁드립니다.\n[거래처] [오전 10:22] 55만 원으로 들었는데 맞나요?','견적 금액 500,000원 (부가세 별도)\n필요서류: 최종 견적서, 시안','업무용'],
 meet:['독서 모임','[친구] [오후 5:10] 이번 주 토요일 저녁 7시 반에 성수역에서 볼까?\n[친구] [오후 5:11] 준비물: 읽은 책, 필기구','','편한 말투']
};
let data=null, selected=null, dirty=false, generation=0, manualReply=false;
function el(tag,text,cls){
  const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;
}
function status(t='',error=false,id='status'){$(id).textContent=t;$(id).classList.toggle('error',error)}
function invalidate(){
  generation++;data=null;selected=null;manualReply=false;
  for(const id of ['reply','item','date','time'])$(id).value='';
  for(const id of ['notes','dates','papers','amounts','count','done','calendarHint'])$(id).replaceChildren();
  $('checked').checked=false;$('ics').disabled=true;$('results').hidden=$('out').hidden=true;$('empty').hidden=false;
  status();status('',false,'feedback');
}
function mode(key){
  for(const id of Object.keys(samples))$(id).setAttribute('aria-pressed',String(id===key));
  $('mode').textContent=key?'가상 예시':'직접 입력';
}
function loadSample(key){
  if(dirty&&!confirm('현재 작업을 비우고 가상 예시를 열까요?'))return;
  mode(key);dirty=false;
  const [title,chat,doc,tone]=samples[key];
  $('title').value=title;$('chat').value=chat;$('doc').value=doc;$('tone').value=tone;$('base').value='2026-12-17';
  run(false);
}
for(const key of Object.keys(samples))$(key).onclick=()=>loadSample(key);
$('clear').onclick=()=>{
  if(dirty&&!confirm('입력과 결과를 모두 비울까요? 저장한 파일과 클립보드는 남습니다.'))return;
  invalidate();mode(null);dirty=false;
  for(const id of ['title','chat','doc','chatFile','docFile'])$(id).value='';
  $('base').value=today();$('tone').value='업무용';$('title').focus();status('비웠습니다. 새 대화나 문서를 넣어 주세요.');
};
function changed(kind){
  const sample=document.querySelector('.tabs [aria-pressed=true]');
  if(sample&&(kind==='chat'||kind==='doc')){
    const original=samples[sample.id];
    const other=kind==='chat'?'doc':'chat';
    $(other).value='';
    if($('title').value===original[0])$('title').value='';
    if($('base').value==='2026-12-17')$('base').value=today();
    $('tone').value='업무용';
  }
  dirty=true;if(kind!=='base')mode(null);invalidate();
  status(sample&&kind!=='base'?'다른 칸의 예시를 비웠습니다. 기준일을 확인하고 다시 정리하세요.':'입력이 바뀌었습니다. 다시 정리해 주세요.');
}
for(const id of ['chat','doc','base'])$(id).oninput=()=>changed(id);
$('title').oninput=()=>{dirty=true;$('checked').checked=false;review()};
for(const kind of ['chat','doc']){
  const field=$(kind+'File');
  $('open'+(kind==='chat'?'Chat':'Doc')).onclick=()=>field.click();
  field.onchange=async()=>{
    const file=field.files[0];field.value='';if(!file)return;
    if(dirty&&$(kind).value.trim()&&!confirm('이 칸의 내용을 선택한 파일로 바꿀까요?'))return;
    const token=++generation;
    status('기기에서 파일을 읽고 있습니다.');
    try{
      const text=await readLocal(file,kind);
      if(token!==generation)return;
      if(text.length>120000)throw Error('파일이 깁니다. 필요한 내용만 복사해 주세요.');
      $(kind).value=text;changed(kind);status('파일을 읽었습니다. 본문과 기준일을 확인하고 다시 정리하세요.');
    }catch(err){
      if(token===generation)status('파일을 읽지 못해 기존 입력을 유지했습니다. '+err.message,true);
    }
  };
}
function sourceButton(proof){
  const btn=el('button',proof.source+' '+proof.row+'행 보기','link source');
  btn.type='button';
  btn.onclick=()=>{
    const box=$(proof.source==='카톡'?'chat':'doc');
    const rows=box.value.split('\n');
    const start=rows.slice(0,proof.row-1).reduce((n,s)=>n+s.length+1,0);
    box.focus({preventScroll:true});
    box.setSelectionRange(start,start+rows[proof.row-1].length);
    box.scrollIntoView({block:'center'});
    const mirror=box.cloneNode(false);
    mirror.removeAttribute('id');
    mirror.setAttribute('aria-hidden','true');
    Object.assign(mirror.style,{position:'fixed',top:'0',left:'0',visibility:'hidden',width:box.offsetWidth+'px',height:'0px',minHeight:'0px',overflowY:'scroll'});
    mirror.value=box.value.slice(0,start);
    document.body.append(mirror);
    box.scrollTop=Math.max(0,mirror.scrollHeight-box.clientHeight/2-25);
    mirror.remove();
    status(proof.source+' '+proof.row+'행을 선택했습니다. 선택 영역은 원문이므로 개인정보를 확인하세요.');
  };
  return btn;
}
function run(focus=true){
  if(data&&dirty&&focus&&!confirm('다시 정리하면 직접 수정한 결과가 초기화됩니다. 진행할까요?'))return;
  invalidate();
  try{
    if(!($('chat').value+$('doc').value).trim())throw Error('대화나 문서를 입력해 주세요.');
    data=analyze($('chat').value,$('doc').value,$('base').value);
    $('results').hidden=$('out').hidden=false;$('empty').hidden=true;
    for(const text of data.notes)$('notes').append(el('p',text,'notice'));
    data.dates.forEach((d,i)=>{
      const card=el('label',undefined,'candidate'), radio=el('input'),text=el('span');
      radio.type='radio';radio.name='candidate';radio.value=i;
      radio.onchange=()=>{
        selected=d;dirty=true;
        $('date').value=d.date;$('time').value=d.time;
        $('checked').checked=false;review();
      };
      text.append(el('span',d.source+' '+d.row+'행','tag'+(d.source==='카톡'?' chat':'')),el('strong',label(d.date)+' '+(d.time||'시각 미정')));
      if(d.problems.length)text.append(el('span',d.problems.join(' · '),'caution'));
      text.append(el('small',d.quote));
      const group=el('div',undefined,'evidence');
      card.append(radio,text);group.append(card,sourceButton(d));$('dates').append(group);
    });
    if(!data.dates.length)$('dates').append(el('p','인식된 날짜가 없습니다. 필요한 경우 아래에 직접 입력하세요.','hint'));
    $('amountBox').hidden=!data.amounts.length;
    for(const a of data.amounts){
      const item=el('div',undefined,'money');
      item.append(el('strong',a.value.toLocaleString('ko-KR')+'원'),el('span',a.vat,'caution'),sourceButton(a),el('small',a.quote,'proof'));$('amounts').append(item);
    }
    drawPapers();review();
    if(focus){status('후보를 정리했습니다. 빠진 내용과 다른 시각을 원문에서 확인하세요.');$('resultHead').focus({preventScroll:true});if(innerWidth<=850)$('resultHead').scrollIntoView({block:'start'})}
  }catch(e){status(e.message,true)}
}
$('analyze').onclick=()=>run();
function drawPapers(){
  $('papers').replaceChildren();
  data.papers.forEach((p,i)=>{
    const box=el('div',undefined,'check'),row=el('label',undefined,'row'),check=el('input'),remove=el('button','×','remove');
    check.type='checkbox';check.checked=!!p.done;
    check.onchange=()=>{p.done=check.checked;dirty=true;progress()};
    row.append(check,el('span',p.name));
    remove.setAttribute('aria-label',p.name+' 삭제');remove.onclick=()=>{data.papers.splice(i,1);dirty=true;drawPapers()};
    box.append(row,p.row?sourceButton(p):el('small','직접 입력'),remove);
    $('papers').append(box);
  });
  progress();
}
function progress(){
  $('done').textContent=data.papers.filter(p=>p.done).length+' / '+data.papers.length+' 완료';
  $('count').textContent='일정 '+data.dates.length+' · 금액 '+data.amounts.length+' · 준비물 '+data.papers.length;
}
$('add').onclick=()=>{
  const name=mask($('item').value.trim());if(!name||!data)return;
  data.papers.push({name});dirty=true;$('item').value='';drawPapers();$('item').focus();
};
$('item').onkeydown=e=>{if(!e.isComposing&&e.key==='Enter')$('add').click()};
function when(){return $('date').value ? label($('date').value)+' '+($('time').value||'시각 미정') : ''}
function draft(){
  if(!data)return;
  const formal=$('tone').value==='업무용',amount=data.amounts.length>0;
  const dates=[...new Set(data.dates.map(d=>label(d.date)+' '+(d.time||'시각 미정')))];
  const prep=data.dates.find(d=>d.source==='카톡'&&/서류 (?:모아|준비)/.test(d.quote));
  const close=data.dates.find(d=>d.source==='문서'&&/접수 마감/.test(d.quote));
  const pair=prep&&close&&prep.date===close.date&&prep.time&&close.time&&prep.time<close.time&&dates.length===2;
  const natural=t=>{const [h,m]=t.split(':').map(Number);return (h<12?'오전 ':'오후 ')+(h%12||12)+'시'+(m?' '+m+'분':'')};
  const question=when()?when()+(formal?' 기준으로 준비하면 될까요?':'에 맞추면 될까?'):
    pair?label(prep.date)+' '+natural(prep.time)+'까지 서류를 모으고, '+natural(close.time)+(formal?' 전에 접수하면 될까요?':' 전에 접수하면 돼?'):
    dates.length===2?dates.join(' / ')+(formal?' 두 일정의 용도를 각각 확인 부탁드립니다.':' 두 일정이 각각 어떤 건지 알려줄래?'):
    dates.length===1?dates[0]+(formal?' 일정이 맞을까요?':' 맞을까?'):
    formal?'정확한 일정을 알려 주실 수 있을까요?':'일정이 어떻게 돼?';
  $('reply').value=(formal?'안녕하세요. 보내주신 내용 확인했습니다. ':'확인했어! ')+question+(amount?(formal?' 부가세 포함 최종 금액도 확인 부탁드립니다.':' 부가세까지 얼마인지도 알려 줘.'):'');
  manualReply=false;
}
function review(){
  if(!data)return;
  const ok=!!($('date').value&&$('time').value&&$('date').validity.valid&&$('time').validity.valid&&$('title').value.trim());
  $('checked').disabled=!ok;
  $('ics').disabled=!ok||!$('checked').checked;
  $('calendarHint').textContent=(!ok?'업무 이름과 날짜·시각을 채워 주세요. ':'')+'일정에는 이름과 시작 시각만 담깁니다. 캘린더에 직접 가져오세요.';
  if(!manualReply)draft();
  status(manualReply?'수정한 초안을 유지했습니다. 일정과 말투를 다시 확인하세요.':'',false,'feedback');
}
for(const id of ['date','time'])$(id).oninput=()=>{
  dirty=true;selected=null;document.querySelectorAll('input[name=candidate]').forEach(x=>x.checked=false);
  $('checked').checked=false;review();
};
$('checked').onchange=review;
$('tone').onchange=()=>{dirty=true;review()};
$('refresh').onclick=()=>{if(!manualReply||confirm('직접 수정한 답장을 새 초안으로 바꿀까요?')){draft();review()}};
$('reply').oninput=()=>{dirty=true;manualReply=true;status('',false,'feedback')};
$('copy').onclick=async()=>{
  try{await navigator.clipboard.writeText($('reply').value);status('답장을 복사했습니다. 발송 전 내용을 확인하세요.',false,'feedback')}
  catch{$('reply').focus();$('reply').select();status('선택된 답장을 Ctrl+C로 복사하세요.',false,'feedback')}
};
function save(content,type,name){
  const a=el('a');a.href=URL.createObjectURL(new Blob([content],{type}));a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),20000);
}
$('summary').onclick=()=>{
  if(!data)return;
  const lines=['일모아 검토 메모 · 원문 대조용',mask($('title').value),'기준일 '+$('base').value+' (한국 시간)',...data.notes,'',
    ($('checked').checked?'사용자 확인':'미확정')+' · '+(when()||'일정 미선택')+(when()?(selected?' · '+selected.source+' '+selected.row+'행':' · 직접 입력'):''),
    ...data.dates.map(d=>'• '+label(d.date)+' '+(d.time||'시각 미정')+' / '+d.source+' '+d.row+'행 '+d.problems.join(' · ')),
    ...data.amounts.map(a=>'• '+a.value.toLocaleString('ko-KR')+'원 / '+a.vat+' / '+a.source+' '+a.row+'행'),'','준비물',
    ...data.papers.map(p=>(p.done?'[완료] ':'[ ] ')+p.name),'','답장 초안',mask($('reply').value)];
  save('\uFEFF'+lines.join('\r\n'),'text/plain;charset=utf-8','일모아-검토메모.txt');
};
function folded(s){
  let line='',res='',size=0;const encoder=new TextEncoder();
  for(const c of s){const len=encoder.encode(c).length;if(size+len>75){res+=line+'\r\n';line=' ';size=1}line+=c;size+=len}
  return res+line;
}
$('ics').onclick=()=>{
  if($('ics').disabled||!$('checked').checked||!data)return;
  const compact=d=>d.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
  const dt=new Date($('date').value+'T'+$('time').value+':00+09:00');
  const title=mask($('title').value.trim()).replace(/[\x00-\x1f]/g,' ').replace(/[\\;,]/g,'\\$&');
  const parts=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Ilmoa//Review 0.1//KO','BEGIN:VEVENT','UID:'+crypto.randomUUID()+'@ilmoa.local','DTSTAMP:'+compact(new Date()),'DTSTART:'+compact(dt),'SUMMARY:'+title,'END:VEVENT','END:VCALENDAR',''];
  save(parts.map(folded).join('\r\n'),'text/calendar;charset=utf-8','일모아-일정.ics');
};
window.addEventListener('pagehide',()=>{invalidate();for(const id of ['title','chat','doc','chatFile','docFile'])$(id).value=''});
const terms=$('terms');
terms.addEventListener('cancel',event=>event.preventDefault());
function openTerms(){
  const initial=$('workspace').hidden;
  $('acceptTerms').textContent=initial?'이용 조건에 동의하고 비상업적으로 사용하기':'돌아가기';
  $('termsDetails').open=!initial;
  terms.showModal();
}
$('showTerms').onclick=openTerms;
$('acceptTerms').onclick=()=>{
  if($('workspace').hidden){
    if(!$('licenseText').textContent.includes('비상업적 이용허락 1.0'))return;
    $('workspace').hidden=false;$('workspace').inert=false;
    loadSample('support');
  }
  terms.close();
};
openTerms();
