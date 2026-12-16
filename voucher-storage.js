// Use the existing adminDocuments workspace rules; no rule or student record changes.
import {getApp} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {getAuth} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import {getFirestore,collection,query,where,getDocs,getDoc,doc,addDoc,runTransaction,updateDoc,serverTimestamp} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
const db=getFirestore(getApp()),auth=getAuth(getApp());
const config=doc(db,'settings','adminAccess'),type='VOUCHER';
const norm=value=>String(value||'').trim().toLowerCase();
function check(session){
 if(!session||auth.currentUser?.uid!==session.uid||norm(auth.currentUser?.email)!==session.email)throw new Error('登入狀態已變更，請重新登入。');
}
export async function getVoucherSession(){
 const user=auth.currentUser;if(!user)return null;
 const email=norm(user.email),uid=user.uid;
 const snap=await getDoc(config),data=snap.data()||{},base=data.users?.[email];
 let access=base?.enabled===true?base:null;
 if(!access){const assistant=await getDoc(doc(db,'administrativeAssistants',email));const a=assistant.data();if(a?.enabled===true&&a.ownerEmail)access={...a,role:'assistant'};}
 const ownerEmail=access?.role==='assistant'?norm(access.ownerEmail):email;
 if(!access||!ownerEmail)throw new Error('沒有行政文書使用權限。');
 const personNames=[...new Set(Object.values(data.users||{}).filter(u=>u?.enabled===true&&['teacher','admin'].includes(u.role)&&typeof u.displayName==='string').map(u=>u.displayName.trim()).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-Hant'));
 const settlementItems=Array.isArray(data.voucherSettlementItems)?[...new Set(data.voucherSettlementItems.filter(v=>typeof v==='string').map(v=>v.trim()).filter(Boolean))]:['輔導學生活動費'];
 const session={settlementItems,email,uid,ownerEmail,personNames,isAdmin:base?.enabled===true&&base.role==='admin',projects:Array.isArray(data.voucherProjectNames)?data.voucherProjectNames.filter(p=>typeof p==='string'):[],sop:data.voucherChecklistTemplate||null};
 check(session);return session;
}
export async function readVoucherRecords(session){
 check(session);
 const snap=await getDocs(query(collection(db,'adminDocuments'),where('ownerEmail','==',session.ownerEmail)));
 check(session);return snap.docs.filter(d=>d.data().type===type).map(d=>({id:d.id,...d.data()}));
}
export async function readVoucherRecord(session,id){
 check(session);const snap=await getDoc(doc(db,'adminDocuments',id));check(session);const data=snap.data();
 if(!snap.exists()||data.type!==type||data.ownerEmail!==session.ownerEmail)throw new Error('找不到此核銷紀錄。');
 return {id:snap.id,...data};
}
export async function saveVoucherRecord(session,{id,revision,title,sheets,checklist,approval,report,photos,settlement}){
 check(session);
 const payload={title,sheets,updatedAt:serverTimestamp(),lastEditorUid:session.uid,lastEditorEmail:session.email};
 if(settlement&&typeof settlement==="object"&&!Array.isArray(settlement))payload.settlement=settlement;
 if(photos&&typeof photos==="object"&&!Array.isArray(photos))payload.photos=photos;
 if(report&&typeof report==="object"&&!Array.isArray(report))payload.report=report;
 if(approval&&typeof approval==="object"&&!Array.isArray(approval))payload.approval=approval;
 if(Array.isArray(checklist))payload.checklist=checklist;
 if((settlement||photos?.items?.some(v=>v.data))&&new TextEncoder().encode(JSON.stringify(payload)).length>900000)throw new Error("本筆核銷已超出安全儲存容量，請減少過長的文字或更換較小照片。");
 if(!id){
  const ref=await addDoc(collection(db,'adminDocuments'),{...payload,type,ownerEmail:session.ownerEmail,ownerUid:session.uid,createdByUid:session.uid,createdByEmail:session.email,createdAt:serverTimestamp(),revision:1});
  return {id:ref.id,revision:1};
 }
 const ref=doc(db,'adminDocuments',id);
 return runTransaction(db,async tx=>{
  check(session);const snap=await tx.get(ref),old=snap.data();
  if(!snap.exists()||old.type!==type||old.ownerEmail!==session.ownerEmail)throw new Error('此筆核銷不存在或無權限。');
  if((old.revision||0)!==revision)throw new Error('此筆核銷已在其他裝置更新。為避免覆蓋，請先保留本次內容後重新開啟。');
  tx.update(ref,{...payload,revision:revision+1});
  return {id,revision:revision+1};
 });
}
export async function saveVoucherProjects(session,projects){
 check(session);if(!session.isAdmin)throw new Error('僅管理員可以設定計畫名稱。');
 // Dedicated field only. Do not replace the permission map or any existing setting.
 await updateDoc(config,{voucherProjectNames:projects});
 check(session);
}

export async function saveVoucherSop(session,template){
 check(session);if(!session.isAdmin)throw new Error('僅管理員可以設定核銷 SOP。');
 // Dedicated field only; never replace existing settings or records.
 await updateDoc(config,{voucherChecklistTemplate:template});
 check(session);
}

export async function saveVoucherSettlementItems(session,items){
 check(session);if(!session.isAdmin)throw new Error('僅管理員可以設定經費結算項目。');
 if(!Array.isArray(items)||!items.length||items.length>200||items.some(v=>typeof v!=='string'||!v.trim()||v.length>100))throw new Error('請輸入 1 至 200 個項目，每項最多100字。');
 await updateDoc(config,{voucherSettlementItems:[...new Set(items.map(v=>v.trim()))]});check(session);
}
