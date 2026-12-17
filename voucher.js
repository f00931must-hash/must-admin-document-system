import {settlementFields,settlementRowFields,settlementMoneyFields,blankSettlement,blankSettlementRow,normalizeSettlement,effectiveSettlement,settlementAmount,settlementTotals,settlementSummary,formatSettlementMoney} from './settlement-core.mjs?v=2';
import {photoFields,blankPhotos,normalizePhotos,preparePhoto} from './photo-core.mjs?v=1';
import {reportTemplate} from './report-template.js?v=1';
import {reportFields,blankReport} from './report-core.mjs?v=4';
import {approvalTemplate} from './approval-template.js?v=2';
import {approvalFields,blankApproval,displayRocDate,approvalFundingOptions} from './approval-core.mjs?v=3';
import {blankVoucher,copyVoucher,amountCells,renderVoucherXml,voucherPurposeItem,voucherPurposeText} from './voucher-core.mjs?v=6';
import {voucherTemplate} from './voucher-template.js?v=4';
import {getVoucherSession,readVoucherRecords,readVoucherRecord,saveVoucherRecord,saveVoucherProjects,saveVoucherSop,saveVoucherSettlementItems} from './voucher-storage.js?v=8';
import {defaultSop,getSop,validTemplate,newChecklist,caseChecklist,checklistCounts,updateStatus} from './voucher-checklist.mjs?v=1';
import {downloadableWordItems,createReimbursementWord,createApprovalWord,createReportWord,createPhotosWord,createSettlementWord,reimbursementFilename} from './voucher-word.mjs?v=14';
const $=id=>document.getElementById(id);
const root=$('voucher');
if(root){
 const nav=document.querySelector('.nav[data-view="voucher"]'),settingsPage=$('voucherSettingsPage'),settingsNav=$('voucherSettingsNav');
 const editor=$('voucherForm'),projectSelect=$('voucherProject'),amountInput=$('voucherAmount'),tabs=$('voucherTabs'),app=$('appView');
 const approvalForm=$('voucherApprovalForm'),approvalInput=k=>approvalForm.elements.namedItem(k);
 let approval=blankApproval();
 const reportForm=$('voucherReportForm'),reportInput=k=>reportForm.elements.namedItem(k);
 let report=blankReport();
 const photosForm=$('voucherPhotosForm'),photosInput=k=>photosForm.elements.namedItem(k);
 let photos=blankPhotos();
 const settlementForm=$('voucherSettlementForm'),settlementInput=k=>settlementForm.elements.namedItem(k);
 let settlement=blankSettlement();
 const fields=['budget','project','number','amount','selfPay','purpose','account','summary','payee','payment'];
 const input=k=>editor.elements.namedItem(k);
 let session=null,account='',projects=[],records=[],sheets=[blankVoucher()],active=0,id='',revision=0,dirty=false,busy=false,editing=false,generation=0,settingsLoaded=false,settingsBusy=false;
 let settlementItems=['輔導學生活動費'],projectDirty=false,itemsDirty=false;
 let sop=getSop(null),sopDraft=getSop(null),sopDirty=false,checklist=newChecklist(sop),casePage='checklist';
 const downloadButtons={checklist:'voucherDownloadCase',approval:'voucherApprovalDownload',report:'voucherReportDownload',photos:'voucherPhotosDownload',settlement:'voucherSettlementDownload',sheets:'voucherDownload'};
 const activeDownloadButton=()=>$(downloadButtons[casePage]);
 const authorized=()=>!app.classList.contains('hidden')&&session&&session.email===account;
 const currentAccount=()=>($('userEmail').textContent.split('\n').at(-1)||'').trim().toLowerCase();
 const toggle=(element,show)=>element.classList.toggle('hidden',!show);
 function message(text='',error=false){$('voucherStatus').textContent=text;$('voucherStatus').classList.toggle('voucher-error',error);}
 function settingsMessage(text='',error=false){$('voucherSettingsStatus').textContent=text;$('voucherSettingsStatus').classList.toggle('voucher-error',error);}
 function recordStatus(){ $('voucherRecordStatus').textContent=dirty?'尚未儲存的變更':id?'已儲存':'尚未儲存'; }
 function controls(){
  const can=authorized();
  $('voucherNew').disabled=!can||busy;$('voucherRefresh').disabled=!can||busy;
  for(const key of ['voucherSave','voucherSaveBottom','voucherDownloadBottom','voucherDownload','voucherAdd','voucherBack','voucherDownloadCase','voucherApprovalDownload','voucherReportDownload','voucherPhotosDownload','voucherSettlementDownload','voucherSettlementAdd'])$(key).disabled=!can||busy||!editing;
  $('voucherDownloadBottom').textContent=activeDownloadButton().textContent;
  $('voucherRemove').disabled=!can||busy||active===0;
  $('voucherTitle').disabled=busy;
  for(const k of fields)input(k).disabled=busy;
  for(const k of approvalFields)approvalInput(k).disabled=busy;
  for(const k of reportFields)reportInput(k).disabled=busy;
  for(const k of settlementFields.filter(k=>k!=='sumNote'))settlementInput(k).disabled=busy;
  $('voucherSettlementNote').disabled=busy;$('voucherSettlementRows').querySelectorAll('input,textarea,button').forEach(el=>el.disabled=busy);
  for(const k of photoFields)photosInput(k).disabled=busy;
  for(let i=0;i<4;i++){for(const key of ['Upload','Caption'])$('voucherPhoto'+key+i).disabled=!can||busy||!editing;$('voucherPhotoRemove'+i).disabled=!can||busy||!editing||!photos.items[i].data;}
  tabs.querySelectorAll('button').forEach(b=>b.disabled=busy);
  $('voucherSaveProjects').disabled=!can||settingsBusy||!settingsLoaded||!session?.isAdmin;
  toggle(settingsNav,!!can&&session.isAdmin);
  settingsNav.disabled=!can||!session?.isAdmin;
  if(!can||!session.isAdmin)toggle(settingsPage,false);
  $('voucherSaveSettlementItems').disabled=!can||settingsBusy||!settingsLoaded||!session?.isAdmin;
  $('voucherProjects').disabled=$('voucherSettlementItems').disabled=settingsBusy||!can||!session?.isAdmin;
  $('voucherSopSave').disabled=!can||settingsBusy||!settingsLoaded||!session?.isAdmin;
  $('voucherSopAdd').disabled=!can||settingsBusy||!session?.isAdmin;
  $('voucherSopRows').querySelectorAll('input,button').forEach(el=>el.disabled=settingsBusy);
  $('voucherChecklistRows').querySelectorAll('input,button').forEach(el=>el.disabled=!can||busy);
  $('voucherChecklistTab').disabled=!can||busy;$('voucherSheetsTab').disabled=!can||busy;$('voucherApprovalTab').disabled=!can||busy;$('voucherReportTab').disabled=!can||busy;$('voucherPhotosTab').disabled=!can||busy;$('voucherSettlementTab').disabled=!can||busy;
  toggle($('voucherChecklistPane'),casePage==='checklist');toggle($('voucherSheetsPane'),casePage==='sheets');toggle($('voucherApprovalPane'),casePage==='approval');toggle($('voucherReportPane'),casePage==='report');toggle($('voucherPhotosPane'),casePage==='photos');toggle($('voucherSettlementPane'),casePage==='settlement');
  $('voucherChecklistTab').className=casePage==='checklist'?'primary':'secondary';
  $('voucherSettlementTab').className=casePage==='settlement'?'primary':'secondary';$('voucherSettlementTab').setAttribute('aria-current',casePage==='settlement'?'page':'false');
  $('voucherPhotosTab').className=casePage==='photos'?'primary':'secondary';$('voucherPhotosTab').setAttribute('aria-current',casePage==='photos'?'page':'false');
  $('voucherReportTab').className=casePage==='report'?'primary':'secondary';$('voucherReportTab').setAttribute('aria-current',casePage==='report'?'page':'false');
  $('voucherApprovalTab').className=casePage==='approval'?'primary':'secondary';$('voucherApprovalTab').setAttribute('aria-current',casePage==='approval'?'page':'false');
  $('voucherSheetsTab').className=casePage==='sheets'?'primary':'secondary';
  $('voucherChecklistTab').setAttribute('aria-current',casePage==='checklist'?'page':'false');$('voucherSheetsTab').setAttribute('aria-current',casePage==='sheets'?'page':'false');
  toggle($('voucherEditorPane'),editing);toggle($('voucherListPane'),!editing);
  recordStatus();
 }
 function clearEditor(){approval=blankApproval();report=blankReport();photos=blankPhotos();settlement=blankSettlement();sheets=[blankVoucher()];checklist=newChecklist(sop);casePage='checklist';active=0;id='';revision=0;dirty=false;editing=false;$('voucherTitle').value='';renderChecklist();render();}
 function updateOptions(){
  const v=sheets[active].project;
  projectSelect.replaceChildren(new Option('請選擇計畫名稱',''));
  for(const p of projects)projectSelect.add(new Option(p,p));
  if(v&&!projects.includes(v))projectSelect.add(new Option(v+'（原設定）',v));
  projectSelect.value=v;
  const paymentSelect=input('payment'),payment=sheets[active].payment||'',paymentOptions=['核銷(待付款)','管理費沖轉','借支核銷(漢龍簽)'];
  paymentSelect.replaceChildren(new Option('請選擇沖銷／付款',''));
  for(const option of paymentOptions)paymentSelect.add(new Option(option,option));
  if(payment&&!paymentOptions.includes(payment))paymentSelect.add(new Option(payment+'（原資料）',payment));
  paymentSelect.value=payment;
  const fundingSelect=approvalInput('funding'),fundingOptions=approvalFundingOptions(projects),selected=approval.funding||'';
  fundingSelect.replaceChildren(new Option('請選擇經費來源',''));
  for(const f of fundingOptions)fundingSelect.add(new Option(f,f));
  if(selected&&!fundingOptions.includes(selected))fundingSelect.add(new Option(selected+'（原設定）',selected));
  fundingSelect.value=selected;
  const ss=settlementInput('funding'),sf=effectiveSettlement(settlement,report,approval).funding;
  ss.replaceChildren(new Option('請選擇經費來源',''));
  for(const f of fundingOptions)ss.add(new Option(f,f));
  if(sf&&!fundingOptions.includes(sf))ss.add(new Option(sf+'（原設定）',sf));ss.value=sf;
  const itemSelect=settlementInput('item'),itemValue=settlement.item;
  itemSelect.replaceChildren(new Option('請選擇項目',''));
  for(const v of settlementItems)itemSelect.add(new Option(v,v));
  if(itemValue&&!settlementItems.includes(itemValue))itemSelect.add(new Option(itemValue+'（原設定）',itemValue));
  itemSelect.value=itemValue;
  const personSelect=reportInput('person'),personNames=session?.personNames||[],selectedPerson=report.person||'';
  personSelect.replaceChildren(new Option(personNames.length?'請選擇承辦人':'尚未設定承辦人姓名',''));
  for(const name of personNames)personSelect.add(new Option(name,name));
  if(selectedPerson&&!personNames.includes(selectedPerson))personSelect.add(new Option(selectedPerson+'（原設定）',selectedPerson));
  personSelect.value=selectedPerson;
 }
 function updateAmount(){
  let values;
  try{values=amountCells(sheets[active].amount);amountInput.setCustomValidity('');}
  catch(err){values=Array(9).fill('');amountInput.setCustomValidity(err.message);}
  $('voucherDetailAmount').value=amountInput.validationMessage?'':(sheets[active].amount&&/^[0-9]{1,8}$/.test(sheets[active].amount)?Number(sheets[active].amount).toLocaleString('en-US'):'');
  $('voucherDigitValues').replaceChildren(...values.map(value=>{const td=document.createElement('td');td.textContent=value;return td;}));
 }
 function renderPhotos(){
  for(const k of photoFields)photosInput(k).value=photos[k]??'';
  for(let i=0;i<4;i++){
   const v=photos.items[i],preview=$('voucherPhotoPreview'+i);
   preview.src=v.data?'data:image/jpeg;base64,'+v.data:'';
   toggle(preview,!!v.data);toggle($('voucherPhotoEmpty'+i),!v.data);
   $('voucherPhotoCaption'+i).value=v.caption||'';$('voucherPhotoUpload'+i).value='';
  }
 }
 function showSettlementTotals(){
  const t=settlementTotals(settlement.rows);
  for(const [key,id] of [['budget','Budget'],['actual','Actual'],['reimbursed','Reimbursed']])$('voucherSettlement'+id).textContent=t.invalid?'—':formatSettlementMoney(t[key]);
  $('voucherSettlementSummary').textContent=settlementSummary(t);
  $('voucherSettlementWarning').textContent=t.invalid?'金額請填寫非負整數（最多9位）。':t.own<0?'核銷合計高於實支合計，請確認金額。':'';
 }
 function renderSettlement(){
  const effective=effectiveSettlement(settlement,report,approval);
  for(const k of settlementFields.filter(k=>k!=='sumNote'&&k!=='funding'))settlementInput(k).value=['startDate','endDate'].includes(k)?displayRocDate(effective[k]):effective[k];
  $('voucherSettlementNote').value=settlement.sumNote;
  const list=$('voucherSettlementRows');list.replaceChildren();
  settlement.rows.forEach((r,i)=>{
   const tr=document.createElement('tr'),num=document.createElement('td');num.textContent=String(i+1);tr.append(num);
   for(const k of settlementRowFields){
    const td=document.createElement('td'),isMoney=settlementMoneyFields.includes(k),el=document.createElement(['description','note'].includes(k)?'textarea':'input');
    el.value=r[k];el.maxLength=isMoney?11:2000;el.setAttribute('aria-label','第 '+(i+1)+' 筆 '+({name:'項目',description:'說明',budget:'預算金額',actual:'實支金額',reimbursed:'核銷金額',note:'備註'}[k]));
    if(isMoney){el.inputMode='numeric';el.className='settlement-amount';el.setCustomValidity(settlementAmount(el.value)===null?'請輸入非負整數':'');}
    el.oninput=()=>{if(!authorized()||busy||!editing)return;r[k]=el.value;if(isMoney){el.setCustomValidity(settlementAmount(el.value)===null?'請輸入非負整數':'');showSettlementTotals();}changed();};
    if(isMoney)el.onblur=()=>{if(!authorized()||busy||!editing||!el.value.trim())return;const a=settlementAmount(el.value);if(a!==null){r[k]=String(a);el.value=formatSettlementMoney(a);changed();showSettlementTotals();}};
    td.append(el);tr.append(td);
   }
   const ops=document.createElement('td');
   for(const [label,op] of [['↑',-1],['↓',1],['刪除',0]]){
    const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=label;
    b.setAttribute('aria-label','第 '+(i+1)+' 筆 '+(op===-1?'上移':op===1?'下移':'刪除'));
    b.onclick=()=>{if(!authorized()||busy||!editing)return;if(op===0){if(!confirm('確定刪除第 '+(i+1)+' 筆明細？'))return;settlement.rows.splice(i,1);if(!settlement.rows.length)settlement.rows.push(blankSettlementRow());}else{const j=i+op;if(j<0||j>=settlement.rows.length)return;[settlement.rows[i],settlement.rows[j]]=[settlement.rows[j],settlement.rows[i]];}changed();renderSettlement();controls();};ops.append(b);
   }
   tr.append(ops);list.append(tr);
  });
  showSettlementTotals();
 }
 function updatePurposePreview(){
  const v=sheets[active],el=$('voucherPurposePreview');
  try{el.textContent='完整用途說明：\n'+voucherPurposeText(v.purpose,v.project,v.selfPay);}
  catch(e){el.textContent=e.message;}
 }
 function render(){
  updateOptions();renderPhotos();renderSettlement();
  for(const name of reportFields)reportInput(name).value=['startDate','endDate'].includes(name)?displayRocDate(report[name]):report[name]??'';
  for(const name of approvalFields)approvalInput(name).value=['date','endDate'].includes(name)?displayRocDate(approval[name]):approval[name]??'';
  for(const name of fields)input(name).value=name==='purpose'?voucherPurposeItem(sheets[active].purpose):sheets[active][name]??'';
  updatePurposePreview();
  tabs.replaceChildren(...sheets.map((_,i)=>{
   const b=document.createElement('button');b.type='button';b.className=i===active?'primary':'secondary';b.textContent='第 '+(i+1)+' 張';
   b.setAttribute('aria-current',i===active?'true':'false');b.onclick=()=>{if(!authorized()||busy)return;active=i;render();};return b;
  }));
  $('voucherCount').textContent='共 '+sheets.length+' 張';
  updateAmount();controls();
 }
 function setCasePage(page){if(!authorized()||busy||!editing)return;casePage=page;if(page==='settlement'){updateOptions();renderSettlement();}controls();}
 $('voucherChecklistTab').onclick=()=>setCasePage('checklist');
 $('voucherSettlementTab').onclick=()=>setCasePage('settlement');
 $('voucherPhotosTab').onclick=()=>setCasePage('photos');
 $('voucherReportTab').onclick=()=>setCasePage('report');
 $('voucherApprovalTab').onclick=()=>setCasePage('approval');
 $('voucherSheetsTab').onclick=()=>setCasePage('sheets');
 function renderChecklist(){
  const c=checklistCounts(checklist);
  $('voucherChecklistCounts').textContent='完成 '+c.complete+' 項　無需提供 '+c.notRequired+' 項　待準備 '+c.pending+' 項';
  $('voucherChecklistProgressText').textContent=c.handled+' / '+c.total;
  $('voucherChecklistProgress').max=c.total||1;$('voucherChecklistProgress').value=c.handled;
  const list=$('voucherChecklistRows');list.replaceChildren();
  checklist.forEach((item,i)=>{
   const row=document.createElement('div');row.className='voucher-checklist-row';row.dataset.status=item.status;row.setAttribute('role','row');
   const name=document.createElement('div'),order=document.createElement('span'),label=document.createElement('span');
   name.className='voucher-check-name';name.setAttribute('role','cell');order.className='voucher-order';order.textContent=String(i+1).padStart(2,'0');label.textContent=item.label;name.append(order,label);row.append(name);
   for(const [value,description] of [['complete','完成'],['notRequired','無需提供']]){
    const cell=document.createElement('div'),radio=document.createElement('input');cell.className='voucher-check-cell';cell.setAttribute('role','cell');
    radio.type='radio';radio.name='voucher-check-'+i;radio.value=value;radio.checked=item.status===value;radio.setAttribute('aria-label',item.label+'：'+description);
    radio.onchange=()=>{if(!authorized()||busy||!editing)return;checklist=updateStatus(checklist,item.id,value);changed();renderChecklist();controls();};cell.append(radio);row.append(cell);
   }
   const actions=document.createElement('div');actions.className='voucher-check-actions';actions.setAttribute('role','cell');
   if(item.id==='settlement'){const b=document.createElement('button');b.type='button';b.className='primary';b.textContent='製作';b.setAttribute('aria-label','製作經費結算表');b.onclick=()=>setCasePage('settlement');actions.append(b);}
   if(item.id==='photos'){const b=document.createElement('button');b.type='button';b.className='primary';b.textContent='製作';b.setAttribute('aria-label','製作活動照片');b.onclick=()=>setCasePage('photos');actions.append(b);}
   if(item.id==='report'){const b=document.createElement('button');b.type='button';b.className='primary';b.textContent='製作';b.setAttribute('aria-label','製作成果報告書');b.onclick=()=>setCasePage('report');actions.append(b);}
   if(item.id==='approval'){const b=document.createElement('button');b.type='button';b.className='primary';b.textContent='製作';b.setAttribute('aria-label','製作核銷簽呈紙');b.onclick=()=>setCasePage('approval');actions.append(b);}
   if(item.id==='voucher'){const b=document.createElement('button');b.type='button';b.className='primary';b.textContent='製作';b.setAttribute('aria-label','製作黏貼憑證');b.onclick=()=>setCasePage('sheets');actions.append(b);}
   if(item.status!=='pending'){const clear=document.createElement('button');clear.type='button';clear.className='secondary';clear.textContent='重設';clear.setAttribute('aria-label',item.label+'：重設為待準備');clear.onclick=()=>{if(!authorized()||busy||!editing)return;checklist=updateStatus(checklist,item.id,'pending');changed();renderChecklist();controls();};actions.append(clear);}
   row.append(actions);
   if(item.status==='notRequired'||item.note){
    const noteWrap=document.createElement('div'),note=document.createElement('input');noteWrap.className='voucher-note';noteWrap.setAttribute('role','cell');note.maxLength=300;note.placeholder='無需提供的原因或備註（選填）';note.value=item.note||'';note.setAttribute('aria-label',item.label+'備註');note.oninput=()=>{if(!authorized()||busy||!editing)return;item.note=note.value;changed();};noteWrap.append(note);row.append(noteWrap);
   }
   list.append(row);
  });
 }
 function renderSop(){
  const list=$('voucherSopRows');list.replaceChildren();
  sopDraft.forEach((item,i)=>{
   const row=document.createElement('div'),order=document.createElement('span'),name=document.createElement('input'),actions=document.createElement('div');
   row.className='voucher-sop-row';order.textContent=String(i+1);name.value=item.label;name.maxLength=120;name.setAttribute('aria-label','第 '+(i+1)+' 項文件名稱');name.oninput=()=>{item.label=name.value;sopDirty=true;};
   actions.className='voucher-sop-actions';
   for(const [title,op] of [['上移',-1],['下移',1],['移除',0]]){
    const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=title;b.setAttribute('aria-label',item.label+' '+title);
    b.onclick=()=>{if(!authorized()||!session.isAdmin||settingsBusy)return;if(op===0){if(sopDraft.length<=1||!confirm('從未來的新案件移除此項？已儲存案件不受影響。'))return;sopDraft.splice(i,1);}else{const j=i+op;if(j<0||j>=sopDraft.length)return;[sopDraft[i],sopDraft[j]]=[sopDraft[j],sopDraft[i]];}sopDirty=true;renderSop();};actions.append(b);
   }
   row.append(order,name,actions);list.append(row);
  });
 }
 $('voucherSopAdd').onclick=()=>{if(!authorized()||!session.isAdmin||settingsBusy||sopDraft.length>=50)return;sopDraft.push({id:'custom-'+(globalThis.crypto?.randomUUID?.()||Date.now()+'-'+Math.random().toString(36).slice(2)),label:''});sopDirty=true;renderSop();$('voucherSopRows').lastElementChild?.querySelector('input')?.focus();};
 $('voucherSopSave').onclick=async()=>{
  if(!authorized()||!session.isAdmin||settingsBusy||!settingsLoaded)return;
  const template=sopDraft.map(r=>({id:r.id,label:r.label.trim()}));
  if(!validTemplate(template)){settingsMessage('請確認每個項目都有名稱，最多 50 項。',true);return;}
  const token=generation;settingsBusy=true;controls();settingsMessage('儲存核銷 SOP 中…');
  try{await saveVoucherSop(session,template);if(token!==generation)return;sop=getSop(template);sopDraft=getSop(template);sopDirty=false;renderSop();settingsMessage('SOP 已儲存。僅之後新增的案件採用新版順序。');}
  catch(e){if(token===generation)settingsMessage('SOP 儲存失敗：'+e.message,true);}
  finally{if(token===generation){settingsBusy=false;controls();}}
 };
 function renderList(){
  const search=$('voucherSearch').value.trim().toLowerCase(),list=$('voucherList');
  const visible=records.filter(r=>[r.title,...(r.sheets||[]).flatMap(s=>[s.number,s.project,s.purpose])].join(' ').toLowerCase().includes(search));
  list.replaceChildren();
  if(!visible.length){const p=document.createElement('p');p.textContent=search?'找不到符合搜尋的核銷。':'目前尚無核銷案件。';list.append(p);return;}
  for(const r of visible){
   const row=document.createElement('div'),details=document.createElement('div'),title=document.createElement('div'),meta=document.createElement('div'),b=document.createElement('button');
   row.className='voucher-list-row';title.className='voucher-list-title';meta.className='voucher-list-meta';
   title.textContent=r.title||'未命名核銷';
   const sum=(r.sheets||[]).reduce((n,s)=>n+(/^[0-9]{1,8}$/.test(s.amount)?Number(s.amount):0),0);
   const date=r.updatedAt?.toDate?.(),c=checklistCounts(caseChecklist(r.checklist,defaultSop));meta.textContent=['檢核 '+c.handled+' / '+c.total+' 項',c.pending===0?'檢核完成':'待準備 '+c.pending+' 項',sum?'憑證合計 $'+sum.toLocaleString('en-US'):'',date?date.toLocaleString('zh-TW',{hour12:false}):''].filter(Boolean).join('　');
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
  if(next===account)return;const token=++generation;account=next;session=null;projects=[];records=[];busy=false;settingsBusy=false;settingsLoaded=false;sop=getSop(null);sopDraft=getSop(null);sopDirty=false;projectDirty=false;itemsDirty=false;settlementItems=['輔導學生活動費'];renderSop();toggle(settingsPage,false);clearEditor();$('voucherProjects').value='';$('voucherSettlementItems').value='';renderList();message();settingsMessage();
  if(!account)return;message('確認權限中…');
  try{const s=await getVoucherSession();if(token!==generation||s?.email!==account)return;session=s;projects=s.projects;settlementItems=s.settlementItems??['輔導學生活動費'];$('voucherSettlementItems').value=settlementItems.join('\n');sop=getSop(s.sop);sopDraft=getSop(s.sop);renderSop();settingsLoaded=true;
   let suggestion='';
   if(s.isAdmin&&!projects.length){try{const local=JSON.parse(localStorage.getItem('must-admin-voucher-projects-v1:'+account)||'[]');if(Array.isArray(local))suggestion=local.filter(p=>typeof p==='string').join('\n');}catch{}}
   $('voucherProjects').value=projects.join('\n')||suggestion;render();message();if(!root.classList.contains('hidden'))await refresh();
  }catch(err){if(token===generation)message('無法取得權限：'+err.message,true);}
 }
 function canDiscard(){return !dirty||confirm('此筆核銷有尚未儲存的變更，確定不儲存並離開？');}
 function changed(){dirty=true;recordStatus();}
 $('voucherNew').onclick=()=>{if(!authorized()||busy||!canDiscard())return;clearEditor();editing=true;dirty=true;render();message('請輸入核銷名稱並依序檢核文件，完成後可儲存。');$('voucherTitle').focus();};
 async function openRecord(recordId){
  if(!authorized()||busy||!canDiscard())return;const token=generation;busy=true;controls();message('讀取核銷內容中…');
  try{const r=await readVoucherRecord(session,recordId);if(token!==generation)return;
   id=r.id;revision=r.revision||0;approval={...blankApproval(),...(r.approval||{})};report={...blankReport(),...(r.report||{})};photos=normalizePhotos(r.photos);settlement=normalizeSettlement(r.settlement);checklist=caseChecklist(r.checklist,defaultSop);casePage='checklist';renderChecklist();sheets=Array.isArray(r.sheets)&&r.sheets.length?r.sheets.map(v=>({...blankVoucher(),...v})): [blankVoucher()];active=0;editing=true;dirty=false;$('voucherTitle').value=r.title||'';render();message();
  }catch(e){if(token===generation)message('無法開啟：'+e.message,true);}
  finally{if(token===generation){busy=false;controls();}}
 }
 $('voucherBack').onclick=()=>{if(!authorized()||busy||!canDiscard())return;clearEditor();message();refresh();};
 $('voucherRefresh').onclick=refresh;$('voucherSearch').oninput=renderList;$('voucherTitle').oninput=changed;
 settlementForm.addEventListener('submit',e=>e.preventDefault());
 const changeSettlement=e=>{if(!authorized()||busy||!editing||!settlementFields.includes(e.target.name))return;settlement[e.target.name]=e.target.value;changed();};
 settlementForm.addEventListener('input',changeSettlement);settlementForm.addEventListener('change',e=>{if(['startDate','endDate'].includes(e.target.name))e.target.value=displayRocDate(e.target.value);changeSettlement(e);});
 $('voucherSettlementNote').oninput=e=>{if(!authorized()||busy||!editing)return;settlement.sumNote=e.target.value;changed();};
 $('voucherSettlementAdd').onclick=()=>{if(!authorized()||busy||!editing)return;if(settlement.rows.length>=100){message('最多100筆經費明細。',true);return;}settlement.rows.push(blankSettlementRow());changed();renderSettlement();controls();};
 photosForm.addEventListener('submit',e=>e.preventDefault());
 const changePhotos=e=>{if(!authorized()||busy||!editing||!photoFields.includes(e.target.name))return;photos[e.target.name]=e.target.value;changed();};
 photosForm.addEventListener('input',changePhotos);photosForm.addEventListener('change',changePhotos);
 for(let i=0;i<4;i++){
  $('voucherPhotoCaption'+i).oninput=e=>{if(!authorized()||busy||!editing)return;photos.items[i].caption=e.target.value;changed();};
  $('voucherPhotoRemove'+i).onclick=()=>{if(!authorized()||busy||!editing)return;photos.items[i]={...photos.items[i],data:'',width:0,height:0};changed();renderPhotos();controls();};
  $('voucherPhotoUpload'+i).onchange=async e=>{
   if(!authorized()||busy||!editing)return;
   const file=e.target.files?.[0];if(!file)return;
   const token=generation;busy=true;controls();message('處理第 '+(i+1)+' 張照片中…');
   try{const photo=await preparePhoto(file);if(token!==generation||!authorized())return;photos.items[i]={...photos.items[i],...photo};changed();renderPhotos();message('已選擇第 '+(i+1)+' 張照片，請儲存本筆核銷。');}
   catch(err){if(token===generation)message(err.message,true);}
   finally{if(token===generation){e.target.value='';busy=false;controls();}}
  };
 }
 reportForm.addEventListener('submit',e=>e.preventDefault());
 const changeReport=e=>{if(!authorized()||busy||!editing||!reportFields.includes(e.target.name))return;report[e.target.name]=e.target.value;changed();};
 reportForm.addEventListener('input',changeReport);reportForm.addEventListener('change',e=>{if(['startDate','endDate'].includes(e.target.name))e.target.value=displayRocDate(e.target.value);changeReport(e);});
 approvalForm.addEventListener('submit',e=>e.preventDefault());
 const changeApproval=e=>{if(!authorized()||busy||!editing||!approvalFields.includes(e.target.name))return;approval[e.target.name]=e.target.value;changed();};
 approvalForm.addEventListener('input',changeApproval);approvalForm.addEventListener('change',e=>{if(['date','endDate'].includes(e.target.name))e.target.value=displayRocDate(e.target.value);changeApproval(e);});
 editor.addEventListener('submit',e=>e.preventDefault());
 function changeField(e){if(!authorized()||busy||!editing||!fields.includes(e.target.name))return;sheets[active][e.target.name]=e.target.name==='purpose'?voucherPurposeItem(e.target.value):e.target.value;changed();if(e.target.name==='amount')updateAmount();if(['purpose','project','selfPay'].includes(e.target.name))updatePurposePreview();}
 editor.addEventListener('input',changeField);editor.addEventListener('change',changeField);
 $('voucherAdd').onclick=()=>{if(!authorized()||busy||!editing)return;if(sheets.length>=100){message('每筆核銷最多 100 張。',true);return;}sheets.push(copyVoucher(sheets[0]));active=sheets.length-1;changed();render();message('已複製第一張資料，請填寫本張金額及自付額（如有）。');amountInput.focus();};
 $('voucherRemove').onclick=()=>{if(!authorized()||busy||active===0||!confirm('確定移除第 '+(active+1)+' 張？儲存前不會變更雲端紀錄。'))return;sheets.splice(active,1);active=Math.min(active,sheets.length-1);changed();render();message();};
 async function save(){
  if(!authorized()||busy||!editing)return false;const title=$('voucherTitle').value.trim();
  if(!title){message('請填寫核銷名稱。',true);$('voucherTitle').focus();return false;}
  // Saving an unfinished draft is allowed. Export validates all vouchers independently.
  const token=generation;busy=true;controls();message('儲存本筆核銷中…');
  try{
   const result=await saveVoucherRecord(session,{id,revision,title,sheets:sheets.map(s=>({...s})),checklist:checklist.map(r=>({...r})),approval:{...approval},report:{...report},photos:normalizePhotos(photos),settlement:normalizeSettlement(settlement)});
   if(token!==generation)return false;id=result.id;revision=result.revision;dirty=false;message('本筆核銷已儲存。');return true;
  }catch(e){if(token===generation)message('儲存失敗：'+e.message,true);return false;}
  finally{if(token===generation){busy=false;controls();}}
 }
 $('voucherSave').onclick=save;
 $('voucherSaveBottom').onclick=save;
 $('voucherDownloadBottom').onclick=()=>activeDownloadButton().onclick();
 settingsNav.addEventListener('click',e=>{if(!authorized()||!session?.isAdmin){e.preventDefault();e.stopImmediatePropagation();}},true);
 $('voucherProjects').oninput=()=>{projectDirty=true;};
 $('voucherSettlementItems').oninput=()=>{itemsDirty=true;};
 $('voucherSaveSettlementItems').onclick=async()=>{
  if(!authorized()||!session.isAdmin||settingsBusy||!settingsLoaded)return;
  const items=[...new Set($('voucherSettlementItems').value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean))];
  if(!items.length||items.length>200||items.some(x=>x.length>100)){settingsMessage('請輸入 1 至 200 個項目，每項最多100字。',true);return;}
  const token=generation;settingsBusy=true;controls();settingsMessage('儲存項目選單中…');
  try{await saveVoucherSettlementItems(session,items);if(token!==generation)return;settlementItems=items;itemsDirty=false;$('voucherSettlementItems').value=items.join('\n');updateOptions();settingsMessage('經費結算項目已儲存。');}
  catch(e){if(token===generation)settingsMessage('設定儲存失敗：'+e.message,true);}
  finally{if(token===generation){settingsBusy=false;controls();}}
 };

 $('voucherSaveProjects').onclick=async()=>{
  if(!authorized()||!session.isAdmin||settingsBusy||!settingsLoaded)return;
  const updated=[...new Set($('voucherProjects').value.split(/\r?\n/).map(v=>v.trim()).filter(Boolean))];
  if(updated.length>200||updated.some(p=>p.length>300)){settingsMessage('最多 200 個計畫，每個名稱最多 300 字。',true);return;}
  const token=generation;settingsBusy=true;controls();settingsMessage('儲存計畫名稱中…');
  try{await saveVoucherProjects(session,updated);if(token!==generation)return;projects=updated;projectDirty=false;$('voucherProjects').value=updated.join('\n');updateOptions();settingsMessage('共用計畫名稱已儲存。');}
  catch(e){if(token===generation)settingsMessage('設定儲存失敗：'+e.message,true);}
  finally{if(token===generation){settingsBusy=false;controls();}}
 };
 $('voucherDownloadCase').onclick=()=>{
  if(!authorized()||busy||!editing)return;
  if(!downloadableWordItems(checklist).length){message('目前沒有已完成且可由系統下載 Word 的文件。');return;}
  try{
   if(typeof window.PizZip!=='function'||typeof window.saveAs!=='function')throw new Error('Word 元件尚未載入，請稍後再試。');
   const blob=createReimbursementWord(window.PizZip,voucherTemplate,checklist,sheets,approvalTemplate,approval,reportTemplate,report,photos,settlement);
   window.saveAs(blob,reimbursementFilename($('voucherTitle').value));
   message('已產生本筆核銷的完整 Word 文件。');
  }catch(e){message(e.message||'無法產生 Word 檔案。',true);}
 };
 $('voucherSettlementDownload').onclick=()=>{
  if(!authorized()||busy||!editing)return;
  try{if(typeof window.PizZip!=='function'||typeof window.saveAs!=='function')throw new Error('Word 元件尚未載入，請稍後再試。');
   window.saveAs(createSettlementWord(window.PizZip,approvalTemplate,settlement,report,approval),'經費結算表.docx');message('已產生經費結算表。');
  }catch(e){message(e.message||'無法產生 Word 檔案。',true);}
 };
 $('voucherPhotosDownload').onclick=()=>{
  if(!authorized()||busy||!editing)return;
  try{
   if(typeof window.PizZip!=='function'||typeof window.saveAs!=='function')throw new Error('Word 元件尚未載入，請稍後再試。');
   window.saveAs(createPhotosWord(window.PizZip,approvalTemplate,photos),'活動照片.docx');message('已產生兩頁活動照片。');
  }catch(e){message(e.message||'無法產生 Word 檔案。',true);}
 };
 $('voucherReportDownload').onclick=()=>{
  if(!authorized()||busy||!editing)return;
  try{
   if(typeof window.PizZip!=='function'||typeof window.saveAs!=='function')throw new Error('Word 元件尚未載入，請稍後再試。');
   window.saveAs(createReportWord(window.PizZip,reportTemplate,report),'成果報告書.docx');message('已產生成果報告書。');
  }catch(e){message(e.message||'無法產生 Word 檔案。',true);}
 };
 $('voucherApprovalDownload').onclick=()=>{
  if(!authorized()||busy||!editing)return;
  try{
   if(typeof window.PizZip!=='function'||typeof window.saveAs!=='function')throw new Error('Word 元件尚未載入，請稍後再試。');
   window.saveAs(createApprovalWord(window.PizZip,approvalTemplate,approval),'核銷簽呈紙.docx');message('已產生核銷簽呈紙。');
  }catch(e){message(e.message||'無法產生 Word 檔案。',true);}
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
  if((root.classList.contains('hidden')&&settingsPage.classList.contains('hidden'))||!authorized())return;const token=generation;
  if(settingsBusy)return;
  try{const fresh=await getVoucherSession();if(token!==generation||!fresh||fresh.email!==account||settingsBusy)return;session=fresh;projects=fresh.projects;settlementItems=fresh.settlementItems??['輔導學生活動費'];sop=getSop(fresh.sop);if(!sopDirty){sopDraft=getSop(fresh.sop);renderSop();}settingsLoaded=true;if(!session.isAdmin){toggle(settingsPage,false);}else{if(!projectDirty)$('voucherProjects').value=projects.join('\n');if(!itemsDirty)$('voucherSettlementItems').value=settlementItems.join('\n');}updateOptions();controls();if(!editing&&!root.classList.contains('hidden'))await refresh();}
  catch(e){if(token===generation)message('無法更新共用設定：'+e.message,true);}
 }
 new MutationObserver(()=>{if(!root.classList.contains('hidden'))entered();}).observe(root,{attributes:true,attributeFilter:['class']});
 new MutationObserver(()=>{if(!settingsPage.classList.contains('hidden'))entered();}).observe(settingsPage,{attributes:true,attributeFilter:['class']});
 new MutationObserver(synchronize).observe(app,{attributes:true,attributeFilter:['class']});
 new MutationObserver(synchronize).observe($('userEmail'),{childList:true,characterData:true,subtree:true});
 $('logoutBtn').addEventListener('click',e=>{if(busy||settingsBusy||(dirty&&!canDiscard())||((sopDirty||projectDirty||itemsDirty)&&!confirm('核銷設定尚未儲存，確定離開？'))){e.preventDefault();e.stopImmediatePropagation();}},true);
 window.addEventListener('beforeunload',e=>{if(dirty||busy||settingsBusy||sopDirty||projectDirty||itemsDirty){e.preventDefault();e.returnValue='';}});
 synchronize();renderSop();renderChecklist();render();renderList();
}
