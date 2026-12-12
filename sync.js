export const newer=(a,b)=>!b||a.clock>b.clock||(a.clock===b.clock&&a.actor>b.actor);
export function transport({room,actor,records,receive,presence,onStatus,onPeers}){
let ws=null,joined=false,stopped=false,retry=null,attempt=0,failures=0,peerSet=new Set(),pending=new Map(),inflight=new Map(),serverVersions=new Map(),seq=0,lastSeq=new Map(),cursorTimer=null,latest=null,flushTimer=null,bc=null,lastMessage=Date.now(),rtt=null,joinTimer=null,lastCursorSent=0,lastSentPosition=null,initialSync=false;
const endpoint=(location.protocol==='https:'?'wss:':'ws:')+'//'+location.host+'/api/ws';
const transactions=new Map();
async function guard(writes,expected){
  if(!joined && writes.every(r=>pending.has(r.id)&&!inflight.has(r.id)&&!serverVersions.has(r.id)))return 'local';
  const id=crypto.randomUUID(),msg={kind:'history',id,records:writes,expected};
  if(new Blob([JSON.stringify({...msg,from:actor})]).size>4900000)return 'large';
  // Acknowledge earlier local edits before checking their versions on the server.
  for(let i=0;i<80&&(initialSync||writes.some(r=>pending.has(r.id)));i++){
    flush();await new Promise(resolve=>setTimeout(resolve,25))
  }
  if(!joined||initialSync||writes.some(r=>pending.has(r.id)))return 'retry';
  if(writes.some((r,i)=>{const v=records.get(r.id);return v?.actor!==expected[i][0]||v.clock!==expected[i][1]}))return 'conflict';
  return new Promise(resolve=>{
    const timeout=setTimeout(()=>{transactions.delete(id);syncAgain();resolve('retry')},5000);
    transactions.set(id,status=>{
      clearTimeout(timeout);transactions.delete(id);
      if(status==='ok')for(const r of writes)acknowledge(r.id,r.clock,r.actor);
      resolve(status)
    });
    if(!send(msg))transactions.get(id)('retry')
  })
}
function syncAgain(){if(joined)send({kind:'sync'})}
function metrics(){window.dispatchEvent(new CustomEvent('lesson-network',{detail:{connected:joined,rtt,peers:peerSet.size,pending:pending.size,region:null}}))}
function status(){onStatus({peers:peerSet.size,links:joined?1:0,relays:joined?1:0,offline:!navigator.onLine,rtcError:false,failures});onPeers(peerSet);metrics()}
function send(m){if(ws?.readyState!==WebSocket.OPEN)return false;try{ws.send(JSON.stringify({...m,from:actor}));return true}catch{return false}}
function local(m){try{bc?.postMessage({...m,from:actor})}catch{}}
function profile(){return {...presence(),seq:++seq}}
function pos(m){if(m.id!==m.from||!Number.isFinite(m.x)||!Number.isFinite(m.y))return;if(Number.isSafeInteger(m.seq)){if((lastSeq.get(m.from)||0)>=m.seq)return;lastSeq.set(m.from,m.seq)}receive(m)}
function acknowledge(id,clock,owner){let v={clock,actor:owner};const old=serverVersions.get(id);if(newer(v,old))serverVersions.set(id,v);const r=pending.get(id);if(r&&!newer(r,v)){pending.delete(id);inflight.delete(id)}}
function reconcile(){if(!joined)return;for(const r of records.values()){if(newer(r,serverVersions.get(r.id)))pending.set(r.id,r)}initialSync=false;flush();metrics()}
function handle(m,localOnly=false){if(!m||typeof m!=='object'||m.from===actor)return;switch(m.kind){case'history-result':if(!localOnly)transactions.get(m.id)?.(m.status);break;case'welcome':send({kind:'join'});break;case'joined':if(joined)break;joined=true;attempt=0;failures=0;lastMessage=Date.now();serverVersions.clear();inflight.clear();initialSync=true;status();send(profile());send({kind:'ping',at:performance.now()});clearTimeout(joinTimer);joinTimer=setTimeout(reconcile,180);break;case'roster':peerSet=new Set((m.peers||[]).filter(x=>x!==actor));status();break;case'presence':pos(m);break;case'leave':lastSeq.delete(m.from);receive(m);break;case'pong':if(Number.isFinite(m.at)){const v=performance.now()-m.at;if(v>=0&&v<60000){rtt=rtt===null?v:rtt*.7+v*.3;metrics()}}break;case'ack':for(const[id,clock,owner]of m.ids||[])acknowledge(id,clock,owner);metrics();if(pending.size)scheduleFlush(15);break;case'local-hello':if(localOnly){let a=[...records.values()];for(let i=0;i<a.length;i+=12)local({kind:'ops',records:a.slice(i,i+12)});local(profile())}break;case'ops':if(!localOnly&&Array.isArray(m.records))for(const r of m.records)if(r&&typeof r.id==='string'&&Number.isSafeInteger(r.clock))acknowledge(r.id,r.clock,r.actor);receive(m);break;case'preview':case'op':receive(m);break}}
function schedule(){if(stopped||retry||!navigator.onLine)return;const delay=Math.min(10000,400*2**Math.min(attempt++,5))+Math.random()*200;retry=setTimeout(()=>{retry=null;connect()},delay)}
function connect(){if(stopped||!navigator.onLine||ws&&[WebSocket.OPEN,WebSocket.CONNECTING].includes(ws.readyState))return;joined=false;status();const s=new WebSocket(endpoint);ws=s;const timeout=setTimeout(()=>{if(s.readyState===WebSocket.CONNECTING)s.close()},9000);s.onopen=()=>{clearTimeout(timeout);lastMessage=Date.now();send({kind:'join'})};s.onmessage=e=>{if(s!==ws)return;lastMessage=Date.now();try{handle(JSON.parse(e.data))}catch(err){console.debug('Socket message',err)}};s.onerror=()=>{failures++;status()};s.onclose=()=>{clearTimeout(timeout);if(s!==ws)return;clearTimeout(joinTimer);ws=null;joined=false;initialSync=false;inflight.clear();peerSet.clear();rtt=null;failures++;status();schedule()}}
function scheduleFlush(ms=15){if(!flushTimer)flushTimer=setTimeout(flush,ms)}
function flush(){clearTimeout(flushTimer);flushTimer=null;if(initialSync||!joined||ws?.readyState!==WebSocket.OPEN)return;if(ws.bufferedAmount>192000){scheduleFlush(70);return}const now=Date.now();let batch=[],size=0;for(const r of pending.values()){if(!newer(r,serverVersions.get(r.id))){pending.delete(r.id);inflight.delete(r.id);continue}const f=inflight.get(r.id);if(f&&f.clock===r.clock&&f.actor===r.actor&&now-f.at<5000)continue;const n=JSON.stringify(r).length;if(batch.length&&(size+n>180000||batch.length>=12))break;batch.push(r);size+=n;if(n>180000)break}if(batch.length&&send({kind:'ops',records:batch})){for(const r of batch)inflight.set(r.id,{clock:r.clock,actor:r.actor,at:now});if(pending.size>batch.length)scheduleFlush(35)}metrics()}
function push(r){pending.set(r.id,r);metrics();local({kind:'ops',records:[r]});scheduleFlush()}
function dispatchCursor(){cursorTimer=null;if(!latest)return;const p=latest;latest=null;lastCursorSent=performance.now();lastSentPosition=p;local(p);if(joined&&ws.bufferedAmount<96000)send(p)}
function cursor(m){if(m.kind!=='presence'){if(m.kind==='preview'&&m.shape?.points){const pts=m.shape.points,step=Math.max(1,Math.ceil(pts.length/350));m={...m,shape:{...m.shape,points:pts.filter((p,i)=>i%step===0||i===pts.length-1).map(p=>p.map(v=>Math.round(v*10)/10))}}}local(m);if(joined&&ws.bufferedAmount<96000)send(m);return}const p={...m,x:Math.round(m.x*10)/10,y:Math.round(m.y*10)/10,seq:++seq};if(lastSentPosition&&p.name===lastSentPosition.name&&p.x===lastSentPosition.x&&p.y===lastSentPosition.y&&JSON.stringify(p.camera)===JSON.stringify(lastSentPosition.camera)&&!latest)return;latest=p;if(!cursorTimer){const delay=Math.max(0,33-(performance.now()-lastCursorSent));if(!delay)dispatchCursor();else cursorTimer=setTimeout(dispatchCursor,delay)}}
function reconnect(){clearTimeout(retry);clearTimeout(joinTimer);retry=null;let old=ws;ws=null;joined=false;initialSync=false;inflight.clear();peerSet.clear();rtt=null;if(old)try{old.close()}catch{}attempt=0;connect();status()}
try{bc=new BroadcastChannel('lesson-board-single-v7:'+room);bc.onmessage=e=>handle(e.data,true);local({kind:'local-hello'});local(profile())}catch{}connect();
const canvas=document.getElementById('board');const onMove=()=>cursor(presence());canvas?.addEventListener('pointermove',onMove,{passive:true});
const timers=[setInterval(()=>{const p=profile();local(p);if(joined){if(ws.bufferedAmount<96000)send(p);send({kind:'ping',at:performance.now()});if(Date.now()-lastMessage>14000)reconnect()}else if(!retry)connect();status()},2000),setInterval(()=>{if(joined&&pending.size)flush()},1200)];
window.addEventListener('online',reconnect);window.addEventListener('offline',status);document.addEventListener('visibilitychange',()=>{if(!document.hidden){if(!joined&&!retry)connect();else if(joined){send(profile());send({kind:'ping',at:performance.now()});scheduleFlush()}}});window.addEventListener('pagehide',()=>{flush();local({kind:'leave'});if(ws)ws.close()});
return{guard,push,cursor,reconnect,sync:()=>{send({kind:'sync'});send(profile());setTimeout(reconcile,150)},close:()=>{stopped=true;clearTimeout(retry);clearTimeout(joinTimer);clearTimeout(flushTimer);clearTimeout(cursorTimer);timers.forEach(clearInterval);canvas?.removeEventListener('pointermove',onMove);bc?.close();ws?.close()}}
}