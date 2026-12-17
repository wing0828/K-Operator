'use strict';
const {fork}=require('node:child_process');
const {join,delimiter}=require('node:path');
// OCR and speech ship different onnxruntime libraries. Keep DLL loading, crashes
// and cancellation isolated across the two runtimes (threads share DLLs).
const pool=new Map();
let seq=0;
function start(type){
  const env={ELECTRON_RUN_AS_NODE:'1',ORT_DISABLE_TELEMETRY:'1'};
  for(const key of ['PATH','SystemRoot','WINDIR','HOME','USERPROFILE','LANG','LC_ALL','TEMP','TMP','TMPDIR']){
    if(process.env[key])env[key]=process.env[key];
  }
  if(type==='transcribe'&&process.platform!=='win32'){
    const lib=join(__dirname,'../../node_modules','sherpa-onnx-'+process.platform+'-'+process.arch);
    const name=process.platform==='darwin'?'DYLD_LIBRARY_PATH':'LD_LIBRARY_PATH';
    env[name]=[lib,process.env[name]].filter(Boolean).join(delimiter);
  }
  const worker=fork(join(__dirname,'worker.cjs'),[type],{
    stdio:['ignore','ignore','ignore','ipc'],serialization:'advanced',execArgv:[],env,windowsHide:true
  });
  const forget=()=>{if(pool.get(type)===worker)pool.delete(type)};
  worker.on('error',forget);worker.once('exit',forget);
  pool.set(type,worker);
  return worker;
}
function job(type,payload,signal){
  signal.throwIfAborted();
  if(!['recognize','transcribe'].includes(type))throw Error('알 수 없는 작업입니다.');
  const worker=pool.get(type)||start(type),id=++seq;
  return new Promise((resolve,reject)=>{
    let settled=false;
    const done=(error,result)=>{
      if(settled)return;
      settled=true;
      clearTimeout(timer);
      signal.removeEventListener('abort',abort);
      worker.off('message',message);worker.off('error',failure);worker.off('exit',failure);
      if(error){
        if(pool.get(type)===worker)pool.delete(type);
        if(!worker.killed)worker.kill();
        reject(error);
      }else resolve(result);
    };
    const abort=()=>done(Error('중단되었습니다.'));
    const failure=()=>done(Error('로컬 분석을 시작하지 못했습니다. 모델 설치를 확인하세요.'));
    const timer=setTimeout(()=>done(Error('분석 시간이 길어 중단했습니다. 다시 시도하세요.')),35000);
    const message=m=>{if(m.id===id)done(m.error?Error(m.error):null,m.result)};
    signal.addEventListener('abort',abort,{once:true});
    worker.on('message',message);worker.once('error',failure);worker.once('exit',failure);
    try{worker.send({id,payload},error=>{if(error)failure()})}catch{failure()}
  });
}
function close(){for(const worker of pool.values())worker.kill();pool.clear()}
module.exports={job,close};
