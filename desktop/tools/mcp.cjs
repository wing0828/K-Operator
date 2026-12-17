'use strict';
// Freefall/localdive stdio handoff adapted to single-direction draft requests.
// No listener, shell, clipboard, capture or approval capability.
const {spawn}=require('node:child_process');
const {join}=require('node:path');
const {createInterface}=require('node:readline');
const {productName,version}=require('../../package.json');
const versions=['2025-11-25','2025-06-18','2025-03-26','2024-11-05'];
const tools=[{
  name:'ilmoa_prepare',
  description:productName+'에서 한국어 화면 안내 요청 초안을 엽니다. 화면 선택, 분석, 클릭은 사용자가 직접 진행합니다. 민감한 정보는 넣지 마세요. 비상업적 용도 전용.',
  inputSchema:{type:'object',additionalProperties:false,properties:{text:{type:'string',minLength:1,maxLength:300}},required:['text']}
}];
function valid(text){
  return typeof text==='string'&&text.trim().length>0&&text.length<=300&&!/[\p{Cc}\p{Cf}]/u.test(text);
}
function serve(input,output,show){
  const lines=createInterface({input,crlfDelay:Infinity});
  let ready=false,started=false;
  const send=(id,body)=>output.write(JSON.stringify({jsonrpc:'2.0',id,...body})+'\n');
  const error=(id,code,message)=>send(id,{error:{code,message}});
  lines.on('line',async line=>{
    if(!line.trim())return;
    if(line.length>16384)return error(null,-32600,'Request too large');
    let msg;
    try{msg=JSON.parse(line)}catch{return error(null,-32700,'Invalid JSON')}
    if(!msg||msg.jsonrpc!=='2.0'||typeof msg.method!=='string')return error(null,-32600,'Invalid request');
    const {method,id,params}=msg;
    if(id===undefined){
      if(method==='notifications/initialized'&&started)ready=true;
      return;
    }
    if(!['number','string'].includes(typeof id))return error(null,-32600,'Invalid id');
    if(method==='initialize'){
      started=true;ready=false;
      return send(id,{result:{protocolVersion:versions.includes(params?.protocolVersion)?params.protocolVersion:versions[0],
        capabilities:{tools:{}},serverInfo:{name:'ilmoa',title:productName,version}}});
    }
    if(method==='ping')return send(id,{result:{}});
    if(!ready)return error(id,-32600,'Initialize first');
    if(method==='tools/list')return send(id,{result:{tools}});
    if(method!=='tools/call')return error(id,-32601,'Unknown method');
    const a=params?.arguments;
    if(params?.name!==tools[0].name||!valid(a?.text)||Object.keys(a).length!==1)return error(id,-32602,'Expected one Korean request');
    let text='앱 시작을 요청했습니다. '+productName+'에서 내용을 확인하고 화면을 선택하세요. 아직 분석하거나 클릭하지 않았습니다.',isError=false;
    try{await show(a.text.trim())}catch{isError=true;text='이미 검토 중인 요청이 있거나 '+productName+'를 시작할 수 없습니다.'}
    send(id,{result:{content:[{type:'text',text}],isError}});
  });
}
if(require.main===module){
  let current;
  serve(process.stdin,process.stdout,text=>new Promise((resolve,reject)=>{
    if(current)return reject(Error());
    const child=current=spawn(process.execPath,[join(__dirname,'launch.cjs'),'--ilmoa-request'],{
      env:{...process.env,ILMOA_DRAFT:text},windowsHide:true,stdio:'ignore'
    });
    child.once('error',()=>{current=null;reject(Error())});
    child.once('exit',()=>{current=null});
    child.once('spawn',resolve);child.unref();
  }));
}
module.exports={serve,valid};
