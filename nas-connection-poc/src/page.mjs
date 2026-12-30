export const page = `<!doctype html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>NAS 免費連線測試 v3.1</title><style>body{font:18px/1.7 system-ui;background:#eef3f6;color:#234252;margin:20px auto;padding:20px;max-width:760px}main{background:white;padding:26px;border-radius:20px}input{font:inherit;padding:10px;box-sizing:border-box;width:100%}button{font:inherit;margin:12px 8px 0 0;padding:10px 16px;border-radius:9px;border:1px solid #acc3d1;background:#e5f0f7;cursor:pointer}button:disabled{opacity:.5;cursor:default}pre{white-space:pre-wrap;word-break:break-word;background:#f3f6f8;padding:16px;font:15px/1.7 monospace}</style><main><h1>NAS 免費連線測試 v3.1</h1><p>只使用合成資料，不讀取正式附件。檔案測試會在 nas-test 下的 nas-poc-files 建立測試檔並讀回比對。</p><label>TEST_TOKEN（只留在本頁記憶體，不儲存）<input id="token" type="password" autocomplete="off"></label><button id="connect">連線</button><button id="disconnect">中斷連線</button><hr><button id="probe" disabled>傳送 4 KiB 測試資料</button><button id="file" disabled>建立測試檔 → 存入 NAS → 讀回比對</button><div><label>較大合成測試檔大小 <select id="largeSize"><option value="262144">256 KiB（約 256 KB）</option><option value="1048576">1 MiB（約 1 MB）</option></select></label><br><button id="large" disabled>分段存入 NAS → 讀回比對</button><progress id="progress" value="0" max="100" style="width:100%" aria-label="傳輸進度"></progress><span id="progressText"></span></div><button id="download" disabled>下載已驗證測試檔</button><p>較大檔案需更新 NAS 的 nas_agent_v3.py 與 nas_agent_service.py，並啟用 FILE-TEST。每次啟動最多 20 個檔案／上傳嘗試；未完成檔保留為 .part，不提供下載。</p><pre id="log" aria-live="polite">尚未連線</pre></main><script>
let ws,pending=null,busy=false,verified=null;const chunkPending=new Map();const $=id=>document.getElementById(id);const log=s=>{$('log').textContent=new Date().toLocaleTimeString()+' '+s+'\\n'+$('log').textContent.slice(0,7000)};
const sha=async b=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b))).map(v=>v.toString(16).padStart(2,'0')).join('');
const controls=()=>{for(const id of ['probe','file','large'])$(id).disabled=busy||ws?.readyState!==1;};
const rpc=(type,payload)=>new Promise((resolve,reject)=>{if(ws?.readyState!==1)return reject(Error('請先連線'));const large=type.startsWith('large_');if(pending||(!large&&chunkPending.size)||chunkPending.size>=4)return reject(Error('請等待目前測試完成'));const id=crypto.randomUUID().replaceAll('-','');const timer=setTimeout(()=>{if(large)chunkPending.delete(id);else pending=null;reject(Error('12 秒內沒有收到 NAS 回應，請確認代理程式版本及連線'))},12000);const p={id,type,resolve,reject,timer};if(large)chunkPending.set(id,p);else pending=p;try{ws.send(JSON.stringify({type,id,...payload}))}catch(e){clearTimeout(timer);if(large)chunkPending.delete(id);else pending=null;reject(e)}});
const settle=(error,m)=>{const list=m?.id?[chunkPending.get(m.id)||(pending?.id===m.id?pending:null)]:[pending,...chunkPending.values()];for(const p of list){if(!p)continue;if(p===pending)pending=null;chunkPending.delete(p.id);clearTimeout(p.timer);error?p.reject(Error(error)):p.resolve(m)}};
$('connect').onclick=()=>{if(ws&&ws.readyState<2){log('請先中斷舊連線');return}const token=$('token').value.trim();if(!/^[a-f0-9]{64}$/.test(token)){log('請填入 64 字元十六進位 TEST_TOKEN');return}ws=new WebSocket(location.origin.replace(/^http/,'ws')+'/socket?role=tester',['nas-poc-v1',token]);$('token').value='';ws.onopen=()=>{log('瀏覽器已連上 Cloudflare');controls()};ws.onmessage=e=>{let m;try{m=JSON.parse(e.data)}catch{return}if(m.type==='status')log(m.agent?'NAS 已連線（仍需按測試確認回應）':'NAS 尚未連線');if(m.type==='error'){log(m.message);settle(m.message,m)}if((m.type==='result'||m.type==='large_result')&&(pending?.id===m.id||chunkPending.has(m.id)))settle(null,m)};ws.onclose=e=>{log('連線已中斷（代碼 '+e.code+'），重新按連線可再測');settle('連線中斷');controls()};ws.onerror=()=>log('連線失敗，請檢查金鑰、綁定與服務狀態');};
const perform=async fn=>{busy=true;controls();try{await fn()}catch(e){log('FAIL：'+e.message)}finally{busy=false;controls()}};
$('probe').onclick=()=>perform(async()=>{const bytes=crypto.getRandomValues(new Uint8Array(4096));const data=btoa(String.fromCharCode(...bytes)),hash=await sha(bytes),start=performance.now();log('已送出合成資料，等待 NAS 回傳');const m=await rpc('probe',{data});if(m.data!==data||m.sha256!==hash)throw Error('內容或摘要不同');log('PASS：4 KiB 往返內容與 SHA-256 完全一致；耗時 '+Math.round(performance.now()-start)+' ms')});
$('file').onclick=()=>perform(async()=>{verified=null;$('download').disabled=true;const bytes=crypto.getRandomValues(new Uint8Array(4096));bytes.set(new TextEncoder().encode('NAS-POC-SYNTHETIC-v2\\n'));const data=btoa(String.fromCharCode(...bytes)),hash=await sha(bytes);log('正在將 4 KiB 合成檔案存入 NAS 測試資料夾');const saved=await rpc('file_put',{data});if(saved.op!=='file_put'||saved.sha256!==hash||!/^[a-f0-9]{32}$/.test(saved.fileid||''))throw Error('儲存回應不符，確認 NAS 已啟用 FILE-TEST');log('NAS 已回報寫入；接著從檔案讀回');await new Promise(r=>setTimeout(r,1100));const got=await rpc('file_get',{fileid:saved.fileid});if(got.op!=='file_get'||got.fileid!==saved.fileid||got.data!==data||got.sha256!==hash)throw Error('讀回內容或摘要不符');const returned=Uint8Array.from(atob(got.data),c=>c.charCodeAt(0));if(await sha(returned)!==hash)throw Error('下載資料摘要不符');verified={bytes:returned,id:saved.fileid};$('download').disabled=false;log('PASS：NAS 寫入 → 讀回，4096 bytes 與 SHA-256 完全一致。檔案：'+saved.fileid+'.bin')});

const encode=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s)};
const pause=()=>new Promise(r=>setTimeout(r,70));
const progress=(done,total,label)=>{const n=Math.round(done/total*100);$('progress').value=n;$('progressText').textContent=label+' '+n+'%';};
$('large').onclick=()=>perform(async()=>{
 verified=null;$('download').disabled=true;progress(0,1,'開始');
 const size=Number($('largeSize').value);if(![262144,1048576].includes(size))throw Error('測試大小不符');
 const bytes=new Uint8Array(size);for(let off=0;off<size;off+=65536)crypto.getRandomValues(bytes.subarray(off,Math.min(size,off+65536)));
 bytes.set(new TextEncoder().encode('NAS-POC-SYNTHETIC-v3\\n'));
 const hash=await sha(bytes),start=performance.now();log('開始分段寫入 '+(size/1024)+' KiB 合成測試檔');await new Promise(r=>setTimeout(r,1100));
 const begun=await rpc('large_begin',{size,sha256:hash});
 if(begun.op!=='large_begin'||begun.size!==size||begun.sha256!==hash||!/^[a-f0-9]{32}$/.test(begun.fileid||''))throw Error('建立上傳回應不符');
 const fileid=begun.fileid;
 const writeStart=performance.now();
 for(let base=0;base<size;base+=65536){
  await pause();const batch=[];
  for(let offset=base;offset<Math.min(size,base+65536);offset+=16384){
   const chunk=bytes.subarray(offset,offset+16384);
   const request=rpc('large_chunk',{fileid,offset,data:encode(chunk)});
   batch.push(request.then(async m=>{if(m.op!=='large_chunk'||m.fileid!==fileid||m.size!==size||m.received!==offset+chunk.length||m.sha256!==await sha(chunk))throw Error('寫入分段回應不符')}));
  }
  const results=await Promise.allSettled(batch);const bad=results.find(r=>r.status==='rejected');if(bad)throw bad.reason;
  progress(Math.min(size,base+65536),size*2,'寫入／讀回');
 }
 await pause();const saved=await rpc('large_finish',{fileid});if(saved.op!=='large_finish'||saved.fileid!==fileid||saved.size!==size||saved.sha256!==hash)throw Error('完整檔案寫入比對失敗');
 const writeSeconds=(performance.now()-writeStart)/1000;
 log('NAS 已完成寫入；寫入耗時 '+writeSeconds.toFixed(2)+' 秒；分段讀回 '+(size/1024)+' KiB');const returned=new Uint8Array(size),readStart=performance.now();
 for(let base=0;base<size;base+=65536){
  await pause();const batch=[];
  for(let offset=base;offset<Math.min(size,base+65536);offset+=16384){
   batch.push(rpc('large_read',{fileid,offset}).then(async m=>{
    if(m.op!=='large_read'||m.fileid!==fileid||m.size!==size||m.offset!==offset||typeof m.data!=='string'||m.data.length!==21848)throw Error('讀回分段回應不符');
    const chunk=Uint8Array.from(atob(m.data),c=>c.charCodeAt(0));if(chunk.length!==16384||m.sha256!==await sha(chunk))throw Error('讀回分段內容不符');returned.set(chunk,offset);
   }));
  }
  const results=await Promise.allSettled(batch);const bad=results.find(r=>r.status==='rejected');if(bad)throw bad.reason;
  progress(size+Math.min(size,base+65536),size*2,'寫入／讀回');
 }
 const readSeconds=(performance.now()-readStart)/1000;
 if(await sha(returned)!==hash||returned.some((v,i)=>v!==bytes[i]))throw Error('整份檔案內容或 SHA-256 不符');
 verified={bytes:returned,id:fileid};$('download').disabled=false;
 log('PASS：NAS 分段寫入 → 讀回，'+size+' bytes 與 SHA-256 完全一致；總耗時 '+((performance.now()-start)/1000).toFixed(2)+' 秒（寫入 '+writeSeconds.toFixed(2)+' 秒、讀回 '+readSeconds.toFixed(2)+' 秒，其餘為準備與比對）。檔案：'+fileid+'.bin');
});

$('download').onclick=()=>{if(!verified)return;const u=URL.createObjectURL(new Blob([verified.bytes],{type:'application/octet-stream'}));const a=document.createElement('a');a.href=u;a.download='nas-test-'+verified.id+'.bin';a.click();setTimeout(()=>URL.revokeObjectURL(u),10000)};
$('disconnect').onclick=()=>ws?.close(1000,'Test finished');
</script></html>`;
