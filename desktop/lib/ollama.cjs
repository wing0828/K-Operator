'use strict';
// Opensky (MIT) local-services.js. Fixed loopback, no redirects, no API key,
// no automatic pulls. Verify capability before collecting and before sending a frame.
const {schema,validate,promptFor}=require('./codex.cjs');
function checkName(name){
  if(typeof name!=='string'||!/^[\w.-]+(?:\/[\w.-]+)?(?::[\w.-]+)?$/.test(name)||
    name.length>100||name.includes('..')||/cloud|remote/i.test(name))throw Error('설치된 로컬 이미지 모델 이름을 입력하세요.');
}
async function call(route,body,signal,request){
  const response=await request('http://127.0.0.1:11434/api/'+route,{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body),
    signal:AbortSignal.any([signal,AbortSignal.timeout(route==='show'?4000:90000)]),
    redirect:'error',credentials:'omit'
  });
  if(!response.ok)throw Error('Ollama 응답을 확인할 수 없습니다.');
  return response.json();
}
async function verify(model,signal,request=fetch){
  checkName(model);
  let info;
  try{ info=await call('show',{model},signal,request) }
  catch{signal.throwIfAborted();throw Error('Ollama를 실행하고 로컬에 설치한 모델 이름을 확인하세요.')}
  if(!info||info.remote_host||info.remote_model||info.details?.remote_model||
    !Array.isArray(info.capabilities)||!info.capabilities.includes('vision'))
    throw Error('로컬에서 이미지 입력을 지원하는 모델만 사용할 수 있습니다.');
}
async function guide(png,text,model,signal,request=fetch){
  await verify(model,signal,request);
  signal.throwIfAborted();
  try{
    const response=await call('chat',{model,stream:false,format:schema,options:{temperature:0,num_predict:500},messages:[
      {role:'user',content:promptFor(text),images:[png.toString('base64')]}
    ]},signal,request);
    return validate(JSON.parse(response.message.content));
  }catch{signal.throwIfAborted();throw Error('Ollama에서 화면 안내를 받지 못했습니다. 모델과 응답 형식을 확인하세요.')}
}
module.exports={verify,guide};
