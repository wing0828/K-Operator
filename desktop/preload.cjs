'use strict';
const {contextBridge,ipcRenderer}=require('electron');
const actions=['license','agree','status','find','next','send','apply','cancel','transcribe','document','count','calendar','holidays','listen'];
const bridge=Object.fromEntries(actions.map(key=>[key,value=>ipcRenderer.invoke('ilmoa:'+key,value)]));
bridge.command=cb=>{ipcRenderer.on('ilmoa:command',(_,v)=>cb(v))};
contextBridge.exposeInMainWorld('ilmoa',bridge);
