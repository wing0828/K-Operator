const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('hint',{onMark:fn=>ipcRenderer.on('mark',(_,value)=>fn(value))});
