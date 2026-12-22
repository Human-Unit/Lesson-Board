import {readFile,mkdir} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join,isAbsolute} from 'node:path';
import {randomBytes,createHash,timingSafeEqual} from 'node:crypto';
import {secret} from './volume.mjs';
import gifs from './api/gifs.js';

const env=process.env, port=Number(env.PORT||3100);
const local=!env.RAILWAY_ENVIRONMENT_ID&&!env.RAILWAY_PUBLIC_DOMAIN&&!env.LESSON_DOMAIN;
const origin=local?'http://localhost:'+port:'https://'+(env.LESSON_DOMAIN||env.RAILWAY_PUBLIC_DOMAIN);
const volume=env.RAILWAY_VOLUME_MOUNT_PATH||(local&&(env.LESSON_DATA||join(env.LOCALAPPDATA||homedir(),'LessonBoard','Classroom')));
if(!volume||!isAbsolute(volume)||!local&&(!env.TEACHER_PASSWORD||env.TEACHER_PASSWORD.length<16||origin==='https://undefined'))
  throw Error('Configure a volume, public domain and 16+ character TEACHER_PASSWORD');
await mkdir(volume,{recursive:true});
const owner=await secret(join(volume,'owner.key'));
const password=env.TEACHER_PASSWORD||await secret(join(volume,'teacher.key'));
Object.assign(env,{LESSON_CLASSROOM:'1',LESSON_LOCAL:'1',LESSON_ORIGIN:origin,LESSON_STATE_FILE:join(volume,'state.gz')});
const {default:server,teacher,signOut,sessions,manage,drain,originAllowed}=await import('./api/ws.js');
const ws=server.listeners('request')[0];
server.removeListener('request',ws);
const hash=value=>createHash('sha256').update(value).digest();
const types={js:'text/javascript',css:'text/css',svg:'image/svg+xml',png:'image/png',webmanifest:'application/manifest+json'};
const attempts=new Map();
async function admin(req,res){
  function json(status,value){res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(value))}
  if(req.method!=='POST'||!originAllowed(req)||req.headers['content-type']!=='application/json')return json(403,{error:'Check the classroom address.'});
  let body='';
  req.setEncoding('utf8');
  for await(const part of req){body+=part;if(body.length>4096)return json(413,{error:'Too much data'})}
  let data;
  try{data=JSON.parse(body)}catch{return json(400,{error:'Invalid request'})}
  if(data?.action==='login'){
    const ip=req.headers['x-real-ip']||req.socket.remoteAddress;
    const now=Date.now();
    for(const [k,until] of sessions)if(until<=now)sessions.delete(k);
    for(const [k,v] of attempts)if(v.until<=now)attempts.delete(k);
    const counter=attempts.get(ip)||{count:0,until:now+60000};
    attempts.set(ip,counter);
    if(++counter.count>8)return json(429,{error:'Wait one minute before trying again.'});
    if(!timingSafeEqual(hash(String(data.password)),hash(password)))return json(401,{error:'Check your teacher password.'});
    attempts.delete(ip);
    const token=randomBytes(32).toString('hex');
    sessions.set(token,now+43200000);
    res.setHeader('Set-Cookie','lesson_session='+token+'; Path=/; HttpOnly; SameSite=Lax; Max-Age=43200'+(local?'':'; Secure'));
    return json(200,{ok:true})
  }
  if(!teacher(req))return json(401,{error:'Sign in as teacher.'});
  if(data?.action==='logout'){
    signOut(req);
    res.setHeader('Set-Cookie','lesson_session=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax');
    return json(200,{ok:true})
  }
  try{return json(200,await manage({...data,owner}))}
  catch(e){return json(e.status||503,{error:e.status?e.message:'Storage unavailable. Try again.'})}
}
async function serve(req,res){
  const url=new URL(req.url,origin),p=url.pathname;
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Referrer-Policy','no-referrer');
  res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('X-Frame-Options','DENY');
  if(p==='/api/teacher')return admin(req,res);
  if(p==='/api/me'){res.setHeader('Content-Type','application/json');return res.end(JSON.stringify({teacher:teacher(req)}))}
  if(p==='/api/ws')return ws(req,res);
  if(p==='/api/gifs')return gifs(req,res);
  if(p==='/ready'){await manage({action:'list',owner});return res.end('ready')}
  if(p==='/'||p==='/index.html'){
    const room=url.searchParams.has('board');
    const html=await readFile(new URL(room?'./index.html':'./students.html',import.meta.url),'utf8');
    res.setHeader('Content-Type','text/html; charset=utf-8');
    return res.end(html.replace('<html ','<html data-classroom="true" '))
  }
  const ext=p.split('.').pop();
  if(!/^\/[\w.-]+$/.test(p)||!Object.hasOwn(types,ext)){res.writeHead(404);return res.end()}
  const file=await readFile(new URL('.'+p,import.meta.url));
  res.setHeader('Content-Type',types[ext]);res.end(file)
}
server.on('request',(req,res)=>serve(req,res).catch(e=>{
  if(!res.headersSent)res.writeHead(e.code==='ENOENT'?404:503);
  res.end()
}));
server.listen(port,local?'127.0.0.1':'0.0.0.0',()=>console.log('Lesson Board '+origin));
async function shutdown(){
  const flushing=drain();
  server.close();
  try{await flushing}catch{console.error('Unable to flush lesson changes');process.exitCode=1}
}
process.once('SIGTERM',shutdown);
process.once('SIGINT',shutdown);
