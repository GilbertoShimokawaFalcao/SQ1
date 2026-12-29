(function(){
  'use strict';
  const divider=document.getElementById('sidebarResize'), workspace=document.querySelector('.workspace');
  let width=350;
  try{width=Number(localStorage.getItem('SQCrazy.ExplorerWidth'))||350;}catch(_){}
  function resize(next,save=true){
    const max=Math.max(250,Math.min(640,window.innerWidth-420));
    width=Math.round(Math.max(250,Math.min(max,next)));
    workspace.style.setProperty('--sidebar-width',width+'px');
    divider.setAttribute('aria-valuenow',width);divider.setAttribute('aria-valuemax',max);
    if(save)try{localStorage.setItem('SQCrazy.ExplorerWidth',String(width));}catch(_){}
  }
  resize(width,false);
  divider.addEventListener('pointerdown',e=>{
    e.preventDefault();divider.setPointerCapture(e.pointerId);divider.classList.add('dragging');
  });
  divider.addEventListener('pointermove',e=>{if(divider.hasPointerCapture(e.pointerId))resize(e.clientX-workspace.getBoundingClientRect().left,false);});
  function end(e){if(divider.hasPointerCapture(e.pointerId))divider.releasePointerCapture(e.pointerId);divider.classList.remove('dragging');resize(width);}
  divider.addEventListener('pointerup',end);divider.addEventListener('pointercancel',end);
  divider.addEventListener('keydown',e=>{if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();resize(width+(e.key==='ArrowRight'?20:-20));}});
  divider.addEventListener('dblclick',()=>resize(350));
  window.addEventListener('resize',()=>resize(width,false));
})();
