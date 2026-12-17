for(const b of document.querySelectorAll('button'))b.onclick=()=>{
  document.querySelector('.chosen')?.classList.remove('chosen');
  b.classList.add('chosen');
  document.getElementById('out').textContent='선택한 항목 · '+b.textContent;
};
