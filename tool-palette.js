import {groups,searchTools,groupForTool} from './tool-catalog.js';
import {mobileLayout} from './touch-controls.js';
const key='lesson-tool-groups-v20';
import {glyphUrl} from './icons.js';
const make=(tag,cls,label)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(label)e.textContent=label;return e};
function glyph(name){const e=make('span','palette-icon');e.setAttribute('aria-hidden','true');e.style.setProperty('--palette-icon',glyphUrl(name));return e}
export function installToolPalette(nav,run,{frames=()=>[],isRecognition=()=>false}={}){
let recent={};try{recent=JSON.parse(localStorage.getItem(key)||'{}')||{}}catch{};if(typeof recent!=='object'||Array.isArray(recent))recent={};
const preference='lesson-quick-tools';
let favorites=[],history=[];
try{
  const v=JSON.parse(localStorage.getItem(preference));
  if(Array.isArray(v?.favorites))favorites=v.favorites;
  if(Array.isArray(v?.history))history=v.history;
}catch{}
function saveQuick(){try{localStorage.setItem(preference,JSON.stringify({favorites,history}))}catch{}}
let group=null,anchor=null,rows=[],index=0,toolState=null;
const groupButtons=new Map(),legacy=[...nav.children];for(const el of legacy){el.hidden=true;el.classList.add('legacy-tool')}
nav.classList.remove('expanded');nav.classList.add('grouped-tools');nav.setAttribute('aria-label','Board tools');
const searchButton=make('button','palette-search-button');searchButton.type='button';searchButton.title='Search all tools (Ctrl+K)';searchButton.setAttribute('aria-label',searchButton.title);searchButton.setAttribute('aria-expanded','false');searchButton.append(glyph('search'));nav.append(searchButton);
const fly=make('section','tool-flyout');fly.id='tool-palette';fly.hidden=true;fly.setAttribute('role','region');fly.setAttribute('aria-label','Tool palette');document.body.append(fly);
const head=make('div','palette-head'),title=make('h3','palette-title'),close=make('button','palette-close','×');close.type='button';close.setAttribute('aria-label','Close tool palette');head.append(title,close);fly.append(head);
const searchWrap=make('label','palette-search'),input=make('input');input.type='search';input.placeholder='Search tools…';input.autocomplete='off';input.setAttribute('aria-label','Search all tools');searchWrap.append(glyph('search'),input);fly.append(searchWrap);
const list=make('div','palette-results');fly.append(list);
const directory=make('div','phone-directory'),back=make('button','phone-back','‹  All tools');
back.type='button';back.onclick=()=>open('all',searchButton);
head.prepend(back);
const names=['Move','Drawing','Erasers','Geometry','Math','Instruments','Content','Teaching','Board'];
groups.forEach((g,i)=>{
 const b=make('button','phone-category');b.type='button';
 b.append(glyph(g.icon),make('span','',names[i]));b.onclick=()=>open(g.id,searchButton);directory.append(b)
});
const instrumentRail=make('div','phone-instrument-rail');
const instrumentStrip=make('div','phone-instrument-strip');
instrumentStrip.setAttribute('role','group');
instrumentStrip.setAttribute('aria-label','Swipeable instruments and tools');
const instruments=groups.find(g=>g.id==='instruments');
const instrumentButtons=[
  ['math:ruler','Ruler'],
  ['math:compass','Compass'],
  ['math:protractor','Protractor'],
  ['math:setsquare','Set square']
];
function addStripButton(label,icon,onClick) {
  const button=make('button','phone-strip-button');
  button.type='button';
  button.append(glyph(icon),make('span','phone-strip-label',label));
  button.onclick=onClick;
  instrumentStrip.append(button);
  return button;
}
for(const [id,label] of instrumentButtons) {
  const item=instruments.items.find(tool=>tool.id===id);
  addStripButton(label,item.icon,()=>activate({...item,group:instruments.id})).dataset.instrument=id;
}
for(const [id,label] of [['geometry','Shapes'],['math','Math'],['content','Content'],['teaching','Teaching']]) {
  const category=groups.find(g=>g.id===id);
  const button=addStripButton(label,category.icon,()=>open(id,button));
  button.dataset.phoneCategory=id;
  button.setAttribute('aria-controls','tool-palette');
  button.setAttribute('aria-expanded','false');
}
instrumentRail.append(instrumentStrip);
nav.append(instrumentRail);

// Native scrolling handles touch and trackpads. Ignore any click delivered
// after the strip was dragged, including a swipe that started on a tool.
let press=null;
instrumentStrip.addEventListener('pointerdown',event=>{
  press={x:event.clientX,y:event.clientY,scroll:instrumentStrip.scrollLeft};
});
instrumentStrip.addEventListener('click',event=>{
  const start=press;
  press=null;
  if(!event.detail||!start)return;
  if(Math.hypot(event.clientX-start.x,event.clientY-start.y)>10||
     Math.abs(instrumentStrip.scrollLeft-start.scroll)>3) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
},true);
function showOverflow() {
  instrumentRail.toggleAttribute('data-more',
    instrumentStrip.scrollWidth-instrumentStrip.clientWidth-instrumentStrip.scrollLeft>1);
}
instrumentStrip.addEventListener('scroll',showOverflow,{passive:true});
instrumentStrip.addEventListener('wheel',event=>{
  if(event.ctrlKey||event.metaKey||Math.abs(event.deltaX)>=Math.abs(event.deltaY))return;
  const direction=Math.sign(event.deltaY);
  if(direction<0&&instrumentStrip.scrollLeft<=0 ||
     direction>0&&instrumentStrip.scrollLeft+instrumentStrip.clientWidth>=instrumentStrip.scrollWidth-1)return;
  event.preventDefault();
  instrumentStrip.scrollLeft+=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?instrumentStrip.clientWidth:1);
},{passive:false});
new ResizeObserver(showOverflow).observe(instrumentStrip);

