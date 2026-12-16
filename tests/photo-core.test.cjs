const test=require('node:test'),assert=require('node:assert/strict');
test('four photos required; two tables, 4 drawing references; fit maintains aspect ratio',async()=>{
 const {blankPhotos,photoExtent,photoDocumentParts,validatePhotos,addPhotoParts}=await import('../photo-core.mjs');
 const p={...blankPhotos(),year:'115',semester:'1',activity:'野FUN行動'};
 assert.throws(()=>validatePhotos(p),/第 1 張/);
 p.items=p.items.map((v,i)=>({data:'/9j/TEST',width:i%2?900:1600,height:i%2?1600:900,caption:'項目'+i}));
 const q=photoDocumentParts(p);assert.equal((q.body.match(/<w:tbl>/g)||[]).length,2);
 assert.equal((q.body.match(/<wp:inline /g)||[]).length,4);assert.equal((q.body.match(/<w:pageBreakBefore\/>/g)||[]).length,1);
 const {cx,cy}=photoExtent(1600,900);assert.ok(Math.abs(cx/cy-1600/900)<1e-6);
 const files={'word/_rels/document.xml.rels':'<Relationships></Relationships>','[Content_Types].xml':'<Types></Types>'};
 const zip={file:(n,v)=>v===undefined?{asText:()=>files[n]}:files[n]=v};
 addPhotoParts(zip,p.items);assert.equal(Object.keys(files).filter(n=>n.endsWith('.jpg')).length,4);assert.match(files['word/_rels/document.xml.rels'],/rIdReimbursementPhoto4/);
});
test('checklist-only attendance stays excluded',async()=>{
 const {downloadableWordItems}=await import('../voucher-word.mjs');
 assert.deepEqual(downloadableWordItems([{id:'attendance',status:'complete'},{id:'photos',status:'complete'}]).map(i=>i.id),['photos']);
});
