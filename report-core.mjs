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
const listFields=new Set(['purpose','process','review','outcome']);
function lines(value){return String(value??'').replace(/\r\n?/g,'\n').split('\n');}
function listLines(value){
 return lines(value).map(line=>line.trim().replace(/^(?:[一二三四五六七八九十百千零〇兩]+、|[0-9]+(?:[.．](?![0-9])|、)|[（(][一二三四五六七八九十百千零〇兩0-9]+[）)])\s*/,'').trim()).filter(Boolean);
}
function chineseNumber(n){
 const digits='零一二三四五六七八九';
 if(n<10)return digits[n];
 if(n<20)return '十'+(n%10?digits[n%10]:'');
 if(n<100)return digits[Math.floor(n/10)]+'十'+(n%10?digits[n%10]:'');
 if(n<10000){
  const unit=n<1000?100:1000,rest=n%unit;
  return digits[Math.floor(n/unit)]+(unit===100?'百':'千')+(rest?(rest<unit/10?'零':'')+(rest>=10&&rest<20?'一':'')+chineseNumber(rest):'');
 }
 return String(n);
}
export function reportTokens(data){
 const r={...blankReport(),...data};
 for(const [key,label] of Object.entries(labels))if(!String(r[key]??'').trim())throw new Error('成果報告書：請填寫'+label+'。');
 if(!/^\d{1,3}$/.test(r.year)||Number(r.year)<1)throw new Error('成果報告書：年度請輸入民國年。');
 if(!/^\d{1,6}$/.test(r.count)||Number(r.count)<1)throw new Error('成果報告書：人數請輸入正整數。');
 const start=dateInfo(r.startDate),end=r.endDate?dateInfo(r.endDate):start;
 if(end.time<start.time)throw new Error('成果報告書：結束日期不可早於開始日期。');
 const dates=start.time===end.time?[start.label]:[start.label+'至',end.label];
 const organizer=lines(r.unit.trim());organizer[organizer.length-1]+='-'+r.person.trim();
 return {year:r.year,activity:r.activity.trim(),dates,organizer,location:r.location.trim(),participants:[...fixedReportParticipants],headcount:'共計'+Number(r.count)+'人次',purpose:listLines(r.purpose),process:listLines(r.process),review:listLines(r.review),outcome:listLines(r.outcome)};
}
// Explicit text markers and tabs work in both standalone and combined Word files,
// independently of the numbering definitions in the other financial documents.
const font='<w:rFonts w:ascii="標楷體" w:hAnsi="標楷體" w:eastAsia="標楷體" w:cs="標楷體" w:hint="eastAsia"/>';
const fontSize='<w:sz w:val="24"/><w:szCs w:val="24"/>';
function normalizeReportFont(xml){
 const rPr='<w:rPr>'+font+fontSize+'</w:rPr>';
 return xml.replace(/<w:rPr(?=[\s>])[^>]*>([\s\S]*?)<\/w:rPr>/g,(_,props)=>{
  const other=props.replace(/<w:(?:rFonts|sz|szCs|w|spacing)\b[^>]*\/>/g,'');
  return '<w:rPr>'+font+other+fontSize+'</w:rPr>';
 }).replace(/<w:rPr\s*\/>/g,rPr)
 .replace(/(<w:r(?=[\s>])[^>]*>)(?!<w:rPr(?=[\s/>]))/g,'$1'+rPr)
 .replace(/<w:pPr>([\s\S]*?)<\/w:pPr>/g,(_,props)=>'<w:pPr>'+props+(props.includes('<w:rPr')?'':rPr)+'</w:pPr>');
}
function numberedParagraph(paragraph,width){
 // Use an explicit tab stop and a hanging indent at the same position.
 // Disable character grid snapping so Word uses those precise twip positions.
 const tabs='<w:tabs><w:tab w:val="left" w:pos="'+width+'"/></w:tabs>';
 const ind='<w:ind w:left="'+width+'" w:hanging="'+width+'"/>';
 const old=paragraph.match(/<w:pPr>([\s\S]*?)<\/w:pPr>/);
 const props=old?.[1]??'';
 const spacing=props.match(/<w:spacing\b[^>]*\/>/)?.[0]??'';
 const rPr=props.match(/<w:rPr>[\s\S]*?<\/w:rPr>/)?.[0]??'';
 const pr='<w:pPr><w:pStyle w:val="Reporta"/>'+tabs+'<w:snapToGrid w:val="0"/>'+spacing+ind+'<w:jc w:val="both"/>'+rPr+'</w:pPr>';
 return (old?paragraph.replace(old[0],pr):paragraph.replace(/^(<w:p(?=[\s>])[^>]*>)/,'$1'+pr));
}
export function renderReportXml(xml,data){
 const values=reportTokens(data);let seq=0;
 return normalizeReportFont(xml.replace(/<w:p(?=[\s>])[^>]*>[\s\S]*?<\/w:p>/g,p=>{
  const m=p.match(/\{R_([a-zA-Z]+)\}/);if(!m)return p;
  const value=values[m[1]];if(value===undefined)throw new Error('成果報告書版型欄位不完整。');
  const items=Array.isArray(value)?value:[value];
  if(!items.length)throw new Error('成果報告書：請填寫'+labels[m[1]]+'。');
  return items.map((line,i)=>{
   let out;
   if(listFields.has(m[1])){
    const marker=chineseNumber(i+1)+'、';
    out=numberedParagraph(p,marker.length*240+120)
     .replace(m[0],()=>escapeXml(marker)+'</w:t><w:tab/><w:t xml:space="preserve">'+escapeXml(line));
   }else if(m[1]==='participants'){
    const marker=line.slice(0,2);
    out=numberedParagraph(p,360)
     .replace(m[0],()=>escapeXml(marker)+'</w:t><w:tab/><w:t xml:space="preserve">'+escapeXml(line.slice(2)));
   }else out=p.replace(m[0],()=>escapeXml(line));
   // Each repeated paragraph receives a unique Word paragraph ID.
   if(i)out=out.replace(/w14:paraId="[^"]*"/g,()=> 'w14:paraId="'+(0x71000000+(++seq)).toString(16).toUpperCase()+'"');
   return out;
  }).join('');
 }));
}
