// Personal canvas controls and board settings.
import {glyphUrl} from './icons.js';
export const DEFAULT_CONTROLS=Object.freeze({panButton:'both',wheelMode:'pan',wheelSpeed:1,invertWheel:false});
export function normalizeControls(input={}){const v=input&&typeof input==='object'?input:{};return {panButton:['middle','right','both'].includes(v.panButton)?v.panButton:DEFAULT_CONTROLS.panButton,wheelMode:['pan','zoom'].includes(v.wheelMode)?v.wheelMode:DEFAULT_CONTROLS.wheelMode,wheelSpeed:[.5,.75,1,1.25,1.5,2].includes(Number(v.wheelSpeed))?Number(v.wheelSpeed):1,invertWheel:v.invertWheel===true}}
export function canPan(button,pref){return button===1&&(pref.panButton==='middle'||pref.panButton==='both')||button===2&&(pref.panButton==='right'||pref.panButton==='both')}
export function wheelAction(e,pref,viewportHeight=800){const unit=e.deltaMode===1?16:e.deltaMode===2?viewportHeight:1;const factor=unit*pref.wheelSpeed*(pref.invertWheel?-1:1);const zoom=!!(e.ctrlKey||e.metaKey||pref.wheelMode==='zoom'&&!e.shiftKey);let x=(Number(e.deltaX)||0)*factor,y=(Number(e.deltaY)||0)*factor;if(zoom)return {deltaX:0,deltaY:Math.max(-180,Math.min(180,y)),ctrlKey:true};if(e.shiftKey&&x===0){x=y;y=0}return {deltaX:x||0,deltaY:y||0,ctrlKey:false}}
export function rightDrag(d,e){return Math.hypot(e.clientX-d.x,e.clientY-d.y)>4}
export function panDelta(previous,current){return {deltaX:previous.x-current.x,deltaY:previous.y-current.y}}
// Coalesce camera events per animation frame while preserving zoom anchors and order.
export function createCameraBatch(request,cancel,apply){let pending=[],frame=null;function flush(){if(frame!==null){cancel(frame);frame=null}const work=pending;pending=[];for(const item of work)apply(item.data,item.point)}function push(data,point){if(!data.deltaX&&!data.deltaY)return;const last=pending.at(-1);const same=last&&last.data.ctrlKey===data.ctrlKey&&(!data.ctrlKey||(last.point.clientX===point.clientX&&last.point.clientY===point.clientY));if(same){last.data.deltaX+=data.deltaX;last.data.deltaY+=data.deltaY;last.point=point}else pending.push({data:{...data},point:{clientX:point.clientX,clientY:point.clientY}});if(frame===null)frame=request(()=>{frame=null;flush()})}return {push,flush}}

