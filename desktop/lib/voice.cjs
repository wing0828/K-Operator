'use strict';
const {join}=require('node:path');
const {existsSync}=require('node:fs');
const root=join(__dirname,'..','models');
const assets=['base-encoder.int8.onnx','base-decoder.int8.onnx','base-tokens.txt'].map(n=>join(root,n));
const ready=()=>assets.every(file=>existsSync(file));
let decoder;
async function transcribe(samples){
  if(!(samples instanceof Float32Array)||samples.length<3200||samples.length>16*16000||!samples.every(Number.isFinite))
    throw Error('0.2초에서 16초 사이로 말해 주세요.');
  if(!ready())throw Error('한국어 음성 모델이 없습니다. npm run voice로 준비하세요.');
  if(!decoder){
    // localdive's local sherpa-onnx pipeline, modified to use Korean Whisper.
    process.env.ORT_DISABLE_TELEMETRY='1';
    const {OfflineRecognizer}=require('sherpa-onnx-node');
    const [encoder,decoderPath,tokens]=assets;
    decoder=new OfflineRecognizer({
      featConfig:{sampleRate:16000,featureDim:80},
      modelConfig:{whisper:{encoder,decoder:decoderPath,language:'ko',task:'transcribe'},tokens,numThreads:2,provider:'cpu',debug:0},
      decodingMethod:'greedy_search'
    });
  }
  const stream=decoder.createStream();
  stream.acceptWaveform({sampleRate:16000,samples});
  const result=await decoder.decodeAsync(stream);
  return String(result.text||'').trim().slice(0,500);
}
module.exports={transcribe,ready};
