'use strict';
// K-Skill korean-holiday-calendar. Only the selected year and month go to the public service.
function monthOf(input){
  if(typeof input!=='string'||!/^(?:19|20|21)\d{2}-(?:0[1-9]|1[0-2])$/.test(input))throw Error('조회할 연월을 확인하세요.');
  return input.split('-');
}
// KASA annual notices and 2026 updates, linked in THIRD_PARTY.md.
// Named holidays only. This snapshot cannot include later one-off changes.
const calendar={
  2026:[
    ['01 신정'],['16 설 연휴','17 설날','18 설 연휴'],['01 삼일절','02 대체공휴일'],[],
    ['01 노동절','05 어린이날','24 부처님오신날','25 대체공휴일'],['03 지방선거','06 현충일'],
    ['17 제헌절'],['15 광복절','17 대체공휴일'],['24 추석 연휴','25 추석','26 추석 연휴'],
    ['03 개천절','05 대체공휴일','09 한글날'],[],['25 성탄절']
  ],
  2027:[
    ['01 신정'],['06 설 연휴','07 설날','08 설 연휴','09 대체공휴일'],['01 삼일절'],[],
    ['01 노동절','03 대체공휴일','05 어린이날','13 부처님오신날'],['06 현충일'],
    ['17 제헌절','19 대체공휴일'],['15 광복절','16 대체공휴일'],['14 추석 연휴','15 추석','16 추석 연휴'],
    ['03 개천절','04 대체공휴일','09 한글날','11 대체공휴일'],[],['25 성탄절','27 대체공휴일']
  ]
};
function offline(input){
  const [year,month]=monthOf(input);
  return calendar[year]?.[Number(month)-1].map(line=>line.slice(0,2)+'일  '+line.slice(3))??null;
}
function days(data,input){
  const [year,month]=monthOf(input);
  const code=data?.response?.header?.resultCode;
  if(code!==undefined&&!/^0+$/.test(String(code)))throw Error('공휴일 조회가 거절되었습니다.');
  const body=data?.response?.body??data?.data??data;
  const list=body?.items?.item??body?.items??body;
  const rows=Array.isArray(list)?list:list?.locdate?[list]:Number(body?.totalCount)===0?[]:null;
  if(rows===null)throw Error('공휴일 자료 형식이 변경되었습니다.');
  const result=new Set();
  const last=new Date(Date.UTC(Number(year),Number(month),0)).getUTCDate();
  for(const row of rows){
    if(!row?.locdate||!['Y','N'].includes(row.isHoliday))throw Error('공휴일 자료를 확인할 수 없습니다.');
    const date=String(row?.locdate);
    if(!/^\d{8}$/.test(date)||!date.startsWith(year+month)||row.isHoliday!=='Y')continue;
    const day=Number(date.slice(-2));
    if(day>0&&day<=last&&typeof row.dateName==='string'&&row.dateName.trim()&&row.dateName.length<80)
      result.add(date.slice(-2)+'일  '+row.dateName.trim());
  }
  return [...result].sort();
}
async function holiday(input){
  const [year,month]=monthOf(input);
  try{
    const response=await fetch('https://k-skill-proxy.nomadamas.org/v1/korean-holiday/calendar?operation=rest&year='+year+'&month='+month,
      {signal:AbortSignal.timeout(12000),redirect:'error',credentials:'omit'});
    if(!response.ok)throw Error();
    return days(await response.json(),input);
  }catch{throw Error('공휴일 자료를 불러오지 못했습니다. 잠시 후 다시 시도하세요.')}
}
module.exports={holiday,days,monthOf,offline};
