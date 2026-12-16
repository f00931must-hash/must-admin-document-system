import {escapeXml} from './voucher-core.mjs?v=3';
import {rocDate,displayRocDate} from './approval-core.mjs?v=2';
import {settlementTemplate} from './settlement-template.mjs?v=1';
export const settlementFields=['year','activity','startDate','endDate','funding','item','number','sumNote'];
export const settlementRowFields=['name','description','budget','actual','reimbursed','note'];
export const settlementMoneyFields=['budget','actual','reimbursed'];
export const blankSettlementRow=()=>Object.fromEntries(settlementRowFields.map(k=>[k,'']));
export const blankSettlement=()=>({...Object.fromEntries(settlementFields.map(k=>[k,''])),rows:[blankSettlementRow()]});
export function normalizeSettlement(data){
 const out=blankSettlement();
 for(const k of settlementFields)if(typeof data?.[k]==='string')out[k]=data[k];
 if(Array.isArray(data?.rows)&&data.rows.length)out.rows=data.rows.map(r=>Object.fromEntries(settlementRowFields.map(k=>[k,String(r?.[k]??'')])));
 return out;
}
export function effectiveSettlement(data,report={},approval={}){
 const s=normalizeSettlement(data);
 for(const k of ['year','activity','startDate','endDate'])if(!s[k])s[k]=String(report?.[k]||'');
 if(!s.activity)s.activity=String(approval?.activity||'');
 if(!s.year&&s.startDate)s.year=displayRocDate(s.startDate).split('/')[0];
 if(!s.funding)s.funding=String(approval?.funding||'');
 return s;
}
export const formatSettlementMoney=n=>Number(n).toLocaleString('en-US');
export function settlementAmount(value){
 const s=String(value??'').trim();
 if(!s)return 0;
 if(!/^(?:\d{1,9}|\d{1,3}(?:,\d{3}){1,2})$/.test(s))return null;
 return Number(s.replace(/,/g,''));
}
export function settlementTotals(rows){
 const total={budget:0,actual:0,reimbursed:0,invalid:false};
 for(const row of rows){for(const k of settlementMoneyFields){const a=settlementAmount(row[k]);if(a===null)total.invalid=true;else total[k]+=a;}}
 return {...total,own:total.actual-total.reimbursed};
}
export function settlementSummary(t){
 if(t.invalid)return '';
 return '補助款：'+formatSettlementMoney(t.reimbursed)+'元\n自籌款：'+formatSettlementMoney(t.own)+'元\n（自行吸收）';
}
function tokenized(xml,values){
 return xml.replace(/\{S_([a-zA-Z]+)\}/g,(_,k)=>{
  if(!(k in values))throw new Error('經費結算表版型欄位不完整。');
  return escapeXml(String(values[k]??'')).replace(/\r\n?|\n/g,'</w:t><w:br/><w:t xml:space="preserve">');
 });
}
export function settlementDocumentParts(data,report,approval){
 const s=effectiveSettlement(data,report,approval),t=settlementTotals(s.rows);
 for(const [k,label] of Object.entries({year:'年度',activity:'活動名稱',startDate:'活動日期',funding:'經費來源',item:'項目'}))if(!s[k].trim())throw new Error('經費結算表：請填寫'+label+'。');
 if(!/^\d{1,3}$/.test(s.year)||Number(s.year)<1)throw new Error('經費結算表：年度請使用民國年。');
 const start=rocDate(s.startDate),end=s.endDate?rocDate(s.endDate):start;
 const d=value=>displayRocDate(value).split('/').map(Number).reduce((n,v)=>n*100+v,0);
 if(d(s.endDate||s.startDate)<d(s.startDate))throw new Error('經費結算表：結束日期不可早於開始日期。');
 if(t.invalid)throw new Error('經費結算表：金額請填寫非負整數（最多9位）。');
 const rows=s.rows.filter(r=>settlementRowFields.some(k=>r[k].trim()));
 if(!rows.length)throw new Error('經費結算表：請至少新增一筆明細。');
 for(const [i,r] of rows.entries()){if(!r.name.trim()||settlementMoneyFields.some(k=>!r[k].trim()))throw new Error('經費結算表第 '+(i+1)+' 筆：請填寫項目以及三欄金額，沒有支出請填 0。');}
 const totals={budgetTotal:formatSettlementMoney(t.budget),actualTotal:formatSettlementMoney(t.actual),reimbursedTotal:formatSettlementMoney(t.reimbursed)};
 const extraNote=s.sumNote.split(/\r?\n/).filter(line=>!/^[(（]\s*自行吸收\s*[)）]$/.test(line.trim())).join('\n').trim();
 const vals={...s,...totals,dates:start===end?start:start+' 至\n'+end,sumNote:settlementSummary(t)+(extraNote?'\n'+extraNote:'')};
 const rowXml=rows.map((r,i)=>tokenized(settlementTemplate.row,{...r,index:i+1,...Object.fromEntries(settlementMoneyFields.map(k=>[k,formatSettlementMoney(settlementAmount(r[k]))]))})).join('');
 return {body:tokenized(settlementTemplate.before,vals)+rowXml+tokenized(settlementTemplate.after,vals),section:settlementTemplate.section};
}
