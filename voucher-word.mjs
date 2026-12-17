import {settlementDocumentParts} from './settlement-core.mjs?v=2';
import {photoDocumentParts,addPhotoParts} from './photo-core.mjs?v=1';
import {renderReportXml} from './report-core.mjs?v=3';
import {renderApprovalXml} from './approval-core.mjs?v=2';
import {renderVoucherXml} from './voucher-core.mjs?v=6';

// Register a document ID only once its native Word generator and combined
// document integration are complete. Status alone does not make it exportable.
const wordIds=new Set(['approval','report','photos','settlement','voucher']);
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
const mimeType='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
function splitDocument(xml){
 const start=xml.indexOf('<w:body>')+8,end=xml.lastIndexOf('</w:body>'),sect=xml.lastIndexOf('<w:sectPr');
 if(start<8||sect<start||end<sect)throw new Error('Word 版型不完整。');
 return {prefix:xml.slice(0,start),body:xml.slice(start,sect),section:xml.slice(sect,end),suffix:xml.slice(end)};
}
function nextPageSection(section){
 if(section.includes('<w:type '))return section.replace(/<w:type w:val="[^"]*"\/>/,'<w:type w:val="nextPage"/>');
 return section.replace(/<w:pgSz\b/,'<w:type w:val="nextPage"/><w:pgSz');
}
// Attach a section break to the final real paragraph rather than inserting an
// extra empty page. Each template retains its own margins, grid and header.
function terminateSection(body,section){
 const last=[...body.matchAll(/<w:p(?=[\s>])/g)].at(-1);
 if(!last)throw new Error('Word 版型缺少結尾段落。');
 const pos=last.index,head=body.slice(0,pos),tail=body.slice(pos);
 const end=tail.indexOf('</w:pPr>');
 if(end>=0)return head+tail.slice(0,end)+nextPageSection(section)+tail.slice(end);
 return head+tail.replace(/^(<w:p(?:\s[^>]*)?>)/,'$1<w:pPr>'+nextPageSection(section)+'</w:pPr>');
}
function voucherSectionForMerge(section){
 const refs='<w:headerReference w:type="default" r:id="rIdReimbursementBlankHeader"/><w:footerReference w:type="default" r:id="rId9"/>';
 return section.replace(/^(<w:sectPr[^>]*>)/,'$1'+refs).replace(/<w:pgNumType\b[^>]*\/>/g,'');
}
export function createApprovalWord(PizZip,approvalTemplate,approval){
 const zip=new PizZip(approvalTemplate,{base64:true});
 zip.file('word/document.xml',renderApprovalXml(zip.file('word/document.xml').asText(),approval));
 return zip.generate({type:'blob',mimeType});
}
export function createReportWord(PizZip,reportTemplate,report){
 const zip=new PizZip(reportTemplate,{base64:true});
 zip.file('word/document.xml',renderReportXml(zip.file('word/document.xml').asText(),report));
 return zip.generate({type:'blob',mimeType});
}
function mergeReportParts(zip,rzip){
 const baseStyles=zip.file('word/styles.xml').asText(),reportStyles=rzip.file('word/styles.xml').asText();
 const styles=reportStyles.slice(reportStyles.search(/<w:style(?=[\s>])/),reportStyles.lastIndexOf('</w:styles>')).replace(/\s+w:default="[^"]*"/g,'');
 zip.file('word/styles.xml',baseStyles.replace('</w:styles>',styles+'</w:styles>'));
 const baseNum=zip.file('word/numbering.xml').asText(),reportNum=rzip.file('word/numbering.xml').asText();
 const abstract=reportNum.match(/<w:abstractNum(?=[\s>])[\s\S]*?<\/w:abstractNum>/)?.[0],num=reportNum.match(/<w:num(?=[\s>])[\s\S]*?<\/w:num>/)?.[0];
 if(!abstract||!num)throw new Error('成果報告書的項目編號版型不完整。');
 zip.file('word/numbering.xml',baseNum.replace(/<w:num(?=[\s>])/,abstract+'<w:num').replace('</w:numbering>',num+'</w:numbering>'));
}
export function createPhotosWord(PizZip,approvalTemplate,photos){
 const zip=new PizZip(approvalTemplate,{base64:true}),base=splitDocument(zip.file('word/document.xml').asText()),p=photoDocumentParts(photos);
 addPhotoParts(zip,p.items);zip.file('word/document.xml',base.prefix+p.body+p.section+base.suffix);
 return zip.generate({type:'blob',mimeType});
}
export function createSettlementWord(PizZip,approvalTemplate,settlement,report,approval){
 const zip=new PizZip(approvalTemplate,{base64:true}),base=splitDocument(zip.file('word/document.xml').asText()),p=settlementDocumentParts(settlement,report,approval);
 zip.file('word/document.xml',base.prefix+p.body+p.section+base.suffix);
 return zip.generate({type:'blob',mimeType});
}
export function createReimbursementWord(PizZip,template,checklist,sheets,approvalTemplate,approval,reportTemplate,report,photos,settlement){
 const items=downloadableWordItems(checklist);
 if(!items.length)throw new Error('目前沒有已完成且可由系統下載 Word 的文件。');
 const hasApproval=items.some(i=>i.id==='approval'),hasVoucher=items.some(i=>i.id==='voucher'),hasReport=items.some(i=>i.id==='report'),hasPhotos=items.some(i=>i.id==='photos'),hasSettlement=items.some(i=>i.id==='settlement');
 if(hasVoucher)validateVoucherSheets(sheets);
 if(items.length===1){
  if(hasApproval)return createApprovalWord(PizZip,approvalTemplate,approval);
  if(hasReport)return createReportWord(PizZip,reportTemplate,report);
  if(hasPhotos)return createPhotosWord(PizZip,approvalTemplate,photos);
  if(hasSettlement)return createSettlementWord(PizZip,approvalTemplate,settlement,report,approval);
  const zip=new PizZip(template,{base64:true});
  zip.file('word/document.xml',renderVoucherXml(zip.file('word/document.xml').asText(),sheets).replace(/<w:pgNumType\b[^>]*\/>/g,''));
  return zip.generate({type:'blob',mimeType});
 }
 const zip=new PizZip(approvalTemplate,{base64:true});
 const baseXml=zip.file('word/document.xml').asText(),base=splitDocument(baseXml),docsById={};
 if(hasApproval)docsById.approval=splitDocument(renderApprovalXml(baseXml,approval));
 if(hasReport){
  const rzip=new PizZip(reportTemplate,{base64:true});
  const r=splitDocument(renderReportXml(rzip.file('word/document.xml').asText(),report));r.section=voucherSectionForMerge(r.section).replace(/w:header="[^"]*"/,'w:header="0"').replace(/w:footer="[^"]*"/,'w:footer="0"');
  mergeReportParts(zip,rzip);docsById.report=r;
 }
 if(hasPhotos){const p=photoDocumentParts(photos);addPhotoParts(zip,p.items);docsById.photos=p;}
 if(hasSettlement)docsById.settlement=settlementDocumentParts(settlement,report,approval);
 if(hasVoucher){
  const vzip=new PizZip(template,{base64:true}),v=splitDocument(renderVoucherXml(vzip.file('word/document.xml').asText(),sheets));
  v.body=v.body.replace(/<w:pStyle w:val="Normal"\/>/g,'<w:pStyle w:val="ReimbursementVoucherNormal"/>').replace(/<wp:docPr id="(\d+)"/g,(_,id)=>'<wp:docPr id="'+(Number(id)+10000)+'"');
  v.section=voucherSectionForMerge(v.section);docsById.voucher=v;
 }
 const docs=items.map(i=>docsById[i.id]);
 const merged=base.prefix+docs.map((d,i)=>i===docs.length-1?d.body+d.section:terminateSection(d.body,d.section)).join('')+base.suffix;
 zip.file('word/document.xml',merged);
 return zip.generate({type:'blob',mimeType});
}
export function reimbursementFilename(title){
 const safe=String(title||'核銷資料').trim().replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,100)||'核銷資料';
 return safe+'_完整核銷資料.docx';
}
