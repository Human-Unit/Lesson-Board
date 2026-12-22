import {sharedStore,storageBackend,storageIssue} from '../shared-store.js';
import {createServer} from 'node:http';
import {WebSocketServer,WebSocket} from 'ws';
import {createDirectory,validBoard,BOARD_BYTES,refreshDelay} from '../board-directory.js';
import {createHash,randomUUID} from 'node:crypto';
const classroom=process.env.LESSON_CLASSROOM==='1';
export const sessions=new Map();
function teacherToken(req){
  const token=req.headers.cookie?.match(/(?:^|; *)lesson_session=([a-f0-9]{64})(?:;|$)/)?.[1];
  return token&&sessions.get(token)>Date.now()?token:null
}
export const teacher=req=>!!teacherToken(req);
export function signOut(req){
  const token=teacherToken(req);
  if(!token)return;
  sessions.delete(token);
  for(const socket of connections)if(socket.lessonToken===token)socket.terminate()
}
export async function manage(args){
  const result=await directory.command(args);
  if(args.action==='mode')rooms.get(args.id)?.setMode(args.mode);
  return result
}
export async function drain(){
  for(const ws of connections)ws.terminate();
  await Promise.all([...rooms.values()].map(room=>room.store.flush()))
}
const connections=new Set(),rooms=new Map();
const instance=randomUUID(),MAX_RECORD=4_400_000,MAX_ROOMS=12,IDLE_MS=60000;
const directory=createDirectory({onDelete:id=>rooms.get(id)?.retire()});
const activeClients=()=>connections.size;
async function directoryRequest(req,res){
  res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');
  if(!originAllowed(req)){res.statusCode=403;res.end('{}');return}
  try{
    if(!String(req.headers['content-type']).startsWith('application/json'))throw Object.assign(Error('JSON required'),{status:415});
    let size=0,chunks=[];
    for await(const chunk of req){size+=chunk.length;if(size>4096){res.statusCode=413;res.end('{}');return}chunks.push(chunk)}
    const args=JSON.parse(Buffer.concat(chunks).toString());
    res.end(JSON.stringify(await directory.command(args)))
  }catch(e){res.statusCode=e.status|| (e instanceof SyntaxError?400:503);res.end(JSON.stringify({error:e.status?e.message:'Board directory unavailable. Try again.',...(!e.status?{reason:storageIssue(e)}:{})}))}
}
const server=createServer(async(req,res)=>{
  if(classroom&&req.method==='POST'){res.writeHead(403);res.end();return}
  if(req.method==='POST')return directoryRequest(req,res);
  const legacy=rooms.get(null);
  let storage=legacy?.store.state||'idle',reason;
  // Routine health requests do not fetch snapshots. An explicit diagnostic
  // checks the tiny directory on demand and exposes only a safe category.
  if(new URL(req.url,'http://localhost').searchParams.get('check')==='storage'){
    try{await directory.probe();storage=legacy?.store.state||'available'}
    catch(e){storage='error';reason=storageIssue(e);res.statusCode=503}
  }
  res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type','application/json');
  res.end(JSON.stringify({ok:storage!=='error',storage,transport:'websocket',version:34,reason,
    region:process.env.RAILWAY_REPLICA_REGION||process.env.VERCEL_REGION||'local',
    classroom,clients:activeClients(),instance}));});
