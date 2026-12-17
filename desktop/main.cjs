'use strict';
const {app,BrowserWindow,ipcMain,globalShortcut,screen,shell}=require('electron');
const {sendTalk}=require('./lib/talk.cjs');
const {openShare}=require('./lib/kakao-share.cjs');
const {join}=require('node:path');
const {readFileSync}=require('node:fs');
const {randomUUID}=require('node:crypto');
const {pathToFileURL}=require('node:url');
const {requests,allowAction,fixed,objectSuffix}=require('./lib/language.cjs');
const {newPlan,act}=require('./lib/guard.cjs');
const {counts}=require('./lib/count.cjs');
const {mark,stable}=require('./lib/perception.cjs');
const view=require('./lib/screen.cjs'),work=require('./lib/work.cjs'),codex=require('./lib/codex.cjs');
const {holiday,offline}=require('./lib/holidays.cjs');
const ollama=require('./lib/ollama.cjs');
const root=join(__dirname,'..');
const ui=name=>join(__dirname,'ui',name+'.html');
const smoke=process.argv.includes('--ilmoa-smoke');
const draft=!app.isPackaged&&process.argv.includes('--ilmoa-request')&&require('./tools/mcp.cjs').valid(process.env.ILMOA_DRAFT)
  ?process.env.ILMOA_DRAFT:null;
