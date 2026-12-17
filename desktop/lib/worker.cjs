'use strict';
const action=process.argv[2]==='recognize'
  ?p=>require('./ocr.cjs').recognize(p.frame,p.target)
  :p=>require('./voice.cjs').transcribe(p);
process.on('disconnect',()=>process.exit(0));
process.on('message',async({id,payload})=>{
  try{process.send({id,result:await action(payload)})}
  catch(error){
    const msg=error.message||'';
    process.send({id,error:/^[가-힣0-9]/.test(msg)&&!/[\\/\n]/.test(msg)?msg:'로컬 모델을 실행하지 못했습니다. 설치 상태를 확인하세요.'});
  }
});
