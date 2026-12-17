'use strict';
// Reproducible comparison using the same synthetic screen, ground truth and
// Korean matcher. No microphone, desktop capture, or cloud provider.
const {BrowserWindow}=require('electron');
const {join}=require('node:path');
const {mkdirSync,writeFileSync,existsSync,readFileSync}=require('node:fs');
const {setTimeout:wait}=require('node:timers/promises');
const {candidates,coalesce,clean}=require('../lib/perception.cjs');
const {allowAction,intent}=require('../lib/language.cjs');
const {frameOf}=require('../lib/screen.cjs');
const paddle=require('../lib/paddle.cjs'),ocr=require('../lib/ocr.cjs');
const {job,close}=require('../lib/work.cjs');
const samples=['멈춰','문서함 열어 줘','설정 버튼 찾아줘','여기서 도움말은 어디 있어요'];
const median=values=>[...values].sort((a,b)=>a-b)[values.length>>1];
async function phraseTests(){
  const dir=process.env.ILMOA_BENCH_AUDIO;
  if(!dir||!samples.every(name=>existsSync(join(dir,name+'.f32'))))return null;
  const report=[],signal=new AbortController().signal;
  for(const sentence of samples){
    const bytes=readFileSync(join(dir,sentence+'.f32'));
    const buffer=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.byteLength/4);
    const t=performance.now();
    const actual=await job('transcribe',buffer,signal);
    report.push({sentence,actual,equal:clean(actual)===clean(sentence),ms:Math.round(performance.now()-t)});
  }
  close();
  return report;
}
function score(groups,truth,frame){
  let correct=0,armed=0,wrong=0;
  const miss=[];
  for(const {label,x,y,w,h} of truth){
    const matches=coalesce(groups.flatMap(group=>candidates(group,label,frame.width,frame.height)),frame.width,frame.height);
    const ok=matches.length===1&&Math.abs(matches[0].x*frame.width-x)<w/2&&Math.abs(matches[0].y*frame.height-y)<h/2;
    if(ok)correct++;else miss.push(label);
    if(allowAction(intent(label),matches,'act')){if(ok)armed++;else wrong++}
  }
  return {correct,armed,wrong,miss};
}
async function start(app){
  const out=join(__dirname,'output');
  mkdirSync(out,{recursive:true});
  if(!paddle.available())throw Error('두 모델을 비교하려면 npm run ocr을 먼저 실행하세요.');
  const win=new BrowserWindow({show:false,useContentSize:true,frame:false,width:960,height:540,
    webPreferences:{offscreen:true,sandbox:true,contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
  const web=win.webContents;
  const results=[];
  const cases=[
    ['standard',''],
    ['night','body{background:#162235;color:#fff}button,button:nth-child(even){color:#f2f5ff;background:#263c55;border-color:#48607b}'],
    ['small','button,button:nth-child(even){font-size:16px;background:white;color:#243248}']
  ];
  for(const [name,css] of cases){
    await win.loadFile(join(__dirname,'../ui/practice.html'));
    if(css)await web.insertCSS(css);
    await web.executeJavaScript('document.fonts.ready.then(()=>true)');
    await wait(350);
    const truth=await web.executeJavaScript('Array.from(document.querySelectorAll("button"),b=>{const r=b.getBoundingClientRect();return {label:b.textContent,x:r.left+r.width/2,y:r.top+r.height/2,w:r.width,h:r.height}})');
    const shot=(await web.capturePage(undefined,{stayHidden:true,stayAwake:true})).resize({width:960,height:540});
    const frame=frameOf(shot,'practice');
    writeFileSync(join(out,'bench-'+name+'.png'),shot.toPNG());
    for(const [engine,run] of [
      ['Tesseract KOR',async()=>[await ocr.words(frame,'kor'),await ocr.words(frame,'kor',true)]],
      ['Paddle KO',async()=>[await paddle.words(frame)]]
    ]){
      const timings=[],scores=[];
      for(let i=0;i<4;i++){
        const t=performance.now();
        const groups=await run();
        const summary=score(groups,truth,frame);
        timings.push(Math.round(performance.now()-t));scores.push(summary);
      }
      const entry={name,engine,n:truth.length,...scores.at(-1),stable:scores.every(s=>JSON.stringify(s)===JSON.stringify(scores[0])),
        first:timings[0],median:median(timings.slice(1)),timings};
      results.push(entry);console.log(JSON.stringify(entry));
    }
  }
  const voice=await phraseTests();
  if(voice)console.log(JSON.stringify(voice));
  writeFileSync(join(out,'bench.json'),JSON.stringify({os:process.platform,arch:process.arch,electron:process.versions.electron,results,voice},null,2));
  app.exit(results.some(e=>e.wrong>0||!e.stable||e.engine==='Paddle KO'&&e.correct!==e.n)||voice?.some(p=>!p.equal)?1:0);
}
module.exports={start};
