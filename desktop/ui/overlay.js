window.hint.onMark(({width,height,path,x,y,rx,ry})=>{
  document.querySelector('svg').setAttribute('viewBox',[0,0,width,height].join(' '));
  document.querySelector('path').setAttribute('d',path);
  for(const ellipse of document.querySelectorAll('ellipse')){
    for(const [key,value] of Object.entries({cx:x,cy:y,rx,ry}))ellipse.setAttribute(key,value);
  }
});
