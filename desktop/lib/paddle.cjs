'use strict';
// Korean UI text: PP-OCRv3 detection + PP-OCRv5 Korean mobile CTC recognition.
// Input is BGRA with a top-left origin. Only recognized labels leave the worker.
const fs=require('node:fs'),path=require('node:path');
const dir=path.join(__dirname,'..','models');
const file=name=>path.join(dir,name);
const available=()=>['det.onnx','rec.onnx','dict.txt'].every(name=>fs.existsSync(file(name)))&&
  !(process.platform==='darwin'&&process.arch==='x64');
let session;
async function load(){
  process.env.ORT_DISABLE_TELEMETRY='1';
  const ort=require('onnxruntime-node');
  const opt={executionProviders:['cpu'],intraOpNumThreads:2,interOpNumThreads:1,graphOptimizationLevel:'all'};
  const [detect,read]=await Promise.all(['det','rec'].map(key=>ort.InferenceSession.create(file(key+'.onnx'),opt)));
  const alphabet=['',...fs.readFileSync(file('dict.txt'),'utf8').trimEnd().split(/\r?\n/),' '];
  return {ort,detect,read,alphabet};
}
function imageData(frame,box,w,h,recognition){
  const {pixels,width,height}=frame;
  const area=w*h,out=new Float32Array(area*3);
  for(let y=0;y<h;y++){
    const srcY=Math.min(height-1,Math.max(0,Math.floor(box.top+(y+.5)*(box.bottom-box.top)/h)));
    for(let x=0;x<w;x++){
      const srcX=Math.min(width-1,Math.max(0,Math.floor(box.left+(x+.5)*(box.right-box.left)/w)));
      const j=(srcY*width+srcX)*4,i=y*w+x;
      out[i]=recognition?pixels[j]/127.5-1:(pixels[j]/255-.485)/.229;
      out[i+area]=recognition?pixels[j+1]/127.5-1:(pixels[j+1]/255-.456)/.224;
      out[i+area*2]=recognition?pixels[j+2]/127.5-1:(pixels[j+2]/255-.406)/.225;
    }
  }
  return out;
}
function regions(map,w,h,frame){
  const boxes=[],q=new Int32Array(w*h),min=.30;
  for(let i=0;i<map.length;i++){
    if(map[i]<min)continue;
    let left=i%w,right=left,top=Math.floor(i/w),bottom=top,start=0,end=1,sum=map[i];
    q[0]=i;map[i]=0;
    while(start<end){
      const k=q[start++],x=k%w,y=Math.floor(k/w);
      left=Math.min(x,left);right=Math.max(x,right);top=Math.min(y,top);bottom=Math.max(y,bottom);
      for(const n of [k-w,k+w,k-1,k+1]){
        if(map[n]>=min&&Math.abs(n%w-x)<=1){q[end++]=n;sum+=map[n];map[n]=0}
      }
    }
    const bw=right-left+1,bh=bottom-top+1;
    if(sum/end<.5||bw<5||bh<4||bh>h*.32||bw<bh*.45||end<16)continue;
    const pad=Math.max(2,Math.min(bh*.72,1.65*bw*bh/(2*bw+2*bh)));
    boxes.push({left:Math.max(0,(left-pad)*frame.width/w),right:Math.min(frame.width,(right+1+pad)*frame.width/w),
      top:Math.max(0,(top-pad)*frame.height/h),bottom:Math.min(frame.height,(bottom+1+pad)*frame.height/h)});
  }
  return boxes;
}
async function run(net,input,shape,ort){
  const result=await net.run({[net.inputNames[0]]:new ort.Tensor('float32',input,shape)});
  return result[net.outputNames[0]];
}
function decode(data,n,steps,size,alphabet){
  let text='',confidence=1,prev=-1;
  if(size!==alphabet.length)throw Error('한국어 사전과 모델이 다릅니다.');
  for(let t=0;t<steps;t++){
    const base=(n*steps+t)*size;
    let best=0;
    for(let c=1;c<size;c++)if(data[base+c]>data[base+best])best=c;
    if(best!==prev&&best!==0){
      text+=alphabet[best];
      confidence=Math.min(confidence,data[base+best]);
    }
    prev=best;
  }
  return {text:text.normalize('NFC').trim(),confidence};
}
async function words(frame){
  session??=load();
  const {ort,detect,read,alphabet}=await session;
  const scale=Math.min(1.25,1280/Math.max(frame.width,frame.height));
  const dim=n=>Math.max(32,Math.round(n*scale/32)*32),w=dim(frame.width),h=dim(frame.height);
  const input=imageData(frame,{left:0,top:0,right:frame.width,bottom:frame.height},w,h,false);
  const map=await run(detect,input,[1,3,h,w],ort);
  const boxes=regions(map.data,map.dims[3],map.dims[2],frame);
  const out=[];
  if(boxes.length>180)throw Error('화면에 글자가 너무 많습니다. 필요한 창을 확대해서 다시 시도하세요.');
  boxes.sort((a,b)=>ratio(a)-ratio(b));
  function ratio(r){return (r.right-r.left)/(r.bottom-r.top)}
  // Limit padding when a long sentence follows short button labels.
  for(let i=0;i<boxes.length;){
    const first=ratio(boxes[i]);
    const batch=[boxes[i++]];
    while(i<boxes.length&&batch.length<6&&ratio(boxes[i])<=Math.max(1.5,first*1.65))batch.push(boxes[i++]);
    const W=Math.max(32,Math.min(480,Math.ceil(ratio(batch.at(-1))*48/8)*8));
    const pixels=new Float32Array(batch.length*3*48*W);
    for(let n=0;n<batch.length;n++){
      const b=batch[n],rw=Math.min(W,Math.ceil(ratio(b)*48));
      const crop=imageData(frame,b,rw,48,true);
      for(let r=0;r<144;r++)pixels.set(crop.subarray(r*rw,(r+1)*rw),(n*144+r)*W);
    }
    const result=await run(read,pixels,[batch.length,3,48,W],ort);
    for(let n=0;n<batch.length;n++){
      const word=decode(result.data,n,result.dims[1],result.dims[2],alphabet);
      if(word.text)out.push({...word,rect:batch[n],flags:3});
    }
  }
  return out.sort((a,b)=>a.rect.top-b.rect.top||a.rect.left-b.rect.left);
}
module.exports={words,available,decode,regions};