const key='lesson-controls-v14';
export function installControls(sharing){const $=id=>document.getElementById(id),board=$('board'),panel=$('panel');if(!board||!panel)return;let prefs;try{prefs=normalizeControls(JSON.parse(localStorage.getItem(key)||'{}'))}catch{prefs=normalizeControls()}let drag=null,forwarding=false;let activeTab='appearance',network=null;
try{const t=localStorage.getItem('lesson-settings-tab');if(['appearance','controls','advanced','collaboration'].includes(t))activeTab=t;else if(t==='board')activeTab='advanced'}catch{}
function store(){try{localStorage.setItem(key,JSON.stringify(prefs))}catch{}}
function save(k,v){prefs=normalizeControls({...prefs,[k]:v});store()}
function emitWheel(data,e){forwarding=true;try{board.dispatchEvent(new WheelEvent('wheel',{...data,clientX:e.clientX,clientY:e.clientY,deltaMode:0,bubbles:true,cancelable:true}))}finally{forwarding=false}}
const cameraBatch=createCameraBatch(requestAnimationFrame,cancelAnimationFrame,emitWheel);
function suppress(e){e.preventDefault();e.stopImmediatePropagation()}
function onCanvas(e){return e.target instanceof Node&&board.contains(e.target)}
function finish(release){
  cameraBatch.flush();
  if(!drag)return;
  const d=drag;drag=null;board.style.cursor=d.cursor;
  try{if(board.hasPointerCapture(d.id))board.releasePointerCapture(d.id)}catch{}
  if(d.button===2&&release?.button===2&&!d.moved&&!rightDrag(d,release)){
    board.dispatchEvent(new CustomEvent('lesson-board-menu',{detail:{clientX:d.x,clientY:d.y}}))
  }
}
window.addEventListener('pointerdown',e=>{
  if(!onCanvas(e))return;
  cameraBatch.flush();
  if(e.pointerType==='touch'||![1,2].includes(e.button))return;
  if(drag){suppress(e);return}
  if((e.buttons&1)!==0)return;
  suppress(e);
  const pan=canPan(e.button,prefs);
  if(!pan&&e.button===1)return;
  drag={id:e.pointerId,button:e.button,x:e.clientX,y:e.clientY,pan,cursor:board.style.cursor};
  if(e.button===1)board.style.cursor='grabbing';
  try{board.setPointerCapture(e.pointerId)}catch{}
},true);
window.addEventListener('pointermove',e=>{
  if(!drag||e.pointerId!==drag.id)return;
  if(!(e.buttons&(drag.button===1?4:2))){finish();return}
  if(drag.button===2&&!drag.moved&&!rightDrag(drag,e))return;
  if(!drag.moved)window.dispatchEvent(new Event('lesson-pan-start'));
  drag.moved=true;
  if(!drag.pan)return;
  board.style.cursor='grabbing';
  const d=panDelta(drag,{x:e.clientX,y:e.clientY});
  drag.x=e.clientX;drag.y=e.clientY;
  if(d.deltaX||d.deltaY)cameraBatch.push({...d,ctrlKey:false},e);
  e.preventDefault()
},true);
window.addEventListener('pointerup',e=>{
  if(drag&&e.pointerId===drag.id&&(e.button===drag.button||!(e.buttons&(drag.button===1?4:2)))){
    suppress(e);finish(e)
  }
},true);
window.addEventListener('pointercancel',e=>{if(drag?.id===e.pointerId)finish()},true);
board.addEventListener('lostpointercapture',e=>{if(drag?.id===e.pointerId)finish()});
window.addEventListener('blur',finish);document.addEventListener('visibilitychange',()=>{if(document.hidden)finish()});
board.addEventListener('contextmenu',e=>{e.preventDefault()});
board.addEventListener('auxclick',e=>{if(e.button===1||e.button===2&&canPan(2,prefs))e.preventDefault()});
window.addEventListener('wheel',e=>{if(forwarding||!e.isTrusted||!onCanvas(e))return;const a=wheelAction(e,prefs,innerHeight);suppress(e);cameraBatch.push(a,{clientX:e.clientX,clientY:e.clientY})},{capture:true,passive:false});
const tabs=[
  ['appearance','Appearance','eye'],
  ['controls','Controls','mouse-pointer-2'],
  ['collaboration','Collaboration','users'],
  ['advanced','Advanced','layers']
];
const origin=document.createComment('lesson-settings-panel-home');panel.before(origin);
const dialog=document.createElement('dialog');
dialog.id='lesson-settings-dialog';
dialog.setAttribute('aria-labelledby','settings-title');
document.body.append(dialog);

function restorePanel(){
  if(panel.parentNode===dialog)origin.after(panel);
  panel.classList.remove('settings-in-dialog');
  delete panel.dataset.settingsTab;
}
function hideDialog(){
  if(dialog.open)dialog.close();
  restorePanel();
}
function closeSettings(){
  panel.querySelector('.settings-close')?.click();
}
dialog.addEventListener('cancel',event=>{
  event.preventDefault();
  closeSettings();
});
dialog.addEventListener('click',event=>{
  if(event.target!==dialog)return;
  const r=dialog.getBoundingClientRect();
  if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)closeSettings();
});
window.addEventListener('keydown',event=>{
  if(!dialog.open)return;
  event.stopImmediatePropagation();
  if(event.key==='Enter'&&!event.isComposing&&event.target.matches('.identity-row input'))event.target.blur();
  if(event.key==='Escape'&&!(event.target instanceof HTMLSelectElement)){
    event.preventDefault();
    closeSettings();
  }
},true);
window.addEventListener('keyup',event=>{
  if(dialog.open)event.stopImmediatePropagation();
},true);
function showDialog(){
  if(dialog.open)return;
  panel.classList.add('settings-in-dialog');
  dialog.append(panel);
  try{dialog.showModal()}catch{restorePanel();return}
  panel.querySelector('.settings-close')?.focus({preventScroll:true});
}

