const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const raw=fs.readFileSync(require('node:path').join(__dirname,'../voucher-storage.js'),'utf8');
function harness(role='teacher'){
 const auth={currentUser:{uid:'uid-1',email:'me@example.com'}}, writes=[],state={settings:{users:{'me@example.com':{enabled:true,role}},voucherProjectNames:['甲']},docs:{other:{type:'ISP',ownerEmail:'me@example.com',ownerUid:'uid-1'},voucher:{type:'VOUCHER',ownerEmail:'me@example.com',ownerUid:'uid-1',revision:3,title:'old'}}};
 const snap=(data,id)=>({id,data:()=>data,exists:()=>!!data});
 const ctx={TextEncoder,getApp:()=>({}),getAuth:()=>auth,getFirestore:()=>({}),doc:(_,collection,key)=>({collection,key}),collection:(_,c)=>c,query:(c,w)=>({c,w}),where:(...args)=>args, getDoc:async r=>snap(r.collection==='settings'?state.settings:state.docs[r.key],r.key),getDocs:async()=>({docs:Object.entries(state.docs).map(([k,v])=>snap(v,k))}),serverTimestamp:()=>0,
 addDoc:async(c,data)=>{writes.push(['add',c,data]);return {id:'new'}},updateDoc:async(ref,payload)=>writes.push(['update',ref,payload]),
 runTransaction:async(_,fn)=>fn({get:async r=>snap(state.docs[r.key],r.key),update:(r,p)=>writes.push(['tx',r,p])})};
 const source=raw.replace(/^import .*;$/gm,'').replace(/export async function/g,'async function')+'\nthis.api={getVoucherSession,readVoucherRecords,readVoucherRecord,saveVoucherRecord,saveVoucherProjects,saveVoucherSop,saveVoucherSettlementItems}';
 vm.runInNewContext(source,ctx);return {api:ctx.api,writes,state,auth};
}
test('only voucher records are listed, existing ISP never updated',async()=>{const h=harness(),s=await h.api.getVoucherSession();const records=await h.api.readVoucherRecords(s);assert.equal(records.length,1);assert.equal(records[0].id,'voucher');await assert.rejects(h.api.saveVoucherRecord(s,{id:'other',revision:0,title:'unsafe',sheets:[]}));assert.equal(h.writes.length,0);});
test('new record belongs to current teacher and update is revision-guarded',async()=>{const h=harness(),s=await h.api.getVoucherSession();const c=await h.api.saveVoucherRecord(s,{title:'one',sheets:[{amount:'500'}]});assert.equal(c.id,'new');assert.equal(h.writes[0][2].ownerEmail,'me@example.com');assert.equal(h.writes[0][2].ownerUid,'uid-1');assert.equal(h.writes[0][2].type,'VOUCHER');await assert.rejects(h.api.saveVoucherRecord(s,{id:'voucher',revision:2,title:'stale',sheets:[]}));const result=await h.api.saveVoucherRecord(s,{id:'voucher',revision:3,title:'updated',sheets:[]});assert.equal(result.revision,4);assert.equal(h.writes.length,2);assert.equal(h.writes[1][2].ownerEmail,undefined);});
test('admin only project update, scoped to a single settings field',async()=>{const teacher=harness(),s=await teacher.api.getVoucherSession();await assert.rejects(teacher.api.saveVoucherProjects(s,['乙']));assert.equal(teacher.writes.length,0);const admin=harness('admin'),a=await admin.api.getVoucherSession();await admin.api.saveVoucherProjects(a,['乙']);assert.equal(JSON.stringify(admin.writes[0][2]),JSON.stringify({voucherProjectNames:['乙']}));});
test('account changes stop writes',async()=>{const h=harness(),s=await h.api.getVoucherSession();h.auth.currentUser={email:'other@example.com',uid:'different'};await assert.rejects(h.api.saveVoucherRecord(s,{title:'bad',sheets:[]}));assert.equal(h.writes.length,0);});

test('checklist persists within the case and not in other documents',async()=>{const h=harness(),s=await h.api.getVoucherSession();const checklist=[{id:'approval',label:'核銷簽呈紙',status:'complete',note:''}];await h.api.saveVoucherRecord(s,{id:'voucher',revision:3,title:'same',sheets:[],checklist});assert.deepEqual(h.writes[0][2].checklist,checklist);assert.equal(h.writes[0][1].key,'voucher');assert.equal(h.writes[0][2].type,undefined);});
test('SOP settings admin only and update does not touch permission map',async()=>{const teacher=harness(),s=await teacher.api.getVoucherSession();await assert.rejects(teacher.api.saveVoucherSop(s,[]));assert.equal(teacher.writes.length,0);const admin=harness('admin'),a=await admin.api.getVoucherSession();const template=[{id:'approval',label:'核銷簽呈紙'}];await admin.api.saveVoucherSop(a,template);assert.equal(JSON.stringify(admin.writes[0][2]),JSON.stringify({voucherChecklistTemplate:template}));});
test('report staff choices use enabled teachers and admin display names only',async()=>{
 const h=harness();Object.assign(h.state.settings.users,{
  'me@example.com':{enabled:true,role:'teacher',displayName:'甲老師'},
  'admin@example.com':{enabled:true,role:'admin',displayName:'乙老師'},
  'assistant@example.com':{enabled:true,role:'assistant',displayName:'小幫手'},
  'inactive@example.com':{enabled:false,role:'teacher',displayName:'停用老師'},
  'blank@example.com':{enabled:true,role:'teacher'}
 });
 const s=await h.api.getVoucherSession();assert.deepEqual(Array.from(s.personNames).sort(),['甲老師','乙老師'].sort());assert.equal(h.writes.length,0);
});

test('settlement items default and admin-only update preserve every other setting',async()=>{
 const h=harness(),s=await h.api.getVoucherSession();
 assert.deepEqual(Array.from(s.settlementItems),['輔導學生活動費']);
 await assert.rejects(h.api.saveVoucherSettlementItems(s,['甲']));assert.equal(h.writes.length,0);
 const admin=harness('admin'),a=await admin.api.getVoucherSession();
 await admin.api.saveVoucherSettlementItems(a,['輔導學生活動費','教耗材費','教耗材費']);
 assert.deepEqual(JSON.parse(JSON.stringify(admin.writes[0][2])),{voucherSettlementItems:['輔導學生活動費','教耗材費']});
 assert.equal(admin.writes[0][1].key,'adminAccess');
 await assert.rejects(admin.api.saveVoucherSettlementItems(a,[]));
 admin.state.settings.voucherSettlementItems=['甲','乙'];
 const fresh=await admin.api.getVoucherSession();assert.deepEqual(Array.from(fresh.settlementItems),['甲','乙']);
});
