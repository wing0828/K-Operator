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
if(typeof module!=='undefined')module.exports=VoiceGate;
