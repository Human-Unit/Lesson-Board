import {sharedStore,storageBackend} from '../shared-store.js';
import {createServer} from 'node:http';
import {WebSocketServer,WebSocket} from 'ws';
import {randomUUID} from 'node:crypto';
const clients=new Map(),records=new Map();let totalBytes=0;
const instance=randomUUID(),MAX_STATE=32*1024*1024,MAX_RECORD=4_400_000;
const server=createServer(async(req,res)=>{
  try{await store.open()}catch{res.statusCode=503}
  res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:store.state!=='error',storage:store.state,transport:'websocket',version:32,region:process.env.VERCEL_REGION||'local',clients:clients.size,instance}));});
const wss=new WebSocketServer({noServer:true,maxPayload:5_000_000,perMessageDeflate:{
  threshold:1024, serverNoContextTakeover:true, clientNoContextTakeover:true,
  zlibDeflateOptions:{level:2}, concurrencyLimit:4
}});
server.on('upgrade',(req,socket,head)=>{try{const origin=new URL(req.headers.origin||'');const host=(req.headers['x-forwarded-host']||req.headers.host||'').split(',')[0].trim();const dev=process.env.LESSON_LOCAL==='1'&&['localhost','127.0.0.1'].includes(origin.hostname)&&origin.protocol==='http:';if(origin.host!==host||!dev&&(origin.protocol!=='https:'||!['lesson-board-diamond-dogs2.vercel.app','lesson-board-rho.vercel.app'].includes(origin.hostname)&&!origin.hostname.startsWith('lesson-board-'))){socket.destroy();return}wss.handleUpgrade(req,socket,head,ws=>wss.emit('connection',ws,req))}catch{socket.destroy()}});
const newer=(a,b)=>!b||a.clock>b.clock||(a.clock===b.clock&&a.actor>b.actor);
const validId=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x);
const validColor=x=>typeof x==='string'&&/^#[0-9a-f]{6}$/i.test(x);
const types=new Set(['pen','eraser','line','arrow','rect','square','ellipse','circle','triangle','right','rhombus','trapezoid','parallelogram','polygon','angle','axes','frame','image','text','latex','sticky']);
function validShape(s){return s&&validId(s.id)&&types.has(s.type)&&[s.x,s.y,s.w,s.h].every(Number.isFinite)&&s.w>0&&s.h>0&&Math.max(Math.abs(s.x),Math.abs(s.y),s.w,s.h)<1e7&&(!s.src||typeof s.src==='string'&&s.src.length<MAX_RECORD&&/^data:image\/(?:png|jpeg|webp|gif|svg\+xml);base64,/.test(s.src))&&(!s.points||Array.isArray(s.points)&&s.points.length<=20000&&s.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)))&&(!s.math||typeof s.math==='object'&&JSON.stringify(s.math).length<12000)}
function validRecord(r){if(!r||!validId(r.id)||!validId(r.actor)||!Number.isSafeInteger(r.clock)||r.clock<0||(!r.deleted&&(!validShape(r.shape)||r.shape.id!==r.id)))return false;return true}
function accept(r){if(!validRecord(r))return false;const old=records.get(r.id);if(!newer(r,old?.record))return false;const size=Buffer.byteLength(JSON.stringify(r));if(size>MAX_RECORD||totalBytes-(old?.size||0)+size>MAX_STATE||!old&&records.size>=20000)return false;totalBytes+=size-(old?.size||0);records.set(r.id,{record:r,size});return true}
function send(ws,m){if(ws.readyState!==WebSocket.OPEN)return;try{if(ws.bufferedAmount>8*1024*1024){ws.close(1013,'Slow connection');return}ws.send(typeof m==='string'?m:JSON.stringify(m))}catch{}}
function broadcast(m,except,target=null){const encoded=JSON.stringify(m);for(const [ws,c]of clients)if(ws!==except&&(!target||c.id===target))send(ws,encoded)}
function batch(ws,list){let a=[],n=0;for(const r of list){const s=Buffer.byteLength(JSON.stringify(r));if(a.length&&n+s>1_000_000){send(ws,{kind:'ops',from:'server',records:a});a=[];n=0}a.push(r);n+=s}if(a.length)send(ws,{kind:'ops',from:'server',records:a})}
// A join may span many megabytes. Keep just one snapshot frame queued so
// pings and live edits can pass between chunks on a slow connection.
function sendSnapshot(ws,have,done){
  const versions=new Map();
  if(Array.isArray(have)&&have.length<=20000){
    for(const v of have)if(Array.isArray(v)&&v.length===3&&validId(v[0])&&
      Number.isSafeInteger(v[1])&&validId(v[2]))versions.set(v[0],v)
  }
  const ids=[],rows=[];
  for(const item of records.values()){
    const r=item.record,v=versions.get(r.id);
    if(v&&v[1]===r.clock&&v[2]===r.actor)ids.push(v);
    else rows.push(item)
  }
  let offset=0,index=0;
  function next(err){
    if(err||ws.readyState!==WebSocket.OPEN)return;
    let packet;
    if(offset<ids.length){
      packet={kind:'ack',ids:ids.slice(offset,offset+500)};
      offset+=500
    }else if(index<rows.length){
      const chunk=[];
      let bytes=0;
      do{
        const item=rows[index++];
        bytes+=item.size;chunk.push(item.record)
      }while(index<rows.length&&bytes+rows[index].size<=128000&&chunk.length<256);
      packet={kind:'ops',from:'server',records:chunk}
    }else{
      send(ws,{kind:'snapshot-end'});done();
      return
    }
    ws.send(JSON.stringify(packet),next)
  }
  next()
}
function roster(){broadcast({kind:'roster',peers:[...clients.values()].filter(c=>c.id).map(c=>c.id),instance})}
const snapshot=()=>[...records.values()].map(item=>item.record);
const store=sharedStore({
  backend:storageBackend(),snapshot,
  notify:state=>broadcast({kind:'storage',state}),
  merge(rows){
    if(!rows.every(validRecord))throw Error('Unreadable board record');
    const changed=[];
    for(const r of rows){
      if(!newer(r,records.get(r.id)?.record))continue;
      if(!accept(r))throw Error('Snapshot exceeds board capacity');
      changed.push(r)
    }
    if(changed.length)for(const [ws,c] of clients)if(c.id)batch(ws,changed)
  }
});
setInterval(()=>{if(clients.size)store.flush(true).catch(()=>{})},15000).unref();
// Validate a whole history action before changing any record.
function historyAction(ws,c,m){
  const reply=status=>send(ws,{kind:'history-result',id:m.id,status});
  if(!validId(m.id)||!Array.isArray(m.records)||!Array.isArray(m.expected)||m.records.length!==m.expected.length||m.records.length>20000)return;
  const next=new Map();let bytes=totalBytes;
  for(const [i,r] of m.records.entries()){
    if(!r||!validId(r.id)||next.has(r.id)||r.actor!==c.id||!Number.isSafeInteger(r.clock)||(!r.deleted&&(!validShape(r.shape)||r.shape.id!==r.id)))return reply('retry');
    const old=records.get(r.id),v=m.expected[i];
    if(!old||!Array.isArray(v)||old.record.actor!==v[0]||old.record.clock!==v[1]||!newer(r,old.record)){
      batch(ws,m.records.map(x=>records.get(x?.id)?.record).filter(Boolean));return reply('conflict')
    }
    const size=Buffer.byteLength(JSON.stringify(r));if(size>MAX_RECORD)return reply('large');
    bytes+=size-old.size;next.set(r.id,{record:r,size})
  }
  if(bytes>MAX_STATE)return reply('large');
  totalBytes=bytes;for(const [id,item] of next)records.set(id,item);
  store.dirty(true);
  broadcast({kind:'ops',from:c.id,records:m.records},ws);
  reply('ok')
}
function validNav(m){return (!m.target||validId(m.target))&&Number.isFinite(m.x)&&Number.isFinite(m.y)&&Math.abs(m.x)<1e7&&Math.abs(m.y)<1e7&&Number.isFinite(m.zoom)&&m.zoom>=.15&&m.zoom<=5}
function asPresence(m,id){
  if(!m||m.id!==id||!validColor(m.color)||!Number.isFinite(m.x)||!Number.isFinite(m.y)||
     Math.abs(m.x)>=1e7||Math.abs(m.y)>=1e7||typeof m.name!=='string')return null;
  const p={kind:'presence',from:id,id,name:m.name.slice(0,40),color:m.color,x:m.x,y:m.y,seq:m.seq};
  if(m.camera&&validNav(m.camera))p.camera={x:m.camera.x,y:m.camera.y,zoom:m.camera.zoom,frame:validId(m.camera.frame)?m.camera.frame:null};
  return p;
}
wss.on('connection',ws=>{if(clients.size>=100){ws.close(1013,'Room full');return}const c={id:null,presence:null,tokens:100,refill:Date.now(),lastNav:0};clients.set(ws,c);send(ws,{kind:'welcome',instance});ws.on('error',()=>{});ws.on('message',async data=>{let m;try{m=JSON.parse(data.toString())}catch{return}if(!m||typeof m!=='object')return;const now=Date.now();c.tokens=Math.min(100,c.tokens+(now-c.refill)*.065);c.refill=now;if(c.tokens<1)return;c.tokens--;if(m.kind==='join'){if(c.id||c.opening||!validId(m.from))return;
c.opening=true;
try{await store.open()}catch{ws.close(1013,'Storage unavailable');return}
if(ws.readyState!==WebSocket.OPEN)return;
c.id=m.from;send(ws,{kind:'joined',instance,storage:store.state,region:process.env.VERCEL_REGION||'local',snapshotMarker:true,delta:true});c.syncing=true;sendSnapshot(ws,m.have,()=>{c.syncing=false});for(const p of clients.values())if(p!==c&&p.presence)send(ws,p.presence);roster();return}if(!c.id||m.from!==c.id)return;if(m.kind==='history')return historyAction(ws,c,m);if(m.kind==='presence'){
  const p=asPresence(m,c.id);
  if(p){c.presence=p;broadcast(p,ws)}
}else if(m.kind==='navigate'&&validNav(m)&&now-c.lastNav>=1900){c.lastNav=now;broadcast({kind:'navigate',from:c.id,target:m.target||null,x:m.x,y:m.y,zoom:m.zoom,frame:validId(m.frame)?m.frame:null,name:c.presence?.name||'Guest'},ws,m.target||null)}else if(m.kind==='preview'&&validShape(m.shape)&&m.shape.points?.length<=1000){const pointer=Array.isArray(m.tip)&&c.presence
  ? asPresence({...c.presence,x:m.tip[0],y:m.tip[1],seq:m.tip[2]},c.id)
  : asPresence(m.pointer,c.id);
if(pointer)c.presence=pointer;
broadcast({kind:'preview',from:c.id,shape:m.shape,pointer},ws)}else if(m.kind==='ops'&&Array.isArray(m.records)&&m.records.length<=100){const changed=m.records.filter(accept);
if(changed.length){store.dirty(changed.some(r=>r.deleted));broadcast({kind:'ops',from:c.id,records:changed},ws)}
const rejected=m.records.filter(r=>r&&validId(r.id)&&newer(r,records.get(r.id)?.record)).map(r=>[r.id,r.clock,r.actor]);
const corrections=m.records.map(r=>r&&records.get(r.id)?.record).filter((r,i)=>r&&newer(r,m.records[i]));
if(corrections.length)batch(ws,corrections);
send(ws,{kind:'ack',rejected,ids:m.records.filter(r=>r&&validId(r.id)&&records.has(r.id)).map(r=>[r.id,records.get(r.id).record.clock,records.get(r.id).record.actor])});}else if(m.kind==='sync'&&!c.syncing){c.syncing=true;sendSnapshot(ws,m.have,()=>{c.syncing=false});for(const p of clients.values())if(p!==c&&p.presence)send(ws,p.presence)}else if(m.kind==='ping'){send(ws,{kind:'pong',at:m.at})}});ws.on('close',()=>{clients.delete(ws);if(!clients.size)store.flush().catch(()=>{});if(c.id&&!Array.from(clients.values()).some(x=>x.id===c.id))broadcast({kind:'leave',from:c.id});roster()})});
export default server;
