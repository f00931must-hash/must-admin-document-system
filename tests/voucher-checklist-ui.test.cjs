const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
class El {
 constructor(tag='div'){this.tag=tag;this.children=[];this.value='';this.textContent='';this.dataset={};this.listeners={};this.attributes={};this.classes=new Set();this.classList={contains:k=>this.classes.has(k),toggle:(k,on)=>{if(on)this.classes.add(k);else this.classes.delete(k);}}}
 append(...items){this.children.push(...items);}replaceChildren(...items){this.children=[...items];}add(item){this.children.push(item);}setAttribute(k,v){this.attributes[k]=v;}setCustomValidity(){}focus(){}addEventListener(k,f){this.listeners[k]=f;}
 querySelectorAll(selector){const tags=selector.split(',');let found=[];for(const ch of this.children){if(tags.includes(ch.tag))found.push(ch);found.push(...ch.querySelectorAll(selector));}return found;}
 querySelector(selector){return this.querySelectorAll(selector)[0];}
 get lastElementChild(){return this.children.at(-1);}
}
test('first page is checklist; controls update progress and save without touching existing sheets',async()=>{
 const core=await import('../voucher-core.mjs'),sop=await import('../voucher-checklist.mjs'),approval=await import('../approval-core.mjs'),report=await import('../report-core.mjs'),photos=await import('../photo-core.mjs'),settlement=await import('../settlement-core.mjs');
 const nodes=new Map(),get=id=>{if(!nodes.has(id))nodes.set(id,new El());return nodes.get(id)};
 const downloadPages=[['voucherChecklistTab','voucherDownloadCase','一鍵下載 Word'],['voucherApprovalTab','voucherApprovalDownload','下載 Word'],['voucherReportTab','voucherReportDownload','下載 Word'],['voucherPhotosTab','voucherPhotosDownload','下載 Word'],['voucherSettlementTab','voucherSettlementDownload','下載 Word'],['voucherSheetsTab','voucherDownload','下載全部 Word']];
 for(const [,id,label] of downloadPages)get(id).textContent=label;
 get('userEmail').textContent='老師\nme@example.com';get('voucherForm').elements={namedItem:k=>k==='project'?get('voucherProject'):k==='amount'?get('voucherAmount'):get(k)};
 get('voucherSettlementForm').elements={namedItem:k=>get('settlement-'+k)};
 get('voucherPhotosForm').elements={namedItem:k=>get('photos-'+k)};
 get('voucherReportForm').elements={namedItem:k=>get('report-'+k)};
 get('voucherApprovalForm').elements={namedItem:k=>get('approval-'+k)};
 const pending=[];let saved=null,staffItems=null;
 const session={email:'me@example.com',ownerEmail:'me@example.com',uid:'uid-1',isAdmin:true,projects:['諮商中心-甲','諮商中心－乙'],personNames:['甲老師','乙老師'],sop:null};
 const ctx={...core,...sop,...approval,...report,...photos,...settlement,document:{getElementById:get,querySelector:()=>new El('button'),createElement:t=>new El(t)},Option:class extends El{constructor(label,value){super('option');this.textContent=label;this.value=value;}},MutationObserver:class{observe(){}},window:{addEventListener(){}},localStorage:{getItem:()=>null},confirm:()=>true,console,getVoucherSession:async()=>session,readVoucherRecords:async()=>[],readVoucherRecord:async()=>({id:'old',title:'舊核銷',revision:1,sheets:[{budget:'專案',project:'甲',number:'A',amount:'100',purpose:'test'}],checklist:sop.newChecklist()}),saveVoucherRecord:async(s,r)=>{saved=r;return {id:'new',revision:1};},saveVoucherProjects:async()=>{},saveVoucherSop:async()=>{},saveVoucherSettlementItems:async(s,v)=>{staffItems=v;},voucherTemplate:''};
 const source=fs.readFileSync(require('node:path').join(__dirname,'../voucher.js'),'utf8').replace(/^import .*;$/gm,'');
 vm.runInNewContext(source,ctx);
 await new Promise(r=>setImmediate(r));
 assert.equal(get('voucherSettingsNav').classList.contains('hidden'),false);
 assert.equal(get('voucherSettlementItems').value,'輔導學生活動費');
 get('voucherSettlementItems').value='輔導學生活動費\n教耗材費';get('voucherSettlementItems').oninput();
 await get('voucherSaveSettlementItems').onclick();
 assert.deepEqual(Array.from(staffItems),['輔導學生活動費','教耗材費']);
 assert.equal(get('voucherSaveBottom').disabled,true);assert.equal(get('voucherDownloadBottom').disabled,true);
 get('voucherNew').onclick();
 assert.equal(get('voucherSaveBottom').disabled,false);
 for(const [tab,id,label] of downloadPages){
  get(tab).onclick();
  assert.equal(get('voucherDownloadBottom').textContent,label);
  assert.equal(get('voucherDownloadBottom').disabled,get(id).disabled);
  const original=get(id).onclick;let calls=0;get(id).onclick=()=>{calls++;};get('voucherDownloadBottom').onclick();assert.equal(calls,1);get(id).onclick=original;
 }
 get('voucherChecklistTab').onclick();
 assert.equal(get('voucherChecklistPane').classList.contains('hidden'),false);
 assert.equal(get('voucherSheetsPane').classList.contains('hidden'),true);
 assert.equal(get('voucherChecklistRows').children.length,11);
 const row0=get('voucherChecklistRows').children[0];row0.querySelectorAll('input')[0].onchange();
 const row10=get('voucherChecklistRows').children[10];row10.querySelectorAll('input')[1].onchange();
 assert.equal(get('voucherChecklistProgressText').textContent,'2 / 11');
 get('voucherChecklistRows').children[0].querySelector('button').onclick();assert.equal(get('voucherApprovalPane').classList.contains('hidden'),false);assert.deepEqual(get('approval-funding').children.map(c=>c.value),['','甲','乙']);get('voucherApprovalForm').listeners.input({target:{name:'activity',value:'野FUN行動'}});get('voucherApprovalForm').listeners.change({target:{name:'date',value:'2026-11-11'}});get('voucherApprovalForm').listeners.change({target:{name:'funding',value:'甲'}});get('voucherTitle').value='野FUN行動';await get('voucherSave').onclick();
 assert.equal(saved.title,'野FUN行動');assert.equal(saved.checklist[0].status,'complete');assert.equal(saved.checklist[10].status,'notRequired');assert.equal(saved.sheets.length,1);assert.equal(saved.approval.activity,'野FUN行動');assert.equal(saved.approval.date,'115/11/11');assert.equal(saved.approval.funding,'甲');
 get('voucherChecklistRows').children[1].querySelector('button').onclick();assert.equal(get('voucherReportPane').classList.contains('hidden'),false);assert.deepEqual(get('report-person').children.map(c=>c.value),['','甲老師','乙老師']);get('voucherReportForm').listeners.change({target:{name:'person',value:'乙老師'}});get('voucherReportForm').listeners.input({target:{name:'activity',value:'活動報告'}});await get('voucherSaveBottom').onclick();assert.equal(saved.report.activity,'活動報告');assert.equal(saved.report.person,'乙老師');
 assert.equal(get('voucherChecklistRows').children[2].querySelector('button'),undefined);get('voucherChecklistRows').children[3].querySelector('button').onclick();assert.equal(get('voucherPhotosPane').classList.contains('hidden'),false);get('voucherPhotosForm').listeners.input({target:{name:'activity',value:'活動照片測試'}});get('voucherPhotoCaption0').oninput({target:{value:'剪影說明測試'}});await get('voucherSave').onclick();assert.equal(saved.photos.items.length,4);assert.equal(saved.photos.items[0].caption,'剪影說明測試');
 assert.equal(get('voucherChecklistRows').children[4].querySelector('button'),undefined);
 get('voucherChecklistRows').children[5].querySelector('button').onclick();
 assert.equal(get('voucherSettlementPane').classList.contains('hidden'),false);
 assert.deepEqual(get('settlement-funding').children.map(c=>c.value),['','甲','乙']);
 assert.equal(get('settlement-activity').value,'活動報告');
 assert.deepEqual(get('settlement-item').children.map(c=>c.value),['','輔導學生活動費','教耗材費']);
 get('voucherSettlementForm').listeners.change({target:{name:'item',value:'教耗材費'}});
 get('voucherSettlementItems').value='輔導學生活動費';get('voucherSettlementItems').oninput();await get('voucherSaveSettlementItems').onclick();
 assert.deepEqual(get('settlement-item').children.map(c=>c.value),['','輔導學生活動費','教耗材費']);
 assert.equal(get('settlement-item').value,'教耗材費');
 const inputs=get('voucherSettlementRows').children[0].querySelectorAll('input,textarea');
 for(const [index,value] of [[0,'餐費'],[2,'16,800'],[3,'24,188'],[4,'16,800']]){inputs[index].value=value;inputs[index].oninput({target:{value}});}
 assert.equal(get('voucherSettlementBudget').textContent,'16,800');assert.equal(get('voucherSettlementActual').textContent,'24,188');assert.equal(get('voucherSettlementReimbursed').textContent,'16,800');
 get('voucherSettlementAdd').onclick();const inputs2=get('voucherSettlementRows').children[1].querySelectorAll('input,textarea');
 for(const [index,value] of [[0,'車費'],[2,'36225'],[3,'36225'],[4,'36225']]){inputs2[index].value=value;inputs2[index].oninput({target:{value}});}
 assert.equal(get('voucherSettlementBudget').textContent,'53,025');
 await get('voucherSave').onclick();assert.equal(saved.settlement.item,'教耗材費');assert.equal(saved.settlement.rows.length,2);assert.equal(saved.settlement.rows[0].budget,'16,800');
 get('voucherSettlementRows').children[1].querySelectorAll('button')[2].onclick();assert.equal(get('voucherSettlementBudget').textContent,'16,800');
 get('voucherChecklistRows').children[6].querySelector('button').onclick();assert.equal(get('voucherSheetsPane').classList.contains('hidden'),false);
 assert.deepEqual(get('payment').children.map(c=>c.value),['','核銷(待付款)','管理費沖轉','借支核銷(漢龍簽)']);
 get('voucherForm').listeners.input({target:{name:'project',value:'諮商中心-115教育部補助'}});get('voucherForm').listeners.input({target:{name:'purpose',value:'餐費'}});assert.equal(get('voucherPurposePreview').textContent,'完整用途說明：\n'+core.voucherPurposePrefix('115年度')+'餐費');
 get('voucherForm').listeners.input({target:{name:'project',value:'諮商中心-116教育部補助'}});get('voucherForm').listeners.input({target:{name:'selfPay',value:'1200'}});assert.equal(get('voucherPurposePreview').textContent,'完整用途說明：\n自付額：1,200元\n'+core.voucherPurposePrefix('116年度')+'餐費');
 for(const i of [7,8,9,10])assert.equal(get('voucherChecklistRows').children[i].querySelectorAll('button').some(b=>b.textContent==='製作'),false);
 for(const [name,value] of Object.entries({account:'會計科目測試',summary:'摘要測試',payee:'付款對象測試',payment:'借支核銷(漢龍簽)',amount:'141489'}))get('voucherForm').listeners.input({target:{name,value}});
 assert.equal(get('voucherDetailAmount').value,'141,489');
 get('voucherAdd').onclick();
 assert.equal(get('voucherDetailAmount').value,'');
 await get('voucherSave').onclick();
 assert.equal(saved.sheets[0].account,'會計科目測試');assert.equal(saved.sheets[1].account,'會計科目測試');assert.equal(saved.sheets[1].summary,'摘要測試');assert.equal(saved.sheets[1].payee,'付款對象測試');assert.equal(saved.sheets[1].payment,'借支核銷(漢龍簽)');assert.equal(saved.sheets[1].amount,'');assert.equal(saved.sheets[0].selfPay,'1200');assert.equal(saved.sheets[1].selfPay,'');

 get('voucherChecklistTab').onclick();assert.equal(get('voucherChecklistProgressText').textContent,'2 / 11');
 session.isAdmin=false;get('voucherChecklistTab').onclick();
 assert.equal(get('voucherSettingsNav').classList.contains('hidden'),true);
 assert.equal(get('voucherSaveSettlementItems').disabled,true);
 get('voucherSettlementItems').value='不可儲存';await get('voucherSaveSettlementItems').onclick();assert.deepEqual(Array.from(staffItems),['輔導學生活動費']);
});
