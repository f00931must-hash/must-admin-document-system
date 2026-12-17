const purposeStart='核銷-諮商中心-',purposeEnd='教育部補助大專校院招收及輔導身心障礙學生-';
export function voucherProjectYear(project){
  const text=String(project??'').normalize('NFKC');
  const explicit=[...text.matchAll(/(?:^|[^0-9])([1-9][0-9]{2})(?=\s*(?:學年度|年度|年|教育部))/g)].map(m=>m[1]);
  const leading=text.match(/^(?:諮商中心\s*[-－–—]\s*)?([1-9][0-9]{2})(?![0-9])/);
  const years=[...new Set([...explicit,...(leading?[leading[1]]:[])])];
  if(years.length!==1)throw new Error('請選擇含有明確民國年度的計畫名稱。');
  return years[0];
}
export function voucherPurposePrefix(project){return purposeStart+voucherProjectYear(project)+purposeEnd;}
export function voucherPurposeItem(value){
  let text=String(value??'');
  const prefix=/^核銷-諮商中心-[1-9][0-9]{2}教育部補助大專校院招收及輔導身心障礙學生-/;
  while(prefix.test(text))text=text.replace(prefix,'');
  return text;
}
export function voucherPurposeText(value,project,selfPay=''){
  const amount=String(selfPay??'').trim();
  if(amount&&!/^[0-9]{1,8}$/.test(amount))throw new Error('自付額請輸入 1 至 8 位非負整數，無自付額可留空。');
  const prefix=voucherPurposePrefix(project);
  return (Number(amount)>0?'自付額：'+Number(amount).toLocaleString('en-US')+'元\n':'')+prefix+voucherPurposeItem(value);
}
export const denominations = ['億','千','佰','十','萬','千','佰','十','元'];
export const blankVoucher = () => ({budget:'',project:'',number:'',amount:'',selfPay:'',purpose:'',account:'',summary:'',payee:'',payment:''});
export function copyVoucher(first) { return {budget:first.budget||'',project:first.project||'',number:first.number||'',purpose:first.purpose||'',account:first.account||'',summary:first.summary||'',payee:first.payee||'',payment:first.payment||'',amount:'',selfPay:''}; }
export function amountCells(value) {
  if (value === '') return Array(9).fill('');
  if (!/^[0-9]{1,8}$/.test(value)) throw new Error('金額請輸入 1 至 8 位阿拉伯數字（整數）。');
  const digits = String(Number(value));
  return [...Array(8-digits.length).fill(''), '$', ...digits];
}
export function displayedAmount(value) {
  return value === '' ? '' : '$'+Number(value).toLocaleString('en-US');
}
export function voucherTokens(v) {
  const units = [...String(v.project||'')].reduce((n,c)=>n+(c.charCodeAt(0)<128?0.55:1),0);
  if(units>150) throw new Error('計畫名稱過長，超出財務公版欄位容量，請先確認計畫名稱。');
  const size=units<=27?22:units<=65?18:16;
  const purpose=voucherPurposeText(v.purpose,v.project,v.selfPay);
  const purposeLines=purpose.split(/\r?\n/).reduce((n,line)=>n+Math.max(1,Math.ceil([...line].reduce((m,c)=>m+(c.charCodeAt(0)<128?0.55:1),0)/24)),0);
  const tokens = {...blankVoucher(),...v,purpose,detailamount:v.amount===''?'':Number(v.amount).toLocaleString('en-US'),purposeheight:String(Math.max(340,Math.ceil((purposeLines+1)*230-680))), amount:displayedAmount(v.amount),projectsize:String(size),projectline:String(size===22?260:220)};
  // Keep the five-column detail table readable on one sheet; compact longer fields only.
  for(const [k,width,label] of [['account',97,'會計科目'],['summary',148,'內容及摘要'],['payee',83,'付款對象'],['payment',109,'沖銷／付款']]){
    const countLines=size=>String(v[k]??'').split(/\r?\n/).reduce((n,line)=>n+Math.max(1,Math.ceil([...line].reduce((m,c)=>m+(c.charCodeAt(0)<128?0.55:1),0)*size/width)),0);
    const size=countLines(10)>5?8:10;
    if(countLines(size)>22)throw new Error(label+'文字或換行過多，超出一頁憑證的容量，請精簡文字。');
    tokens[k+'size']=String(size*2);tokens[k+'line']=String(size===10?230:184);
  }
  if(purposeLines>14)throw new Error('用途說明換行過多，請精簡文字。');
  amountCells(v.amount).forEach((digit,i)=>tokens['digit'+i]=digit);
  return tokens;
}
export function escapeXml(v) {
  return String(v??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
}
export function renderVoucherXml(xml, vouchers) {
  const start=xml.indexOf('<w:body>')+8;
  const end=xml.lastIndexOf('</w:body>');
  const sect=xml.lastIndexOf('<w:sectPr');
  if(start<8||sect<start||end<sect) throw new Error('憑證版型不完整');
  const page=xml.slice(start,sect);
  const section=xml.slice(sect,end);
  const pageBreak='<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
  return xml.slice(0,start)+vouchers.map((v,index)=>{
    let tokens;try{tokens=voucherTokens(v);}catch(e){throw new Error('黏貼憑證第 '+(index+1)+' 張：'+e.message);}
    const body=tokens.projectsize==='22'?page.replace(/<w:spacing w:line="\{V_projectline\}" w:lineRule="exact"\/>/g,''):page;
    return body.replace(/<wp:docPr id="(\d+)"/g,(_,id)=>'<wp:docPr id="'+(Number(id)+index*100)+'"').replace(/\{V_([a-z0-9]+)\}/g,(_,key)=>{
      if(!(key in tokens)) throw new Error('未知版型欄位：'+key);
      return escapeXml(tokens[key]).replace(/\r?\n/g,'</w:t><w:br/><w:t xml:space="preserve">');
    });
  }).join(pageBreak)+section+xml.slice(end);
}
