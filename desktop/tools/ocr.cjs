'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const base='https://huggingface.co/monkt/paddleocr-onnx/resolve/7b02d0a30a07ba2b92ad1ff5a8941ae2c633de65/';
const files=[
  ['detection/v3/det.onnx','ee40e80071ba3a320d4efda75f3e22047a7d049e9bf7bcaaf9daea23fc21b935'],
  ['languages/korean/rec.onnx','322f140154c820fcb83c3d24cfe42c9ec70dd1a1834163306a7338136e4f1eaa'],
  ['languages/korean/dict.txt','a88071c68c01707489baa79ebe0405b7beb5cca229f4fc94cc3ef992328802d7']
];
const dir=path.resolve(__dirname,'../models');
const hash=bytes=>crypto.createHash('sha256').update(bytes).digest('hex');
async function install(){
  fs.mkdirSync(dir,{recursive:true});
  for(const [name,sha] of files){
    const file=path.join(dir,path.basename(name));
    if(fs.existsSync(file)&&hash(fs.readFileSync(file))===sha)continue;
    const res=await fetch(base+name,{signal:AbortSignal.timeout(120000)});
    if(!res.ok)throw Error('다운로드 실패 '+res.status);
    const data=Buffer.from(await res.arrayBuffer());
    if(hash(data)!==sha)throw Error('한국어 모델의 SHA-256 검증에 실패했습니다.');
    fs.writeFileSync(file,data);
  }
  console.log('한국어 화면 인식 모델 확인 완료');
}
install().catch(e=>{console.error(e.message);process.exitCode=1});
