'use strict';
const http=require('node:http');
const {randomBytes}=require('node:crypto');
const {validTalk}=require('../ui/talk.js');

// The browser, never the privileged desktop renderer, loads Kakao's SDK.
function sharePage({text,key,link}){
  validTalk({text},'share');
  if(typeof key!=='string'||!/^[a-f0-9]{32}$/i.test(key))throw Error('카카오디벨로퍼스의 JavaScript 키를 확인하세요.');
  let target;
  try{target=new URL(link)}catch{throw Error('카카오에 등록한 웹 링크를 입력하세요.')}
  if(target.protocol!=='https:'||target.username||target.password||target.href.length>512)
    throw Error('등록한 https 웹 링크를 확인하세요.');
  const nonce=randomBytes(18).toString('base64');
  const json=JSON.stringify({objectType:'text',text,link:{webUrl:target.href,mobileWebUrl:target.href}}).replaceAll('<','\\u003c');
  const policy="default-src 'none'; base-uri 'none'; frame-ancestors 'none'; object-src 'none'; "+
    "script-src 'nonce-"+nonce+"' https://t1.kakaocdn.net; style-src 'nonce-"+nonce+"'; "+
    "connect-src https://*.kakao.com https://*.kakaocdn.net; frame-src https://*.kakao.com; form-action https://*.kakao.com";
  const html=`<!doctype html><html lang="ko"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><title>카카오톡으로 공유 · 코리아시바유즈</title>
<style nonce="${nonce}">body{margin:10vh auto;width:min(90%,460px);font:16px/1.6 system-ui;color:#173931;background:#eff6f3}
main{padding:28px;border-radius:22px;background:white}h1{font-size:24px;margin-top:6px}pre{font:inherit;background:#f3f6f5;padding:16px;border-radius:14px;white-space:pre-wrap;overflow-wrap:anywhere;max-height:32vh;overflow:auto}
button{width:100%;border:0;background:#fee500;color:#24201b;padding:14px;font:700 16px system-ui;border-radius:12px;cursor:pointer}button:disabled{opacity:.55}
small{overflow-wrap:anywhere}p{font-size:14px;color:#506962}</style>
<main><small>코리아시바유즈 · 카카오톡 공유</small><h1>보낼 글을 확인하세요</h1>
<pre id="body"></pre><small id="link"></small><p id="status" role="status">카카오 공유 기능을 불러오는 중입니다.</p>
<button id="share" disabled>카카오톡에서 채팅방 선택</button></main>
<script nonce="${nonce}">
const payload=${json}, button=document.getElementById('share'), info=document.getElementById('status');
document.getElementById('body').textContent=payload.text;
document.getElementById('link').textContent='함께 보내는 링크 · '+payload.link.webUrl;
const sdk=document.createElement('script');
sdk.src='https://t1.kakaocdn.net/kakao_js_sdk/2.8.1/kakao.min.js';
sdk.integrity='sha384-OL+ylM/iuPLtW5U3XcvLSGhE8JzReKDank5InqlHGWPhb4140/yrBw0bg0y7+C9J';
sdk.crossOrigin='anonymous';
sdk.onerror=()=>{info.textContent='카카오 공유 기능을 불러오지 못했습니다. 인터넷 연결을 확인하세요.'};
sdk.onload=()=>{
  try{Kakao.init('${key}')}catch{info.textContent='카카오 JavaScript 키를 확인하세요.';return}
  info.textContent='버튼을 누르면 글과 링크를 카카오에 전달합니다. 친구나 채팅방을 직접 선택하고 공유를 마치세요.';
  button.disabled=false;
  button.onclick=()=>{
    if(button.disabled)return;
    button.disabled=true;
    try{
      Kakao.Share.sendDefault(payload);
      info.textContent='카카오 창에서 공유 여부를 확인하세요. 창이 보이지 않으면 브라우저의 팝업 설정을 확인하세요. 이 창은 닫아도 됩니다.';
    }catch{info.textContent='공유 요청을 확인할 수 없습니다. 카카오톡에서 확인하세요. 자동으로 다시 보내지 않습니다.'}
  };
};
document.head.appendChild(sdk);
</script></html>`;
  return {html,policy};
}

// One random, single-use URL. Neither the draft nor a credential enters the URL.
async function openShare(data,open,signal){
  const {html,policy}=sharePage(data);
  const route='/'+randomBytes(24).toString('hex');
  const server=http.createServer({headersTimeout:5000,requestTimeout:5000},(req,res)=>{
    const valid=req.method==='GET'&&req.headers.host==='localhost:4000'&&req.url===route&&
      !used&&!signal.aborted&&(!req.headers['sec-fetch-dest']||req.headers['sec-fetch-dest']==='document');
    if(!valid){res.writeHead(404,{Connection:'close'});res.end();return}
    used=true;
    res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store',
      'Content-Security-Policy':policy,'Referrer-Policy':'strict-origin','X-Content-Type-Options':'nosniff',
      'X-Frame-Options':'DENY',Connection:'close'});
    res.end(html);close();
  });
  let used=false,timer;
  function close(){
    clearTimeout(timer);signal.removeEventListener('abort',close);server.close();
  }
  signal.throwIfAborted();
  await new Promise((resolve,reject)=>{
    server.once('error',()=>reject(Error('공유 창을 열 수 없습니다. 이 기기의 4000번 포트 사용 여부를 확인하세요.')));
    server.listen(4000,'127.0.0.1',resolve);
  });
  try{
    signal.throwIfAborted();
    signal.addEventListener('abort',close,{once:true});
    timer=setTimeout(close,45000);
    await open('http://localhost:4000'+route);
  }catch(error){close();throw error}
}
module.exports={sharePage,openShare};
