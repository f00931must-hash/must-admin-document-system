export const denominations = ['億','千','佰','十','萬','千','佰','十','元'];
export const blankVoucher = () => ({budget:'',project:'',number:'',amount:'',purpose:''});
export function copyVoucher(first) { return {budget:first.budget||'',project:first.project||'',number:first.number||'',purpose:first.purpose||'',amount:''}; }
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
  if(units>82) throw new Error('計畫名稱過長，超出財務公版欄位容量，請先確認計畫名稱。');
  const size=units<=27?22:units<=65?18:16;
  const tokens = {...v, amount:displayedAmount(v.amount),projectsize:String(size),projectline:String(size===22?260:220)};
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
    const tokens=voucherTokens(v);
    const body=tokens.projectsize==='22'?page.replace(/<w:spacing w:line="\{V_projectline\}" w:lineRule="exact"\/>/g,''):page;
    return body.replace(/<wp:docPr id="(\d+)"/g,(_,id)=>'<wp:docPr id="'+(Number(id)+index*100)+'"').replace(/\{V_([a-z0-9]+)\}/g,(_,key)=>{
      if(!(key in tokens)) throw new Error('未知版型欄位：'+key);
      return escapeXml(tokens[key]).replace(/\r?\n/g,'</w:t><w:br/><w:t xml:space="preserve">');
    });
  }).join(pageBreak)+section+xml.slice(end);
}
