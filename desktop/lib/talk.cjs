'use strict';
const {execFile}=require('node:child_process');
const {join}=require('node:path');
const {existsSync}=require('node:fs');
const {validTalk}=require('../ui/talk.js');

const errors={
  offline:'PC 카카오톡을 열고 로그인하세요. 정식 Windows 앱만 지원합니다.',
  search:'채팅 목록의 검색칸을 찾지 못했습니다. PC 카톡에서 원하는 채팅방을 별도 창으로 열고 다시 확인하세요.',
  searchBusy:'채팅 목록에 검색 중인 내용이 있습니다. 먼저 검색을 끝내거나 해당 방을 열어 주세요.',
  missing:'같은 제목의 방을 찾지 못했습니다. 띄어쓰기까지 확인하거나 해당 방을 별도 창으로 열어 주세요.',
  duplicate:'같은 제목의 채팅방이 여러 개 열려 있습니다. 직접 방을 구분해 주세요.',
  editor:'채팅 입력칸을 한 개로 구분할 수 없습니다. 해당 방을 별도 창으로 열어 주세요.',
  draft:'채팅 입력칸에 쓰던 글이 있거나 비어 있는지 확인할 수 없습니다. 덮어쓰지 않습니다.',
  changed:'채팅방이 바뀌었습니다. 방과 입력칸을 다시 확인하세요.',
  focus:'카카오톡 창으로 전환할 수 없습니다. PC 카톡 창을 확인하세요.',
  interrupted:'다른 입력이 감지돼 중단했습니다.',
  expired:'확인 시간이 지났습니다. 채팅방을 다시 확인하세요.',
  write:'입력한 글을 대조하지 못했습니다.',
  read:'입력칸의 내용을 확인하지 못했습니다.',
};
function nativeTalk(request,signal){
  const exe=join(__dirname,'../../dist/native/TalkWindow.exe');
  if(process.platform!=='win32'||!existsSync(exe))
    throw Error('PC 카톡 연결 기능은 Windows용 구성 요소가 필요합니다. 카카오 공식 공유도 이용할 수 있습니다.');
  return new Promise((resolve,reject)=>{
    const child=execFile(exe,[],{encoding:'utf8',signal,windowsHide:true,timeout:12000,maxBuffer:4096},(err,output)=>{
      let reply;
      try{if(!err)reply=JSON.parse(output)}catch{}
      if(reply?.ok)return resolve(reply);
      const reason=errors[reply?.error]||'카카오톡 동작을 확인하지 못했습니다.';
      reject(Error(reason+' 카톡에서 전송 여부와 입력칸을 확인하세요. 자동 재시도하지 않습니다.'));
    });
    child.stdin.on('error',()=>{});child.stdin.end(JSON.stringify(request));
  });
}

async function sendTalk({room,text,method},signal,run=nativeTalk){
  validTalk({room,text},method);
  signal.throwIfAborted();
  if(method==='practice')return '연습을 마쳤습니다. 실제 카카오톡에는 보내지 않았습니다.';
  if(method!=='pc')throw Error('공유는 카카오에서 직접 채팅방을 고르세요.');
  const result=await run({room,text,expires:Date.now()+12000},signal);
  return result.cleared?'전송 키를 한 번 눌렀고 입력칸이 비었습니다. 실제 도착 여부는 카톡에서 확인하세요.':
    '전송 키를 한 번 눌렀지만 입력칸에 글이 남아 있습니다. 채팅방을 직접 확인하세요. 재시도하지 않습니다.';
}
module.exports={sendTalk};
