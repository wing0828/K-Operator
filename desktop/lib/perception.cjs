'use strict';
// Freefall (MIT), FrameGate.swift, ported for BGRA thumbnails.
// Added a changed-cell count, plus a denser target check before input.
const COLS=256, ROWS=160;
function grid({pixels,width,height}) {
  if(!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||pixels.length!==4*width*height)
    throw Error('화면 크기를 확인하지 못했습니다.');
  const out=new Uint8Array(COLS*ROWS);
  for(let y=0;y<ROWS;y++){
    const start=Math.floor((y+.5)*height/ROWS)*width;
    for(let x=0;x<COLS;x++){
      const i=(start+Math.floor((x+.5)*width/COLS))*4;
      out[y*COLS+x]=(29*pixels[i]+150*pixels[i+1]+77*pixels[i+2])>>8;
    }
  }
  return out;
}
function changedCells(a,b){
  let count=0;
  for(let i=0;i<a.length;i++)if(Math.abs(a[i]-b[i])>6)count++;
  return count;
}
function stable(a,b,point){
  if(a.width!==b.width||a.height!==b.height||a.id!==b.id||
      ![point.x,point.y].every(n=>Number.isFinite(n)&&n>0&&n<1))return false;
  if(changedCells(a.grid,b.grid)>COLS*ROWS*.004)return false;
  const x0=Math.round(point.x*a.width),y0=Math.round(point.y*a.height);
  const dx=Math.max(48,Math.ceil((point.w||0)*a.width/2)+3);
  const dy=Math.max(23,Math.ceil((point.h||0)*a.height/2)+3);
  for(let y=Math.max(0,y0-dy);y<=Math.min(a.height-1,y0+dy);y++){
    for(let x=Math.max(0,x0-dx);x<=Math.min(a.width-1,x0+dx);x++){
      const pos=(y*a.width+x)*4;
      for(let c=0;c<3;c++) if(Math.abs(a.pixels[pos+c]-b.pixels[pos+c])>12)return false;
    }
  }
  return true;
}
// Opensky (MIT), app/pointing.js matchLabel. Support Unicode Hangul, adjacent
// Tesseract syllables and repeated labels. Never automatically choose a duplicate.
function clean(s){return s.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')}
function candidates(words,target,width,height){
  const wanted=clean(target);
  if(!wanted)return [];
  const hits=[];
  for(let i=0;i<words.length;i++){
    let label='',confidence=1,left=Infinity,right=-1,top=Infinity,bottom=-1;
    for(let j=i;j<Math.min(words.length,i+24);j++){
      const w=words[j],r=w.rect;
      if(!r||![r.left,r.right,r.top,r.bottom,w.confidence].every(Number.isFinite))break;
      if(j>i&&(r.left<right-3||r.left-right>Math.max(22,r.bottom-r.top)||r.top>=bottom||r.bottom<=top))break;
      const text=clean(w.text);if(!text)break;
      label+=text;if(!wanted.startsWith(label))break;
      left=Math.min(left,r.left);top=Math.min(top,r.top);right=Math.max(right,r.right);bottom=Math.max(bottom,r.bottom);
      confidence=Math.min(confidence,w.confidence);
      if(label===wanted){
        const x=(left+right)/(2*width),y=(top+bottom)/(2*height);
        // Never treat a substring inside a longer Korean word as an exact action.
        const [prev,next]=[words[i-1]?.rect,words[j+1]?.rect];
        const joined=(p,gap)=>p&&p.bottom>top&&p.top<bottom&&gap>=-2&&gap<Math.max(4,(bottom-top)*.23);
        const partial=joined(prev,left-prev?.right)||joined(next,next?.left-right);
        if(x>0&&x<1&&y>0&&y<1&&confidence>=.32)
          hits.push({x,y,label:target,confidence,partial:Boolean(partial),w:(right-left)/width,h:(bottom-top)/height});
        break;
      }
      if(w.flags&2)break;
    }
  }
  return hits;
}
function coalesce(hits,w,h){
  const result=[];
  for(const hit of [...hits].sort((a,b)=>b.confidence-a.confidence)){
    const other=result.find(p=>Math.abs(p.x-hit.x)*w<13&&Math.abs(p.y-hit.y)*h<10);
    if(!other)result.push({...hit});
    else other.partial=other.partial||hit.partial;
  }
  return result;
}
// Adapted from Altitude's HandArrow in Annotations.swift (Apache-2.0).
// SVG coordinates use a top-left origin on every platform.
function mark(width,height,point){
  const rx=Math.max(18,(point.w||0)*width*.60+6);
  const ry=Math.max(15,(point.h||0)*height*.62+4);
  const x=point.x*width,y=point.y*height;
  const dx=(x>width/2?1:-1)*Math.min(130,width*.25);
  const dy=(y>height/2?1:-1)*Math.min(76,height*.22);
  const end=x-Math.sign(dx)*(rx+6),from=end-dx;
  const cx=from+dx*.35,cy=y-dy*.02;
  const a=Math.atan2(y-cy,end-cx);
  let path='M '+from+' '+(y-dy)+' C '+(from+dx*.45)+' '+(y-dy*.95)+' '+cx+' '+cy+' '+end+' '+y;
  for(const s of [-1,1])path+=' M '+end+' '+y+' L '+(end-12*Math.cos(a+s*.5))+' '+(y-12*Math.sin(a+s*.5));
  return {x,y,rx,ry,path};
}
module.exports={grid,changedCells,stable,candidates,coalesce,mark,clean};
