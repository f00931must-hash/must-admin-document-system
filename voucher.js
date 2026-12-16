import {blankVoucher,copyVoucher,amountCells,displayedAmount,denominations,renderVoucherXml} from './voucher-core.mjs?v=1';
import {voucherTemplate} from './voucher-template.js?v=1';
const $=id=>document.getElementById(id);
const root=$('voucher');
if(root){
  const nav=document.querySelector('.nav[data-view="voucher"]');
  const editor=$('voucherForm'), projectSelect=$('voucherProject'), amountInput=$('voucherAmount');
  const status=$('voucherStatus'), tabs=$('voucherTabs');
  const fields=['budget','project','number','amount','purpose','account','summary','payee','payment'];
  const labels={budget:'預算類別',project:'計畫名稱',number:'憑證編號',amount:'金額',purpose:'用途說明',account:'會計科目',summary:'內容及摘要',payee:'付款對象',payment:'沖銷／付款'};
  const input=k=>editor.elements.namedItem(k);
  const app=$('appView');
  let sheets=[blankVoucher()], active=0, account='', projects=[];
  const authorized=()=>!app.classList.contains('hidden')&&!!account;
  const currentAccount=()=>($('userEmail').textContent.split('\n').at(-1)||'').trim().toLowerCase();
  const key=()=> 'must-admin-voucher-projects-v1:'+account;
  function message(text='',error=false){status.textContent=text;status.classList.toggle('voucher-error',error);}
  function loadProjects(){
    try{const stored=JSON.parse(localStorage.getItem(key())||'[]');return Array.isArray(stored)?stored.filter(v=>typeof v==='string'):[];}catch{return [];}
  }
  function synchronize(){
    const next=app.classList.contains('hidden')?'':currentAccount();
    if(next===account)return;
    account=next; projects=account?loadProjects():[];sheets=[blankVoucher()];active=0;
    $('voucherSettings').open=false;message();render();
  }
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
    catch(error){values=Array(9).fill('');amountInput.setCustomValidity(error.message);}
    $('voucherDigitValues').replaceChildren(...values.map(value=>{const td=document.createElement('td');td.textContent=value;return td;}));
    $('voucherTotal').value=amountInput.validity.valid?displayedAmount(sheets[active].amount):'';
  }
  function render(){
    updateOptions();
    for(const name of fields)input(name).value=sheets[active][name];
    tabs.replaceChildren(...sheets.map((sheet,i)=>{
      const b=document.createElement('button');b.type='button';b.className=i===active?'primary':'secondary';b.textContent='第 '+(i+1)+' 張';
      b.setAttribute('aria-current',i===active?'true':'false');
      b.onclick=()=>{if(!authorized())return;active=i;message();render();};return b;
    }));
    $('voucherCount').textContent='共 '+sheets.length+' 張';
    $('voucherRemove').disabled=active===0;
    $('voucherProjects').value=projects.join('\n');
    updateAmount();
  }
  editor.addEventListener('submit',e=>e.preventDefault());
  editor.addEventListener('input',e=>{
    if(!authorized()||!fields.includes(e.target.name))return;
    sheets[active][e.target.name]=e.target.value;
    if(e.target.name==='amount')updateAmount();
  });
  editor.addEventListener('change',e=>{if(authorized()&&fields.includes(e.target.name))sheets[active][e.target.name]=e.target.value;});
  $('voucherAdd').onclick=()=>{if(!authorized())return;sheets.push(copyVoucher(sheets[0]));active=sheets.length-1;message('已複製第一張資料，請填寫本張金額。');render();amountInput.focus();};
  $('voucherRemove').onclick=()=>{if(!authorized()||active===0||!confirm('確定移除第 '+(active+1)+' 張？'))return;sheets.splice(active,1);active=Math.min(active,sheets.length-1);message();render();};
  $('voucherReset').onclick=()=>{if(!authorized()||!confirm('確定清除本次所有憑證？已下載的檔案不受影響。'))return;sheets=[blankVoucher()];active=0;render();message();};
  $('voucherSaveProjects').onclick=()=>{
    if(!authorized())return;
    const updated=[...new Set($('voucherProjects').value.split(/\r?\n/).map(v=>v.trim()).filter(Boolean))];
    try{localStorage.setItem(key(),JSON.stringify(updated));projects=updated;updateOptions();$('voucherProjects').value=projects.join('\n');message('計畫名稱設定已儲存（目前帳號、此瀏覽器）。');}
    catch{message('無法儲存計畫名稱設定，請確認瀏覽器允許本機儲存。',true);}
  };
  $('voucherDownload').onclick=()=>{
    if(!authorized())return;
    try{
      for(let i=0;i<sheets.length;i++){
        const v=sheets[i];
        const bad=!v.budget?'budget':!v.project?'project':v.amount===''||!/^[0-9]{1,8}$/.test(v.amount)?'amount':null;
        if(bad){active=i;render();input(bad).focus();throw new Error('第 '+(i+1)+' 張：請確認'+labels[bad]+'。');}
      }
      if(typeof window.PizZip!=='function'||typeof window.saveAs!=='function')throw new Error('Word 元件尚未載入，請稍後再試。');
      const zip=new window.PizZip(voucherTemplate,{base64:true});
      const xml=zip.file('word/document.xml').asText();
      zip.file('word/document.xml',renderVoucherXml(xml,sheets));
      const blob=zip.generate({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
      window.saveAs(blob,'黏貼憑證_'+sheets.length+'張.docx');message('已產生 '+sheets.length+' 張 Word 憑證。');
    }catch(err){message(err.message||'無法產生 Word 檔案。',true);}
  };
  $('openVoucherBtn').onclick=()=>nav.click();
  new MutationObserver(synchronize).observe(app,{attributes:true,attributeFilter:['class']});
  new MutationObserver(synchronize).observe($('userEmail'),{childList:true,characterData:true,subtree:true});
  synchronize();render();
}
