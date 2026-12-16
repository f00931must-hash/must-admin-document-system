import {blankVoucher,copyVoucher,amountCells,renderVoucherXml} from './voucher-core.mjs?v=3';
import {voucherTemplate} from './voucher-template.js?v=3';
import {getVoucherSession,readVoucherRecords,readVoucherRecord,saveVoucherRecord,saveVoucherProjects} from './voucher-storage.js?v=1';
const $=id=>document.getElementById(id);
const root=$('voucher');
if(root){
 const nav=document.querySelector('.nav[data-view="voucher"]');
 const editor=$('voucherForm'),projectSelect=$('voucherProject'),amountInput=$('voucherAmount'),tabs=$('voucherTabs'),app=$('appView');
 const fields=['budget','project','number','amount','purpose'];
 const input=k=>editor.elements.namedItem(k);
 let session=null,account='',projects=[],records=[],sheets=[blankVoucher()],active=0,id='',revision=0,dirty=false,busy=false,editing=false,generation=0,settingsLoaded=false,settingsBusy=false;
 const authorized=()=>!app.classList.contains('hidden')&&session&&session.email===account;
 const currentAccount=()=>($('userEmail').textContent.split('\n').at(-1)||'').trim().toLowerCase();
 const toggle=(element,show)=>element.classList.toggle('hidden',!show);
 function message(text='',error=false){$('voucherStatus').textContent=text;$('voucherStatus').classList.toggle('voucher-error',error);}
 function recordStatus(){ $('voucherRecordStatus').textContent=dirty?'尚未儲存的變更':id?'已儲存':'尚未儲存'; }
 function controls(){
  const can=authorized();
  $('voucherNew').disabled=!can||busy;$('voucherRefresh').disabled=!can||busy;
  for(const key of ['voucherSave','voucherDownload','voucherAdd','voucherBack'])$(key).disabled=!can||busy||!editing;
  $('voucherRemove').disabled=!can||busy||active===0;
  $('voucherTitle').disabled=busy;
  for(const k of fields)input(k).disabled=busy;
  tabs.querySelectorAll('button').forEach(b=>b.disabled=busy);
  $('voucherSaveProjects').disabled=!can||settingsBusy||!settingsLoaded||!session?.isAdmin;
  toggle($('voucherSettingsBtn'),!!can&&session.isAdmin);
  if(!can||!session.isAdmin)toggle($('voucherSettings'),false);
  toggle($('voucherEditorPane'),editing);toggle($('voucherListPane'),!editing);
  recordStatus();
 }
 function clearEditor(){sheets=[blankVoucher()];active=0;id='';revision=0;dirty=false;editing=false;$('voucherTitle').value='';render();}
 function updateOptions(){
  const v=sheets[active].project;
  projectSelect.replaceChildren(new Option('請選擇計畫名稱',''));
  for(const p of projects)projectSelect.add(new Option(p,p));
  if(v&&!projects.includes(v))projectSelect.add(new Option(v+'（原設定）',v));
  projectSelect.value=v;
 }
 function updateAmount(){
  let values;
  try{values=amountCells(sheets[active].amount);amountInput.setCustomValidity('');}
  catch(err){values=Array(9).fill('');amountInput.setCustomValidity(err.message);}
  $('voucherDigitValues').replaceChildren(...values.map(value=>{const td=document.createElement('td');td.textContent=value;return td;}));
 }
 function render(){
  updateOptions();
  for(const name of fields)input(name).value=sheets[active][name]??'';
  tabs.replaceChildren(...sheets.map((_,i)=>{
   const b=document.createElement('button');b.type='button';b.className=i===active?'primary':'secondary';b.textContent='第 '+(i+1)+' 張';
   b.setAttribute('aria-current',i===active?'true':'false');b.onclick=()=>{if(!authorized()||busy)return;active=i;render();};return b;
  }));
  $('voucherCount').textContent='共 '+sheets.length+' 張';
  updateAmount();controls();
 }
 function renderList(){
  const search=$('voucherSearch').value.trim().toLowerCase(),list=$('voucherList');
  const visible=records.filter(r=>[r.title,...(r.sheets||[]).flatMap(s=>[s.number,s.project,s.purpose])].join(' ').toLowerCase().includes(search));
  list.replaceChildren();
  if(!visible.length){const p=document.createElement('p');p.textContent=search?'找不到符合搜尋的核銷。':'目前尚無核銷黏貼憑證。';list.append(p);return;}
  for(const r of visible){
   const row=document.createElement('div'),details=document.createElement('div'),title=document.createElement('div'),meta=document.createElement('div'),b=document.createElement('button');
   row.className='voucher-list-row';title.className='voucher-list-title';meta.className='voucher-list-meta';
   title.textContent=r.title||'未命名核銷';
   const sum=(r.sheets||[]).reduce((n,s)=>n+(/^[0-9]{1,8}$/.test(s.amount)?Number(s.amount):0),0);
   const date=r.updatedAt?.toDate?.();meta.textContent=[(r.sheets||[]).length+' 張','合計 $'+sum.toLocaleString('en-US'),r.sheets?.[0]?.number,date?date.toLocaleString('zh-TW',{hour12:false}):''].filter(Boolean).join('　');
   b.type='button';b.className='secondary';b.textContent='開啟';b.onclick=()=>openRecord(r.id);details.append(title,meta);row.append(details,b);list.append(row);
  }
 }
 async function refresh(){
  if(!authorized()||busy)return;const token=generation;busy=true;controls();message('載入核銷資料中…');
  try{const list=await readVoucherRecords(session);if(token!==generation)return;
   records=list.sort((a,b)=>(b.updatedAt?.toMillis?.()||0)-(a.updatedAt?.toMillis?.()||0));renderList();message();
  }catch(e){if(token===generation)message('載入核銷資料失敗：'+e.message,true);}
  finally{if(token===generation){busy=false;controls();}}
 }
 async function synchronize(){
  const next=app.classList.contains('hidden')?'':currentAccount();
  if(next===account)return;const token=++generation;account=next;session=null;projects=[];records=[];busy=false;settingsBusy=false;settingsLoaded=false;clearEditor();$('voucherProjects').value='';$('voucherSettings').open=false;toggle($('voucherSettings'),false);renderList();message();
  if(!account)return;message('確認權限中…');
  try{const s=await getVoucherSession();if(token!==generation||s?.email!==account)return;session=s;projects=s.projects;settingsLoaded=true;
   let suggestion='';
   if(s.isAdmin&&!projects.length){try{const local=JSON.parse(localStorage.getItem('must-admin-voucher-projects-v1:'+account)||'[]');if(Array.isArray(local))suggestion=local.filter(p=>typeof p==='string').join('\n');}catch{}}
   $('voucherProjects').value=projects.join('\n')||suggestion;render();message();if(!root.classList.contains('hidden'))await refresh();
  }catch(err){if(token===generation)message('無法取得權限：'+err.message,true);}
 }
 function canDiscard(){return !dirty||confirm('此筆核銷有尚未儲存的變更，確定不儲存並離開？');}
 function changed(){dirty=true;recordStatus();}
 $('voucherNew').onclick=()=>{if(!authorized()||busy||!canDiscard())return;clearEditor();editing=true;dirty=true;render();message('請填寫核銷名稱及第一張憑證，再儲存。');$('voucherTitle').focus();};
 async function openRecord(recordId){
  if(!authorized()||busy||!canDiscard())return;const token=generation;busy=true;controls();message('讀取核銷內容中…');
  try{const r=await readVoucherRecord(session,recordId);if(token!==generation)return;
   id=r.id;revision=r.revision||0;sheets=Array.isArray(r.sheets)&&r.sheets.length?r.sheets.map(v=>({...blankVoucher(),...v})): [blankVoucher()];active=0;editing=true;dirty=false;$('voucherTitle').value=r.title||'';render();message();
  }catch(e){if(token===generation)message('無法開啟：'+e.message,true);}
  finally{if(token===generation){busy=false;controls();}}
 }
 $('voucherBack').onclick=()=>{if(!authorized()||busy||!canDiscard())return;clearEditor();message();refresh();};
 $('voucherRefresh').onclick=refresh;$('voucherSearch').oninput=renderList;$('voucherTitle').oninput=changed;
 editor.addEventListener('submit',e=>e.preventDefault());
 function changeField(e){if(!authorized()||busy||!editing||!fields.includes(e.target.name))return;sheets[active][e.target.name]=e.target.value;changed();if(e.target.name==='amount')updateAmount();}
 editor.addEventListener('input',changeField);editor.addEventListener('change',changeField);
 $('voucherAdd').onclick=()=>{if(!authorized()||busy||!editing)return;if(sheets.length>=100){message('每筆核銷最多 100 張。',true);return;}sheets.push(copyVoucher(sheets[0]));active=sheets.length-1;changed();render();message('已複製第一張資料，請填寫本張金額。');amountInput.focus();};
 $('voucherRemove').onclick=()=>{if(!authorized()||busy||active===0||!confirm('確定移除第 '+(active+1)+' 張？儲存前不會變更雲端紀錄。'))return;sheets.splice(active,1);active=Math.min(active,sheets.length-1);changed();render();message();};
 async function save(){
  if(!authorized()||busy||!editing)return false;const title=$('voucherTitle').value.trim();
  if(!title){message('請填寫核銷名稱。',true);$('voucherTitle').focus();return false;}
  // Saving an unfinished draft is allowed. Export validates all vouchers independently.
  const token=generation;busy=true;controls();message('儲存本筆核銷中…');
  try{
   const result=await saveVoucherRecord(session,{id,revision,title,sheets:sheets.map(s=>({...s}))});
   if(token!==generation)return false;id=result.id;revision=result.revision;dirty=false;message('本筆核銷已儲存。');return true;
  }catch(e){if(token===generation)message('儲存失敗：'+e.message,true);return false;}
  finally{if(token===generation){busy=false;controls();}}
 }
 $('voucherSave').onclick=save;
 $('voucherSettingsBtn').onclick=()=>{if(!authorized()||!session.isAdmin)return;const d=$('voucherSettings');toggle(d,d.classList.contains('hidden'));d.open=!d.classList.contains('hidden');};
 $('voucherSaveProjects').onclick=async()=>{
  if(!authorized()||!session.isAdmin||settingsBusy||!settingsLoaded)return;
  const updated=[...new Set($('voucherProjects').value.split(/\r?\n/).map(v=>v.trim()).filter(Boolean))];
  if(updated.length>200||updated.some(p=>p.length>300)){message('最多 200 個計畫，每個名稱最多 300 字。',true);return;}
  const token=generation;settingsBusy=true;controls();message('儲存計畫名稱中…');
  try{await saveVoucherProjects(session,updated);if(token!==generation)return;projects=updated;updateOptions();message('共用計畫名稱已儲存。');}
  catch(e){if(token===generation)message('設定儲存失敗：'+e.message,true);}
  finally{if(token===generation){settingsBusy=false;controls();}}
 };
 $('voucherDownload').onclick=()=>{
  if(!authorized()||busy||!editing)return;
  try{
   for(let i=0;i<sheets.length;i++){
    const v=sheets[i],bad=!v.budget?'budget':!v.project?'project':!v.amount||!/^[0-9]{1,8}$/.test(v.amount)?'amount':null;
    if(bad){active=i;render();input(bad).focus();throw new Error('第 '+(i+1)+' 張：請確認'+({budget:'預算類別',project:'計畫名稱',amount:'金額'}[bad])+'。');}
   }
   if(typeof window.PizZip!=='function'||typeof window.saveAs!=='function')throw new Error('Word 元件尚未載入，請稍後再試。');
   const zip=new window.PizZip(voucherTemplate,{base64:true});
   const xml=zip.file('word/document.xml').asText();
   zip.file('word/document.xml',renderVoucherXml(xml,sheets));
   const blob=zip.generate({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
   window.saveAs(blob,'黏貼憑證_'+sheets.length+'張.docx');message('已產生 '+sheets.length+' 張 Word 憑證。');
  }catch(e){message(e.message||'無法產生 Word 檔案。',true);}
 };
 $('openVoucherBtn').onclick=()=>nav.click();
 // The existing router handles navigation. Reload shared options on each visit, retaining unsaved edits.
 async function entered(){
  if(root.classList.contains('hidden')||!authorized())return;const token=generation;
  if(settingsBusy)return;
  try{const fresh=await getVoucherSession();if(token!==generation||!fresh||fresh.email!==account)return;session=fresh;projects=fresh.projects;settingsLoaded=true;if(!session.isAdmin)toggle($('voucherSettings'),false);else if(projects.length)$('voucherProjects').value=projects.join('\n');updateOptions();controls();if(!editing)await refresh();}
  catch(e){if(token===generation)message('無法更新共用設定：'+e.message,true);}
 }
 new MutationObserver(entered).observe(root,{attributes:true,attributeFilter:['class']});
 new MutationObserver(synchronize).observe(app,{attributes:true,attributeFilter:['class']});
 new MutationObserver(synchronize).observe($('userEmail'),{childList:true,characterData:true,subtree:true});
 $('logoutBtn').addEventListener('click',e=>{if(busy||(dirty&&!canDiscard())){e.preventDefault();e.stopImmediatePropagation();}},true);
 window.addEventListener('beforeunload',e=>{if(dirty||busy){e.preventDefault();e.returnValue='';}});
 synchronize();render();renderList();
}
