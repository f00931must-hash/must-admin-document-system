const test=require('node:test'),assert=require('node:assert/strict');
test('case Word downloads only completed integrated document types',async()=>{
 const {downloadableWordItems}=await import('../voucher-word.mjs');
 const rows=[{id:'report',status:'pending'},{id:'voucher',status:'notRequired'},{id:'photos',status:'pending'}];
 assert.equal(downloadableWordItems(rows).length,0);
 rows[1].status='complete';assert.deepEqual(downloadableWordItems(rows).map(r=>r.id),['voucher']);
 rows[1].status='pending';assert.equal(downloadableWordItems(rows).length,0);
});
test('one native Word package contains all voucher sheets in order, with no page numbers',async()=>{
 const {createReimbursementWord,reimbursementFilename}=await import('../voucher-word.mjs');
 const xml='<w:document><w:body><w:p><w:r><w:t>{V_number}：{V_amount}</w:t></w:r></w:p><w:sectPr><w:pgNumType w:fmt="decimal"/></w:sectPr></w:body></w:document>';
 let calls=0;
 class FakeZip {
  file(name,value){assert.equal(name,'word/document.xml');if(value===undefined)return {asText:()=>xml};this.rendered=value;}
  generate(options){calls++;assert.equal(options.mimeType,'application/vnd.openxmlformats-officedocument.wordprocessingml.document');return this.rendered;}
 }
 const checklist=[{id:'approval',status:'pending'},{id:'voucher',status:'complete'},{id:'insurance',status:'notRequired'}];
 const sheets=['001','002','003'].map((number,i)=>({number,budget:'專案',project:'115年度活動',amount:String((i+1)*100),purpose:'測試'}));
 const result=createReimbursementWord(FakeZip,'template',checklist,sheets);
 assert.equal(calls,1);assert.match(result,/001：\$100.*002：\$200.*003：\$300/);
 assert.equal((result.match(/w:type="page"/g)||[]).length,2);assert.doesNotMatch(result,/pgNumType|instrText|fldSimple/);
 assert.equal(reimbursementFilename('野FUN／行動'),'野FUN／行動_完整核銷資料.docx');
 assert.throws(()=>createReimbursementWord(FakeZip,'template',checklist,[...sheets,{...sheets[0],amount:''}]),/第 4 張/);
});

test('external SOP entries 08 to 11 are excluded from Word',async()=>{const {downloadableWordItems}=await import('../voucher-word.mjs');const rows=['purchase','budget','plan','insurance'].map(id=>({id,status:'complete'}));assert.deepEqual(downloadableWordItems(rows),[]);});
