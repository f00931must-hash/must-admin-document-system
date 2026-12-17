const test=require('node:test'),assert=require('node:assert/strict');
const data={year:'115',activity:'野FUN行動',startDate:'115/11/07',endDate:'115/11/08',unit:'健康與諮商中心\n資源教室',person:'老師',location:'營地',participants:'學生\n輔導人員',count:'30',purpose:'一、目的甲\n目的乙',process:'第一天\n一、集合',review:'一、檢討',outcome:'一、成效'};
test('report uses ROC dates + actual weekdays, supports single day, and preserves multiple paragraphs',async()=>{
 const {reportTokens,renderReportXml}=await import('../report-core.mjs');const t=reportTokens(data);
 assert.deepEqual(t.dates,['115年11月07日(六)至','115年11月08日(日)']);
 assert.deepEqual(reportTokens({...data,endDate:''}).dates,['115年11月07日(六)']);
 assert.deepEqual(t.organizer,['健康與諮商中心','資源教室-老師']);assert.deepEqual(t.purpose,['目的甲','目的乙']);
 assert.throws(()=>reportTokens({...data,endDate:'115/11/06'}),/不可早於/);
 assert.match(renderReportXml('<w:p><w:r><w:t>{R_activity}</w:t></w:r></w:p>',{...data,activity:'&活動'}),/&amp;活動/);
 const x=renderReportXml('<w:p w14:paraId="12345678"><w:r><w:t>{R_process}</w:t></w:r></w:p>',data);assert.equal((x.match(/<w:p /g)||[]).length,2);assert.match(x,/一、<\/w:t><w:tab\/><w:t[^>]*>第一天.*二、<\/w:t><w:tab\/><w:t[^>]*>集合/);
});
test('report is exportable only when marked complete',async()=>{
 const {downloadableWordItems}=await import('../voucher-word.mjs');
 assert.deepEqual(downloadableWordItems([{id:'report',status:'notRequired'},{id:'voucher',status:'complete'}]).map(x=>x.id),['voucher']);
 assert.deepEqual(downloadableWordItems([{id:'report',status:'complete'},{id:'approval',status:'complete'}]).map(x=>x.id),['report','approval']);
});
test('participants are fixed in new forms and exported Word, regardless of old values',async()=>{
 const {reportFields,blankReport,reportTokens,renderReportXml}=await import('../report-core.mjs');
 const expected=['1.資源教室學生及其協助同學','2.資源教室輔導人員'];
 assert.ok(!reportFields.includes('participants'));assert.equal(blankReport().participants,expected.join('\n'));
 assert.deepEqual(reportTokens({...data,participants:''}).participants,expected);
 assert.deepEqual(reportTokens({...data,participants:'舊資料'}).participants,expected);
 const xml=renderReportXml('<w:p><w:r><w:t>{R_participants}</w:t></w:r></w:p>',data);
 assert.match(xml,/1\.<\/w:t><w:tab\/><w:t[^>]*>資源教室學生及其協助同學.*2\.<\/w:t><w:tab\/><w:t[^>]*>資源教室輔導人員/);
});
test('all report narrative fields restart numbering, skip blank lines and align wrapped text',async()=>{
 const {renderReportXml}=await import('../report-core.mjs');
 const p=k=>'<w:p><w:pPr><w:pStyle w:val="Reporta7"/><w:numPr><w:numId w:val="905"/></w:numPr><w:ind w:left="1300" w:hanging="1300"/></w:pPr><w:r><w:t>{R_'+k+'}</w:t></w:r></w:p>';
 const xml=renderReportXml(['purpose','process','review','outcome'].map(p).join(''),{...data,process:['第一天','一、活動集合','','二、 活動進行',...Array(8).fill('活動')].join('\n'),outcome:'4.72分'});
 assert.equal((xml.match(/<w:t>一、<\/w:t>/g)||[]).length,4);
 assert.match(xml,/<w:t>十一、<\/w:t><w:tab\/>/);
 assert.match(xml,/<w:tab w:val="left" w:pos="840"\/>.*?<w:ind w:left="840" w:hanging="840"\/>/);
 assert.match(xml,/<w:tab w:val="left" w:pos="600"\/>.*?<w:ind w:left="600" w:hanging="600"\/>/);
 assert.doesNotMatch(xml,/numPr|Reporta7|1300|一、活動集合|二、 活動進行/);
 assert.match(xml,/4\.72分/);
});
test('report font is explicitly 12pt 標楷體 for all runs and paragraph marks including the title',async()=>{
 const {renderReportXml}=await import('../report-core.mjs');
 const xml=renderReportXml('<w:p><w:pPr><w:rPr><w:sz w:val="36"/></w:rPr></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial"/><w:sz w:val="36"/><w:szCs w:val="28"/></w:rPr><w:t>標題</w:t></w:r><w:r><w:t>{R_activity}</w:t></w:r></w:p>',data);
 assert.doesNotMatch(xml,/Arial|w:val="36"|w:val="28"/);
 assert.equal((xml.match(/<w:sz w:val="24"\/>/g)||[]).length,3);
 assert.equal((xml.match(/w:eastAsia="標楷體"/g)||[]).length,3);
});
