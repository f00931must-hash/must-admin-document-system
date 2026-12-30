import { DurableObject } from 'cloudflare:workers';
import { page } from './page.mjs';
import { isLarge, largeRequest, largeResult } from './large-protocol.mjs';
const response = (text, status) => new Response(text, {status, headers:{'Cache-Control':'no-store'}});
function ready(env) { return /^[a-f0-9]{64}$/.test(env.AGENT_TOKEN||'') && /^[a-f0-9]{64}$/.test(env.TEST_TOKEN||'') && env.AGENT_TOKEN !== env.TEST_TOKEN; }
export default {
 async fetch(req, env) {
  const url=new URL(req.url);
  if(url.pathname==='/' && req.method==='GET') return new Response(page,{headers:{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'"}});
  if(url.pathname!=='/socket') return response('Not found',404);
  if(req.method!=='GET'||req.headers.get('Upgrade')?.toLowerCase()!=='websocket')return response('WebSocket required',426);
  if(!ready(env)) return response('Test secrets are not configured',503);
  const role=url.searchParams.get('role');
  if(!['agent','tester'].includes(role))return response('Invalid role',400);
  const protocols=(req.headers.get('Sec-WebSocket-Protocol')||'').split(',').map(x=>x.trim());
  const expected=role==='agent'?env.AGENT_TOKEN:env.TEST_TOKEN;
  if(protocols.length!==2||protocols[0]!=='nas-poc-v1'||protocols[1]!==expected)return response('Unauthorized',401);
  if(role==='tester' && req.headers.get('Origin')!==url.origin)return response('Origin denied',403);
  return env.RELAY.get(env.RELAY.idFromName('single-test-room-v1')).fetch(req);
 }
};
export class TestRelay extends DurableObject {
 async fetch(req){
  const role=new URL(req.url).searchParams.get('role');
  if(this.ctx.getWebSockets(role).length)return response('Role already connected; close previous session',409);
  const [client,server]=Object.values(new WebSocketPair());
  this.ctx.acceptWebSocket(server,[role]);server.serializeAttachment({role,last:0,pending:null});
  server.send(JSON.stringify({type:'ready',role}));this.notify();
  return new Response(null,{status:101,webSocket:client,headers:{'Sec-WebSocket-Protocol':'nas-poc-v1'}});
 }
 notify(){const state={type:'status',agent:this.ctx.getWebSockets('agent').length>0};for(const ws of this.ctx.getWebSockets('tester'))try{ws.send(JSON.stringify(state))}catch{}}
 webSocketMessage(ws,raw){
  const a=ws.deserializeAttachment();
  if(typeof raw!=='string'||raw.length>30000){ws.close(1009,'Message too large');return}
  let m;try{m=JSON.parse(raw)}catch{ws.close(1008,'Invalid JSON');return}
  if(!m||typeof m!=='object'){ws.close(1008,'Invalid message');return}
  if(a.role==='tester'&&isLarge(m.type)){
   let out;try{out=largeRequest(m)}catch{ws.close(1008,'Invalid synthetic file request');return}
   const now=Date.now();a.requests ||= {};
   if(a.pending&&now-(a.pendingAt||0)>15000)a.pending=null;
   for(const [id,p] of Object.entries(a.requests))if(now-p.at>15000)delete a.requests[id];
   if(a.pending||a.requests[m.id]||Object.keys(a.requests).length>=4){ws.send(JSON.stringify({type:'error',id:m.id,message:'At most four test chunks may be pending'}));return}
   a.tokens=Math.min(8,(a.tokens??8)+Math.max(0,now-(a.refillAt??now))*64/1000);a.refillAt=now;
   if(a.tokens<1){ws.serializeAttachment(a);ws.send(JSON.stringify({type:'error',id:m.id,message:'Test chunk rate exceeded'}));return}
   const agent=this.ctx.getWebSockets('agent')[0];
   if(!agent){ws.send(JSON.stringify({type:'error',id:m.id,message:'NAS agent is offline'}));return}
   a.tokens--;a.requests[m.id]={op:m.type,fileid:out.fileid,offset:out.offset,size:out.size,hash:out.sha256,at:now};ws.serializeAttachment(a);
   try{agent.send(JSON.stringify(out))}catch{delete a.requests[m.id];ws.serializeAttachment(a);ws.send(JSON.stringify({type:'error',id:m.id,message:'NAS agent disconnected'}))}return;
  }
  if(a.role==='agent'&&m.type==='large_result'){
   for(const tester of this.ctx.getWebSockets('tester')){
    const t=tester.deserializeAttachment(),p=t.requests?.[m.id];if(!p)continue;
    let out;try{
     out=largeResult(m,p.op);
     if((p.fileid&&out.fileid!==p.fileid)||(p.op==='large_read'&&out.offset!==p.offset)||(p.op==='large_chunk'&&out.received!==p.offset+16384)||(p.op==='large_begin'&&(out.size!==p.size||out.sha256!==p.hash)))throw Error('Mismatched result');
    }catch{ws.close(1008,'Invalid synthetic file result');return}
    delete t.requests[m.id];tester.serializeAttachment(t);tester.send(JSON.stringify(out));
   }return;
  }
  if(a.role==='tester'){
   if(m.type==='status'){this.notify();return}
   if(Object.keys(a.requests||{}).length){ws.send(JSON.stringify({type:'error',id:m.id,message:'Wait for pending file chunks'}));return}
   if(Date.now()-a.last<1000){ws.send(JSON.stringify({type:'error',message:'Please wait one second'}));return}
   if(!['probe','file_put','file_get'].includes(m.type)||!/^\w{1,64}$/.test(m.id||'')||(m.type==='file_get'?!/^[a-f0-9]{32}$/.test(m.fileid||''):typeof m.data!=='string'||m.data.length>22000)||(m.type!=='file_get'&&! /^[A-Za-z0-9+/]*={0,2}$/.test(m.data))){ws.close(1008,'Invalid probe');return}
   let bytes;try{bytes=m.type==='file_get'?'':atob(m.data)}catch{ws.close(1008,'Invalid encoding');return}
   if(bytes.length>16384){ws.close(1009,'Test limited to 16 KiB');return}
   a.last=Date.now();a.pending=m.id;a.pendingAt=a.last;a.op=m.type;ws.serializeAttachment(a);
   const agent=this.ctx.getWebSockets('agent')[0];
   if(!agent){a.pending=null;ws.serializeAttachment(a);ws.send(JSON.stringify({type:'error',id:m.id,message:'NAS agent is offline'}));return}
   try{agent.send(JSON.stringify({type:m.type,id:m.id,...(m.type==='file_get'?{fileid:m.fileid}:{data:m.data})}))}catch{a.pending=null;ws.serializeAttachment(a);ws.send(JSON.stringify({type:'error',id:m.id,message:'NAS agent disconnected'}))}
  }else{
   if(m.type==='error'&&/^\w{1,64}$/.test(m.id||'')){for(const tester of this.ctx.getWebSockets('tester')){const t=tester.deserializeAttachment();if(t.pending===m.id||t.requests?.[m.id]){if(t.pending===m.id)t.pending=null;if(t.requests)delete t.requests[m.id];tester.serializeAttachment(t);tester.send(JSON.stringify({type:'error',id:m.id,message:'NAS test operation refused or failed'}));}}return}
   if(m.type!=='result'||!/^\w{1,64}$/.test(m.id||'')||typeof m.data!=='string'||m.data.length>22000||! /^[a-f0-9]{64}$/.test(m.sha256||'')){ws.close(1008,'Invalid result');return}
   for(const tester of this.ctx.getWebSockets('tester')){const t=tester.deserializeAttachment();if(t.pending===m.id){if(t.op!=='probe'&&(m.op!==t.op||! /^[a-f0-9]{32}$/.test(m.fileid||''))){ws.close(1008,'Invalid file result');return}t.pending=null;tester.serializeAttachment(t);tester.send(JSON.stringify({type:'result',id:m.id,data:m.data,sha256:m.sha256,op:t.op,...(t.op!=='probe'?{fileid:m.fileid}:{})}));}}
  }
 }
 webSocketClose(ws,code,reason){try{if(code>=1000&&code<5000&&![1004,1005,1006,1015].includes(code))ws.close(code,reason);else ws.close()}catch{}this.notify();}
 webSocketError(ws){try{ws.close(1011,'Connection error')}catch{}this.notify();}
}
