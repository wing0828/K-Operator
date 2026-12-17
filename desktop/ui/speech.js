'use strict';
// Port of Opendive src/voice/recorder.ts (MIT) to Web Audio float frames.
// 30 ms, 20th-percentile adaptive noise floor, 3-frame onset, 720 ms hangover.
class VoiceGate {
  constructor(){this.levels=[];this.run=0;this.silent=0;this.frames=0;this.speaking=false}
  push(samples){
    this.frames++;
    let sum=0;for(const v of samples)sum+=v*v;
    const level=Math.sqrt(sum/samples.length)*32768;
    if(!this.speaking){
      this.levels.push(level);
      if(this.levels.length>25)this.levels.shift();
    }
    const floor=this.levels.length<5?0:[...this.levels].sort((a,b)=>a-b)[Math.floor(this.levels.length*.2)];
    const loud=level>=Math.max(185,floor*1.7);
    this.run=loud?this.run+1:0;
    if(this.run>=3)this.speaking=true;
    this.silent=loud?0:this.silent+1;
    return {level:Math.min(1,level/3200),speech:this.speaking,done:this.frames>=490||
      (this.speaking?this.silent>=24:this.frames>=267)};
  }
}
// null means ordinary speech, an empty string means the name alone.
function callRequest(text,name){
  if(!/^[가-힣a-z0-9 ]{1,24}$/iu.test(name)||!name.trim())return null;
  const letters=name.replaceAll(' ','').split('').join('\\s*');
  const prefix=new RegExp('^'+letters+'(?:\\s*[아야])?(?:[\\s,，.!?。！？]+|$)','iu');
  const input=text.normalize('NFC').trim(),match=prefix.exec(input);
  if(!match)return null;
  const rest=input.slice(match[0].length);
  // A name can itself be the label of the button the user wants to find.
  if(/^(?:찾아|보여|눌러|클릭|열어|어디|선택|알려)(?:\s*(?:줘|주세요|해|요|야|있어|있어요))*[.!?]?$/.test(rest))return null;
  return rest;
}
if(typeof module!=='undefined')module.exports={VoiceGate,callRequest};
