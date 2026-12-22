import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import gifs from './api/gifs.js';
process.env.LESSON_LOCAL='1';
const {default:server}=await import('./api/ws.js');
const root=path.dirname(fileURLToPath(import.meta.url)),mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webmanifest':'application/manifest+json'};
const apiRequest=server.listeners('request')[0];server.removeAllListeners('request');
server.on('request',async(req,res)=>{
  if(req.url==='/ready'&&process.env.LESSON_PUBLIC_FALLBACK==='1'){
    res.setHeader('Cache-Control','no-store');
    return res.end('public-board-only')
  }
  try{let p=new URL(req.url,'http://localhost').pathname;if(p==='/api/ws')return apiRequest(req,res);if(p==='/api/gifs')return gifs(req,res);if(p==='/')p='/index.html';if(!/^\/[a-zA-Z0-9_.-]+$/.test(p)||!mime[path.extname(p)]){res.writeHead(404);res.end();return}const data=await readFile(path.join(root,p));res.setHeader('Content-Type',mime[path.extname(p)]);res.setHeader('Cache-Control','no-cache');res.end(data)}catch{res.writeHead(404);res.end('Not found')}});
server.listen(Number(process.env.PORT||3000),process.env.RAILWAY_ENVIRONMENT_ID&&process.env.PORT?'0.0.0.0':'127.0.0.1',()=>console.log('Lesson Board: http://localhost:'+server.address().port));
