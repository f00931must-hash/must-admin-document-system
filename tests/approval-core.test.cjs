const test=require('node:test'),assert=require('node:assert/strict');
const a={date:'2026-11-11',activity:'野FUN行動',endDate:'2026-11-08',amount:'143889',funding:'115年度教育部補助大專校院輔導身心障礙學生',number:'G20261207069'};
test('six approval fields, ROC dates, grouped amount and escaped user text',async()=>{
 const {renderApprovalXml,rocDate,approvalTokens}=await import('../approval-core.mjs');
 assert.equal(rocDate('2026-11-08'),'115年11月08日');assert.throws(()=>rocDate('2026-02-30'));
 assert.equal(approvalTokens(a).amount,'143,889');assert.equal(approvalTokens({...a,activity:'「野FUN行動」'}).activity,'「野FUN行動」');
 assert.match(renderApprovalXml('{A_activity} {A_number}',{...a,activity:'A&B'}),/「A&amp;B」 G20261207069/);
});
test('completed approval + voucher merge in checklist order, retaining separate sections',async()=>{
 const {createReimbursementWord}=await import('../voucher-word.mjs');
 const ap='<w:document><w:body><w:p><w:pPr></w:pPr><w:r><w:t>{A_activity}</w:t></w:r></w:p><w:sectPr><w:pgSz/></w:sectPr></w:body></w:document>';
 const v='<w:document><w:body><w:p><w:pPr><w:pStyle w:val="Normal"/></w:pPr><w:r><w:t>{V_number}</w:t></w:r></w:p><w:sectPr><w:type w:val="nextPage"/><w:pgSz/></w:sectPr></w:body></w:document>';
 class Zip {constructor(k){this.xml=k==='a'?ap:v;}file(_,val){if(val===undefined)return {asText:()=>this.xml};this.xml=val;}generate(){return this.xml;}}
 const checklist=[{id:'approval',status:'complete'},{id:'voucher',status:'complete'}],sheets=[{budget:'專案',project:'115年度甲',number:'ABC',amount:'10',purpose:''}];
 const r=createReimbursementWord(Zip,'v',checklist,sheets,'a',a);assert.ok(r.indexOf('野FUN')<r.indexOf('ABC'));assert.equal((r.match(/<w:sectPr>/g)||[]).length,2);assert.match(r,/ReimbursementVoucherNormal/);
 const reversed=createReimbursementWord(Zip,'v',checklist.reverse(),sheets,'a',a);assert.ok(reversed.indexOf('ABC')<reversed.indexOf('野FUN'));
});
test('ROC inputs and saved AD legacy values render identically; only leading center prefix removed',async()=>{
 const {rocDate,displayRocDate,approvalFundingOptions}=await import('../approval-core.mjs');
 assert.equal(rocDate('115/11/8'),'115年11月08日');
 assert.equal(rocDate('115年11月08日'),'115年11月08日');
 assert.equal(displayRocDate('2026-11-08'),'115/11/08');
 assert.throws(()=>rocDate('115/2/29'));
 assert.equal(rocDate('113/2/29'),'113年02月29日');
 assert.deepEqual(approvalFundingOptions(['諮商中心-甲','諮商中心－乙','甲','其他計畫','諮商中心-甲-諮商中心-乙']),['甲','乙','其他計畫','甲-諮商中心-乙']);
});

test('approval subject continuation matches three 14pt characters without changing other paragraphs',async()=>{
 const {renderApprovalXml}=await import('../approval-core.mjs');
 const input='<w:p><w:pPr><w:pStyle w:val="af3"/><w:rPr/></w:pPr><w:r><w:t>主旨：</w:t></w:r><w:r><w:t>擬核銷{A_activity}</w:t></w:r></w:p><w:p><w:pPr><w:ind w:left="958" w:hanging="958"/></w:pPr><w:r><w:t>其他</w:t></w:r></w:p>';
 const output=renderApprovalXml(input,{...a,activity:'長活動名稱測試'.repeat(6)});
 assert.match(output,/<w:ind w:left="840" w:hanging="840"\/><w:rPr\/>/);assert.match(output,/<w:ind w:left="958" w:hanging="958"\/>/);assert.equal((output.match(/<w:p>/g)||[]).length,2);
});
