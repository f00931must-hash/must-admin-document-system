import {renderVoucherXml} from './voucher-core.mjs?v=3';

// Register a document ID only once its native Word generator and combined
// document integration are complete. Status alone does not make it exportable.
const wordIds=new Set(['voucher']);
export function downloadableWordItems(checklist){
 return checklist.filter(item=>item.status==='complete'&&wordIds.has(item.id));
}
export function validateVoucherSheets(sheets){
 if(!Array.isArray(sheets)||!sheets.length)throw new Error('尚未製作黏貼憑證。');
 for(let i=0;i<sheets.length;i++){
  const v=sheets[i],bad=!v.budget?'預算類別':!v.project?'計畫名稱':!v.amount||!/^[0-9]{1,8}$/.test(v.amount)?'金額':'';
  if(bad)throw new Error('黏貼憑證第 '+(i+1)+' 張：請確認'+bad+'。');
 }
}
// Use the official template's actual Word tables, formatting and section.
// The current template has no PAGE fields or numbered headers/footers.
export function createReimbursementWord(PizZip,template,checklist,sheets){
 const items=downloadableWordItems(checklist);
 if(!items.length)throw new Error('目前沒有已完成且可由系統下載 Word 的文件。');
 // Only voucher is integrated at present; all sheets belong to one document.
 // Future document types must be merged as native OOXML in saved checklist
 // order, including styles and relationships, before enabling their IDs.
 validateVoucherSheets(sheets);
 const zip=new PizZip(template,{base64:true});
 const xml=zip.file('word/document.xml').asText();
 const rendered=renderVoucherXml(xml,sheets).replace(/<w:pgNumType\b[^>]*\/>/g,'');
 zip.file('word/document.xml',rendered);
 return zip.generate({type:'blob',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'});
}
export function reimbursementFilename(title){
 const safe=String(title||'核銷資料').trim().replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,100)||'核銷資料';
 return safe+'_完整核銷資料.docx';
}