function catalog(){const dynamic=frames().map(f=>({id:'frame:'+f.id,label:f.label||'Untitled frame',icon:'frame',key:'',aliases:'lesson frame navigate jump'}));return groups.map(g=>g.id==='board'?{...g,items:[...g.items.filter(t=>t.id!=='frames'),...dynamic]}:g)}
function remembered(g){return g.items.find(t=>t.id===recent[g.id])||g.items.find(t=>t.id===g.defaultId)||null}
function syncButtons() {
  const onMobile=mobileLayout();
  for(const g of groups) {
    const {button,chevron}=groupButtons.get(g.id);
    const rememberedTool=remembered(g);
    const fixed=onMobile&&['select','draw','erase'].includes(g.id);
    const active=fixed?toolState?.id===g.defaultId:toolState?.group===g.id;
    button.replaceChildren(glyph(g.icon));
    if(!fixed&&rememberedTool&&rememberedTool.icon!==g.icon) {
      const sub=glyph(rememberedTool.icon);
      sub.classList.add('last-tool');
      button.append(sub);
    }
    button.classList.toggle('active',active);
    button.setAttribute('aria-pressed',String(active));
    button.title=fixed?g.items[0].label:g.label+(rememberedTool?' · '+rememberedTool.label:' · Open tools');
    button.setAttribute('aria-label',button.title);
    chevron.setAttribute('aria-expanded',String(!fly.hidden&&group===g.id));
  }
  for(const button of instrumentStrip.querySelectorAll('[data-phone-category]')) {
    const expanded=!fly.hidden&&group===button.dataset.phoneCategory;
    button.setAttribute('aria-expanded',String(expanded));
    button.classList.toggle('active',expanded||toolState?.group===button.dataset.phoneCategory);
  }
  searchButton.setAttribute('aria-expanded',String(!fly.hidden&&group==='all'));
}
function position(){if(fly.hidden||mobileLayout())return;const r=(anchor||searchButton).getBoundingClientRect(),rail=nav.getBoundingClientRect(),h=fly.offsetHeight;let left=rail.right+8;const w=fly.offsetWidth;if(left+w>innerWidth-10)left=Math.max(10,innerWidth-w-10);let top=Math.max(10,Math.min(r.top,innerHeight-h-10));fly.style.left=left+'px';fly.style.top=top+'px'}
function dismiss(focus=false){if(fly.hidden)return false;fly.hidden=true;delete document.body.dataset.toolPalette;group=null;syncButtons();if(focus&&anchor?.isConnected)anchor.focus({preventScroll:true});return true}
function activate(t){if(!t)return;
if(!t.id.startsWith('frame:')){history=[t.id,...history.filter(id=>id!==t.id)].slice(0,4);saveQuick()}const g=groups.find(g=>g.id===t.group);if(g&&t.id!=='recognition'&&t.id!=='snapshot'&&!t.id.startsWith('frame:')&&t.id!=='arrange'&&t.id!=='history'&&t.id!=='minimap'){recent[g.id]=t.id;try{localStorage.setItem(key,JSON.stringify(recent))}catch{}}dismiss();run(t.id);syncButtons()}
function setIndex(n,scroll=false){if(!rows.length){index=0;return}index=(n+rows.length)%rows.length;for(let i=0;i<rows.length;i++){rows[i].el.classList.toggle('highlighted',i===index);rows[i].el.setAttribute('tabindex',i===index?'0':'-1')}if(scroll){rows[index].el.scrollIntoView({block:'nearest'});if(document.activeElement!==input)rows[index].el.focus({preventScroll:true})}}
function render(){list.replaceChildren();list.scrollTop=0;
const home=group==='all'&&!input.value.trim();
if(home)list.append(directory);
back.hidden=group==='all';rows=[];const q=input.value.trim(),all=catalog(),matches=searchTools(q,q||group==='all'?all:all.filter(g=>g.id===group));if(!q&&group==='all'){
  const top=[];
  for(const [items,heading] of [[favorites,'Favorites'],[history,'Recent']]){
    for(const id of items){
      const i=matches.findIndex(t=>t.id===id);
      if(i>=0)top.push({...matches.splice(i,1)[0],groupLabel:heading});
    }
  }
  if(mobileLayout())matches.length=0;
  matches.unshift(...top)
}
let previous=null;for(const t of matches){if((group==='all'||q)&&previous!==t.groupLabel){const label=make('div','palette-group-label',t.groupLabel);list.append(label);previous=t.groupLabel}const b=make('button','palette-result');b.type='button';b.append(glyph(t.icon),make('span','palette-result-name',t.label));if(t.id==='recognition')b.append(make('span','palette-key',isRecognition()?'On':'Off'));else if(t.key)b.append(make('kbd','palette-key',t.key));else if(toolState?.id===t.id)b.append(glyph('check'));const i=rows.length;b.onclick=()=>activate(t);b.onmouseenter=()=>setIndex(i);b.onfocus=()=>setIndex(i);rows.push({el:b,t});const wrap=make('div','result-row');wrap.append(b);
if(!t.id.startsWith('frame:')){
  const saved=favorites.includes(t.id);
  const star=make('button','save-tool',saved?'★':'☆');
  star.title=(saved?'Remove from favorites · ':'Add to favorites · ')+t.label;
  star.setAttribute('aria-label',star.title);star.setAttribute('aria-pressed',String(saved));
  star.onclick=()=>{favorites=saved?favorites.filter(id=>id!==t.id):[...favorites,t.id];saveQuick();render();if(!mobileLayout())input.focus({preventScroll:true})};
  wrap.append(star)
}
list.append(wrap)}if(!rows.length&&!(home&&mobileLayout()))list.append(make('p','palette-empty','No tools found. Try another search.'));setIndex(0);position()}
function open(id='all',from=null){if(!fly.hidden&&group===id){dismiss(true);return}group=id;anchor=from||searchButton;fly.hidden=false;document.body.dataset.toolPalette='open';title.textContent=id==='all'?'Find a tool':groups.find(g=>g.id===id)?.label||'Tools';input.value='';render();syncButtons();if(!mobileLayout())input.focus({preventScroll:true});requestAnimationFrame(position)}
searchButton.onclick=()=>open('all',searchButton);close.onclick=()=>dismiss(true);input.oninput=render;
fly.addEventListener('keydown',e=>{if(e.isComposing)return;if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();setIndex(index+(e.key==='ArrowDown'?1:-1),true)}else if(e.key==='Enter'&&e.target===input){e.preventDefault();activate(rows[index]?.t)}else if(e.key==='Escape'){e.preventDefault();dismiss(true)}});
for(const g of groups){const row=make('div','tool-category');row.dataset.category=g.id;const button=make('button','category-main'),chevron=make('button','category-more');button.type=chevron.type='button';chevron.title='More '+g.label.toLowerCase()+' tools';chevron.setAttribute('aria-label',chevron.title);chevron.setAttribute('aria-controls','tool-palette');chevron.append(glyph('chevron-right'));button.onclick=()=>{if(mobileLayout()){
 if(g.id==='draw'||g.id==='erase'||g.id==='select'){
   const t=g.items[0];if(toolState?.id!==t.id){activate({...t,group:g.id});return}
 }
 open(g.id,button);return
}const t=remembered(g);if(t)activate({...t,group:g.id});else open(g.id,button)};button.oncontextmenu=e=>{e.preventDefault();open(g.id,button)};chevron.onclick=()=>open(g.id,chevron);row.append(button,chevron);nav.append(row);groupButtons.set(g.id,{button,chevron})}
document.addEventListener('pointerdown',e=>{if(!fly.hidden&&!fly.contains(e.target)&&!nav.contains(e.target))dismiss()},true);let compact=mobileLayout();
window.addEventListener('resize',()=>{
 if(compact!==mobileLayout()){compact=mobileLayout();if(!fly.hidden)render()}
 position();syncButtons()
});nav.addEventListener('scroll',position);window.addEventListener('lesson-tool-search',()=>{if(!fly.hidden&&group==='all'){input.focus({preventScroll:true});input.select()}else open('all',searchButton)});window.addEventListener('lesson-tool-close',()=>dismiss(true));
syncButtons();return {open,dismiss,setTool:(tool,shape)=>{toolState=groupForTool(tool,shape);if(toolState){const g=groups.find(x=>x.id===toolState.group);if(g?.items.some(t=>t.id===toolState.id)){recent[g.id]=toolState.id;try{localStorage.setItem(key,JSON.stringify(recent))}catch{}}}syncButtons()}}
}
