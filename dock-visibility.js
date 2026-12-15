import {mobileLayout} from './touch-controls.js';

export function installDockVisibility(){
  const body=document.body,dock=document.querySelector('.edge-dock');
  const board=document.getElementById('board');
  const handle=document.createElement('button');
  handle.type='button';handle.id='dock-handle';
  handle.setAttribute('aria-controls','tools');
  dock.after(handle);
  let hidden=false,focus=false,start=null;
  try{hidden=localStorage.getItem('lesson-dock-hidden')==='true'}catch{}
  function apply(){
    const tucked=focus||hidden;
    if(tucked)window.dispatchEvent(new Event('lesson-tool-close'));
    body.classList.toggle('dock-hidden',tucked);
    body.classList.toggle('canvas-focus',focus);
    dock.inert=tucked;
    handle.setAttribute('aria-expanded',String(!tucked));
    handle.title=focus?'Show interface (Tab)':tucked?'Show tools':'Hide tools';
    handle.setAttribute('aria-label',handle.title);
    if(tucked)document.querySelector('.rail-tooltip')?.setAttribute('hidden','')
  }
  function setHidden(value){
    hidden=value;
    try{localStorage.setItem('lesson-dock-hidden',String(value))}catch{}
    apply()
  }
  function reveal(){
    focus=false;
    setHidden(false)
  }
  handle.onclick=event=>{
    if(focus||hidden)reveal();else setHidden(true);
    if(event.detail)handle.blur()
  };
  handle.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0)return;
    handle.setPointerCapture(e.pointerId);
    start={x:e.clientX,y:e.clientY}
  };
  handle.onpointercancel=()=>start=null;
  handle.onpointerup=e=>{
    if(!start||!e.isPrimary)return;
    const delta=mobileLayout()?start.y-e.clientY:e.clientX-start.x;
    start=null;
    if(Math.abs(delta)<12)return;
    // A swipe can be followed by a synthetic click.
    handle.addEventListener('click',block,{capture:true,once:true});
    function block(event){event.stopImmediatePropagation();event.preventDefault()}
    setTimeout(()=>handle.removeEventListener('click',block,true),350);
    if(delta>0)reveal();else setHidden(true);
    handle.blur()
  };
  window.addEventListener('lesson-dock-auto',e=>{
    if(!e.detail&&hidden)reveal()
  });
  window.addEventListener('lesson-drawing-start',()=>{
    if(!hidden&&!focus)setHidden(true)
  });
  window.addEventListener('lesson-tool-search',()=>{if(focus||hidden)reveal()},true);
  window.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return;
    if(e.key==='Escape'&&focus){focus=false;apply();return}
    if(e.key!=='Tab'||e.repeat||![body,board,document.documentElement].includes(e.target))return;
    if(!focus&&(body.dataset.toolPalette||body.dataset.composer||body.dataset.lessonPages||body.dataset.phoneSheet||
       document.querySelector('dialog[open],.board-menu:not([hidden]),.stroke-menu:not([hidden]),#panel:not([hidden]):not(.mobile-properties-collapsed)')))return;
    e.preventDefault();
    focus=!focus;apply()
  });
  // A keyboard-triggered tool may need its properties or a creation form.
  new MutationObserver(()=>{
    if(focus&&(body.dataset.composer||body.dataset.lessonPages||body.dataset.toolPalette)){
      focus=false;apply()
    }
  }).observe(body,{attributes:true,attributeFilter:['data-composer','data-lesson-pages','data-tool-palette']});
  apply()
}
