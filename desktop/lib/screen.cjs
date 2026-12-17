'use strict';
const {desktopCapturer,screen,systemPreferences,nativeImage}=require('electron');
const {setTimeout:wait}=require('node:timers/promises');
const {grid,mark}=require('./perception.cjs');
const {pointForDisplay,platformInfo}=require('./guard.cjs');
const info=platformInfo(process.platform,process.env.WAYLAND_DISPLAY?'wayland':process.env.XDG_SESSION_TYPE||'x11',process.arch);
const gnome=info.wayland&&/(^|:)gnome(:|$)/i.test(process.env.XDG_CURRENT_DESKTOP||'');
function frameOf(image,id){
  if(!image||image.isEmpty())throw Error('화면을 읽지 못했습니다. 화면 기록 권한과 선택한 모니터를 확인하세요.');
  const {width,height}=image.getSize();
  if(width<80||height<60||width*height>4608000)throw Error('화면 크기가 지원 범위를 벗어났습니다.');
  const pixels=image.toBitmap({scaleFactor:1});
  const frame={pixels,width,height,id};
  return {...frame,grid:grid(frame),image};
}
function displays(){
  if(info.wayland){
    const choices=[{id:'portal',name:'화면 공유 · 안내',primary:false}];
    if(gnome)choices.push({id:'gnome',name:'GNOME · 클릭 허용 요청',primary:false});
    return choices;
  }
  const primary=screen.getPrimaryDisplay();
  return screen.getAllDisplays().map((d,i)=>({id:String(d.id),name:(d.id===primary.id?'기본':'보조')+' 화면 '+(i+1)+' · '+d.size.width+' × '+d.size.height,primary:d.id===primary.id}));
}
function selected(id){
  const d=screen.getAllDisplays().find(d=>String(d.id)===id);
  if(!d)throw Error('선택했던 화면이 없습니다. 화면을 다시 선택하세요.');
  return d;
}
function linuxImage({width,height,pixels}){
  if(pixels.length!==width*height*4||width*height>16800000)throw Error('공유 화면 크기를 확인할 수 없습니다.');
  for(let i=3;i<pixels.length;i+=4)pixels[i]=255;
  const raw=nativeImage.createFromBitmap(pixels,{width,height,scaleFactor:1});
  const ratio=Math.min(1,2560/width,1600/height);
  return ratio===1?raw:raw.resize({width:Math.round(width*ratio)});
}
function x11Image(display){
  const robot=require('@jitsi/robotjs');
  const {width,height}=robot.getScreenSize();
  if(width*height>16800000||width<80||height<60||
     Math.abs(display.bounds.width*display.scaleFactor-width)>2||Math.abs(display.bounds.height*display.scaleFactor-height)>2)
    throw Error('X11 화면 배율을 확인할 수 없습니다.');
  const b=robot.captureScreen(0,0,width,height);
  if(b.bytesPerPixel!==4||b.byteWidth!==width*4)throw Error('이 X11 화면 형식은 지원되지 않습니다.');
  return linuxImage({width,height,pixels:b.image});
}
async function capture(id,portal){
  if(id==='gnome'){
    if(!portal)throw Error('화면 공유를 다시 시작하세요.');
    const frame=frameOf(linuxImage(await portal.frame()),id);
    if(!frame.grid.some(v=>v>5))throw Error('GNOME 공유 화면이 비어 있습니다.');
    return frame;
  }
  const d=info.wayland?null:selected(id);
  const single=screen.getAllDisplays().length===1;
  let image;
  if(process.platform==='linux'&&!info.wayland&&single&&process.env.DISPLAY){
    // Xvfb and X11 without a compositor can return an empty WebRTC thumbnail.
    image=x11Image(d);
  }else{
    const sources=await desktopCapturer.getSources({types:['screen'],thumbnailSize:{width:2560,height:1600},fetchWindowIcons:false});
    let source=sources.find(s=>s.display_id===id);
    if(!source&&sources.length===1&&(info.wayland||single))source=sources[0];
    if(!source)throw Error('화면을 구분할 수 없습니다. 공유 선택을 확인하세요.');
    image=source.thumbnail;
  }
  const frame=frameOf(image,id);
  if(d&&(Math.abs((frame.width/frame.height)/(d.size.width/d.size.height)-1)>.012))
    throw Error('캡처와 실제 화면 비율이 다릅니다. 화면 회전 또는 배율을 확인하세요.');
  if(!frame.grid.some(x=>x>5))throw Error('빈 화면입니다. 화면 기록 권한을 확인하세요.');
  return frame;
}
function inputAllowed(id){
  if(id==='practice'||(id==='gnome'&&gnome))return true;
  if(info.wayland||!info.supported||String(screen.getPrimaryDisplay().id)!==id)return false;
  if(process.platform==='darwin'&&!systemPreferences.isTrustedAccessibilityClient(false))return false;
  return true;
}
function draw(win,d,point){
  const b=d.bounds;
  win.setBounds(b);
  win.webContents.send('mark',{width:b.width,height:b.height,...mark(b.width,b.height,point)});
  win.showInactive();
}
function checkIdle(position,aborted){
  const now=screen.getCursorScreenPoint();
  if(aborted()||Math.hypot(position.x-now.x,position.y-now.y)>3)
    throw Error('마우스 이동 또는 중단 요청으로 취소했습니다.');
}
async function nativeClick(id,point,position,aborted,verify){
  if(!inputAllowed(id))throw Error('화면 또는 접근성 권한을 다시 확인해 주세요.');
  const d=selected(id),target=pointForDisplay(d,point,process.platform);
  const robot=require('@jitsi/robotjs');
  robot.updateScreenMetrics?.();
  const size=robot.getScreenSize();
  if(Math.abs(size.width-target.width)>2||Math.abs(size.height-target.height)>2)
    throw Error('모니터 배율을 확인할 수 없어 클릭을 중단했습니다.');
  checkIdle(position,aborted);
  robot.moveMouse(target.x,target.y);
  await wait(100);
  if(aborted())throw Error('중단되었습니다.');
  await verify();
  if(!inputAllowed(id))throw Error('화면 또는 접근성 권한이 바뀌었습니다.');
  const now=robot.getMousePos();
  if(Math.abs(now.x-target.x)>2||Math.abs(now.y-target.y)>2||aborted())
    throw Error('커서가 목표 위치와 달라 클릭을 중단했습니다.');
  robot.mouseClick('left',false);
}
module.exports={info,frameOf,displays,selected,capture,inputAllowed,draw,nativeClick,wait};
