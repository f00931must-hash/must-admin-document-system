import {escapeXml} from './voucher-core.mjs?v=3';
export const approvalFields=['date','activity','endDate','amount','funding','number'];
export const blankApproval=()=>Object.fromEntries(approvalFields.map(k=>[k,'']));
export function rocDate(value){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(value))throw new Error('日期格式不正確。');
 const [y,m,d]=value.split('-').map(Number),dt=new Date(Date.UTC(y,m-1,d));
 if(y<1912||dt.getUTCFullYear()!==y||dt.getUTCMonth()!==m-1||dt.getUTCDate()!==d)throw new Error('日期格式不正確。');
 return (y-1911)+'年'+String(m).padStart(2,'0')+'月'+String(d).padStart(2,'0')+'日';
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
 return xml.replace(/\{A_([a-zA-Z]+)\}/g,(_,key)=>{
  if(!(key in values))throw new Error('簽呈紙版型欄位不存在：'+key);
  return escapeXml(values[key]);
 });
}
