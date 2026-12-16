export const denominations = ['億','千','佰','十','萬','千','佰','十','元'];
export const blankVoucher = () => ({budget:'',project:'',number:'',amount:'',purpose:'',account:'',summary:'',payee:'',payment:''});
export function copyVoucher(first) { return {...blankVoucher(), ...first, amount:''}; }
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
  const tokens = {...v, amount:displayedAmount(v.amount)};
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
  return xml.slice(0,start)+vouchers.map(v=>{
    const tokens=voucherTokens(v);
    return page.replace(/\{V_([a-z0-9]+)\}/g,(_,key)=>{
      if(!(key in tokens)) throw new Error('未知版型欄位：'+key);
      return escapeXml(tokens[key]).replace(/\r?\n/g,'</w:t><w:br/><w:t xml:space="preserve">');
    });
  }).join(pageBreak)+section+xml.slice(end);
}
