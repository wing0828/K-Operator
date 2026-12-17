'use strict';
// Opensky GNOME protocol, narrowed to a session-scoped pointer, no keyboard or stored grants.
const {spawn}=require('node:child_process');
const {join}=require('node:path');
const unavailable='GNOME 화면 공유가 종료되었거나 포인터를 확인할 수 없습니다. 공유 권한과 Python GI, GStreamer, PipeWire를 확인하세요.';
function logicalPoint(monitor,point){
  const {x,y,width,height}=monitor;
  if(![x,y,width,height].every(Number.isSafeInteger)||width<2||height<2||width>32768||height>32768||
    ![point.x,point.y].every(v=>Number.isFinite(v)&&v>0&&v<1))throw Error(unavailable);
  const dx=Math.round(width*point.x),dy=Math.round(height*point.y);
  if(dx<1||dy<1||dx>=width-1||dy>=height-1)throw Error(unavailable);
  return {x:x+dx,y:y+dy};
}
function open(signal){
  signal.throwIfAborted();
  const child=spawn('/usr/bin/python3',['-I',join(__dirname,'gnome.py')],{stdio:['pipe','pipe','ignore']});
  let request,monitor,closed=false,id=0,header,total=0,chunks=[];
  function close(){
    if(closed)return;
    closed=true;
    signal.removeEventListener('abort',close);
    child.stdin.end();
    if(child.exitCode===null)setTimeout(()=>{if(child.exitCode===null)child.kill()},1500).unref();
    if(request){clearTimeout(request.timer);request.reject(Error(unavailable));request=null}
  }
  signal.addEventListener('abort',close,{once:true});
  child.once('error',close);child.once('exit',close);child.stdin.on('error',close);child.stdout.on('error',close);
  function resolve(data){
    const pending=request;
    request=null;header=null;total=0;chunks=[];
    clearTimeout(pending.timer);pending.resolve(data);
  }
  child.stdout.on('data',part=>{
    if(!request)return close();
    if(!header){
      const n=part.indexOf(10);
      if(n<0){
        total+=part.length;
        if(total>2048)return close();
        chunks.push(part);return;
      }
      const line=Buffer.concat([...chunks,part.subarray(0,n)]);
      try{header=JSON.parse(line.toString('utf8'))}catch{return close()}
      if(!header||header.id!==request.id||header.error||header.event)return close();
      if(request.op!=='frame'){
        if(n!==part.length-1||header.bytes)return close();
        return resolve(header);
      }
      const {bytes,width,height}=header;
      if(![bytes,width,height].every(Number.isSafeInteger)||width<80||height<60||bytes>67200000||bytes!==width*height*4)return close();
      total=0;chunks=[];part=part.subarray(n+1);
    }
    chunks.push(part);total+=part.length;
    if(total>header.bytes)return close();
    if(total===header.bytes)resolve({...header,pixels:Buffer.concat(chunks,total)});
  });
  function ask(op,fields={}){
    signal.throwIfAborted();
    if(request||closed)throw Error(unavailable);
    return new Promise((resolve,reject)=>{
      request={op,id:++id,resolve,reject,timer:setTimeout(close,op==='start'?60000:5000)};
      child.stdin.write(JSON.stringify({op,id,...fields})+'\n');
    });
  }
  return {
    async start(){monitor=(await ask('start')).monitor;logicalPoint(monitor,{x:.5,y:.5})},
    frame:()=>ask('frame'),settle:()=>ask('settle'),
    async click(point,verify){
      const target=logicalPoint(monitor,point);
      await ask('move',target);
      await verify();
      await ask('click',target);
    },close
  };
}
module.exports={open,logicalPoint};
