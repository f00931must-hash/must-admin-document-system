import {escapeXml} from './voucher-core.mjs?v=3';
export const approvalFields=['date','activity','endDate','amount','funding','number'];
export const blankApproval=()=>Object.fromEntries(approvalFields.map(k=>[k,'']));
// Older records stored ISO/Gregorian dates; new input is ROC.
function rocDateParts(value){
 const raw=String(value??'').trim();
 let m=raw.match(/^(\d{4})-(\d{2})-(\d{2})$/),y,month,day;
 if(m){y=Number(m[1])-1911;month=Number(m[2]);day=Number(m[3]);}
 else{
  m=raw.match(/^(\d{1,3})[\/-](\d{1,2})[\/-](\d{1,2})$/)||raw.match(/^(\d{1,3})年(\d{1,2})月(\d{1,2})日$/);
  if(!m)throw new Error('請輸入民國日期，例如 115/11/08。');
  y=Number(m[1]);month=Number(m[2]);day=Number(m[3]);
 }
 const g=y+1911,dt=new Date(Date.UTC(g,month-1,day));
 if(y<1||y>999||dt.getUTCFullYear()!==g||dt.getUTCMonth()!==month-1||dt.getUTCDate()!==day)throw new Error('日期格式不正確，請確認民國年月日。');
 return [String(y),String(month).padStart(2,'0'),String(day).padStart(2,'0')];
}
export function rocDate(value){
 const [y,m,d]=rocDateParts(value);return y+'年'+m+'月'+d+'日';
}
export function displayRocDate(value){
 if(!value)return '';
 try{return rocDateParts(value).join('/');}catch{return String(value);}
}
// Reuse the admin-maintained project list. Strip just the leading prefix,
// not later occurrences or any of the project's other wording.
export function approvalFundingOptions(projects){
 return [...new Set((Array.isArray(projects)?projects:[]).filter(p=>typeof p==='string').map(p=>p.trim().replace(/^諮商中心\s*[-－–—]\s*/, '').trim()).filter(Boolean))];
}
export function approvalTokens(data){
 const a={...blankApproval(),...data};
 const labels={date:'簽呈日期',activity:'活動名稱',endDate:'活動完成日期',amount:'經費總額',funding:'經費來源',number:'會辦單位編號'};
 for(const k of approvalFields)if(!String(a[k]??'').trim())throw new Error('核銷簽呈紙：請填寫'+labels[k]+'。');
 if(!/^\d{1,10}$/.test(a.amount))throw new Error('核銷簽呈紙：經費總額請輸入 1 至 10 位整數。');
 return {...a,date:rocDate(a.date),endDate:rocDate(a.endDate),activity:'「'+String(a.activity).trim().replace(/^「|」$/g,'')+'」',amount:Number(a.amount).toLocaleString('en-US'),funding:String(a.funding).trim(),number:String(a.number).trim()};
}
export function renderApprovalXml(xml,data){
 const values=approvalTokens(data);
 // The subject uses 14pt 標楷體, but the inherited 958-twip indent
 // was sized for a 16pt label. Align every continuation to the
 // three full-width characters 「主旨：」 (3 * 14pt = 840 twips).
 const aligned=xml.replace(/<w:p(?=[\s>])[^>]*>[\s\S]*?<\/w:p>/g,p=>{
  if(!p.includes('{A_activity}')||!p.includes('主旨：'))return p;
  return p.replace(/<w:pPr>[\s\S]*?<\/w:pPr>/,pr=>{
   const ind='<w:ind w:left="840" w:hanging="840"/>';
   if(/<w:ind\b[^>]*\/>/.test(pr))return pr.replace(/<w:ind\b[^>]*\/>/,ind);
   const at=pr.search(/<w:rPr(?=[\s/>])|<\/w:pPr>/);
   return pr.slice(0,at)+ind+pr.slice(at);
  });
 });
 return aligned.replace(/\{A_([a-zA-Z]+)\}/g,(_,key)=>{
  if(!(key in values))throw new Error('簽呈紙版型欄位不存在：'+key);
  return escapeXml(values[key]);
 });
}
