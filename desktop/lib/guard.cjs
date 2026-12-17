'use strict';
const {stable,changedCells}=require('./perception.cjs');
const {allowAction}=require('./language.cjs');
function platformInfo(platform,session,arch){
  const wayland=platform==='linux'&&session==='wayland';
  const supported=['win32','linux','darwin'].includes(platform)&&['x64','arm64'].includes(arch);
  return {wayland,supported,os:({win32:'Windows',linux:wayland?'Linux · Wayland':'Linux · X11',darwin:'macOS'})[platform]||platform};
}
function pointForDisplay(display,point,platform){
  const {bounds,scaleFactor}=display;
  if(bounds.x!==0||bounds.y!==0||!Number.isFinite(scaleFactor)||scaleFactor<=0)throw Error('기본 화면을 선택하세요.');
  const factor=platform==='darwin'?1:scaleFactor;
  const width=Math.round(bounds.width*factor),height=Math.round(bounds.height*factor);
  const x=Math.round(point.x*width),y=Math.round(point.y*height);
  if(![x,y].every(Number.isSafeInteger)||x<1||y<1||x>=width-1||y>=height-1)throw Error('화면 경계의 위치는 직접 확인하세요.');
  return {x,y,width,height};
}
// Transaction object owned by the main process. The renderer cannot supply coordinates.
function newPlan(request,mode,frame,points,now=Date.now()){
  return {request,mode,points,frame,expires:now+45000,used:false};
}
async function act(plan,io){
  if(!plan||plan.used||Date.now()>plan.expires||!allowAction(plan.request,plan.points,plan.mode))
    throw Error('유효한 단일 대상이 없습니다. 화면을 다시 확인하세요.');
  plan.used=true;
  const point=plan.points[0];
  if(io.stopped())throw Error('중단되었습니다.');
  const current=await io.observe();
  if(!stable(plan.frame,current,point))throw Error('화면이나 버튼이 바뀌어 클릭하지 않았습니다. 다시 찾아 주세요.');
  if(io.stopped()||Date.now()>plan.expires)throw Error('중단되었습니다.');
  await io.click(point);
  // Never retry a click when the outcome is unknown.
  try{
    const after=await io.observe();
    const changed=changedCells(current.grid,after.grid)>=16;
    const message=changed?'클릭 후 화면 변화가 감지됐습니다. 결과를 확인하세요.':'한 번 클릭했습니다. 뚜렷한 변화가 없어 재시도하지 않습니다.';
    return {message,changed,after};
  }catch{return {message:'클릭 후 화면을 읽지 못했습니다. 결과를 직접 확인하세요.',changed:false}}
}
module.exports={platformInfo,pointForDisplay,newPlan,act};
