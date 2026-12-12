import {gzip,gunzip} from 'node:zlib';
import {promisify} from 'node:util';
import {readFile,writeFile,rename} from 'node:fs/promises';
const encode=promisify(gzip),decode=promisify(gunzip);
const path=process.env.VERCEL_ENV==='preview'?'lesson-board/preview-v1.json.gz':'lesson-board/room-v1.json.gz';

export function storageBackend(env=process.env){
  if(env.LESSON_LOCAL==='1'){
    const file=env.LESSON_STATE_FILE;
    if(!file)return null;
    return {
      async read(){
        try{return {bytes:await readFile(file)}}catch(e){if(e.code!=='ENOENT')throw e}
      },
      async write(bytes){await writeFile(file+'.tmp',bytes);await rename(file+'.tmp',file)}
    }
  }
  return {
    async read(etag){
      const {get}=await import('@vercel/blob');
      const r=await get(path,{access:'private',useCache:false,ifNoneMatch:etag});
      if(!r)return null;
      if(r.statusCode===304)return {unchanged:true};
      if(!r.blob.etag)throw Error('Missing storage version');
      return {etag:r.blob.etag,bytes:Buffer.from(await new Response(r.stream).arrayBuffer())}
    },
    async write(bytes,etag){
      const {put}=await import('@vercel/blob');
      const r=await put(path,bytes,{access:'private',addRandomSuffix:false,
        contentType:'application/gzip',allowOverwrite:!!etag,ifMatch:etag});
      if(!r.etag)throw Error('Missing storage version');
      return r.etag
    }
  }
}

// Writers serialize locally. A stale ETag forces a fresh read and version merge
// before retrying, including deletions. Never replace a snapshot we cannot read.
export function sharedStore({backend,snapshot,merge,notify,delay=1200}){
  let state=backend?'opening':'memory',ready=false,etag,revision=0,saved=0;
  let active=null,timer=null,lastWrite=0,urgent=false;
  function status(next){if(next!==state){state=next;notify(next)}}
  function schedule(ms){
    if(!timer)timer=setTimeout(()=>{timer=null;flush().catch(()=>{})},ms);
    timer.unref?.()
  }
  async function read(){
    const remote=await backend.read(etag);
    if(remote?.unchanged)return;
    if(!remote){
      if(etag)throw Error('Snapshot missing');
      return false
    }
    const data=JSON.parse(await decode(remote.bytes,{maxOutputLength:36*1024*1024}));
    if(data.version!==1||!Array.isArray(data.records))throw Error('Invalid snapshot');
    merge(data.records);
    etag=remote.etag;
    return true
  }
  async function work(refresh){
    if(!ready||refresh||state==='error'){
      if(await read()===false&&revision===saved)revision++;
      ready=true
    }
    if(revision!==saved){
      const target=revision;urgent=false;
      const bytes=await encode(JSON.stringify({version:1,records:snapshot()}),{level:2});
      etag=await backend.write(bytes,etag);
      saved=target;lastWrite=Date.now()
    }
    status(revision===saved?'saved':'saving');
    if(revision!==saved)schedule(urgent?0:delay)
  }
  function flush(refresh=false){
    if(!backend)return Promise.resolve();
    if(active)return active;
    clearTimeout(timer);timer=null;
    active=work(refresh).catch(err=>{
      status('error');
      if(revision!==saved)schedule(3000);
      throw err
    }).finally(()=>{active=null});
    return active
  }
  return {
    get state(){return state},
    open:()=>ready?Promise.resolve():flush(true),
    dirty(priority=false){
      if(!backend)return;
      revision++;
      if(state==='error'){schedule(3000);return}
      status('saving');
      if(priority){urgent=true;clearTimeout(timer);timer=null}
      if(!active)schedule(urgent?0:Math.max(0,lastWrite+delay-Date.now()))
    },
    flush
  }
}
