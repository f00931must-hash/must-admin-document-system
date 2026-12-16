const test=require('node:test'),assert=require('node:assert/strict');
const amounts=[[36225,36225,36225],[1470,1470,1470],[16800,24188,16800],[35000,35000,35000],[2000,0,0],[15000,15000,15000],[3600,1400,1400],[42,0,0],[27450,27450,27450],[8255,9148,8144]];
test('three independent totals match original example, including self-funded amount',async()=>{
 const c=await import('../settlement-core.mjs'),rows=amounts.map(([budget,actual,reimbursed])=>({budget:String(budget),actual:String(actual),reimbursed:String(reimbursed)}));
 assert.deepEqual(c.settlementTotals(rows),{budget:145842,actual:149881,reimbursed:141489,own:8392,invalid:false});
 rows.pop();assert.equal(c.settlementTotals(rows).reimbursed,133345);
 assert.equal(c.settlementSummary(c.settlementTotals([{budget:'0',actual:'0',reimbursed:'0'}])),'補助款：0元\n自籌款：0元\n（自行吸收）');
 assert.equal(c.settlementAmount('1,234'),1234);assert.equal(c.settlementAmount('1,2'),null);assert.equal(c.settlementAmount('-1'),null);assert.equal(c.settlementAmount('1.5'),null);
});
test('native Word renders actual computed sums, rows and multiline notes; feedback remains external',async()=>{
 const c=await import('../settlement-core.mjs'),w=await import('../voucher-word.mjs');
 let s={...c.blankSettlement(),item:'學生輔導活動費',sumNote:'（自行吸收）\n歸還差額',rows:amounts.map(([budget,actual,reimbursed],i)=>({name:'項目'+i,description:'A & B\n第二行',budget:String(budget),actual:String(actual),reimbursed:String(reimbursed),note:''}))};
 const r={year:'115',activity:'活動',startDate:'115/11/07',endDate:'115/11/08'},a={funding:'測試計畫'};
 const p=c.settlementDocumentParts(s,r,a);
 assert.match(p.body,/145,842元/);assert.match(p.body,/149,881/);assert.match(p.body,/141,489/);assert.match(p.body,/自籌款：8,392元<\/w:t><w:br\/><w:t xml:space="preserve">（自行吸收）/);assert.equal((p.body.match(/自行吸收/g)||[]).length,1);assert.match(p.body,/歸還差額/);
 assert.match(p.body,/A &amp; B<\/w:t><w:br\/><w:t xml:space="preserve">第二行/);
 assert.equal((p.body.match(/<w:tr(?=[ >])/g)||[]).length,17);
 assert.doesNotMatch(p.body,/\{S_|野FUN|車費|Comic Sans/);
 assert.deepEqual(w.downloadableWordItems([{id:'feedback',status:'complete'},{id:'settlement',status:'complete'},{id:'attendance',status:'complete'}]).map(x=>x.id),['settlement']);
 s.rows[0].budget='abc';assert.throws(()=>c.settlementDocumentParts(s,r,a),/金額/);
});
