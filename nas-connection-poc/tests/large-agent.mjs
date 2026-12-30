import {test} from 'node:test';
import assert from 'node:assert/strict';
import WebSocket from 'ws';
import {spawn} from 'node:child_process';
import {randomBytes,createHash,webcrypto} from 'node:crypto';
import vm from 'node:vm';
import {page} from '../src/page.mjs';
import {largeRequest,largeResult} from '../src/large-protocol.mjs';
const hash=b=>createHash('sha256').update(b).digest('hex');
test('Chunk protocol rejects invalid size, offsets and content',()=>{
 for(const m of [{type:'large_begin',id:'a',size:262145,sha256:'a'.repeat(64)},{type:'large_read',id:'a',fileid:'../passwd',offset:0},{type:'large_chunk',id:'a',fileid:'a'.repeat(32),offset:1,data:'a'},{type:'large_chunk',id:'a',fileid:'a'.repeat(32),offset:0,data:'a'.repeat(21848)}])assert.throws(()=>largeRequest(m));
 assert.throws(()=>largeResult({type:'large_result',op:'large_read',fileid:'a'.repeat(32),sha256:'a'.repeat(64),size:1048576,offset:0,data:'a'},'large_read'));
});
test('Browser page completes chunk upload, progress and verified download', {timeout:30000},async()=>{
 let child,socket;
 try{
  await new Promise(r=>setTimeout(r,200));
  await new Promise((resolve,reject)=>{child=spawn(process.env.POC_TEST_PYTHON||'python3',['-u','-c',"import asyncio,tempfile; from nas_agent_v3 import run; d=tempfile.TemporaryDirectory(); asyncio.run(run('ws://127.0.0.1:8787/socket?role=agent','a'*64,d.name))"]);const t=setTimeout(()=>reject(Error('agent startup timeout')),5000);child.stdout.on('data',b=>{if(b.toString().includes('Connected')){clearTimeout(t);resolve()}});child.on('error',reject)});
  const elements=new Map();const get=id=>{if(!elements.has(id))elements.set(id,{value:'',textContent:'',disabled:false});return elements.get(id)};
  get('token').value='b'.repeat(64);get('largeSize').value='262144';
  let blob,filename;
  class BrowserSocket extends WebSocket{constructor(url,protocols){super(url,protocols,{origin:'http://127.0.0.1:8787'});socket=this;}}
  const sandbox={document:{getElementById:get,createElement:()=>({set href(v){},set download(v){filename=v},click(){}})},WebSocket:BrowserSocket,location:{origin:'http://127.0.0.1:8787'},crypto:webcrypto,TextEncoder,Uint8Array,performance,Date,Blob,URL:{createObjectURL:b=>{blob=b;return 'blob:test'},revokeObjectURL(){}},atob,btoa,setTimeout:(fn,ms)=>ms===10000?0:setTimeout(fn,ms),clearTimeout};
  vm.runInNewContext(page.split('<script>')[1].split('</script>')[0],sandbox);
  get('connect').onclick();await new Promise((resolve,reject)=>{socket.once('open',resolve);socket.once('error',reject)});
  assert.equal(get('token').value,'');
  for(const size of [262144,1048576]){
   get('largeSize').value=String(size);await get('large').onclick();
   assert.match(get('log').textContent,new RegExp('PASS：NAS 分段寫入 → 讀回，'+size+' bytes'));
   assert.equal(get('progress').value,100);assert.equal(get('download').disabled,false);
   assert.match(get('log').textContent,/寫入耗時 [\d.]+ 秒/);
   assert.match(get('log').textContent,/讀回 [\d.]+ 秒/);
   get('download').onclick();assert.equal(blob.size,size);assert.match(filename,/^nas-test-[a-f0-9]{32}\.bin$/);
  }
 }finally{socket?.close();child?.kill()}
});
test('Relay bounds the window and matches reordered replies by ID and offset', {timeout:10000},async()=>{
 let tester,agent;
 const open=role=>new Promise((resolve,reject)=>{const w=new WebSocket('ws://127.0.0.1:8787/socket?role='+role,['nas-poc-v1',(role==='agent'?'a':'b').repeat(64)],{origin:'http://127.0.0.1:8787'});w.once('open',()=>resolve(w));w.once('error',reject)});
 const wait=(socket,predicate)=>new Promise((resolve,reject)=>{const timer=setTimeout(()=>{socket.off('message',handler);reject(Error('response timeout'))},3000);const handler=raw=>{const m=JSON.parse(raw);if(predicate(m)){clearTimeout(timer);socket.off('message',handler);resolve(m)}};socket.on('message',handler)});
 try{
  await new Promise(r=>setTimeout(r,200));agent=await open('agent');tester=await open('tester');
  const received=[];agent.on('message',raw=>received.push(JSON.parse(raw)));
  const capped=wait(tester,m=>m.id==='window4'),fourth=wait(agent,m=>m.id==='window3');
  for(let n=0;n<5;n++)tester.send(JSON.stringify({type:'large_read',id:'window'+n,fileid:'a'.repeat(32),offset:n*16384}));
  assert.match((await capped).message,/four/);await fourth;assert.equal(received.length,4);
  const data=Buffer.alloc(16384).toString('base64');
  for(let n=3;n>=0;n--){const got=wait(tester,m=>m.id==='window'+n);agent.send(JSON.stringify({type:'large_result',id:'window'+n,op:'large_read',fileid:'a'.repeat(32),size:262144,offset:n*16384,data,sha256:hash(Buffer.alloc(16384))}));assert.equal((await got).offset,n*16384)}
  // All slots were released; a new valid request is forwarded.
  const next=wait(agent,m=>m.id==='newslot');tester.send(JSON.stringify({type:'large_read',id:'newslot',fileid:'a'.repeat(32),offset:0}));assert.equal((await next).type,'large_read');
  // A response with a different offset is rejected, never forwarded as success.
  const closed=new Promise(resolve=>agent.once('close',code=>resolve(code)));
  agent.send(JSON.stringify({type:'large_result',id:'newslot',op:'large_read',fileid:'a'.repeat(32),size:262144,offset:16384,data,sha256:hash(Buffer.alloc(16384))}));
  assert.equal(await closed,1008);
 }finally{tester?.close();agent?.close()}
});
test('Actual relay and Python v3 write/read 256 KiB and 1 MiB', {timeout:40000},async()=>{
 let child,ws;
 try{
  await new Promise((resolve,reject)=>{child=spawn(process.env.POC_TEST_PYTHON||'python3',['-u','-c',"import asyncio,tempfile; from nas_agent_v3 import run; d=tempfile.TemporaryDirectory(); asyncio.run(run('ws://127.0.0.1:8787/socket?role=agent','a'*64,d.name))"]);const t=setTimeout(()=>reject(Error('agent startup timeout')),5000);child.stdout.on('data',b=>{if(b.toString().includes('Connected')){clearTimeout(t);resolve()}});child.stderr.on('data',b=>process.stderr.write(b));child.on('error',reject)});
  ws=await new Promise((resolve,reject)=>{const w=new WebSocket('ws://127.0.0.1:8787/socket?role=tester',['nas-poc-v1','b'.repeat(64)],{origin:'http://127.0.0.1:8787'});w.on('open',()=>resolve(w));w.on('error',reject)});
  let seq=0;const rpc=async(type,payload)=>{await new Promise(r=>setTimeout(r,60));const id='large'+(++seq);return new Promise((resolve,reject)=>{const handler=raw=>{const m=JSON.parse(raw);if(m.id===id){clearTimeout(timer);ws.off('message',handler);m.type==='error'?reject(Error(m.message)):resolve(m)}};const timer=setTimeout(()=>{ws.off('message',handler);reject(Error('RPC timeout'))},4000);ws.on('message',handler);ws.send(JSON.stringify({type,id,...payload}))})};
  for(const size of [262144,1048576]){
   const bytes=randomBytes(size);bytes.set(Buffer.from('NAS-POC-SYNTHETIC-v3\n'));const digest=hash(bytes);
   const begun=await rpc('large_begin',{size,sha256:digest});assert.equal(begun.op,'large_begin');const fileid=begun.fileid;
   const early=await rpc('large_read',{fileid,offset:0}).catch(e=>e);assert.ok(early instanceof Error);
   for(let offset=0;offset<size;offset+=16384){const chunk=bytes.subarray(offset,offset+16384);const m=await rpc('large_chunk',{fileid,offset,data:chunk.toString('base64')});assert.equal(m.sha256,hash(chunk));assert.equal(m.received,offset+chunk.length)}
   const saved=await rpc('large_finish',{fileid});assert.equal(saved.sha256,digest);
   const chunks=[];for(let offset=0;offset<size;offset+=16384){const m=await rpc('large_read',{fileid,offset});assert.equal(m.offset,offset);const b=Buffer.from(m.data,'base64');assert.equal(m.sha256,hash(b));chunks.push(b)}
   assert.deepEqual(Buffer.concat(chunks),bytes);
  }
 }finally{ws?.close();child?.kill()}
});