const make=(tag,cls,text)=>{const el=document.createElement(tag);if(cls)el.className=cls;if(text)el.textContent=text;return el};
function note(t){return make('p','settings-note',t)}
function field(root,title,description,options,value,onchange){const label=make('label','control-setting');const text=make('div','control-label',title);if(description)text.append(note(description));label.append(text);const select=make('select','control-select');select.setAttribute('aria-label',title);for(const [v,n]of options){let o=make('option',null,n);o.value=v;select.append(o)}select.value=String(value);select.onchange=()=>onchange(select.value);label.append(select);root.append(label);return select}
function button(text,fn){const b=make('button','settings-action',text);b.type='button';b.onclick=fn;return b}
function title(text){return make('h4','settings-subheading',text)}
function controlsSection(){const section=make('section','settings-section');section.id='control-options';section.dataset.settingsGroup='controls';section.append(title('Navigation'));const mode=field(section,'Mouse drag','Right-click for options. Drag to pan.',[['both','Middle + right'],['middle','Middle button'],['right','Right button']],prefs.panButton,v=>save('panButton',v));const wheel=field(section,'Mouse wheel','Ctrl + wheel zooms. Shift + wheel pans horizontally.',[['pan','Pan canvas'],['zoom','Zoom at cursor']],prefs.wheelMode,v=>save('wheelMode',v));const speed=field(section,'Wheel sensitivity','Adjust scrolling and zoom speed.',[[.5,'0.5×'],[.75,'0.75×'],[1,'1×'],[1.25,'1.25×'],[1.5,'1.5×'],[2,'2×']],prefs.wheelSpeed,v=>save('wheelSpeed',+v));const reverse=make('label','control-setting control-toggle');const tx=make('span',null,'Reverse wheel direction');const check=make('input');check.type='checkbox';check.checked=prefs.invertWheel;check.onchange=()=>save('invertWheel',check.checked);reverse.append(tx,check);section.append(reverse);
section.append(button('Reset control preferences',()=>{finish();prefs=normalizeControls();store();mode.value=prefs.panButton;wheel.value=prefs.wheelMode;speed.value=String(prefs.wheelSpeed);check.checked=prefs.invertWheel}));
const shortcuts=make('details','settings-shortcuts');const summary=make('summary',null,'Keyboard shortcuts');shortcuts.append(summary);const list=make('div','shortcut-list');for(const [n,k]of [['Toggle interface on canvas','Tab'],['Pen','P'],['Drag canvas','V'],['Select / move object','Q'],['Select one group member','Alt + click'],['Object menu','Shift + F10'],['Temporary pan','Space'],['Eraser','E'],['Text','T'],['Math / LaTeX','M'],['Shapes','S'],['Line','L'],['Arrow','A'],['Image','I'],['Sticky note','N'],['Bring participants','B'],['Undo','Ctrl + Z'],['Redo','Ctrl + Y'],['Redo (alternative)','Ctrl + Shift + Z'],['Delete selection','Delete'],['Deselect','Esc'],['Zoom','Ctrl + wheel']]){const row=make('div','shortcut-row');row.append(make('span',null,n),make('kbd',null,k));list.append(row)}shortcuts.append(list);section.append(shortcuts,note('Applies to this browser.'));return section}
function collaborationSection(){
  const {board,viewport}=sharing;
  const section=make('section','settings-section');
  section.id='collaboration-options';
  const connection=make('div','connection-summary');
  const status=make('strong','connection-state');
  status.id='settings-connection';
  const heading=make('div','connection-heading');
  heading.append(status);
  const stats=make('dl','connection-stats');
  for(const [key,label] of [['people','People'],['latency','Latency'],['region','Region']]){
    const metric=make('div'),value=make('dd',null,'—');
    value.id='connection-'+key;
    metric.append(make('dt',null,label),value);
    stats.append(metric)
  }
  const feedback=make('span','connection-feedback');
  feedback.setAttribute('role','status');
  function action(label,callback,message){
    const b=button(label,async()=>{
      const result=await callback();
      if(result===false||!b.isConnected)return;
      feedback.textContent=message;
      clearTimeout(timer);
      timer=setTimeout(()=>{feedback.textContent=''},2500)
    });
    return b
  }
  let timer;
  const actions=make('div','connection-actions');
  const sync=action('Sync now',board.sync,'Sync requested');
  sync.id='request-sync';
  actions.append(sync,action('Reconnect',board.reconnect,'Reconnecting…'));
  heading.append(feedback);connection.append(heading,stats,actions);

  const identity=make('label','identity-row'),avatar=make('span','guest-badge');
  avatar.style.setProperty('--guest',board.color);
  avatar.setAttribute('aria-hidden','true');
  const name=make('input');name.type='text';name.maxLength=40;
  name.autocomplete='off';name.value=board.name;
  name.setAttribute('aria-label','Your name');
  const initials=()=>{avatar.textContent=Array.from(name.value.trim()).slice(0,2).join('').toUpperCase()};
  name.oninput=initials;
  name.onchange=()=>{name.value=board.renameGuest(name.value);initials()};
  initials();
  identity.append(avatar,make('span',null,'Your name'),name);
  const follow=make('label'),permission=make('input');
  permission.type='checkbox';permission.checked=viewport.allowed;
  permission.onchange=()=>{viewport.allowed=permission.checked};
  follow.append(make('span',null,'Let others move my view'),permission);
  const links=make('div','sharing-links');
  const participants=button('Participants',()=>{closeSettings();$('participants').click()});
  participants.prepend(settingsIcon('users'));
  const copy=action('Copy link',board.invite,'Link copied');
  copy.prepend(settingsIcon('arrow-up-right'));
  links.append(participants,copy);
  section.append(make('h3',null,'Collaboration'),connection,card('Your profile',identity,follow),
    links,note('Anyone with the link can edit this board.'));
  return section
}
function updateNetwork(){
  const el=$('settings-connection');
  if(!el||panel.hidden||activeTab!=='collaboration')return;
  const connected=!!network?.connected;
  const write=(node,value)=>{if(node.textContent!==value)node.textContent=value};
  write(el,$('status').textContent.replace(/^\d+ online/, 'Online'));
  el.dataset.state=!connected?'offline':network.rejected||network.cloud==='error'?'warning':
    network.initialSync||network.pending||network.cloud==='saving'?'syncing':'online';
  write($('connection-latency'),connected&&Number.isFinite(network.rtt)?Math.round(network.rtt)+' ms':'—');
  write($('connection-region'),connected&&network.region?network.region.toUpperCase():'—');
  write($('connection-people'),connected?String(network.peers+1):'—');
  $('request-sync').disabled=!connected||network.initialSync
}
window.addEventListener('lesson-network',e=>{network=e.detail;updateNetwork()});
function setTab(tab){
  const content=$('settings-content');
  const changed=activeTab!==tab;
  activeTab=tab;
  panel.dataset.settingsTab=tab;
  for(const button of panel.querySelectorAll('#settings-tabs button')){
    const selected=button.dataset.tab===tab;
    button.setAttribute('aria-pressed',String(selected));
    button.classList.toggle('active',selected);
  }
  for(const section of content.children)section.hidden=section.dataset.settingsGroup!==tab;
  if(changed){
    content.scrollTop=0;
    try{localStorage.setItem('lesson-settings-tab',tab)}catch{}
  }
  updateNetwork();
}

