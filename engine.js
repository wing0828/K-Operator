'use strict';
// 한국 시각을 달력상의 날짜로만 계산한다. 원문과 파생된 후보는 분리한다.
const KoreanWork = (() => {
  const dayNames = '일월화수목금토';
  const pad = n => String(n).padStart(2,'0');
  const ymd = d => d.toISOString().slice(0,10);
  const today = () => ymd(new Date(Date.now()+9*3600000));
  function validDate(y,m,d) {
    if(y<1900 || y>2199 || m<1 || m>12 || d<1 || d>31) return null;
    const date=new Date(Date.UTC(y,m-1,d));
    return date.getUTCMonth()===m-1 ? ymd(date) : null;
  }
  function plus(date,n) {return ymd(new Date(Date.parse(date+'T00:00Z')+n*86400000))}
  function weekday(date){return new Date(date+'T00:00Z').getUTCDay()}
  function label(date){return date ? date.replace(/-/g,'. ')+' ('+dayNames[weekday(date)]+')' : '날짜 미정'}
  const datePattern=/(?:(\d{4})\s*(?:년|[./-])\s*)?(\d{1,2})\s*(?:월|[./-])\s*(\d{1,2})(?:\s*일|\.)?(?!\d)|(?:오늘|내일모레|내일|모레|금일|명일)|(?:(?:다음|이번)\s*주\s*)?[월화수목금토일]요일/g;
  function getDate(m,base) {
    const t=m[0].replace(/\s/g,'');
    if(m[2])return validDate(Number(m[1]||base.slice(0,4)),+m[2],+m[3]);
    if(/오늘|금일|내일|명일|모레/.test(t)) return plus(base,/모레/.test(t)?2:/내일|명일/.test(t)?1:0);
    const goal=dayNames.indexOf(t.at(-3)), current=weekday(base);
    return plus(base,t.includes('주')?(goal+6)%7-(current+6)%7+(t.startsWith('다음')?7:0):(goal-current+7)%7);
  }
  function getTime(s) {
    if(/정오/.test(s))return '12:00';
    const m=s.match(/(오전|오후|아침|저녁|밤|낮)?\s*(\d{1,2})\s*(?:시\s*(?:(\d{1,2})\s*분|(반))?|:\s*(\d{2}))/);
    if(!m)return '';
    let h=+m[2],min=Number(m[3]||m[5]||(m[4]?30:0));
    if(min>59||h>23||(m[1]&&(h<1||h>12))||(!m[1]&&!m[5]&&h>=1&&h<=12)||(m[1]==='밤'&&h===12))return '';
    if(m[1])h=h%12+(/오후|저녁|밤|낮/.test(m[1])?12:0);
    return pad(h)+':'+pad(min);
  }
  function mask(s) {
    return s.replace(/\d{6}[- ]?[1-8]\d{6}/g,'[식별번호]').replace(/01[016789][- .]?\d{3,4}[- .]?\d{4}/g,'[연락처]').replace(/[\w.+-]+@[\w.-]+\.\w+/g,'[이메일]');
  }
  function analyze(chat,doc,reference=today()){
    const dates=[],papers=[],amounts=[],notes=new Set();
    if(!/^\d{4}-\d\d-\d\d$/.test(reference)||!validDate(...reference.split('-').map(Number)))throw Error('기준일을 확인해 주세요.');
    if(chat.length+doc.length>120000)throw Error('대화와 문서를 합쳐 12만 자 이내로 줄여 주세요.');
    for(const [source,raw] of [['카톡',chat],['문서',doc]]){
      let base=reference;
      for (const [i,original] of raw.normalize('NFC').split(/\r\n?|\n/).entries()){
        if(original.length>3000)throw Error('한 줄이 3,000자를 넘습니다. 필요한 문단만 넣어 주세요.');
        let line=original.trim();
        if(!line)continue;
        if(source==='카톡'){
          const head=line.match(/^(?:-+\s*)?(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일(?:\s*[일월화수목금토]요일)?(?:\s*-+|\s*(?:오전|오후)?\s*\d{1,2}:\d{2},\s*[^:]{1,80}\s*:\s*|$)/);
          if(head){base=validDate(+head[1],+head[2],+head[3])||reference;line=line.slice(head[0].length).trim()}
          line=line.replace(/^\[[^\]]{1,80}\]\s*\[(?:오전|오후)?\s*\d{1,2}:\d{2}\]\s*/,'');
          if(!line||/카카오톡 대화|^저장한 날짜/.test(line))continue;
        }
        const proof={source,row:i+1,quote:mask(line).slice(0,240)};
        const matches=Array.from(line.matchAll(datePattern)).filter((match,j,all)=>{
          const prev=all[j-1];
          return !(prev&&(prev[2]||/오늘|내일|모레|금일|명일/.test(prev[0]))&&/^[월화수목금토일]요일$/.test(match[0])&&/^\s*\(?\s*$/.test(line.slice(prev.index+prev[0].length,match.index)));
        });
        for(const [j,m] of matches.entries()){
          const before=line.slice(0,m.index),after=line.slice(m.index+m[0].length,matches[j+1]?.index);
          if(/[\d.-]$/.test(before)||/^\s*(?:원|만\s*원|억|%|-\d{3,})/.test(after))continue;
          const date=getDate(m,base);
          if(!date){notes.add('유효하지 않은 날짜가 있습니다. 원문을 확인하세요.');continue}
          const named=after.match(/^\s*\(?([일월화수목금토])(?:요일|\))/);
          const problems=[];
          if(named && dayNames[weekday(date)]!==named[1])problems.push('요일 불일치');
          if(m[2]&&!m[1])problems.push('연도 추정');
          if(!m[2])problems.push('기준일 '+base);
          if(/취소|철회|아니라|변경|연기|정정/.test(line))problems.push('변경 여부 확인');
          const time=getTime(after);
          if(!time)problems.push('시각 확인');
          dates.push({...proof,date,time,problems});
        }
        const required=line.match(/(?:제출\s*서류|구비\s*서류|필수\s*서류|준비물|필요\s*서류)\s*[:：|]\s*(.+)/);
        if(required)for(const item of required[1].split(/[,，·|;/]/)){
          const name=mask(item.trim()).slice(0,100);
          if(name && !papers.some(p=>p.name===name))papers.push({...proof,name});
        }
        for(const a of line.matchAll(/(?<![\d.,])(\d{1,3}(?:,\d{3})+|\d{1,12})(?:\.(\d{1,4}))?\s*(만|천|억)?\s*원/g)){
          if(/(?:억|천|만|마이너스|[-−])\s*$/.test(line.slice(0,a.index))){notes.add('복합 금액·음수는 원문에서 확인하세요.');continue}
          const value=Number(a[1].replace(/,/g,'')+'.'+(a[2]||0))*({만:10000,천:1000,억:100000000}[a[3]]||1);
          const vat=line.match(/(?:부가가치세|부가세|VAT)\s*(?:는|가|를|:|：)?\s*(별도|미포함|불포함|포함)/i);
          if(Number.isSafeInteger(Math.round(value)))amounts.push({...proof,value:Math.round(value),vat:vat?(vat[1]==='포함'?'부가세 포함 표기':'부가세 별도 표기'):'부가세 확인'});
        }
        if(mask(line)!==line)notes.add('일부 연락처·식별번호를 가렸습니다. 원문과 내보낼 내용을 직접 확인하세요.');
        if(/영업일|공휴일|익일|주말|자정|말일|선착순|예산 소진/.test(line))notes.add('영업일·자정·예외 조건은 자동 계산하지 않습니다.');
        if(dates.length>100||papers.length>100||amounts.length>100)throw Error('후보가 너무 많습니다. 한 업무에 해당하는 부분만 선택하세요.');
      }
    }
    const distinct=new Set(dates.map(d=>d.date+' '+d.time)).size;
    if(distinct>1)notes.add('서로 다른 일정이 있습니다. 내부 준비일과 최종 마감이 다를 수 있습니다.');
    return {dates,papers,amounts,notes:[...notes],distinct};
  }
  return {analyze,today,label,mask,validDate};
})();
if(typeof module!=='undefined')module.exports=KoreanWork;
