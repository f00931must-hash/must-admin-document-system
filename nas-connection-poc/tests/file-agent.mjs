import {test} from 'node:test';import assert from 'node:assert/strict';import WebSocket from 'ws';import {spawn,spawnSync} from 'node:child_process';import {randomBytes,createHash} from 'node:crypto';
const python=process.env.POC_TEST_PYTHON||'python3';
test('Python file sandbox refuses traversal, links, overwrite and quotas',()=>{
 const r=spawnSync(python,['-c',`
import os,tempfile
from nas_agent_v2 import TestFiles,process
with tempfile.TemporaryDirectory() as root:
 f=TestFiles(root+'/poc')
 data=b'NAS-POC-SYNTHETIC-v2\\n'+b'x'*(4096-21)
 assert len(data)==4096
 ident=f.put(data); assert f.get(ident)==data
 for bad in ['../secret','/etc/passwd','a'*32]:
  try: f.get(bad); raise AssertionError('accepted invalid ID')
  except ValueError: pass
 os.unlink(ident+'.bin',dir_fd=f.fd)
 os.symlink('/etc/passwd',ident+'.bin',dir_fd=f.fd)
 try: f.get(ident); raise AssertionError('followed link')
 except OSError: pass
 assert process({'type':'file_get','id':'test','fileid':ident},f)['type']=='error'
 try: f.put(b'real file'); raise AssertionError('accepted arbitrary file')
 except ValueError: pass
 import nas_agent_v2
 from unittest.mock import patch
 other=f.put(data)
 with patch.object(nas_agent_v2.uuid,'uuid4') as mock:
  mock.return_value.hex=other
  try: f.put(data); raise AssertionError('overwrote file')
  except FileExistsError: pass
 for _ in range(18): f.put(data)
 try: f.put(data); raise AssertionError('quota missing')
 except ValueError: pass
 f.close()
 os.symlink(root+'/poc',root+'/link')
 try: TestFiles(root+'/link'); raise AssertionError('accepted root symlink')
 except OSError: pass
 for i in range(19): os.mkdir(root+'/poc/extra-'+str(i))
 try: TestFiles(root+'/poc'); raise AssertionError('session quota missing')
 except ValueError: pass
`],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);
});
test('Actual relay writes synthetic file, reads it back and preserves probe',async()=>{
 let child,ws;try{
 await new Promise((resolve,reject)=>{child=spawn(python,['-u','-c',"import asyncio,tempfile; from nas_agent_v2 import run; d=tempfile.TemporaryDirectory(); asyncio.run(run('ws://127.0.0.1:8787/socket?role=agent','a'*64,d.name))"]);const t=setTimeout(()=>reject(Error('startup timeout')),5000);child.stdout.on('data',b=>{if(b.toString().includes('Connected')){clearTimeout(t);resolve()}});child.on('error',reject)});
 ws=await new Promise((resolve,reject)=>{const w=new WebSocket('ws://127.0.0.1:8787/socket?role=tester',['nas-poc-v1','b'.repeat(64)],{origin:'http://127.0.0.1:8787'});w.on('open',()=>resolve(w));w.on('error',reject)});
 let seq=0;const rpc=async(type,payload)=>{await new Promise(r=>setTimeout(r,1100));const id='filetest'+(++seq);return new Promise((resolve,reject)=>{const t=setTimeout(()=>reject(Error('timeout')),4000);const handler=r=>{const m=JSON.parse(r);if(m.id===id){clearTimeout(t);ws.off('message',handler);resolve(m)}};ws.on('message',handler);ws.send(JSON.stringify({type,id,...payload}))})};
 const bytes=randomBytes(4096);bytes.set(Buffer.from('NAS-POC-SYNTHETIC-v2\n'));const data=bytes.toString('base64'),hash=createHash('sha256').update(bytes).digest('hex');const saved=await rpc('file_put',{data});assert.equal(saved.op,'file_put');assert.equal(saved.sha256,hash);assert.match(saved.fileid,/^[a-f0-9]{32}$/);const got=await rpc('file_get',{fileid:saved.fileid});assert.equal(got.data,data);assert.equal(got.sha256,hash);assert.equal((await rpc('file_get',{fileid:'a'.repeat(32)})).type,'error');assert.equal((await rpc('file_put',{data:Buffer.from('not synthetic').toString('base64')})).type,'error');assert.equal((await rpc('probe',{data})).data,data);
 await new Promise(r=>setTimeout(r,1100));
 const closed=new Promise(r=>ws.once('close',r));ws.send(JSON.stringify({type:'file_get',id:'traversal',fileid:'../passwd'}));await closed;
 }finally{ws?.close();child?.kill()}
});