function settingsIcon(name){
  const icon=make('span','settings-icon');
  icon.setAttribute('aria-hidden','true');
  icon.style.setProperty('--settings-icon',glyphUrl(name));
  return icon;
}
function tabsNav(){
  const nav=make('nav','settings-tabs');
  nav.id='settings-tabs';
  nav.setAttribute('aria-label','Settings categories');
  for(const [id,label,icon] of tabs){
    const tab=make('button','settings-tab');
    tab.type='button';
    tab.dataset.tab=id;
    tab.setAttribute('aria-controls','settings-'+id);
    tab.append(settingsIcon(icon),make('span',null,label));
    tab.onclick=()=>setTab(id);
    nav.append(tab);
  }
  return nav;
}
function card(label,...controls){
  const group=make('div','settings-card');
  const fields=make('div','settings-fields');
  fields.append(...controls.filter(Boolean));
  group.append(title(label),fields);
  return group;
}
function appearanceSection(appearance,grid){
  const heading=appearance.querySelector('h3');
  const source=[...appearance.querySelectorAll('label')];
  const label=text=>source.find(row=>row.firstElementChild?.textContent.trim()===text);
  const opacity=appearance.querySelector('#glassOpacity')?.closest('label');
  const intensity=label('Background accent intensity');
  const slider=intensity?.querySelector('input');
  if(slider){
    const range=make('span','settings-range');
    const value=make('output','settings-value');
    const update=()=>{value.value=slider.value+'%'};
    update();
    slider.addEventListener('input',update);
    range.append(slider,value);
    intensity.append(range);
  }
  appearance.replaceChildren(heading,
    card('Canvas',label('Canvas theme'),label('Canvas pattern'),grid),
    card('Interface',label('Glass theme'),opacity,label('Hide idle controls'),label('Auto-hide tools when drawing')),
    card('Accent',label('Accent color'),intensity));
}
function buildSettings(heading){
  const close=panel.firstElementChild;
  const closeBoardPanel=close.onclick;
  close.classList.add('settings-close');
  close.setAttribute('aria-label','× Close');
  close.title='Close settings';
  close.textContent='×';
  close.onclick=()=>{
    closeBoardPanel();
    hideDialog();
    const settings=$('settings');
    (settings.getClientRects().length?settings:$('phoneMore'))?.focus({preventScroll:true});
  };
  heading.id='settings-title';
  const header=make('div','settings-header');
  header.append(settingsIcon('gear'),heading,close);

  const children=[...panel.children];
  const find=text=>children.find(el=>el.textContent.trim()===text);
  const appearance=$('lesson-appearance');
  const performance=[...appearance.querySelectorAll('label')]
    .find(label=>label.firstElementChild?.textContent.startsWith('Performance mode'));
  performance.dataset.performanceSetting='true';
  appearanceSection(appearance,find('Grid'));

  const controls=controlsSection();
  const rows=[...controls.querySelectorAll('label')];
  const navigation=card('Navigation',...rows,find('Snap to grid'));
  controls.firstElementChild.replaceWith(make('h3',null,'Controls'),navigation);
  const collaboration=collaborationSection();
  const advanced=make('section','settings-section');
  advanced.append(make('h3',null,'Advanced'),
    card('Performance',performance),
    card('Board files',...['Export PNG','Download editable backup','Import backup','Import legacy local drawings'].map(find)));
  const clear=find('Clear board');
  clear.dataset.danger='true';
  advanced.append(card('Board data',find('Shared drawings are saved. Anyone with this link can edit.'),clear));

  const content=make('div','settings-content');
  content.id='settings-content';
  const sections=[appearance,controls,collaboration,advanced];
  for(const [index,section] of sections.entries()){
    const [id]=tabs[index];
    section.dataset.settingsGroup=id;
    const wrapper=make('section','settings-view');
    wrapper.dataset.settingsGroup=id;
    wrapper.id='settings-'+id;
    wrapper.append(section);
    content.append(wrapper);
  }
  for(const label of content.querySelectorAll('label')){
    label.classList.add('settings-row');
  }
  panel.replaceChildren(header,tabsNav(),content);
}

function organize(){
  const heading=panel.querySelector('h3');
  if(panel.hidden||!heading||heading.textContent!=='Board settings'){
    hideDialog();
    return;
  }
  if(!$('settings-content')){
    if(!$('lesson-appearance'))return;
    buildSettings(heading);
  }
  setTab(activeTab);
  showDialog();
}
let queued=false;function schedule(){if(queued)return;queued=true;requestAnimationFrame(()=>{queued=false;organize()})}new MutationObserver(schedule).observe(panel,{childList:true,attributes:true,attributeFilter:['hidden']});schedule();return {getPreferences:()=>({...prefs})}}
