import {escapeXml} from './voucher-core.mjs?v=3';
import {rocDate,displayRocDate} from './approval-core.mjs?v=2';
export const reportFields=['year','activity','startDate','endDate','unit','person','location','count','purpose','process','review','outcome'];
export const fixedReportParticipants=Object.freeze(['1.資源教室學生及其協助同學','2.資源教室輔導人員']);
export const blankReport=()=>({...Object.fromEntries(reportFields.map(k=>[k,''])),unit:'健康與諮商中心\n資源教室',participants:fixedReportParticipants.join('\n')});
const labels={year:'年度',activity:'活動名稱',startDate:'活動開始日期',unit:'承辦單位',person:'承辦人',location:'活動地點',count:'人數',purpose:'活動目的',process:'活動過程',review:'活動檢討',outcome:'活動成效'};
function dateInfo(value){
 const date=rocDate(value),[y,m,d]=displayRocDate(value).split('/').map(Number);
 const time=Date.UTC(y+1911,m-1,d);
 return {time,label:date+'('+'日一二三四五六'[new Date(time).getUTCDay()]+')'};
}
function lines(value){return String(value??'').replace(/\r\n?/g,'\n').split('\n');}
export function reportTokens(data){
 const r={...blankReport(),...data};
 for(const [key,label] of Object.entries(labels))if(!String(r[key]??'').trim())throw new Error('成果報告書：請填寫'+label+'。');
 if(!/^\d{1,3}$/.test(r.year)||Number(r.year)<1)throw new Error('成果報告書：年度請輸入民國年。');
 if(!/^\d{1,6}$/.test(r.count)||Number(r.count)<1)throw new Error('成果報告書：人數請輸入正整數。');
 const start=dateInfo(r.startDate),end=r.endDate?dateInfo(r.endDate):start;
 if(end.time<start.time)throw new Error('成果報告書：結束日期不可早於開始日期。');
 const dates=start.time===end.time?[start.label]:[start.label+'至',end.label];
 const organizer=lines(r.unit.trim());organizer[organizer.length-1]+='-'+r.person.trim();
 return {year:r.year,activity:r.activity.trim(),dates,organizer,location:r.location.trim(),participants:[...fixedReportParticipants],headcount:'共計'+Number(r.count)+'人次',purpose:lines(r.purpose).map(x=>x.replace(/^\s*[一二三四五六七八九十百]+、\s*/,'')),process:lines(r.process),review:lines(r.review),outcome:lines(r.outcome)};
}
// Match the list marker's actual width instead of the source's oversized
// 1300-twip hanging indent. Plain headings/prose start at the cell edge.
function alignProcessParagraph(paragraph,line){
 const prefix=String(line).match(/^(?:[一二三四五六七八九十百]+、|[0-9]+[.、]|[（(][一二三四五六七八九十百0-9]+[）)])([ \u3000]*)/);
 const width=prefix?[...prefix[0]].reduce((n,c)=>n+(c.charCodeAt(0)<128?0.5:1),0):0;
 const twips=Math.round(width*240);
 return paragraph.replace(/<w:ind\b[^>]*\/>/,'<w:ind w:left="'+twips+'" w:hanging="'+twips+'"/>');
}
export function renderReportXml(xml,data){
 const values=reportTokens(data);let seq=0;
 return xml.replace(/<w:p(?=[\s>])[^>]*>[\s\S]*?<\/w:p>/g,p=>{
  const m=p.match(/\{R_([a-zA-Z]+)\}/);if(!m)return p;
  const value=values[m[1]];if(value===undefined)throw new Error('成果報告書版型欄位不完整。');
  const items=Array.isArray(value)?value:[value];
  return items.map((line,i)=>{
   let out=p.replace(m[0],escapeXml(line));
   if(m[1]==='process')out=alignProcessParagraph(out,line);
   // Each repeated paragraph receives a unique Word paragraph ID.
   if(i)out=out.replace(/w14:paraId="[^"]*"/g,()=> 'w14:paraId="'+(0x71000000+(++seq)).toString(16).toUpperCase()+'"');
   return out;
  }).join('');
 });
}