const wss=new WebSocketServer({noServer:true,maxPayload:5_000_000,perMessageDeflate:{
  threshold:1024, serverNoContextTakeover:true, clientNoContextTakeover:true,
  zlibDeflateOptions:{level:2}, concurrencyLimit:4
}});
export function originAllowed(req){try{
  if(classroom)return req.headers.origin===process.env.LESSON_ORIGIN;
  const origin=new URL(req.headers.origin||'');const host=(req.headers['x-forwarded-host']||req.headers.host||'').split(',')[0].trim();
  const dev=process.env.LESSON_LOCAL==='1'&&['localhost','127.0.0.1'].includes(origin.hostname)&&origin.protocol==='http:';
  return origin.host===host&&(dev||origin.protocol==='https:'&&(['lesson-board-diamond-dogs2.vercel.app','lesson-board-rho.vercel.app'].includes(origin.hostname)||origin.hostname.startsWith('lesson-board-')))
}catch{return false}}
server.on('upgrade',(req,socket,head)=>{
  if(!originAllowed(req)){socket.destroy();return}
  const url=new URL(req.url,'http://localhost'),id=url.searchParams.get('board');
  if(classroom&&!id||id!==null&&!validBoard(id)){socket.destroy();return}
  wss.handleUpgrade(req,socket,head,ws=>{
    ws.lessonToken=teacherToken(req);
    wss.emit('connection',ws,id,!!ws.lessonToken)
  })
});
server.on('close',()=>{for(const room of rooms.values())room.retire();rooms.clear()});
const newer=(a,b)=>!b||a.clock>b.clock||(a.clock===b.clock&&a.actor>b.actor);
const validId=x=>typeof x==='string'&&/^[a-zA-Z0-9_-]{1,100}$/.test(x);
const validColor=x=>typeof x==='string'&&/^#[0-9a-f]{6}$/i.test(x);
const types=new Set(['pen','eraser','line','arrow','rect','square','ellipse','circle','triangle','right','rhombus','trapezoid','parallelogram','polygon','angle','axes','frame','image','text','latex','sticky']);
function validShape(s){return s&&validId(s.id)&&types.has(s.type)&&[s.x,s.y,s.w,s.h].every(Number.isFinite)&&s.w>0&&s.h>0&&Math.max(Math.abs(s.x),Math.abs(s.y),s.w,s.h)<1e7&&(!s.src||typeof s.src==='string'&&s.src.length<MAX_RECORD&&/^data:image\/(?:png|jpeg|webp|gif|svg\+xml);base64,/.test(s.src))&&(!s.points||Array.isArray(s.points)&&s.points.length<=20000&&s.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(Number.isFinite)))&&(!s.math||typeof s.math==='object'&&JSON.stringify(s.math).length<12000)}
function validRecord(r){if(!r||Object.hasOwn(r,'media')||!validId(r.id)||!validId(r.actor)||!Number.isSafeInteger(r.clock)||r.clock<0||(!r.deleted&&(!validShape(r.shape)||r.shape.id!==r.id)))return false;return true}
function createRoom(id,mode='together'){
function setMode(next){
  mode=next;
  for(const [ws,c] of clients){
    if(!c.teacher&&mode==='ended')ws.close(4404,'Lesson ended');
    else if(c.id)send(ws,{kind:'lesson-mode',mode,teacherId:teacherId(),teacher:c.teacher})
  }
}
function teacherId(){return [...clients.values()].find(c=>c.teacher&&c.id)?.id}
function permit(c,r){
  if(!classroom)return true;
  if(!r||typeof r!=='object')return false;
  const old=records.get(r.id)?.record;
  if(!c.teacher){
    if(!['practice','together','homework'].includes(mode))return false;
    if(old&&!old.studentWork||r.shape?.type==='frame'||r.shape?.locked)return false
  }
  r.studentWork=!c.teacher;
  return true
}
const clients=new Map(),records=new Map();let totalBytes=0,digest=null,lastActivity=Date.now(),lastRefresh=0,idleSince=0,retired=false;
const MAX_STATE=id?BOARD_BYTES:32*1024*1024;
function accept(r){if(!validRecord(r))return false;const old=records.get(r.id);if(!newer(r,old?.record))return false;const size=Buffer.byteLength(JSON.stringify(r));if(size>MAX_RECORD||totalBytes-(old?.size||0)+size>MAX_STATE||!old&&records.size>=20000)return false;totalBytes+=size-(old?.size||0);records.set(r.id,{record:r,size});digest=null;lastActivity=Date.now();return true}
function send(ws,m){if(ws.readyState!==WebSocket.OPEN)return;try{if(ws.bufferedAmount>8*1024*1024){ws.close(1013,'Slow connection');return}ws.send(typeof m==='string'?m:JSON.stringify(m))}catch{}}
function broadcast(m,except,target=null){const encoded=JSON.stringify(m);for(const [ws,c]of clients)if(ws!==except&&(!target||c.id===target))send(ws,encoded)}
function batch(ws,list){let a=[],n=0;for(const r of list){const s=Buffer.byteLength(JSON.stringify(r));if(a.length&&n+s>1_000_000){send(ws,{kind:'ops',from:'server',records:a});a=[];n=0}a.push(r);n+=s}if(a.length)send(ws,{kind:'ops',from:'server',records:a})}
// A join may span many megabytes. Keep just one snapshot frame queued so
// pings and live edits can pass between chunks on a slow connection.
function versionDigest(){
  if(!digest){
    const versions=[...records.values()].map(({record:r})=>[r.id,r.clock,r.actor]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
    digest=createHash('sha256').update(JSON.stringify(versions)).digest('hex')
  }
  return digest
}
function startSnapshot(ws,c,m){
  c.syncing=true;
  const done=()=>{c.syncing=false;c.awaitingHave=false};
  if(typeof m.digest==='string'&&/^[0-9a-f]{64}$/.test(m.digest)){
    if(m.digest===versionDigest()){
      send(ws,{kind:'snapshot-end',matched:true});done();return
    }
    c.awaitingHave=true;send(ws,{kind:'need-have'});return
  }
  sendSnapshot(ws,m.have,done)
}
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
  ...(classroom?{delay:5000}:{}),
  backend:storageBackend(process.env,id),snapshot,deduplicate:!!id,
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
function pulse(now){
  if(retired)return;
  if(!clients.size){
    if(idleSince&&now-idleSince>=IDLE_MS&&!store.dirtyPending&&store.state!=='memory'){store.dispose();rooms.delete(id)}
    return
  }
  // Active editing retains the old refresh interval. Quiet rooms need fewer
  // conditional reads; opening a guest or explicit sync refreshes on demand.
  const interval=refreshDelay(now-lastActivity);
  if(now-lastRefresh>=interval){lastRefresh=now;store.refresh().catch(e=>{if(e.deleted)retire()})}
}
function retire(){
  retired=true;store.dispose();
  for(const ws of clients.keys())ws.close(4404,'Board unavailable');
  if(rooms.get(id)?.store===store)rooms.delete(id)
}
function joinStore(){
  if(!idleSince)return store.open().then(()=>{if(!lastRefresh)lastRefresh=Date.now()});
  const due=Date.now()-lastRefresh>=15000;
  idleSince=0;
  return (due?store.refresh():store.open()).then(()=>{if(due)lastRefresh=Date.now()})
}
// Validate a whole history action before changing any record.
function historyAction(ws,c,m){
  const reply=status=>send(ws,{kind:'history-result',id:m.id,status});
  if(!validId(m.id)||!Array.isArray(m.records)||!Array.isArray(m.expected)||m.records.length!==m.expected.length||m.records.length>20000)return;
  const next=new Map();let bytes=totalBytes;
  for(const [i,r] of m.records.entries()){
    if(!permit(c,r))return reply('conflict');
    if(!r||!validId(r.id)||next.has(r.id)||r.actor!==c.id||!Number.isSafeInteger(r.clock)||(!r.deleted&&(!validShape(r.shape)||r.shape.id!==r.id)))return reply('retry');
    const old=records.get(r.id),v=m.expected[i];
    if(!old||!Array.isArray(v)||old.record.actor!==v[0]||old.record.clock!==v[1]||!newer(r,old.record)){
      batch(ws,m.records.map(x=>records.get(x?.id)?.record).filter(Boolean));return reply('conflict')
    }
    const size=Buffer.byteLength(JSON.stringify(r));if(size>MAX_RECORD)return reply('large');
    bytes+=size-old.size;next.set(r.id,{record:r,size})
  }
  if(bytes>MAX_STATE)return reply('large');
  totalBytes=bytes;for(const [id,item] of next)records.set(id,item);digest=null;lastActivity=Date.now();
  if(next.size)store.dirty();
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
function attach(ws,isTeacher){if(classroom&&!isTeacher&&mode==='ended'){ws.close(4404,'Lesson ended');return}if(retired||clients.size>=(id?24:100)){ws.close(1013,'Room full');return}const c={teacher:isTeacher,id:null,presence:null,tokens:100,refill:Date.now(),lastNav:0};clients.set(ws,c);const joinTimeout=setTimeout(()=>{if(!c.id)ws.close(1008,'Join timeout')},20000);joinTimeout.unref();ws.once('close',()=>clearTimeout(joinTimeout));send(ws,{kind:'welcome',instance,rooms:true});ws.on('message',async data=>{
if(retired)return;
if(c.teacher&&!(sessions.get(ws.lessonToken)>Date.now())){ws.terminate();return}
let m;try{m=JSON.parse(data.toString())}catch{return}if(!m||typeof m!=='object')return;const now=Date.now();c.tokens=Math.min(100,c.tokens+(now-c.refill)*.065);c.refill=now;if(c.tokens<1)return;c.tokens--;if(m.kind==='join'){if(c.id||c.opening||!validId(m.from))return;
c.opening=true;
// New room links must use the isolated protocol. Never silently fall back.
if(id&&m.board!==id||!id&&m.board){ws.close(4404,'Wrong board');return}
try{await joinStore()}catch(e){ws.close(e.deleted?4404:4413,'Storage unavailable');return}
if(ws.readyState!==WebSocket.OPEN)return;
c.id=m.from;clearTimeout(joinTimeout);send(ws,{kind:'joined',instance,board:id,rooms:true,storage:store.state,region:process.env.VERCEL_REGION||'local',snapshotMarker:true,delta:true});if(classroom)setMode(mode);startSnapshot(ws,c,m);for(const p of clients.values())if(p!==c&&p.presence)send(ws,p.presence);roster();return}if(!c.id||m.from!==c.id)return;if(m.kind==='history')return historyAction(ws,c,m);if(m.kind==='presence'){
  const p=asPresence(m,c.id);
  if(p){c.presence=p;broadcast(p,ws)}
}else if(m.kind==='navigate'&&(!classroom||c.teacher)&&validNav(m)&&now-c.lastNav>=1900){c.lastNav=now;broadcast({kind:'navigate',from:c.id,target:m.target||null,x:m.x,y:m.y,zoom:m.zoom,frame:validId(m.frame)?m.frame:null,name:c.presence?.name||'Guest'},ws,m.target||null)}else if(m.kind==='preview'&&(!classroom||c.teacher||['practice','together','homework'].includes(mode))&&validShape(m.shape)&&m.shape.points?.length<=1000){const pointer=Array.isArray(m.tip)&&c.presence
  ? asPresence({...c.presence,x:m.tip[0],y:m.tip[1],seq:m.tip[2]},c.id)
  : asPresence(m.pointer,c.id);
if(pointer)c.presence=pointer;
broadcast({kind:'preview',from:c.id,shape:m.shape,pointer},ws)}else if(m.kind==='ops'&&Array.isArray(m.records)&&m.records.length<=100){const changed=m.records.filter(r=>permit(c,r)&&accept(r));
if(changed.length){store.dirty();broadcast({kind:'ops',from:c.id,records:changed},ws)}
const rejected=m.records.filter(r=>r&&validId(r.id)&&newer(r,records.get(r.id)?.record)).map(r=>[r.id,r.clock,r.actor]);
const corrections=m.records.map(r=>r&&records.get(r.id)?.record).filter((r,i)=>r&&newer(r,m.records[i]));
if(corrections.length)batch(ws,corrections);
send(ws,{kind:'ack',rejected,ids:m.records.filter(r=>r&&validId(r.id)&&records.has(r.id)).map(r=>[r.id,records.get(r.id).record.clock,records.get(r.id).record.actor])});}else if(m.kind==='snapshot-have'&&c.awaitingHave){
c.awaitingHave=false;sendSnapshot(ws,m.have,()=>{c.syncing=false})
}else if(m.kind==='sync'&&!c.syncing){
c.syncing=true;
try{if(Date.now()-lastRefresh>=15000){await store.refresh();lastRefresh=Date.now()}}catch(e){if(e.deleted){retire();return}}
startSnapshot(ws,c,m);for(const p of clients.values())if(p!==c&&p.presence)send(ws,p.presence)}else if(m.kind==='ping'){send(ws,{kind:'pong',at:m.at})}});ws.on('close',()=>{clients.delete(ws);if(classroom&&c.teacher&&!retired)setMode(mode);if(!clients.size){idleSince=Date.now();if(!retired)store.flush().catch(()=>{})}if(c.id&&!Array.from(clients.values()).some(x=>x.id===c.id))broadcast({kind:'leave',from:c.id});roster()})}
return {attach,store,pulse,retire,setMode,get size(){return clients.size}}
}
setInterval(()=>{for(const room of rooms.values())room.pulse(Date.now())},5000).unref();
wss.on('connection',async(ws,id,isTeacher)=>{
  ws.on('error',()=>{});
  if(connections.size>=100){ws.close(1013,'Server busy');return}
  connections.add(ws);ws.once('close',()=>connections.delete(ws));
  // Queue the initial join while the bounded directory lookup is in progress.
  const first=[];let bytes=0;
  function hold(data){bytes+=data.length;if(bytes>5000000||first.length>=2){ws.close(1009,'Join too large');return}first.push(data)}
  ws.on('message',hold);
  try{
    const entry=id&&await directory.lookup(id);
    if(id&&!entry){ws.close(4404,'Board unavailable');return}
    if(ws.readyState!==WebSocket.OPEN)return;
    let room=rooms.get(id);
    if(!room){
      if(rooms.size>=MAX_ROOMS){for(const r of rooms.values())if(!r.size)r.pulse(Date.now()+IDLE_MS);if(rooms.size>=MAX_ROOMS){ws.close(1013,'Server busy');return}}
      room=createRoom(id,entry?.mode);rooms.set(id,room)
    }
    ws.off('message',hold);room.attach(ws,isTeacher);
    for(const data of first)ws.emit('message',data);
  }catch{ws.close(4413,'Directory unavailable')}
});
export default server;