delete process.env.ILMOA_DRAFT;
let win,overlay,practice,documentWindow,proposal,accepted=false,microphoneUntil=0;
let portal;
let active=new AbortController(),timer=null,hotkey=false,stopkey=false;
const url=pathToFileURL(ui('index')).href;
const secure={sandbox:true,contextIsolation:true,nodeIntegration:false,webSecurity:true};
function protect(w){
  w.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  w.webContents.on('will-navigate',e=>e.preventDefault());
  w.webContents.on('will-attach-webview',e=>e.preventDefault());
  w.setMenuBarVisibility(false);
  return w;
}
function reset(){
  active.abort();active=new AbortController();portal=null;
  clearTimeout(timer);overlay?.hide();proposal=null;
  return active.signal;
}
function notify(key){
  if(!win||win.isDestroyed()||!accepted)return;
  if(key==='stop'){reset();microphoneUntil=0;win.show()}
  win.webContents.send('ilmoa:command',key);
}
function bind(key,fn){
  ipcMain.handle('ilmoa:'+key,async(event,payload)=>{
    if(!win||win.isDestroyed()||event.sender!==win.webContents||event.senderFrame!==win.webContents.mainFrame||event.senderFrame.url!==url||
       (!accepted&&!['license','agree'].includes(key)))throw Error('직접 '+app.getName()+'를 열고 이용 조건을 확인하세요.');
    let operation;
    try{
      const result=fn(payload);
      operation=active;
      return await result;
    }catch(e){
      if(e.name==='AbortError')throw Error('중단되었습니다.');
      throw Error(e.message?.includes(':\u005c')?'로컬 구성 요소가 올바르게 설치되어 있지 않습니다.':e.message||'작업을 완료하지 못했습니다.');
    }finally{
      if(operation===active&&portal&&!proposal&&['find','apply','next'].includes(key))reset();
    }
  });
}
function setPlan(p){
  clearTimeout(timer);proposal={...p,token:randomUUID()};
  timer=setTimeout(()=>{reset();win?.webContents.send('ilmoa:command','expire')},Math.max(0,p.expires-Date.now()));
  return proposal.token;
}
function consume(token,op){
  const p=proposal;
  if(!p||p.token!==token||p.op!==op||Date.now()>p.expires)throw Error('기한이 지났습니다. 다시 확인하세요.');
  proposal=null;clearTimeout(timer);return p;
}
async function practiceFrame(){
  if(!practice){
    practice=protect(new BrowserWindow({show:false,width:960,height:540,useContentSize:true,frame:false,
      webPreferences:{...secure,offscreen:true,backgroundThrottling:false}}));
    await practice.loadFile(ui('practice'));
    await practice.webContents.executeJavaScript('document.fonts.ready.then(()=>true)');
    await view.wait(350);
  }
  const image=await practice.webContents.capturePage(undefined,{stayHidden:true,stayAwake:true});
  return view.frameOf(image.resize({width:960,height:540}),'practice');
}
async function observe(id,signal){
  signal.throwIfAborted();
  if(id==='practice')return practiceFrame();
  if(smoke)throw Error('점검 모드에서는 연습 화면만 열 수 있습니다.');
  if(!view.displays().some(d=>d.id===id))throw Error('대상 화면을 다시 선택하세요.');
  const visible=win.isVisible();
  if(visible)win.hide();
  try{
    await view.wait(280);signal.throwIfAborted();
    if(id==='gnome'&&!portal){
      portal=require('./lib/portal.cjs').open(signal);
      await portal.start();signal.throwIfAborted();
    }
    return await view.capture(id,portal);
  }finally{if(visible&&win&&!win.isDestroyed())win.show()}
}
async function showPoint(frame,point,signal){
  if(frame.id==='practice'||view.info.wayland)return;
  const current=await observe(frame.id,signal);
  signal.throwIfAborted();
  if(!stable(frame,current,point))throw Error('버튼 위치가 바뀌었습니다. 화면을 다시 확인하세요.');
  if(!overlay){
    overlay=protect(new BrowserWindow({show:false,frame:false,transparent:true,alwaysOnTop:true,skipTaskbar:true,focusable:false,hasShadow:false,
      webPreferences:{...secure,preload:join(__dirname,'mark.cjs')}}));
    overlay.setIgnoreMouseEvents(true);
    overlay.setAlwaysOnTop(true,'floating');
    await overlay.loadFile(ui('overlay'));
  }
  signal.throwIfAborted();
  const d=view.selected(frame.id);
  win.hide();
  view.draw(overlay,d,point);
  const restore=()=>{overlay?.hide();if(win&&!win.isDestroyed())win.show()};
  signal.addEventListener('abort',restore,{once:true});
  setTimeout(()=>{if(!signal.aborted){signal.removeEventListener('abort',restore);restore()}},4000);
}
function preview(frame,points=[]){
  const {width,height}=frame;
  return {width,height,png:frame.image.toDataURL(),points:points.slice(0,10).map(p=>mark(width,height,p))};
}
async function find({text,id,mode,provider,model,direct}){
  const signal=reset(),steps=requests(text,mode,provider,direct),request=steps[0];
  if(request.kind!=='find')return {control:request.kind};
  if(!['guide','act'].includes(mode)||!['local','codex','ollama'].includes(provider))throw Error('잘못된 모드입니다.');
  if(id==='gnome'&&(mode!=='act'||provider!=='local'))throw Error('GNOME 클릭은 해줘와 로컬 인식을 선택하세요. 안내만 원하면 화면 공유를 선택하세요.');
  if(provider==='ollama'){
    if(smoke)throw Error('점검 모드입니다.');
    await ollama.verify(model,signal);
  }
  const cursor=direct&&id!=='practice'&&!view.info.wayland?screen.getCursorScreenPoint():null;
  const frame=await observe(id,signal);
  signal.throwIfAborted();
  if(provider!=='local'){
    const name=provider==='codex'?'Codex':'이 기기의 Ollama · '+model;
    const token=setPlan({...newPlan(request,'guide',frame,[]),op:'send',provider,model});
    return {...preview(frame),token,op:'send',message:'화면 한 장과 요청을 '+name+'에 보냅니다. 개인 정보가 보인다면 취소하세요.',prompt:request.text};
  }
  return locateStep({steps,index:0,mode,direct,cursor},frame,signal);
}
async function locateStep(flow,frame,signal){
  signal.throwIfAborted();
  const {steps,index}=flow,request=steps[index],id=frame.id;
  const mode=request.guideOnly?'guide':flow.mode;
  const {pixels,width,height}=frame;
  const points=await work.job('recognize',{frame:{pixels,width,height},target:request.target},signal);
  signal.throwIfAborted();
  const name='“'+request.target+'”';
  const object=name+objectSuffix(request.target);
  const out={...preview(frame,points),message:''};
  if(steps.length>1)out.steps={targets:steps.map(s=>s.target),index};
  if(!points.length)out.message=object+' 찾지 못했습니다. 실제 글자를 짧게 입력하거나 Codex 안내를 선택하세요.';
  else if(points.length>1)out.message=name+' 후보가 '+points.length+'개입니다. 잘못 누르지 않도록 위치만 표시했습니다.';
  else{
    const point=points[0];
    const row=point.y<.34?'위쪽':point.y>.66?'아래쪽':'가운데';
    const col=point.x<.34?'왼편':point.x>.66?'오른편':'중앙';
    const where=row==='가운데'&&col==='중앙'?'가운데':row+' '+col;
    out.message=where+'에서 '+object+' 찾았습니다.';
    if(allowAction(request,points,mode)&&view.inputAllowed(id)){
      const center=out.points[0];
      const width=Math.min(frame.width,Math.max(160,Math.ceil(center.rx*2+80)));
      const height=Math.min(frame.height,Math.max(80,Math.ceil(center.ry*2+42)));
      const x=Math.max(0,Math.min(frame.width-width,Math.round(center.x-width/2)));
      const y=Math.max(0,Math.min(frame.height-height,Math.round(center.y-height/2)));
      out.closeup=frame.image.crop({x,y,width,height}).toDataURL();
      out.op='apply';out.token=setPlan({...newPlan(request,mode,frame,points),op:'apply',flow});
      if(!flow.direct)out.message+=' 위치를 확인한 뒤 승인하세요.';
    }else{
      if(mode==='act')out.message+=request.risky?' 민감한 동작은 직접 진행하세요.':!view.inputAllowed(id)?' 이 환경에서는 안내만 가능합니다. 기본 모니터와 접근성 권한을 확인하세요.':' 확실하지 않아 위치만 표시합니다.';
      if(mode==='guide'&&!request.risky&&point.confidence>=.78&&!point.partial)await showPoint(frame,point,signal);
    }
  }
  if(steps.length>index+1&&!out.op&&points.length===1&&!points[0].partial&&points[0].confidence>=.78&&mode==='guide'){
    out.op='next';
    out.token=setPlan({...newPlan(request,mode,frame,points),op:'next',flow});
  }
  return out;
}
async function next(token){
  const p=consume(token,'next'),signal=active.signal;
  const frame=await observe(p.frame.id,signal);
  return locateStep({...p.flow,index:p.flow.index+1},frame,signal);
}
async function apply(token){
  const p=consume(token,'apply'),signal=active.signal,id=p.frame.id;
  const demo=id==='practice';
  if(smoke&&!demo)throw Error('연습 전용입니다.');
  if(!demo&&p.flow.direct&&!win.isFocused())throw Error('앱을 전환해 바로 실행을 중단했습니다.');
  const pos=demo||portal?null:p.flow.cursor||screen.getCursorScreenPoint();
  if(!demo)win.hide();
  try{
    if(portal)await portal.settle();
    const result=await act(p,{
      stopped:()=>signal.aborted,
      observe:async()=>{
        await view.wait(demo?85:350);signal.throwIfAborted();
        return demo?practiceFrame():view.capture(id,portal);
      },
      click:async point=>{
        if(demo){
          const x=Math.round(point.x*960),y=Math.round(point.y*540);
          for(const type of ['mouseDown','mouseUp'])
            practice.webContents.sendInputEvent({type,x,y,button:'left',clickCount:1});
        }else{
          const verify=async()=>{
            signal.throwIfAborted();
            if(!stable(p.frame,await view.capture(id,portal),point))throw Error('커서를 옮기자 화면이 바뀌어 클릭하지 않았습니다. 위치를 직접 확인하세요.');
            signal.throwIfAborted();
            if(Date.now()>p.expires)throw Error('승인 시간이 끝났습니다.');
          };
          if(portal)await portal.click(point,verify);
          else{
            await view.nativeClick(id,point,pos,()=>signal.aborted,verify);
            if(p.flow.direct)p.flow.cursor=screen.getCursorScreenPoint();
          }
        }
      }
    });
    signal.throwIfAborted();
    const out={message:result.message,...(demo&&result.after?preview(result.after):{})};
    if(p.flow.index+1<p.flow.steps.length){
      if(result.changed){
        out.op='next';
        out.token=setPlan({...newPlan(p.request,'guide',result.after,[]),op:'next',flow:p.flow});
        if(!p.flow.direct)out.message+=' 결과가 맞으면 다음 위치를 찾으세요.';
      }else out.message+=' 남은 단계를 중단했습니다.';
    }
    return out;
  }finally{if(!demo&&win&&!win.isDestroyed())win.show()}
}
async function send(token){
  const p=consume(token,'send'),signal=active.signal;
  if(smoke)throw Error('점검 모드에서는 전송할 수 없습니다.');
  const png=p.frame.image.toPNG();
  const answer=p.provider==='ollama'?await ollama.guide(png,p.request.text,p.model,signal):await codex.guide(png,p.request.text,signal);
  signal.throwIfAborted();
  const out={...preview(p.frame,answer.points),message:answer.message};
  if(answer.points.length&&Date.now()<p.expires&&!p.request.risky){
    try{await showPoint(p.frame,answer.points[0],signal)}catch{signal.throwIfAborted();out.message+=' 화면이 바뀌었을 수 있어 원래 이미지에만 표시했습니다.'}
  }
  return out;
}
function checkTalk({method,mode,id,provider}){
  if(method==='practice')return;
  if(smoke)throw Error('점검 모드에서는 연습용 채팅만 열 수 있습니다.');
  if(!win.isFocused())throw Error('앱을 전환해 카톡 요청을 중단했습니다.');
  if(mode!=='act'||provider!=='local'||!view.displays().some(d=>d.id===id))
    throw Error('대상을 실제 화면으로 바꾸고 로컬 인식과 해줘를 선택하세요.');
}
function setup(){
  bind('license',()=>readFileSync(join(root,'LICENSE'),'utf8'));
  bind('agree',()=>{accepted=true;return {draft}});
  bind('status',async()=>({os:view.info.os,hotkey,stopkey,displays:view.displays(),voice:require('./lib/voice.cjs').ready(),
    ocr:require('./lib/paddle.cjs').available(),codex:smoke?false:await codex.signedIn()}));
  bind('talkSend',async data=>{
    checkTalk(data);
    const signal=reset();
    microphoneUntil=0;
    try{return await sendTalk(data,signal)}
    finally{if(!smoke&&!signal.aborted&&win&&!win.isDestroyed())win.show()}
  });
  bind('talkShare',async data=>{
    checkTalk({...data,method:'share'});
    const signal=reset();
    microphoneUntil=0;
    await openShare(data,url=>shell.openExternal(url),signal);
  });
  bind('find',find);bind('next',next);bind('apply',apply);bind('send',send);
  bind('cancel',()=>{reset();microphoneUntil=0});
  bind('listen',()=>{if(smoke)return false;reset();microphoneUntil=Date.now()+9000;return true});
  bind('transcribe',async samples=>{
    microphoneUntil=0;
    if(!(samples instanceof Float32Array)||samples.length>256000)throw Error('녹음이 너무 깁니다.');
    const signal=reset();
    const text=await work.job('transcribe',samples,signal);signal.throwIfAborted();
    return {text,control:fixed(text)};
  });
  bind('count',text=>{
    if(typeof text!=='string'||text.length>16000)throw Error('1만 6천 자 이내로 입력하세요.');
    return counts(text);
  });
  bind('calendar',offline);
  bind('holidays',v=>{if(smoke)throw Error('점검 모드입니다.');return holiday(v)});
  bind('document',async()=>{
    if(documentWindow&&!documentWindow.isDestroyed()){documentWindow.show();return}
    documentWindow=protect(new BrowserWindow({width:1160,height:875,show:!smoke,webPreferences:{...secure,offscreen:smoke}}));
    await documentWindow.loadFile(join(root,'일모아.html'));
  });
}
app.whenReady().then(async()=>{
  if(!app.isPackaged&&process.argv.includes('--ilmoa-bench')){await require('./test/benchmark.cjs').start(app);return}
  if(smoke){await require('./test/smoke.cjs').start(app,boot);return}
  await boot();
}).catch(err=>{console.error(err.message);app.exit(1)});
async function boot(){
  win=protect(new BrowserWindow({width:990,height:790,minWidth:690,minHeight:600,show:false,backgroundColor:'#f4f6fa',
    title:app.getName()+' · 화면 도우미',webPreferences:{...secure,partition:smoke?'practice':undefined,offscreen:smoke,backgroundThrottling:!smoke,preload:join(__dirname,'preload.cjs')}}));
  win.webContents.session.setPermissionRequestHandler((contents,permission,cb,details)=>{
    cb(!smoke&&!!win&&!win.isDestroyed()&&contents===win.webContents&&contents.getURL()===url&&accepted&&permission==='media'&&
      details.mediaTypes?.length===1&&details.mediaTypes[0]==='audio'&&Date.now()<microphoneUntil);
  });
  win.webContents.session.setPermissionCheckHandler((contents,permission)=>Boolean(!smoke&&win&&!win.isDestroyed()&&contents===win.webContents&&permission==='media'&&accepted&&Date.now()<microphoneUntil));
  setup();
  win.webContents.on('did-start-navigation',(_,u,isInPlace,main)=>{if(main&&!isInPlace){accepted=false;reset();microphoneUntil=0}});
  win.on('closed',()=>{reset();win=null;app.quit()});
  if(!smoke){
    hotkey=globalShortcut.register('CommandOrControl+Shift+Space',()=>{if(accepted){win.show();notify('mic')}});
    stopkey=globalShortcut.register('CommandOrControl+Shift+Backspace',()=>notify('stop'));
  }
  await win.loadFile(ui('index'));
  if(!smoke)win.show();
  return win;
}
app.on('will-quit',()=>{active.abort();clearTimeout(timer);globalShortcut.unregisterAll();work.close()});
