'use strict';
// Opensky app/label-worker.js (MIT). Adapted to Korean + English, dual polarity,
// local-only model files, shared with benchmark. BGRA to opaque RGBA grayscale.
const {readFileSync}=require('node:fs');
const {dirname,join}=require('node:path');
const {gunzipSync}=require('node:zlib');
const {candidates,coalesce}=require('./perception.cjs');
const engines=new Map();
async function engine(language){
  if(engines.has(language))return engines.get(language);
  const {createOCREngine,supportsFastBuild}=await import('tesseract-wasm');
  const wasm=supportsFastBuild()?'tesseract-core.wasm':'tesseract-core-fallback.wasm';
  const instance=await createOCREngine({wasmBinary:readFileSync(join(dirname(require.resolve('tesseract-wasm')),wasm))});
  const trained=require.resolve('@tesseract.js-data/'+language+'/4.0.0_best_int/'+language+'.traineddata.gz');
  instance.loadModel(gunzipSync(readFileSync(trained)));
  instance.setVariable('tessedit_pageseg_mode','11');
  engines.set(language,instance);
  return instance;
}
function grayscale(pixels,invert){
  const data=new Uint8ClampedArray(pixels.length);
  for(let i=0;i<data.length;i+=4){
    const gray=(pixels[i]*29+pixels[i+1]*150+pixels[i+2]*77)>>8;
    data[i]=data[i+1]=data[i+2]=invert?255-gray:gray;
    data[i+3]=255;
  }
  return data;
}
async function words(frame,language,invert=false){
  const api=await engine(language);
  try {
    api.loadImage({width:frame.width,height:frame.height,data:grayscale(frame.pixels,invert)});
    return api.getTextBoxes('word').filter(w=>w.text.trim());
  } finally {api.clearImage()}
}
async function recognize(frame,target){
  const paddle=require('./paddle.cjs');
  if(paddle.available()){
    const boxes=await paddle.words(frame);
    return candidates(boxes,target,frame.width,frame.height);
  }
  const lang=/\p{Script=Hangul}/u.test(target)?'kor':'eng';
  const groups=[];
  for(const invert of [false,true]){
    const boxes=await words(frame,lang,invert);
    groups.push(...candidates(boxes,target,frame.width,frame.height));
  }
  return coalesce(groups,frame.width,frame.height);
}
module.exports={recognize,words};
