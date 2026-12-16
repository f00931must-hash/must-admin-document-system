const test=require('node:test'),assert=require('node:assert/strict');
test('only complete system-generated documents print in saved SOP order',async()=>{
 const {printableItems,renderPrintPages}=await import('../voucher-print.mjs');
 const rows=[{id:'report',status:'complete'},{id:'voucher',status:'notRequired'},{id:'photos',status:'complete'},{id:'attendance',status:'pending'},{id:'settlement',status:'complete'}];
 assert.deepEqual(printableItems(rows),[]);
 rows[1].status='complete';
 assert.deepEqual(printableItems(rows).map(r=>r.id),['voucher']);
 const generators={settlement:async()=>['settlement-1'],voucher:async()=>['voucher-1','voucher-2'],attendance:async()=>['attendance']};
 assert.deepEqual(await renderPrintPages(printableItems(rows,generators),{},generators),['voucher-1','voucher-2','settlement-1']);
});
test('draw voucher uses formal money columns and rejects incomplete or overflowing text',async()=>{
 const {drawVoucher}=await import('../voucher-print.mjs');
 const writes=[];
 const ctx={drawImage(){},measureText(s){return {width:[...s].length*parseInt(this.font)}},fillText:(s,x,y)=>writes.push([s,x,y])};
 const v={budget:'專案',project:'計畫甲',number:'12345',amount:'25000',purpose:'用途測試'};
 drawVoucher(ctx,{},v);
 assert.deepEqual(writes.filter(w=>w[2]===275.45).map(w=>w[0]),['','','','$','2','5','0','0','0']);
 assert.throws(()=>drawVoucher(ctx,{}, {...v,amount:''}),/請填妥/);
 assert.throws(()=>drawVoucher(ctx,{}, {...v,purpose:'長'.repeat(150)}),/超出/);
});
