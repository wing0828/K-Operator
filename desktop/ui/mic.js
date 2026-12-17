'use strict';
class Microphone extends AudioWorkletProcessor {
  constructor(){super();this.block=new Float32Array(480);this.i=0}
  process(inputs){
    const channel=inputs[0]?.[0];
    if(channel)for(const sample of channel){
      this.block[this.i++]=sample;
      if(this.i===480){this.port.postMessage(this.block);this.i=0}
    }
    return true;
  }
}
registerProcessor('ilmoa-mic',Microphone);
