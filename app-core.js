import {isFailingGrade,styleFailingGradeCells} from './grade-failing-style.mjs?v=1';
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut as firebaseSignOut, onAuthStateChanged , signInWithCustomToken, setPersistence, browserLocalPersistence } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { getFirestore, collection, addDoc, updateDoc, deleteDoc, doc, query, where, getDoc, getDocs, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import { firebaseConfig } from "./firebase-config.js";
const app=initializeApp(firebaseConfig),auth=getAuth(app),db=getFirestore(app),provider=new GoogleAuthProvider();

// Optional helper sign-in bridge; the original Google path remains available.
let helperSession={logout:()=>firebaseSignOut(auth),beforeGoogleLogin:async()=>{}};
const signOut=selectedAuth=>selectedAuth===auth?helperSession.logout():firebaseSignOut(selectedAuth);
try{
  const module=await Promise.race([import("https://f00931must-hash.github.io/must-resource-center/helper-accounts/child-session.mjs?v=20261231-nas1"),new Promise((_,reject)=>setTimeout(()=>reject(new Error("optional-helper-bridge-timeout")),3000))]);
  helperSession=await module.prepareHelperSession({auth,system:"administrativeDocuments",signInWithCustomToken,signOut:firebaseSignOut,setPersistence,browserLocalPersistence});
}catch{/* Optional bridge failure does not interrupt existing Google login. */}
async function helperGooglePopup(...args){await helperSession.beforeGoogleLogin();return signInWithPopup(...args)}

const $=id=>document.getElementById(id);let currentUser=null,currentAccess=null;let ispManualSubmitting=false;
const ISP_AI_ENDPOINT="https://must-isp-ai-697793258377.asia-east1.run.app/ai/isp-summary";
function normalizedEmail(value){return String(value||'').trim().toLowerCase();}
function workspaceOwnerEmail(){return currentAccess?.role==='assistant'?normalizedEmail(currentAccess.ownerEmail):normalizedEmail(currentAccess?.email||currentUser?.email);}
function showPage(id){document.querySelectorAll('.page').forEach(x=>x.classList.add('hidden'));$(id).classList.remove('hidden');window.scrollTo({top:0,behavior:'smooth'});}function esc(v){return String(v??'').replace(/[&<>"']/g,s=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[s]));}
function serializeForm(f){const data={};for(const el of f.elements){if(!el.name||el.type==='submit'||el.type==='button')continue;if(el.type==='checkbox'){if(!data[el.name])data[el.name]=[];if(el.checked)data[el.name].push(el.value);}else if(el.type==='radio'){if(el.checked)data[el.name]=el.value;else if(!(el.name in data))data[el.name]='';}else data[el.name]=el.value;}return data;}
function formData(){return serializeForm($("ispForm"));}
function clearForm(){$("ispForm").reset();$("docId").value='';setTimeout(()=>window.__newbornTeacherSummary?.clear?.(),0);}
function fillForm(data){clearForm();$("docId").value=data.id||'';for(const el of $("ispForm").elements){if(!el.name)continue;const v=data.form?.[el.name];if(el.type==='checkbox')el.checked=Array.isArray(v)?v.includes(el.value):v===el.value;else if(el.type==='radio')el.checked=v===el.value;else if(v!==undefined)el.value=el.matches('[data-roc-date]')?rocInputDate(v):v??'';}setTimeout(()=>window.__newbornTeacherSummary?.load?.(data.teacherSummary||null),0);}
async function openNewIspEditor(){const ok=await (window.__ispAutosave?.flush?.("new")??true);if(ok===false)return;clearForm();window.__ispAutosave?.reset?.();showPage('ispEditor');}
$("loginBtn").onclick=async()=>{await auth.authStateReady();if(!auth.currentUser)await helperGooglePopup(auth,provider);};$("logoutBtn").onclick=()=>signOut(auth);$("newIspBtn").onclick=openNewIspEditor;if($("newIspListBtn"))$("newIspListBtn").onclick=openNewIspEditor;$("backBtn").onclick=async()=>{const ok=await (window.__ispAutosave?.flush?.("back")??true);if(ok===false)return;window.__ispAutosave?.reset?.();showPage('home')};
document.querySelectorAll('.nav[data-view]').forEach(btn=>btn.onclick=async()=>{
  document.querySelectorAll('.nav').forEach(x=>x.classList.remove('active'));
  btn.classList.add('active');
  const view=btn.dataset.view;
  if(view==='semesterIsp'){
    const list=$("semesterIspList");
    if(list)list.innerHTML='<div class="doc-item semester-list-loading">學期 ISP 資料載入中…</div>';
    showPage(view);
    await loadSemesterIspDocs();
    return;
  }
  showPage(view);
  if(view==='mine')await loadDocs();
});
$("ispForm").onsubmit=async e=>{
  e.preventDefault();
  if(!currentUser||!currentAccess||ispManualSubmitting)return;
  ispManualSubmitting=true;
  const submitButton=e.currentTarget.querySelector('button[type="submit"]');
  const originalSubmitText=submitButton?.textContent||"";
  if(submitButton){submitButton.disabled=true;submitButton.textContent="儲存中…";}
  try{
    const ready=await (window.__ispAutosave?.prepareManual?.()??true);
    if(!ready){alert('目前儲存尚未完成，請確認網路後再試。');return;}
    const form=formData(),ownerEmail=workspaceOwnerEmail();
    const teacherSummary=window.__newbornTeacherSummary?.getData?.()||null;
    const common={ownerEmail,type:'ISP',studentName:(form.studentName||'').trim(),studentId:(form.studentId||'').trim(),form,teacherSummary,updatedAt:serverTimestamp(),lastEditorUid:currentUser.uid,lastEditorEmail:normalizedEmail(currentUser.email)};
    const id=$("docId").value;
    document.dispatchEvent(new CustomEvent("isp:manual-save-start"));
    if(id)await updateDoc(doc(db,'adminDocuments',id),common);
    else{
      const payload={...common,ownerUid:currentUser.uid,createdByUid:currentUser.uid,createdByEmail:normalizedEmail(currentUser.email),createdAt:serverTimestamp()};
      const ref=await addDoc(collection(db,'adminDocuments'),payload);
      $("docId").value=ref.id;
    }
    window.__adminDocumentsCache?.invalidate?.(ownerEmail);
    document.dispatchEvent(new CustomEvent("isp:manual-save-success"));
    alert('草稿已儲存');
  }catch(error){
    console.error("ISP manual save failed",error);
    document.dispatchEvent(new CustomEvent("isp:manual-save-error"));
    alert('儲存失敗，資料仍保留在目前畫面，請確認網路後再試。');
  }finally{
    ispManualSubmitting=false;
    if(submitButton){submitButton.disabled=false;submitButton.textContent=originalSubmitText||"儲存草稿";}
  }
};
let ispDocuments=[];
function academicYearFromAdmission(value){const parsed=dateParts(value);if(!parsed)return 0;return parsed.month>=8?parsed.y:Math.max(0,parsed.y-1);}
function createdSeconds(item){return item.createdAt?.seconds||0;}
function normalizedStudentName(value){return String(value||"").trim().replace(/[\s　]+/g,"");}
function duplicateReasonFor(docItem){
  const name=normalizedStudentName(docItem.studentName||docItem.form?.studentName);
  if(!name)return "";
  const id=String(docItem.studentId||docItem.form?.studentId||"").trim();
  const year=academicYearFromAdmission(docItem.form?.admissionDate);
  const matches=ispDocuments.filter(other=>{
    if(other.id===docItem.id)return false;
    if(normalizedStudentName(other.studentName||other.form?.studentName)!==name)return false;
    const otherId=String(other.studentId||other.form?.studentId||"").trim();
    const otherYear=academicYearFromAdmission(other.form?.admissionDate);
    if(id&&otherId&&id===otherId)return true;
    if(year&&otherYear&&year===otherYear)return true;
    return false;
  });
  if(!matches.length)return "";
  const sameId=matches.some(other=>{
    const otherId=String(other.studentId||other.form?.studentId||"").trim();
    return id&&otherId&&id===otherId;
  });
  return sameId?"同姓名＋同學號":"同姓名＋同學年度";
}
function sortedIspDocuments(){const mode=$("ispSort")?.value||"admission-desc";return [...ispDocuments].sort((a,b)=>{if(mode.startsWith("admission")){const yearA=academicYearFromAdmission(a.form?.admissionDate),yearB=academicYearFromAdmission(b.form?.admissionDate);if(!yearA||!yearB){if(yearA!==yearB)return yearA? -1:1;}else if(yearA!==yearB)return mode==="admission-asc"?yearA-yearB:yearB-yearA;return mode==="admission-asc"?createdSeconds(a)-createdSeconds(b):createdSeconds(b)-createdSeconds(a);}return mode==="created-asc"?createdSeconds(a)-createdSeconds(b):createdSeconds(b)-createdSeconds(a);});}
function renderDocs(){
  const list=$("docList");list.innerHTML='';
  const items=sortedIspDocuments();
  if(!items.length){list.innerHTML='<div class="doc-item">目前尚無新生 ISP 總表。</div>';return;}
  for(const d of items){
    const div=document.createElement('div');
    div.className='doc-item';
    const year=academicYearFromAdmission(d.form?.admissionDate);
    const department=String(d.form?.department||'').trim();
    div.dataset.department=department;
    div.dataset.academicYear=year?String(year):'';
    div.dataset.docId=d.id||'';
    const duplicateReason=duplicateReasonFor(d);
    if(duplicateReason)div.classList.add('suspected-duplicate');
    const teacherReady=!!(d.teacherSummary?.status&&d.teacherSummary?.strategies);
    div.innerHTML=`<div><strong>${esc(d.studentName||'未命名')}｜ISP ${duplicateReason?`<span class="duplicate-badge" title="系統僅提示，不會自動刪除或合併">⚠ 疑似重複</span>`:''}</strong><div class="doc-meta">${esc(d.studentId||'尚未填學號')}　${year?`學年度 ${year}`:'尚未填學年度'}${duplicateReason?`　<span class="duplicate-reason">${esc(duplicateReason)}</span>`:''}　<span class="teacher-summary-status ${teacherReady?'ready':'missing'}">${teacherReady?'任師✓':'任師－'}</span></div></div><div class="doc-actions"><button class="secondary open-doc">開啟</button>${teacherReady?'<button class="secondary newborn-teacher-download">任師版</button>':''}${currentAccess?.role==='assistant'?'':'<button class="delete-doc">刪除</button>'}</div>`;
    div.querySelector('.open-doc').onclick=()=>{fillForm(d);showPage('ispEditor')};
    div.querySelector('.newborn-teacher-download')?.addEventListener('click',()=>window.__newbornTeacherSummary?.downloadData?.(d.teacherSummary));
    const deleteButton=div.querySelector('.delete-doc');
    if(deleteButton)deleteButton.onclick=async()=>{
      const name=d.studentName||'未命名';
      if(!confirm(`確定要從目前列表移除「${name}」的新生 ISP 總表嗎？\n\n系統會先保留安全備份，再從列表移除。`))return;
      if(!confirm(`請再次確認：要移除「${name}」嗎？`))return;
      deleteButton.disabled=true;
      try{
        const {id:__removedId,...__originalData}=d;
        await addDoc(collection(db,'adminDocuments'),{
          ownerEmail:workspaceOwnerEmail(),
          ownerUid:currentUser.uid,
          type:'DELETED_BACKUP',
          sourceType:d.type||'ISP',
          sourceDocumentId:d.id,
          studentName:d.studentName||'',
          studentId:d.studentId||'',
          backupData:__originalData,
          deletedAt:serverTimestamp(),
          createdAt:serverTimestamp(),
          createdByUid:currentUser.uid,
          createdByEmail:normalizedEmail(currentUser.email)
        });
        await deleteDoc(doc(db,'adminDocuments',d.id));
        window.__adminDocumentsCache?.invalidate?.(workspaceOwnerEmail());
        ispDocuments=ispDocuments.filter(item=>item.id!==d.id);
        renderDocs();
        alert('已從目前列表刪除；系統已先保留一份安全備份。');
      }catch(error){
        console.error(error);
        deleteButton.disabled=false;
        alert('刪除失敗，請確認帳號權限或稍後再試。');
      }
    };
    list.appendChild(div);
  }
}
async function loadDocs(){if(!currentUser||!currentAccess)return;const q=query(collection(db,'adminDocuments'),where('ownerEmail','==',workspaceOwnerEmail()));const snap=await getDocs(q);ispDocuments=[];snap.forEach(s=>{const item={id:s.id,...s.data()};if(!item.type||item.type==='ISP')ispDocuments.push(item);});renderDocs();}
$("ispSort").onchange=renderDocs;

const semesterStrengths=[
  ["strengthRelationship","建立人際關係能力"],["strengthEmotion","情緒控制能力"],
  ["strengthIllnessAwareness","個人疾病認識能力"],["strengthProblemSolving","解決問題及處理狀況能力"],
  ["strengthResourceSeeking","尋求資源能力"],["strengthSupportSystem","支持系統資源"],
  ["strengthFamilyInteraction","家人的互動與關懷"],["strengthFamilyEconomy","家庭經濟狀況"]
];
const semesterAnalyses=[
  ["analysisSelfCare","生活自理能力",["無需協助","需部份協助","完全需要協助","本項不適用"]],
  ["analysisStudyWork","職（學）業能力",["無需協助","需部份協助","完全需要協助","本項不適用"]],
  ["analysisMobility","行動能力",["無需協助","需部份協助","完全需要協助","本項不適用"]],
  ["analysisTransport","交通能力",["無需協助","需部份協助","完全需要協助","本項不適用"]],
  ["analysisCommunication","通訊能力",["無需協助","需部份協助","完全需要協助","本項不適用"]],
  ["analysisUnderstanding","認知理解能力",["完全能理解","部份能理解","完全不能理解","本項不適用"]],
  ["analysisExpression","語言表達能力",["完全能表達","部份能表達","完全不能表達","本項不適用"]],
  ["analysisInteraction","人際互動能力",["能力良好","能力尚可","完全不能理解","本項不適用"]],
  ["analysisLeisure","休閒能力",["能自行參與","部份能參與","完全無法參與","本項不適用"]]
];
function ratingField(name,label,options){return `<fieldset class="compact"><legend>${label}</legend><div class="checks">${options.map(option=>{const item=typeof option==="object"?option:{value:option,label:option};return `<label><input type="radio" name="${name}" value="${item.value}">${item.label}</label>`;}).join("")}</div></fieldset>`;}
$("semesterStrengthGrid").innerHTML=semesterStrengths.map(([name,label])=>ratingField(name,label,["良好","尚可",{value:"待加強",label:"弱"}])).join("");
$("semesterAnalysisGrid").innerHTML=semesterAnalyses.map(([name,label,options])=>ratingField(name,label,options)).join("");
function clearSemesterIspForm(){$("semesterIspForm").reset();$("semesterDocId").value="";setTimeout(()=>window.__semesterTeacherSummary?.clear?.(),0);}
function fillSemesterIspForm(item){
  clearSemesterIspForm();
  $("semesterDocId").value=item.id||"";
  for(const el of $("semesterIspForm").elements){
    if(!el.name)continue;
    const value=item.form?.[el.name];
    if(el.type==="radio")el.checked=value===el.value;
    else if(value!==undefined)el.value=el.matches("[data-roc-date]")?rocInputDate(value):value??"";
  }
  setTimeout(()=>window.__semesterTeacherSummary?.load?.(item.teacherSummary||null),0);
}
function openNewSemesterIsp(){clearSemesterIspForm();showPage("semesterIspEditor");}
$("newSemesterIspBtn").onclick=openNewSemesterIsp;
$("newSemesterIspListBtn").onclick=openNewSemesterIsp;
$("semesterIspBackBtn").onclick=async()=>{await loadSemesterIspDocs();showPage("semesterIsp");};
let semesterIspDocuments=[];
async function loadSemesterIspDocs(){
  if(!currentUser||!currentAccess)return;
  semesterIspDocuments=[];
  const ownerEmail=workspaceOwnerEmail();
  const q=query(collection(db,"adminDocuments"),where("ownerEmail","==",ownerEmail));
  const snap=await getDocs(q);
  const documents=snap.docs.map(s=>({id:s.id,...s.data()}));
  semesterIspDocuments=documents.filter(item=>item.type==="SEMESTER_ISP");
  semesterIspDocuments.sort((a,b)=>createdSeconds(b)-createdSeconds(a));
  document.dispatchEvent(new CustomEvent("semester-isp:list-data",{detail:{ownerEmail,documents}}));
  renderSemesterIspDocs();
}
function renderSemesterIspDocs(){const list=$("semesterIspList");list.innerHTML="";if(!semesterIspDocuments.length){list.innerHTML='<div class="doc-item">目前尚無學期 ISP 表單。</div>';return;}for(const item of semesterIspDocuments){const f=item.form||{},div=document.createElement("div");div.className="doc-item";div.innerHTML=`<div><strong>${esc(item.studentName||"未命名")}｜${esc(f.academicYear||"未填")}學年度第${esc(f.semester||"未填")}學期</strong><div class="doc-meta">${esc(f.department||"")} ${esc(f.studentClass||"")}</div></div><div class="doc-actions"><button class="secondary open-semester-doc">開啟</button></div>`;div.querySelector(".open-semester-doc").onclick=()=>{fillSemesterIspForm(item);showPage("semesterIspEditor");};list.appendChild(div);}}
$("semesterIspForm").onsubmit=async event=>{
  event.preventDefault();if(!currentUser||!currentAccess)return;
  const form=serializeForm(event.currentTarget),ownerEmail=workspaceOwnerEmail();
  const teacherSummary=window.__semesterTeacherSummary?.getData?.()||null;
  const common={ownerEmail,type:"SEMESTER_ISP",studentName:(form.studentName||"").trim(),form,teacherSummary,updatedAt:serverTimestamp(),lastEditorUid:currentUser.uid,lastEditorEmail:normalizedEmail(currentUser.email)};
  const id=$("semesterDocId").value;
  if(id)await updateDoc(doc(db,"adminDocuments",id),common);
  else{
    const payload={...common,ownerUid:currentUser.uid,createdByUid:currentUser.uid,createdByEmail:normalizedEmail(currentUser.email),createdAt:serverTimestamp()};
    const ref=await addDoc(collection(db,"adminDocuments"),payload);$("semesterDocId").value=ref.id;
  }
  window.__adminDocumentsCache?.invalidate?.(ownerEmail);
  // Keep the list and its enhancement modules in sync without a page reload.
  await loadSemesterIspDocs();
  document.dispatchEvent(new CustomEvent("semester-isp:saved"));
  alert("學期 ISP 已儲存");
};
onAuthStateChanged(auth,async user=>{currentUser=user;currentAccess=null;$("appView").classList.add('hidden');$("loginView").classList.add('hidden');$("deniedView").classList.add('hidden');if(!user){$("loginView").classList.remove('hidden');return}try{const email=String(user.email||'').trim().toLowerCase();const snap=await getDoc(doc(db,'settings','adminAccess'));const baseAccess=snap.data()?.users?.[email];let access=baseAccess?.enabled!==false?baseAccess:null;if(!access){const assistantSnap=await getDoc(doc(db,'administrativeAssistants',email));const assistantData=assistantSnap.exists()?assistantSnap.data():null;if(assistantData?.enabled===true&&assistantData.ownerEmail){access={...assistantData,email,role:'assistant',ownerEmail:normalizedEmail(assistantData.ownerEmail)};}}if(!access)throw new Error('not-authorized');currentAccess={...access,email};$("appView").classList.remove('hidden');$("userEmail").textContent=`${access.displayName||email}\n${email}`;}catch(err){console.error(err);$("deniedMessage").textContent='此帳號尚未由資源教室行政平台開通行政文書權限，或權限尚未同步。';$("deniedView").classList.remove('hidden');}});
$("deniedLogoutBtn").onclick=()=>signOut(auth);


function markOne(value, option){ return value===option ? "■" : "□"; }
function markMany(values, option){ return Array.isArray(values) && values.includes(option) ? "■" : "□"; }
function checkLines(values, options){ return options.map(x=>`${markMany(values,x)} ${x}`).join("\n"); }
function checkInline(values, options){ return options.map(x=>`${markMany(values,x)}${x}`).join("　"); }
function ratingLine(label, value, options){ return `${label} ${options.map(x=>`${markOne(value,x)}${x}`).join(" ")}`; }
function ratingOptions(value, options){return options.map(x=>`${markOne(value,x)}${x}`).join(" ");}
function compactRatingLine(label, value, options){return `${label} ${options.map(x=>`${markOne(value,x)}${x}`).join("")}`;}
function serviceOption(values, option, label=option){return `${markMany(values,option)}${label}`;}
const rocDateFields=["fillDate","birthday","admissionDate","leaveDate","assessmentDate","reassessmentDate","medStart1","medNextChange1","medStart2","medNextChange2"];
function dateParts(v){
  const m=String(v??'').trim().match(/^(?:民國\s*)?(\d{2,4})\s*[年\/.\-]\s*(\d{1,2})\s*[月\/.\-]\s*(\d{1,2})\s*日?$/);
  if(!m)return null;
  let y=Number(m[1]);const month=Number(m[2]),day=Number(m[3]);
  if(y>=1912)y-=1911;
  if(y<1||month<1||month>12||day<1||day>31)return null;
  return {y,month,day};
}
function rocInputDate(v){const p=dateParts(v);return p?`${p.y}/${String(p.month).padStart(2,'0')}/${String(p.day).padStart(2,'0')}`:String(v??'');}
function dateText(v){const p=dateParts(v);return p?`${p.y}年${p.month}月${p.day}日`:String(v??'').trim();}
function compactDateText(v){const p=dateParts(v);return p?`${p.y}/${String(p.month).padStart(2,'0')}/${String(p.day).padStart(2,'0')}`:String(v??'').trim();}
function wordContinuousText(value){
  return String(value??"")
    .replace(/\r\n?/g,"\n")
    .replace(/[\t　]+/g," ")
    .split(/\n+/)
    .map(line=>line.replace(/ {2,}/g," ").trim())
    .filter(Boolean)
    .join("\n")
    .trim();
}
function exportData(f){
  const sys=f.schoolSystem||"";
  const adm=f.admissionMethod||"";
  const rocData={...f};
  rocDateFields.forEach(name=>{rocData[name]=dateText(f[name]);});
  ["medStart1","medNextChange1","medStart2","medNextChange2"].forEach(name=>{rocData[name]=compactDateText(f[name]);});
  return {
    ...rocData,
    abilityHealth:wordContinuousText(f.abilityHealth),
    abilitySensory:wordContinuousText(f.abilitySensory),
    abilityMotor:wordContinuousText(f.abilityMotor),
    abilityCognitive:wordContinuousText(f.abilityCognitive),
    abilityCommunication:wordContinuousText(f.abilityCommunication),
    abilityAcademic:wordContinuousText(f.abilityAcademic),
    abilitySelfCare:wordContinuousText(f.abilitySelfCare),
    abilitySocialEmotional:wordContinuousText(f.abilitySocialEmotional),
    fillDateText: dateText(f.fillDate),
    birthdayText: compactDateText(f.birthday), admissionDateText: compactDateText(f.admissionDate),
    leaveDateText: compactDateText(f.leaveDate),
    genderChecks:`${markOne(f.gender,"男")}男${markOne(f.gender,"女")}女`,
    schoolSystemChecks:`${markOne(sys,"大學部")}大學部  ${markOne(sys,"研究所碩士班")}研究所碩士班  ${markOne(sys,"進修部")}進修部  ${markOne(sys,"其他")}其他${sys==="其他"&&f.schoolSystemOther?`：${f.schoolSystemOther}`:""}`,
    admissionMethodChecks:`${markOne(adm,"一般入學考試")}一般入學考試  ${markOne(adm,"身心障礙甄試")}身心障礙甄試\n${markOne(adm,"推薦甄選")}推薦甄選  ${markOne(adm,"轉學考")}轉學考  ${markOne(adm,"其他")}其他${adm==="其他"&&f.admissionMethodOther?`：${f.admissionMethodOther}`:""}`,
    addressBlock:`就學期間通訊（${markOne(f.livingType,"自家")}自家 ${markOne(f.livingType,"校舍")}校舍 ${markOne(f.livingType,"外宿")}外宿 ${markOne(f.livingType,"其他")}其他）
通訊地址：${f.mailingAddress||""}
戶籍：${markMany(f.registeredSame,"是")}同上 ${f.registeredAddress||""}`,
    phoneBlock:`寢電：${f.dormPhone||""}
住宅：${f.homePhone||""}
手機：${f.mobile||""}`,
    certificateBlock:`身心障礙手冊（證明）：${markOne(f.disabilityCertificate,"有")}有（手冊記載類別：${f.certificateCategory||""} 程度：${f.certificateLevel||""}） ICD：\n${f.icd||""}　鑑定日期：${dateText(f.assessmentDate)}；重新鑑定日期：${dateText(f.reassessmentDate)}\n${markOne(f.disabilityCertificate,"無")}無，其他：${markMany(f.otherCertificate,"鑑輔會證明")}鑑輔會證明（證書編號：${f.certificateNo||""} 障別：${f.disabilityType||""}）\n${markMany(f.otherCertificate,"醫院診斷證明")}醫院診斷證明（最近文號：${f.hospitalDocNo||""}）`,
    disabilityBlock:`障礙特徵：${f.disabilityFeatures||""}\n致障時間：${markOne(f.onsetType,"先天")}先天 ${markOne(f.onsetType,"後天")}後天（年齡：${f.onsetAge||""}歲）`,
    causeBlock:`致障原因：${f.disabilityCause||""}`, treatmentBlock:`治療經過：${f.treatmentHistory||""}`, statusBlock:`障礙現況：（目前復原情形？身體健康狀況？繼續接受治療？）\n${f.currentDisabilityStatus||""}`,
    visionBlock:`（裸視）左：${f.visionRawLeft||""}度 右：${f.visionRawRight||""}度\n（矯正後）左：${f.visionCorrectedLeft||""}度 右：${f.visionCorrectedRight||""}度`,
    hearingBlock:`（裸耳）左：${f.hearingRawLeft||""} 右：${f.hearingRawRight||""}（dB）
${markMany(f.hearingDevice,"助聽器")}助聽器 ${markMany(f.hearingDevice,"人工電子耳")}人工電子耳 左：${f.hearingAidLeft||""} 右：${f.hearingAidRight||""}（dB）`,
    strengthChecks:["舉","扔","推","拉","抓","握"].map(x=>`${markMany(f.physicalStrength,x)}${x}`).join(""),
    postureChecks:["彎腰","跪蹲","匍匐","平衡"].map(x=>`${markMany(f.posture,x)}${x}`).join(""),
    mobilityChecks:["行走","坐","立","攀登","爬行","手指運轉"].map(x=>`${markMany(f.mobility,x)}${x}`).join(""),
    communicationChecks:["口語","國語","台語","客語","手語","讀唇","筆談","其他"].map(x=>`${markMany(f.communication,x)}${x}`).join(""),
    orientationChecks:["能迅速正確辨別方位","方位辨別遲緩","不能辨別方位"].map(x=>`${markOne(f.orientation,x)}${x}`).join(""),
    motorChecks:["粗大動作","精細動作","協調動作"].map(x=>`${markMany(f.motorAbility,x)}${x}`).join(""),
    reactionChecks:["反應靈敏","反應尚可","反應遲緩"].map(x=>`${markOne(f.reaction,x)}${x}`).join("\n"),
    assistiveBlock:`${markOne(f.needAssistiveDevice,"否")}否\n${markOne(f.needAssistiveDevice,"是")}是 何種輔具：${f.assistiveDeviceType||""}`,
    emergencyCompanyPhoneText:`公司：${f.emergencyCompanyPhone||""}`,
    emergencyHomePhoneText:`住家：${f.emergencyHomePhone||""}`,
    emergencyMobileText:`手機：${f.emergencyMobile||""}`,
    emergencyEmailText:`E-mail：${f.emergencyEmail||""}`,
    emergencyAddressBlock:`（${markOne(f.emergencyAddressType,"同戶籍")}同戶籍 ${markOne(f.emergencyAddressType,"公司")}公司 ${markOne(f.emergencyAddressType,"其他")}其他） ${f.emergencyAddress||""}`,
    talentsBlock:[
      ["唱歌","樂器","舞蹈","運動"],
      ["美演","語言","手工藝","機械"],
      ["網頁設計","撰寫程式","文藝創作","手語翻譯","表演"],
    ].map(row=>row.map(x=>`${markMany(f.talents,x)}${x}`).join("　")).join("\n")+
      `\n${markMany(f.talents,"其他")}其他${f.talentsOther?`：${f.talentsOther}`:""}`,
    highSchoolTypeChecks:["普通班","特殊學校","資源班","特殊班","巡迴輔導"].map(x=>`${markMany(f.highSchoolType,x)}${x}`).join(""),
    cadreBlock:`幹部名稱（何時擔任）\n1. ${f.cadreExperience1||""}\n2. ${f.cadreExperience2||""}\n3. ${f.cadreExperience3||""}`,
    clubBlock:`社團名稱　參與項目\n1. ${f.clubName1||""}　${f.clubItem1||""}\n2. ${f.clubName2||""}　${f.clubItem2||""}\n3. ${f.clubName3||""}　${f.clubItem3||""}`,
    workBlock:`工作職稱　從事內容\n1. ${f.workTitle1||""}　${f.workContent1||""}\n2. ${f.workTitle2||""}　${f.workContent2||""}\n3. ${f.workTitle3||""}　${f.workContent3||""}`,
    transportLicenseBlock:`到校交通工具：${["大眾運輸","無法自行上學","自行開車","自行騎機車","步行"].map(x=>`${markMany(f.transport,x)}${x}`).join("　")}\n`+
      `${markMany(f.transport,"其他")}其他：${f.transportOther||""}\n`+
      `我擁有的駕照：${markMany(f.license,"汽車")}汽車（加註條件：${f.carLicenseCondition||""}）　${markMany(f.license,"機車")}機車（加註條件：${f.motorcycleLicenseCondition||""}）`,
    assistiveUseBlock:`現階段使用的輔具：\n${markOne(f.assistiveNeed,"無需求")}無需求\n${markOne(f.assistiveNeed,"有需求")}有需求：1.生活輔具：${f.assistiveLife||""}\n2.學習輔具：${f.assistiveLearning||""}\n3.醫療輔具：${f.assistiveMedical||""}\n4.其它輔具：${f.assistiveOther||""}`,
    assistiveStatusBlock:`輔具使用狀況：\n輔具來源：${markOne(f.assistiveSource,"自備")}自備　${markOne(f.assistiveSource,"借用")}借用：${f.assistiveBorrowFrom||""}\n`+
      `輔具現況：${markOne(f.assistiveCondition,"良好")}良好　${markOne(f.assistiveCondition,"需定時評估調整")}需定時評估調整（頻率：${f.assistiveFrequency||""}／次）　${markOne(f.assistiveCondition,"急需調整")}急需調整\n其他：${f.assistiveStatusOther||""}`,
    familyStatusBlock:`1.排行：${f.birthOrder||""}，兄：${f.brothersOlder||""}人、姊：${f.sistersOlder||""}人、弟：${f.brothersYounger||""}人、妹：${f.sistersYounger||""}人\n`+
      `2.父母關係：${["同居","分居","離異","其他"].map(x=>`${markOne(f.parentsRelationship,x)}${x}`).join(" ")}${f.parentsRelationshipOther?`：${f.parentsRelationshipOther}`:""}\n`+
      `3.個人婚姻狀況：${markOne(f.maritalStatus,"未婚")}未婚 ${markOne(f.maritalStatus,"已婚")}已婚（子女：${f.childrenCount||""}人）\n`+
      `4.主要照顧者：${["父親","母親","祖父","祖母","其他"].map(x=>`${markMany(f.primaryCaregiver,x)}${x}`).join(" ")}${f.primaryCaregiverOther?`：${f.primaryCaregiverOther}`:""}\n`+
      `5.家中主要使用語言：${f.familyLanguage||""}，父母是否會說（或瞭解）國語：${markOne(f.parentsMandarin,"會")}會 ${markOne(f.parentsMandarin,"不會")}不會\n`+
      `6.家中成員是否有其他特殊個案：${markOne(f.familySpecialCase,"無")}無 ${markOne(f.familySpecialCase,"有")}有（說明：${f.familySpecialCaseNote||""}）\n`+
      `7.其他特殊身分：${["無","原住民","新住民","低收入戶","其他"].map(x=>`${markMany(f.specialIdentity,x)}${x}`).join(" ")}　原住民族別：${f.indigenousGroup||""}　其他：${f.specialIdentityOther||""}\n`+
      `8.家庭經濟狀況：${["富裕","小康","清寒"].map(x=>`${markOne(f.economicStatus,x)}${x}`).join(" ")}（是否為低收／中低收入戶？${markOne(f.lowIncomeStatus,"是")}是 ${markOne(f.lowIncomeStatus,"否")}否）`,
    familyReferralBlock:`${["生活輔助","獎助學金","輔具提供","醫療諮詢","居家照護/喘息服務訊息","身障生心理諮商/輔導","特殊教育諮詢","職訓及就輔","其他"].map(x=>`${markMany(f.familyReferral,x)}${x}`).join("　")}${f.familyReferralOther?`：${f.familyReferralOther}`:""}`,
    parentExpectationChecks:["支持就學","不支持就學","沒意見"].map(x=>`${markOne(f.parentExpectation,x)}${x}`).join("　"),
    selfExpectationBlock:`${markOne(f.selfExpectation,"就讀科系符合興趣")}就讀科系符合興趣　${markOne(f.selfExpectation,"就讀科系不符合興趣")}就讀科系不符合興趣：${markMany(f.selfExpectationAction,"考慮轉系")}考慮轉系${Array.isArray(f.selfExpectationAction)&&f.selfExpectationAction.includes("考慮轉系")&&f.selfExpectationTransferDepartment?`：${f.selfExpectationTransferDepartment}`:""}　${markMany(f.selfExpectationAction,"其他")}其他${f.selfExpectationNote?`：${f.selfExpectationNote}`:""}`
    ,physicalSymptomsPresenceChecks:`${markOne(f.physicalSymptomsPresence,"無")}無　${markOne(f.physicalSymptomsPresence,"有")}有（請勾選或填寫下列選項）`,
    physicalSymptomsLine1:["癲癇","心臟病","腦性麻痺","妥瑞症","氣喘病","高血壓"].map(x=>`${markMany(f.physicalSymptoms,x)}${x}`).join("　"),
    physicalSymptomsLine2:["低血壓","糖尿病","便溺失禁","蠶豆症","骨骼易脆","腦膜炎"].map(x=>`${markMany(f.physicalSymptoms,x)}${x}`).join("　"),
    physicalSymptomsLine3:["脊柱側彎","精神疾病","甲狀腺機能低下","甲狀腺機能亢進"].map(x=>`${markMany(f.physicalSymptoms,x)}${x}`).join("　"),
    physicalSymptomsLine4:`${markMany(f.physicalSymptoms,"惡性腫瘤")}惡性腫瘤：${f.malignantTumorName||""}　${["地中海貧血","暈眩","長期失眠"].map(x=>`${markMany(f.physicalSymptoms,x)}${x}`).join("　")}`,
    physicalSymptomsLine5:`${markMany(f.physicalSymptoms,"過敏")}過敏，過敏原：${f.allergen||""}　${markMany(f.physicalSymptoms,"其他")}其他：${f.symptomsOther||""}`,
    medicationUseChecks:`${markOne(f.medicationUse,"無")}無　${markOne(f.medicationUse,"有")}有（請填寫下表）`,
    otherHealthBlock:`${markOne(f.otherHealthPresence,"無")}無　${markOne(f.otherHealthPresence,"有")}有，請說明：${f.otherHealthDescription||""}`,
    strengthsBlock:[
      ratingLine("(1)建立人際關係能力",f.strengthRelationship,["良好","尚可","弱"]), ratingLine("(2)情緒控制能力",f.strengthEmotion,["良好","尚可","弱"]),
      ratingLine("(3)個人疾病認識能力",f.strengthIllnessAwareness,["良好","尚可","弱"]), ratingLine("(4)解決問題及處理狀況能力",f.strengthProblemSolving,["良好","尚可","弱"]),
      ratingLine("(5)尋求資源能力",f.strengthResourceSeeking,["良好","尚可","弱"]), ratingLine("(6)支持系統資源",f.strengthSupportSystem,["良好","尚可","弱"]),
      ratingLine("(7)家人的互動與關懷",f.strengthFamilyInteraction,["良好","尚可","弱"]), ratingLine("(8)家庭經濟狀況",f.strengthFamilyEconomy,["良好","尚可","弱"])
    ].join("\n"),
    strengthLine1:ratingOptions(f.strengthRelationship,["良好","尚可","弱"]),
    strengthLine2:ratingOptions(f.strengthEmotion,["良好","尚可","弱"]),
    strengthLine3:ratingOptions(f.strengthIllnessAwareness,["良好","尚可","弱"]),
    strengthLine4:ratingOptions(f.strengthProblemSolving,["良好","尚可","弱"]),
    strengthLine5:ratingOptions(f.strengthResourceSeeking,["良好","尚可","弱"]),
    strengthLine6:ratingOptions(f.strengthSupportSystem,["良好","尚可","弱"]),
    strengthLine7:ratingOptions(f.strengthFamilyInteraction,["良好","尚可","弱"]),
    strengthLine8:ratingOptions(f.strengthFamilyEconomy,["良好","尚可","弱"]),
    analysisBlock:[
      compactRatingLine("(1)生活自理能力",f.analysisSelfCare,["無需協助","需部份協助","完全需要協助","本項不適用"]), compactRatingLine("(2)職(學)業能力",f.analysisStudyWork,["無需協助","需部份協助","完全需要協助","本項不適用"]),
      compactRatingLine("(3)行動能力",f.analysisMobility,["無需協助","需部份協助","完全需要協助","本項不適用"]), compactRatingLine("(4)交通能力",f.analysisTransport,["無需協助","需部份協助","完全需要協助","本項不適用"]),
      compactRatingLine("(5)通訊能力",f.analysisCommunication,["無需協助","需部份協助","完全需要協助","本項不適用"]), compactRatingLine("(6)認知理解能力",f.analysisUnderstanding,["完全能理解","部份能理解","完全不能理解","本項不適用"]),
      compactRatingLine("(7)語言表達能力",f.analysisExpression,["完全能表達","部份能表達","完全不能表達","本項不適用"]), compactRatingLine("(8)人際互動能力",f.analysisInteraction,["能力良好","能力尚可","完全不能理解","本項不適用"]),
      compactRatingLine("(9)休閒能力",f.analysisLeisure,["能自行參與","部份能參與","完全無法參與","本項不適用"])
    ].join("\n"),
    learningSupportBlock:`${checkLines(f.learningSupport,["無特殊學習支持需求","課業輔導（視學生主動申請或需求提供）","筆記／同儕協助","學習輔具協助","考試調整（延長時間／獨立考場等）","課業提醒與關懷（出缺席／作業狀況）","必要時協助與任課教師溝通","其他"])}\n說明：${f.learningSupportNote||""}`,
    emotionalSupportBlock:`${checkLines(f.emotionalSupport,["無特殊需求","個別關懷晤談","團體輔導／主題活動參與","課業壓力與情緒支持","人際互動適應關懷","轉介心理諮商資源","其他"])}\n說明：${f.emotionalSupportNote||""}`,
    environmentSupportBlock:`${checkLines(f.environmentSupport,["無特殊需求","需無障礙環境調整","需生活同儕協助","作息與時間管理協助","交通費補助（無法自行上下學）","其他"])}\n說明：${f.environmentSupportNote||""}`,
    academicPlanningSupportBlock:`${checkLines(f.academicPlanningSupport,["畢業學分檢視與修課進度追蹤","選課諮詢與修課建議","修課負荷評估與調整建議","課程衝堂與學分風險提醒","畢業進度與延畢風險評估","必要時協助與系上溝通修課需求","其他"])}\n說明：${f.academicPlanningSupportNote||""}`,
    careerSupportBlock:`${checkLines(f.careerSupport,["生涯探索／討論","職涯諮詢／評估","畢業準備與轉銜規劃討論","履歷／自傳協助（修改與建議）","就業準備支持（基本面試準備／資訊提供）","個別轉銜會議","轉銜資源連結（就業中心等）"])}\n說明：${f.careerSupportNote||""}`,
    adminSupportBlock:`${checkLines(f.adminSupport,["特教生獎助學金申請協助","校內外資源資訊提供：校內－高教深耕計畫","校內行政資源申請協助","校外資源轉介與申請協助","其他"])}\n其他：${f.adminSupportNote||""}`,
    supportAdjustmentBlock:`${checkLines(f.supportAdjustment,["現有支持適切，持續維持","需調整部分支持內容","需新增或加強支持服務","需減少或結束部分支持","其他"])}\n其他：${f.supportAdjustmentNote||""}`,
    relatedServicesBlock:`（1）經濟補助\n`+
      `${serviceOption(f.relatedServices,"低收入戶生活補助")} ${serviceOption(f.relatedServices,"身心障礙者生活補助")} ${serviceOption(f.relatedServices,"身心障礙者津貼")}\n`+
      `${serviceOption(f.relatedServices,"健保自付保費補助")} ${serviceOption(f.relatedServices,"急難救助")} ${serviceOption(f.relatedServices,"學雜費減免補助")}\n`+
      `${serviceOption(f.relatedServices,"獎助學金")} ${serviceOption(f.relatedServices,"生活及復健輔助器具補助")} ${serviceOption(f.relatedServices,"醫療補助")}\n`+
      `${serviceOption(f.relatedServices,"租賃補助")} ${serviceOption(f.relatedServices,"經濟補助其他","其他")}：________________（請註明）\n`+
      `（2）支持性服務\n`+
      `${serviceOption(f.relatedServices,"居家照顧服務")} ${serviceOption(f.relatedServices,"臨時照顧服務")} ${serviceOption(f.relatedServices,"親職教育")} ${serviceOption(f.relatedServices,"交通服務")}\n`+
      `${serviceOption(f.relatedServices,"諮詢服務")} ${serviceOption(f.relatedServices,"諮商輔導服務")} ${serviceOption(f.relatedServices,"休閒活動")} ${serviceOption(f.relatedServices,"支持性服務其他","其他")}：________\n`+
      `（3）復健與醫療服務\n`+
      `${serviceOption(f.relatedServices,"物理治療")} ${serviceOption(f.relatedServices,"職能治療")} ${serviceOption(f.relatedServices,"語言治療")} ${serviceOption(f.relatedServices,"個別心理治療")}\n`+
      `${serviceOption(f.relatedServices,"團體治療")} ${serviceOption(f.relatedServices,"聽力復健")} ${serviceOption(f.relatedServices,"精神科醫療")} ${serviceOption(f.relatedServices,"視力復健")} ${serviceOption(f.relatedServices,"營養諮詢")}\n`+
      `${serviceOption(f.relatedServices,"居家護理")} ${serviceOption(f.relatedServices,"居家復健")} ${serviceOption(f.relatedServices,"輔助器具")} ${serviceOption(f.relatedServices,"精神復健機構")}\n`+
      `${serviceOption(f.relatedServices,"障礙重新鑑定")} ${serviceOption(f.relatedServices,"重大疾病性醫療")}：________（請註明）\n`+
      `${serviceOption(f.relatedServices,"復健醫療其他","其他")}：________________________（請註明）\n`+
      `（4）就學服務\n`+
      `${serviceOption(f.relatedServices,"教育輔具")} ${serviceOption(f.relatedServices,"行為輔導")} ${serviceOption(f.relatedServices,"課業輔導")} ${serviceOption(f.relatedServices,"生活輔導")} ${serviceOption(f.relatedServices,"職業輔導")}\n`+
      `${serviceOption(f.relatedServices,"就業輔導")} ${serviceOption(f.relatedServices,"入學管道","入學管道")}：請註明\n`+
      `${serviceOption(f.relatedServices,"工讀")} ${serviceOption(f.relatedServices,"校外實習","校外實習業")}：請註明職種及時間\n`+
      `${serviceOption(f.relatedServices,"就學服務其他","其他")}：________________________（請註明）\n`+
      `（5）住宿\n${serviceOption(f.relatedServices,"保留床位")} ${serviceOption(f.relatedServices,"特殊寢室")} ${serviceOption(f.relatedServices,"室友安排")} ${serviceOption(f.relatedServices,"住宿其他","其他")}：________\n`+
      `（6）交通：\n${serviceOption(f.relatedServices,"無法自行上學（政府補助800元／月）")}\n${serviceOption(f.relatedServices,"專用停車位識別證／專用牌照")}\n`+
      `（7）活動參與：${serviceOption(f.relatedServices,"期初會議")} ${serviceOption(f.relatedServices,"迎新、送舊")} ${serviceOption(f.relatedServices,"校外參訪")}\n`+
      `　　　　　　　 ${serviceOption(f.relatedServices,"講座")} ${serviceOption(f.relatedServices,"競賽活動")} ${serviceOption(f.relatedServices,"轉銜會議")}\n`+
      `（8）其他：${f.relatedServicesNote||""}　　　　　　　　　（請註明）`,
    otherServiceSuggestionsBlock:`經濟補助 ${serviceOption(f.otherServiceSuggestions,"居家照顧服務")} ${serviceOption(f.otherServiceSuggestions,"臨時照顧服務")} ${serviceOption(f.otherServiceSuggestions,"發展評估")}\n`+
      `${serviceOption(f.otherServiceSuggestions,"物理治療")} ${serviceOption(f.otherServiceSuggestions,"居家護理")} ${serviceOption(f.otherServiceSuggestions,"職能治療")} ${serviceOption(f.otherServiceSuggestions,"語言治療")} ${serviceOption(f.otherServiceSuggestions,"聽力復健")}\n`+
      `${serviceOption(f.otherServiceSuggestions,"視力復健")} ${serviceOption(f.otherServiceSuggestions,"心理復健")} ${serviceOption(f.otherServiceSuggestions,"居家復健")} ${serviceOption(f.otherServiceSuggestions,"輔助器具")} ${serviceOption(f.otherServiceSuggestions,"障礙再鑑定")}\n`+
      `${serviceOption(f.otherServiceSuggestions,"職業輔導評量")} ${serviceOption(f.otherServiceSuggestions,"職業訓練")} ${serviceOption(f.otherServiceSuggestions,"就業服務")}${serviceOption(f.otherServiceSuggestions,"安置服務")} ${serviceOption(f.otherServiceSuggestions,"家庭輔導")}\n`+
      `${serviceOption(f.otherServiceSuggestions,"法律協助")} ${serviceOption(f.otherServiceSuggestions,"個案管理")} ${serviceOption(f.otherServiceSuggestions,"其他")}：${f.otherServiceSuggestionsNote||""}（請註明）`
  };
}

function getIspAiText(payload){
  return String(payload?.polishedText ?? payload?.polished ?? payload?.text ?? payload?.result ?? payload?.output ?? "").trim();
}
function normalizedIspAiComparison(text){
  return String(text||"").replace(/\s+/g,"").replace(/[，。；：、,.!！?？]/g,"").trim();
}

const AI_NEEDS_FIELDS=[
  // 僅限「貳、現況能力摘要與特殊教育需求服務」中，
  // 位於學生需求評估之前的欄位；不得傳送「壹、基本資料」。
  "abilityHealth","abilitySensory","abilityMotor","abilityCognitive",
  "abilityCommunication","abilityAcademic","abilitySelfCare","abilitySocialEmotional",
  "strengthRelationship","strengthEmotion","strengthIllnessAwareness","strengthProblemSolving",
  "strengthResourceSeeking","strengthSupportSystem","strengthFamilyInteraction","strengthFamilyEconomy",
  "analysisSelfCare","analysisStudyWork","analysisMobility","analysisTransport","analysisCommunication",
  "analysisUnderstanding","analysisExpression","analysisInteraction","analysisLeisure"
];
const AI_SERVICE_NARRATIVE_FIELDS=[
  "abilityHealth","abilitySensory","abilityMotor","abilityCognitive",
  "abilityCommunication","abilityAcademic","abilitySelfCare","abilitySocialEmotional",
  "studentNeedsAssessment"
];
const AI_SERVICE_PLAN_FIELDS=[
  "learningSupport","learningSupportNote","emotionalSupport","emotionalSupportNote",
  "environmentSupport","environmentSupportNote","academicPlanningSupport","academicPlanningSupportNote",
  "careerSupport","careerSupportNote","adminSupport","adminSupportNote","supportAdjustment","supportAdjustmentNote",
  "relatedServices","relatedServicesNote","otherServiceSuggestions","otherServiceSuggestionsNote"
];
function aiFieldLabel(name,form=$("ispForm")){
  const el=form?.querySelector(`[name="${name}"]`);
  if(!el)return name;
  const label=el.closest("label");
  const text=label?.childNodes?.[0]?.textContent?.trim();
  return text||name;
}
function buildAiSource(mode,form=$("ispForm")){
  const values=serializeForm(form);
  const formatFields=fields=>fields.map(name=>{
    const value=values[name];
    const text=Array.isArray(value)?value.filter(Boolean).join("、"):String(value||"").trim();
    return text?`${aiFieldLabel(name,form)}：${text}`:"";
  }).filter(Boolean).join("\n");
  if(mode==="service-evaluation"){
    const narrative=formatFields(AI_SERVICE_NARRATIVE_FIELDS);
    const plans=formatFields(AI_SERVICE_PLAN_FIELDS);
    return [
      narrative?`【主要評估依據：請優先統整，不要逐欄重述】\n${narrative}`:"",
      plans?`【目前服務規劃：僅供核對方向，不要逐項羅列】\n${plans}`:""
    ].filter(Boolean).join("\n\n");
  }
  return formatFields(AI_NEEDS_FIELDS);
}

// These prompts apply only to semester ISP evaluations, never newborn or teacher-facing summaries.
function formEvaluationInstruction(target){
  return target==="studentNeedsAssessment"?"你是資源教室輔導老師，請參照中心既有學生需求評估的簡要寫法，依原始能力、評估及討論資料撰寫。若資料明確顯示學習與生活適應良好、目前無特殊需求，只用一個短句或兩個短句交代，不逐欄重述正常能力，不額外補上課輔、諮商、提醒或其他建議，不寫長篇追蹤、目的或行政套語。範本寫法（須有相應原始資料才使用）：「目前學習與生活適應良好，暫無特殊需求，必要時提供協助與支持。」若資料確有與學生討論才可寫「經與學生討論，暫未提出特殊需求，後續視需要提供協助。」不得虛構已進行訪談或討論，也不將未填資料當成正常或無需求。有明確需要協助的地方，才另外以編號列點寫出具體需求與相應協助；一點一個重點，相關需求合併，有幾項寫幾項，不湊點數，不先加一大段制式總結。內容自然、尊重學生、簡要且具體，不靠客套話製造溫度，不按障別推定未記載的困難，省略與需要無關的正常健康、自理資訊。不編造事件或服務安排，不把待評估寫成已安排，不附標題或聯絡資訊，只輸出正文。":target==="serviceEvaluationSummary"?"你是明新科技大學資源教室輔導老師，請以中心既有常態服務範本為基準，撰寫『服務評估摘要』。本欄說明資源教室提供的支持服務，不是學生需求評估，也不是任課老師摘要。即使學生暫無特殊需求，仍以以下常態服務為基本內容，不可只寫『暫無需求，持續追蹤』或把常態服務省略：1.通知任課老師學生特殊狀況及教育需求，留意課堂學習情形；2.觀察學期學習情形與成效，有需要時協助學生於規定期限內提出課輔申請，經輔導人員評估後依需要提供課輔及助理人員等支持；3.特教服務諮詢；4.在校生活適應與學習關懷；5.輔導活動通知與邀請；6.學校重要資訊通知及提醒，例如學雜費減免、選課。以上是使用者確認的中心常態服務，可作一般支持基準，不須逐項有學生特殊困難才寫。相關內容可合併，以自然、簡要的輔導老師口吻表達，避免空泛目的與多餘解釋。依範本採編號列點，每點一項服務，通常 4～6 點；內容相近可合併，不硬湊點數。若原始資料有個別需求，在相應服務中具體補充或調整，例如微積分課輔；若明確記載不使用某項服務，尊重該狀態，不寫成已安排。課輔與助理人員維持『有需要時申請、經評估後提供』的條件，不能把常態服務範圍說成這位學生已使用，也不可宣告未核定的安排。僅使用上述中心服務及有資料支持的個別安排，不額外加入諮商、生涯探索或障礙再鑑定等未記載服務。不附標題、聯絡資訊或署名，只輸出正文列點。":"";
}
function formEvaluationText(target,text,{polish=false}={}){
  const instruction=formEvaluationInstruction(target);
  return instruction?instruction+(polish?"\n這次只潤飾以下既有文字，保留原意與服務狀態，不新增學生事實或服務，不把原有需求改成沒有需求。":"")+"\n\n【"+(polish?"原文":"原始評估資料")+"】\n"+text:text;
}
window.__ispFormEvaluationText=formEvaluationText;

function attachUndoButton(button){
  let buttonGroup=button.closest(".ai-button-group");
  let undoButton=buttonGroup?.querySelector(".ai-undo-btn")||null;
  if(!buttonGroup){
    buttonGroup=document.createElement("div");
    buttonGroup.className="ai-button-group";
    button.parentNode.insertBefore(buttonGroup,button);
    buttonGroup.appendChild(button);
  }
  if(!undoButton){
    undoButton=document.createElement("button");
    undoButton.type="button";
    undoButton.className="ai-undo-btn";
    undoButton.textContent="↩ 還原";
    undoButton.disabled=true;
    buttonGroup.appendChild(undoButton);
  }
  if(undoButton.dataset.undoBound!=="1"){
    undoButton.dataset.undoBound="1";
    undoButton.addEventListener("click",()=>{
      const textarea=button.closest("form")?.querySelector(`[name="${button.dataset.aiTarget}"]`);
      if(!textarea||typeof undoButton.dataset.original!=="string")return;
      textarea.value=undoButton.dataset.original;
      textarea.dispatchEvent(new Event("input",{bubbles:true}));
      delete undoButton.dataset.original;
      undoButton.disabled=true;
    });
  }
  return undoButton;
}

async function requestIspAi(body,{retryStatuses=[429,502,503,504],retryDelay=1500}={}){
  let lastPayload={},lastStatus=0;
  for(let attempt=1;attempt<=2;attempt++){
    const response=await fetch(ISP_AI_ENDPOINT,{
      method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify(body)
    });
    let payload={};try{payload=await response.json();}catch{}
    if(response.ok)return payload;
    lastPayload=payload;lastStatus=response.status;
    if(attempt===1&&retryStatuses.includes(response.status)){
      await new Promise(resolve=>setTimeout(resolve,retryDelay));
      continue;
    }
    throw new Error(payload?.error||payload?.message||`AI 服務暫時無法使用（${response.status}）`);
  }
  throw new Error(lastPayload?.error||lastPayload?.message||`AI 服務暫時無法使用（${lastStatus}）`);
}

function enableDeselectableRadios(names){
  const targetNames=new Set(names);
  document.querySelectorAll('input[type="radio"]').forEach(radio=>{
    if(!targetNames.has(radio.name)||radio.dataset.deselectableRadio==="1")return;
    radio.dataset.deselectableRadio="1";
    let wasCheckedBeforeClick=false;

    const remember=()=>{wasCheckedBeforeClick=radio.checked;};
    radio.addEventListener("pointerdown",remember,true);
    radio.addEventListener("mousedown",remember,true);
    radio.addEventListener("touchstart",remember,{capture:true,passive:true});

    radio.addEventListener("click",()=>{
      if(!wasCheckedBeforeClick){wasCheckedBeforeClick=false;return;}
      wasCheckedBeforeClick=false;
      setTimeout(()=>{
        radio.checked=false;
        radio.dispatchEvent(new Event("change",{bubbles:true}));
        radio.dispatchEvent(new Event("input",{bubbles:true}));
      },0);
    });

    const label=radio.closest("label");
    if(label){
      label.addEventListener("pointerdown",event=>{
        if(event.target!==radio)wasCheckedBeforeClick=radio.checked;
      },true);
      label.addEventListener("click",event=>{
        if(event.target===radio||!wasCheckedBeforeClick)return;
        wasCheckedBeforeClick=false;
        setTimeout(()=>{
          radio.checked=false;
          radio.dispatchEvent(new Event("change",{bubbles:true}));
          radio.dispatchEvent(new Event("input",{bubbles:true}));
        },0);
      },true);
    }

    radio.addEventListener("keydown",event=>{
      if((event.key===" "||event.key==="Enter")&&radio.checked){
        event.preventDefault();
        radio.checked=false;
        radio.dispatchEvent(new Event("change",{bubbles:true}));
        radio.dispatchEvent(new Event("input",{bubbles:true}));
      }
    });
  });
}
enableDeselectableRadios(["assistiveSource","assistiveCondition"]);

document.querySelectorAll(".newborn-text-polish-btn").forEach(button=>{
  const undoButton=attachUndoButton(button);
  button.addEventListener("click",async()=>{
    const form=button.closest("form")||$("ispForm");
    const textarea=form?.querySelector(`[name="${button.dataset.aiTarget}"]`);
    const original=textarea?.value.trim()||"";
    if(!original){alert("請先輸入內容，再使用 AI 潤飾。");textarea?.focus();return;}
    const oldLabel=button.textContent;
    button.disabled=true;button.textContent="AI 潤飾中…";
    try{
      const payload=await requestIspAi({
        text:original,
        mode:"summary",
        section:button.dataset.aiSection||"ISP 文字潤飾",
        forceRewrite:true,
        documentType:"ISP"
      });
      const polished=getIspAiText(payload);
      if(!polished)throw new Error("AI 沒有回傳可用內容");
      if(normalizedIspAiComparison(polished)===normalizedIspAiComparison(original)){
        alert("AI 判斷目前內容已相當完整，沒有需要調整的地方。");
        return;
      }
      undoButton.dataset.original=textarea.value;
      textarea.value=polished;
      textarea.dispatchEvent(new Event("input",{bubbles:true}));
      undoButton.disabled=false;
    }catch(error){
      console.error(error);alert(error?.message||"AI 潤飾失敗，請稍後再試。");
    }finally{button.disabled=false;button.textContent=oldLabel;}
  });
});

document.querySelectorAll(".ai-polish-btn").forEach(button=>{
  const undoButton=attachUndoButton(button);

  button.addEventListener("click",async()=>{
    const textarea=button.closest("form")?.querySelector(`[name="${button.dataset.aiTarget}"]`);
    const original=textarea?.value.trim()||"";
    if(!original){ alert("請先輸入內容，再使用 AI 潤飾。"); textarea?.focus(); return; }
    const oldLabel=button.textContent;
    button.disabled=true; button.textContent="AI 潤飾中…";
    try{
      const requestPolish=async forceRewrite=>{
        const payload=await requestIspAi({text:original,mode:"summary",section:button.dataset.aiSection,forceRewrite,documentType:"ISP"});
        return getIspAiText(payload);
      };
      let polished=await requestPolish(false);
      if(polished&&normalizedIspAiComparison(polished)===normalizedIspAiComparison(original))polished=await requestPolish(true);
      if(!polished) throw new Error("AI 沒有回傳可用內容");
      if(normalizedIspAiComparison(polished)===normalizedIspAiComparison(original)){
        alert("AI 判斷此格內容已符合正式文體，目前沒有可在不新增資訊下安全修改的地方。");
        return;
      }
      undoButton.dataset.original=original;
      textarea.value=polished;
      textarea.dispatchEvent(new Event("input",{bubbles:true}));
      undoButton.disabled=false;
    }catch(error){
      console.error(error);
      alert(error?.message||"AI 潤飾失敗，請稍後再試。");
    }finally{ button.disabled=false; button.textContent=oldLabel; }
  });
});

document.querySelectorAll(".ai-generate-btn").forEach(button=>{
  const undoButton=attachUndoButton(button);
  button.addEventListener("click",async()=>{
    const form=button.closest("form")||$("ispForm");
    const textarea=form.querySelector(`[name="${button.dataset.aiTarget}"]`);
    const source=buildAiSource(button.dataset.aiMode,form);
    if(!source){alert("目前沒有足夠的已填資料可供 AI 產生，請先填寫前面的相關欄位。");return;}
    const original=textarea?.value||"";
    const oldLabel=button.textContent;
    button.disabled=true;button.textContent="AI 產生中…";
    try{
      const payload=await requestIspAi({text:source,mode:button.dataset.aiMode,documentType:"ISP"});
      const generated=getIspAiText(payload);
      if(!generated)throw new Error("AI 沒有回傳可用內容");
      undoButton.dataset.original=original;
      textarea.value=generated;
      textarea.dispatchEvent(new Event("input",{bubbles:true}));
      undoButton.disabled=false;
    }catch(error){console.error(error);alert(error?.message||"AI 產生失敗，請稍後再試。");}
    finally{button.disabled=false;button.textContent=oldLabel;}
  });
});

function cleanSemesterNeedsAssessment(text){
  return String(text||"").replace(/```[^\n]*\n?/g,"")
    .split(/\n+/).map(line=>line.replace(/^\s*學生需求評估[：:]?\s*/,"").trim())
    .filter(Boolean).join("\n").trim();
}
function cleanSemesterStrategies(text){
  const raw=String(text||"").replace(/```[^\n]*\n?/g,"").trim();
  let items=raw.split(/\n+/).map(line=>line.replace(/^\s*(?:特教支持服務及策略[：:]?)\s*/,"").replace(/^\s*(?:[-•●▪◆]|(?:\d+|[一二三四五六七八九十]+)[.、）])\s*/,"").trim()).filter(Boolean);
  if(items.length<2)items=raw.split(/[。；]\s*/).map(item=>item.trim()).filter(Boolean).map(item=>/[。！？]$/.test(item)?item:`${item}。`);
  return items.slice(0,6).map((item,index)=>`${index+1}. ${item}`).join("\n");
}
async function requestSemesterIspAi(form,kind){
  const source=buildAiSource(kind==="needs"?"needs-assessment":"service-evaluation",form);
  if(!source)throw new Error("目前沒有足夠的已填資料，請先填寫學生能力現況及評估欄位。");
  const instruction=kind==="needs"
    ?formEvaluationInstruction("studentNeedsAssessment")
    :"你是明新科技大學資源教室輔導老師，請依學生本學期實際需要及支持安排，撰寫表單中的『特教支持服務及策略』。本欄寫資源教室會提供的服務與支持，不是任課老師摘要，也不是重述學生弱項。資源教室現有服務方向包括：1.通知任課老師學生特殊狀況與教育需求，協調必要協助並留意學習情形；2.觀察學期學習狀況，學生有需要時依規定期限提出課輔申請，輔導人員評估後提供課輔及助理人員等支持；3.特教服務諮詢；4.在校生活適應及學習關懷；5.輔導活動通知與邀請；6.與學生相關的重要資訊提醒，例如學雜費減免、選課。以上是可選的服務範圍，不是每位學生都要列滿的清單。先理解這位學生的個別需要，再選出有依據、適合本學期的少數支持，相關服務合併，每點一個重點，簡要、自然、具體。以資源教室輔導老師交代服務的口吻撰寫，不只要求任課老師做事，不用空泛目的或長篇策略原理。例：有資料支持微積分課輔評估時，可寫『留意微積分學習情形，有需要時協助提出課輔申請，經評估後安排支持。』不主動求助且有關懷需要時，可寫『持續關心在校學習與適應，協助學生表達需要。』範例僅供寫法參考，不是學生事實。未填資料不代表沒有需求，不能自行加上課輔、助理人員或任何未申請及未核定的服務；分清已安排、待評估、需要時申請。不把上述例行服務全部套入，也不因障別推定困難。依實際需要寫 1～6 點，不湊點數；保留已記載的重要安排。不附標題、聯絡資訊或署名，只輸出編號列點，每點一行。";
  const payload=await requestIspAi({text:`${instruction}\n\n【僅限目前學期 ISP 表單資料】\n${source}`,mode:"summary",section:kind==="needs"?"學期 ISP－學生需求評估":"學期 ISP－特教支持服務及策略",forceRewrite:true,documentType:"SEMESTER_ISP"});
  const result=kind==="needs"?cleanSemesterNeedsAssessment(getIspAiText(payload)):cleanSemesterStrategies(getIspAiText(payload));
  if(!result)throw new Error("AI 沒有回傳可用內容");
  return result;
}
document.querySelectorAll(".semester-ai-generate-btn").forEach(button=>{
  const undoButton=attachUndoButton(button);
  button.addEventListener("click",async()=>{
    const form=button.closest("form"),textarea=form?.querySelector(`[name="${button.dataset.aiTarget}"]`);
    const original=textarea?.value||"",oldLabel=button.textContent;
    button.disabled=true;button.textContent="AI 產生中…";
    try{
      const generated=await requestSemesterIspAi(form,button.dataset.aiKind);
      undoButton.dataset.original=original;textarea.value=generated;textarea.dispatchEvent(new Event("input",{bubbles:true}));undoButton.disabled=false;
    }catch(error){console.error(error);alert(error?.message||"AI 產生失敗，請稍後再試。");}
    finally{button.disabled=false;button.textContent=oldLabel;}
  });
});

const TEACHER_SUMMARY_STATUS_FIELDS=[
  "disabilityType","certificateCategory","disabilityFeatures","currentDisabilityStatus",
  "abilityHealth","abilitySensory","abilityMotor","abilityCognitive",
  "abilityCommunication","abilityAcademic","abilitySelfCare","abilitySocialEmotional",
  "strengthRelationship","strengthEmotion","strengthIllnessAwareness","strengthProblemSolving",
  "strengthResourceSeeking","strengthSupportSystem","strengthFamilyInteraction","strengthFamilyEconomy",
  "analysisSelfCare","analysisStudyWork","analysisMobility","analysisTransport","analysisCommunication",
  "analysisUnderstanding","analysisExpression","analysisInteraction","analysisLeisure",
  "studentNeedsAssessment","serviceEvaluationSummary"
];
const TEACHER_SUMMARY_STRATEGY_FIELDS=["disabilityType","certificateCategory","disabilityFeatures","analysisStudyWork","analysisCommunication","analysisInteraction","studentNeedsAssessment","serviceEvaluationSummary",...AI_SERVICE_PLAN_FIELDS.slice(0,14)];
const TEACHER_SUPPORT_LABELS={disabilityType:"障別",certificateCategory:"證明記載障別",disabilityFeatures:"障礙特徵",currentDisabilityStatus:"目前障礙狀況",learningSupport:"學習支持",emotionalSupport:"情緒與人際支持",environmentSupport:"生活與環境適應支持",academicPlanningSupport:"學業規劃支持",careerSupport:"生涯與轉銜支持",adminSupport:"行政與資源申請支持",supportAdjustment:"支持服務調整評估"};
function teacherSummarySource(fields){
  const values=formData();
  return fields.map(name=>{
    const value=name==="supportAdjustment"
      ?(Array.isArray(values[name])?values[name]:String(values[name]||"").split(/[、\n]/)).filter(item=>String(item).trim()!=="現有支持適切，持續維持")
      :values[name];
    const content=Array.isArray(value)?value.filter(Boolean).join("、"):String(value||"").trim();
    const group=name.endsWith("Note")?name.slice(0,-4):name;
    const label=(TEACHER_SUPPORT_LABELS[group]||aiFieldLabel(name))+(name.endsWith("Note")?"補充說明":"");
    return content?`${label}：${content}`:"";
  }).filter(Boolean).join("\n");
}
function cleanTeacherSummary(text){
  const raw=String(text||"").replace(/```[\s\S]*?```/g,m=>m.replace(/```[^\n]*\n?/g,"")).trim();
  let lines=raw.split(/\n+/).map(x=>x.replace(/^\s*(?:[-•●▪◆]|(?:\d+|[一二三四五六七八九十]+)[.、）)])\s*/,"").trim()).filter(Boolean);
  return lines.slice(0,5).map((x,i)=>`${i+1}. ${x}`).join("\n");
}
async function requestTeacherSummary(source,kind){
  const instruction=kind==="status"?"你是資源教室輔導老師，先理解學生原始資料，再挑出任課老師最需要知道的課堂學習、作業、互動或安全重點，寫成簡要的障礙現況。不要逐欄摘要或依障別推定未記載的困難，省略與課堂無關的正常健康資訊。保留具體特質、必要修課背景與有助教學的優勢，目前學期資料優先。相關內容合併，一點一件事，以一句約 20～40 字為主，不硬湊字數；有一個重點就寫一點，通常 2～3 點，最多 5 點。自然、尊重學生，不寫協助建議、空泛目的或分析過程。只輸出編號列點，每點一行。":"你是資源教室輔導老師，向需要閱讀很多學生資料的任課老師簡要交代協助重點。先理解這位學生的原始需求評估、個別背景、補充說明與本學期服務安排，再選出老師最需要留意或能協助的事情。勾選項目只是參考，不要逐項翻譯，不以已產生的障礙現況摘要為依據，不重述弱項。依實際需要提出合理協助，障別只作背景，不能套用通用清單或虛構困難。有溫度來自看見學生處境並提出適切協助，不是加客套話。相關需要合併、重要的在前，一點交代一件事；有一個重點就寫一點，通常 2～3 點，最多 5 點。每點以一句約 20～40 字為主，必要時兩個短句，不硬湊字數或漏掉重要安排。保留具體科目、情境與老師可執行的動作，不寫策略原理、空泛目的或每人相同的關懷結尾。以下只供學習寫法，不是學生事實：不主動求助可寫「遇到困難時較少主動反映，請老師適時關心並協助表達需要。」分組困難可寫「分組作業時，請老師留意參與情形，必要時協助安排分組。」微積分課輔評估可寫「微積分學習較吃力，請老師協助評估課輔需求。」明確區分已安排、待評估與目前未使用服務，不把勾選課輔寫成已安排，不承諾未核定服務。省略「現有支持適切，持續維持」，不要附聯絡人、分機或署名。輸出前刪贅字、合併重複，確認每點貼近這位學生，並交代老師能如何協助或重要服務安排。只輸出編號列點，每點一行，不要標題或分析過程。";
  const response=await fetch(ISP_AI_ENDPOINT,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({
    text:`${instruction}\n\n【${kind==="status"?"學生障別、個別特質與能力現況":"學生需求評估、個別需要與支持安排"}】\n${source}`,
    mode:"summary",section:kind==="status"?"任課老師 ISP 摘要－障礙現況":"任課老師 ISP 摘要－特教支持服務及策略",
    forceRewrite:true,documentType:"ISP"
  })});
  let payload={};try{payload=await response.json();}catch{}
  if(!response.ok)throw new Error(payload?.error||payload?.message||`AI 服務暫時無法使用（${response.status}）`);
  const result=cleanTeacherSummary(getIspAiText(payload));
  if(!result)throw new Error("AI 沒有回傳可用內容");
  return result;
}
function newbornTeacherClassDisplay(department,studentClass){
  const dept=String(department||"").trim().replace(/系$/u,""),cls=String(studentClass||"").trim();
  if(!dept)return cls;
  if(!cls)return dept;
  return cls.startsWith(dept)?cls:dept+cls;
}
function setNewbornTeacherMainButtonState(hasSummary){
  const button=$("generateTeacherSummaryBtn");if(!button)return;
  button.dataset.hasSummary=hasSummary?"1":"0";
  button.textContent=hasSummary?"查看任師摘要":"產生任課老師 ISP 摘要";
}
function clearNewbornTeacherSummary(){
  for(const id of ["teacherSummaryDepartment","teacherSummaryClass","teacherSummaryStudentName","teacherSummaryDisability","teacherSummaryAdvisor","teacherSummaryCounselor","teacherSummaryExtension","teacherSummaryStatus","teacherSummaryStrategies"]){
    const el=$(id);if(el)el.value="";
  }
  $("teacherIspSummaryPanel")?.classList.add("hidden");
  setNewbornTeacherMainButtonState(false);
}
function getNewbornTeacherSummaryData(){
  const status=$("teacherSummaryStatus")?.value.trim()||"",strategies=$("teacherSummaryStrategies")?.value.trim()||"";
  const hasAny=[status,strategies,$("teacherSummaryDepartment")?.value,$("teacherSummaryClass")?.value,$("teacherSummaryAdvisor")?.value,$("teacherSummaryCounselor")?.value,$("teacherSummaryExtension")?.value].some(v=>String(v||"").trim());
  if(!hasAny)return null;
  return {
    department:$("teacherSummaryDepartment")?.value.trim()||"",
    studentClass:$("teacherSummaryClass")?.value.trim()||"",
    studentName:$("teacherSummaryStudentName")?.value.trim()||"",
    disabilityType:$("teacherSummaryDisability")?.value.trim()||"",
    advisorName:$("teacherSummaryAdvisor")?.value.trim()||"",
    counselorName:$("teacherSummaryCounselor")?.value.trim()||"",
    counselorExtension:$("teacherSummaryExtension")?.value.trim()||"",
    status,strategies
  };
}
function loadNewbornTeacherSummary(data){
  clearNewbornTeacherSummary();
  if(!data)return;
  $("teacherSummaryDepartment").value=data.department||"";
  $("teacherSummaryClass").value=data.studentClass||"";
  $("teacherSummaryStudentName").value=data.studentName||"";
  $("teacherSummaryDisability").value=data.disabilityType||"";
  $("teacherSummaryAdvisor").value=data.advisorName||"";
  $("teacherSummaryCounselor").value=data.counselorName||"";
  $("teacherSummaryExtension").value=data.counselorExtension||"";
  $("teacherSummaryStatus").value=data.status||"";
  $("teacherSummaryStrategies").value=data.strategies||"";
  const ready=!!(data.status&&data.strategies);
  setNewbornTeacherMainButtonState(ready);
  if(ready)$("teacherIspSummaryPanel")?.classList.remove("hidden");
}
async function persistNewbornTeacherSummaryNow(){
  const data=getNewbornTeacherSummaryData();if(!data)return false;
  const id=$("docId")?.value;
  if(id){
    try{
      await updateDoc(doc(db,"adminDocuments",id),{teacherSummary:data,updatedAt:serverTimestamp()});
      window.__adminDocumentsCache?.invalidate?.(workspaceOwnerEmail());
      return true;
    }catch(error){console.warn("newborn teacher summary immediate save failed",error);return false;}
  }
  try{$("ispForm")?.requestSubmit();return true;}catch(error){console.warn("newborn teacher summary new document save failed",error);return false;}
}
async function generateNewbornTeacherSummary({force=false}={}){
  const panel=$("teacherIspSummaryPanel"),f=formData();if(!panel)return;
  const existing=getNewbornTeacherSummaryData();
  if(existing?.status&&existing?.strategies&&!force){
    panel.classList.remove("hidden");
    setNewbornTeacherMainButtonState(true);
    panel.scrollIntoView({behavior:"smooth",block:"start"});
    return;
  }
  $("teacherSummaryDepartment").value=f.department||"";
  $("teacherSummaryClass").value=newbornTeacherClassDisplay(f.department,f.studentClass);
  $("teacherSummaryStudentName").value=f.studentName||"";
  $("teacherSummaryDisability").value=f.disabilityType||f.certificateCategory||"";
  $("teacherSummaryAdvisor").value=existing?.advisorName||f.advisorName||"";
  $("teacherSummaryCounselor").value=existing?.counselorName||f.counselorName||"";
  $("teacherSummaryExtension").value=existing?.counselorExtension||f.counselorExtension||"";
  panel.classList.remove("hidden");panel.scrollIntoView({behavior:"smooth",block:"start"});
  const statusSource=teacherSummarySource(TEACHER_SUMMARY_STATUS_FIELDS);
  const strategySource=teacherSummarySource(TEACHER_SUMMARY_STRATEGY_FIELDS);
  if(!statusSource&&!strategySource){alert("「貳、現況能力摘要與特殊教育需求服務」尚無可供統整的資料。");return;}
  const button=force?$("regenerateTeacherSummaryBtn"):$("generateTeacherSummaryBtn"),old=button?.textContent||"";
  if(button){button.disabled=true;button.textContent="AI 統整中…";}
  try{
    const [status,strategies]=await Promise.all([requestTeacherSummary(statusSource,"status"),strategySource?requestTeacherSummary(strategySource,"strategies"):Promise.resolve("")]);
    $("teacherSummaryStatus").value=status;
    $("teacherSummaryStrategies").value=strategies;
    setNewbornTeacherMainButtonState(true);
    await persistNewbornTeacherSummaryNow();
  }catch(error){console.error(error);alert(error?.message||"任課老師 ISP 摘要產生失敗，請稍後再試。");}
  finally{if(button){button.disabled=false;button.textContent=button.dataset.hasSummary==="1"&&!force?"查看任師摘要":old;}}
}
function prepareTeacherSummaryTemplate(zip,summary){
  const path="word/document.xml",xml=zip.file(path)?.asText();if(!xml)return;
  const itemCount=text=>String(text||"").split(/\n+/).map(line=>line.replace(/^\s*(?:[-•●▪◆]|(?:\d+|[一二三四五六七八九十]+)[.、）)])\s*/,"").trim()).filter(Boolean).length;
  const counts={status:itemCount(summary?.status),strategy:itemCount(summary?.strategies)};
  const ns="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const documentXml=new DOMParser().parseFromString(xml,"application/xml");
  for(const paragraph of Array.from(documentXml.getElementsByTagNameNS(ns,"p"))){
    const text=Array.from(paragraph.getElementsByTagNameNS(ns,"t")).map(node=>node.textContent).join("");
    for(const node of Array.from(paragraph.getElementsByTagNameNS(ns,"t"))){
      node.textContent=node.textContent.replace("{department}系資源教室學生","資源教室學生");
    }
    const slot=text.match(/\{#(status|strategy)([1-5])\}/);
    if((slot&&Number(slot[2])>counts[slot[1]])||text.startsWith("若對學生狀況有任何疑問，請隨時與我聯繫"))paragraph.remove();
  }
  zip.file(path,new XMLSerializer().serializeToString(documentXml));
}
async function downloadNewbornTeacherSummaryData(summary){
  try{
    if(typeof window.PizZip==="undefined"||typeof window.docxtemplater==="undefined"||typeof window.saveAs==="undefined")throw new Error("Word 下載元件尚未完成載入，請重新整理頁面後再試");
    const status=String(summary?.status||"").trim(),strategies=String(summary?.strategies||"").trim();
    if(!status||!strategies)throw new Error("這份新生 ISP 尚未產生任課老師摘要");
    const counselorName=String(summary?.counselorName||"").trim().replace(/老師$/,"");
    const counselorExtension=String(summary?.counselorExtension||"").trim();
    if(!counselorName||!counselorExtension)throw new Error("任課老師摘要尚缺輔導老師姓名或分機");
    const res=await fetch("./templates/teacher-isp-summary-template.docx?v=1.5.1",{cache:"no-store"});
    if(!res.ok)throw new Error("無法讀取任課老師 ISP 摘要 Word 母版");
    const zip=new window.PizZip(await res.arrayBuffer());
    prepareTeacherSummaryTemplate(zip,summary);
    const docx=new window.docxtemplater(zip,{paragraphLoop:true,linebreaks:true,nullGetter:()=>""});
    const itemLines=text=>text.split(/\n+/).map(x=>x.replace(/^\s*(?:[-•●▪◆]|(?:\d+|[一二三四五六七八九十]+)[.、）)])\s*/,"").trim()).filter(Boolean);
    const statusItems=itemLines(status),strategyItems=itemLines(strategies);
    if(statusItems.length<1||statusItems.length>5)throw new Error("障礙現況請填寫 1～5 點，請確認列點內容");
    if(strategyItems.length<1||strategyItems.length>5)throw new Error("特教支持服務及策略請填寫 1～5 點，請確認列點內容");
    const renderData={
      department:String(summary?.department||"").trim(),
      studentClass:String(summary?.studentClass||"").trim(),
      studentName:String(summary?.studentName||"").trim(),
      disabilityType:String(summary?.disabilityType||"").trim(),
      advisorName:String(summary?.advisorName||"").trim().replace(/老師$/,""),
      counselorName,counselorExtension
    };
    for(let i=1;i<=5;i++)renderData[`status${i}`]=statusItems[i-1]?[{text:statusItems[i-1]}]:[];
    for(let i=1;i<=5;i++)renderData[`strategy${i}`]=strategyItems[i-1]?[{text:strategyItems[i-1]}]:[];
    docx.render(renderData);
    const blob=docx.getZip().generate({type:"blob",mimeType:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"});
    const safe=(renderData.studentName||"未命名").replace(/[\\/:*?"<>|]/g,"_");
    saveAs(blob,`${safe}_任課老師ISP摘要.docx`);
  }catch(error){console.error(error);alert(`Word 產生失敗：${error?.message||error}`);}
}
$("generateTeacherSummaryBtn").onclick=()=>generateNewbornTeacherSummary({force:false});
$("regenerateTeacherSummaryBtn")?.addEventListener("click",()=>generateNewbornTeacherSummary({force:true}));
$("downloadTeacherSummaryBtn").onclick=()=>downloadNewbornTeacherSummaryData(getNewbornTeacherSummaryData());
$("newbornBackToTopBtn")?.addEventListener("click",()=>{
  const target=$("ispEditor")?.querySelector(".sticky-head")||$("ispForm");
  target?.scrollIntoView({behavior:"smooth",block:"start"});
});
window.__newbornTeacherSummary={
  getData:getNewbornTeacherSummaryData,
  load:loadNewbornTeacherSummary,
  clear:clearNewbornTeacherSummary,
  downloadData:downloadNewbornTeacherSummaryData
};


function patchNewbornIspWordLayout(zip,data){
  const file=zip.file("word/document.xml");if(!file)return;
  const NS="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
  const XMLNS="http://www.w3.org/XML/1998/namespace";
  const xml=new DOMParser().parseFromString(file.asText(),"application/xml");

  const textOf=p=>[...p.getElementsByTagNameNS(NS,"t")].map(x=>x.textContent||"").join("");
  const firstRunProps=p=>p.getElementsByTagNameNS(NS,"rPr")[0]?.cloneNode(true)||null;

  function ensureParagraphProps(p){
    let pPr=[...p.childNodes].find(n=>n.nodeType===1&&n.namespaceURI===NS&&n.localName==="pPr");
    if(!pPr){pPr=xml.createElementNS(NS,"w:pPr");p.insertBefore(pPr,p.firstChild);}
    return pPr;
  }
  function setIndent(p,left=0,hanging=0){
    const pPr=ensureParagraphProps(p);
    let ind=[...pPr.childNodes].find(n=>n.nodeType===1&&n.namespaceURI===NS&&n.localName==="ind");
    if(!ind){ind=xml.createElementNS(NS,"w:ind");pPr.appendChild(ind);}
    if(left)ind.setAttributeNS(NS,"w:left",String(left));else ind.removeAttributeNS(NS,"left");
    if(hanging)ind.setAttributeNS(NS,"w:hanging",String(hanging));else ind.removeAttributeNS(NS,"hanging");
    ind.removeAttributeNS(NS,"firstLine");
  }
  function newParagraphLike(source,text,{left=0,hanging=0}={}){
    const p=xml.createElementNS(NS,"w:p");
    const sourcePPr=[...source.childNodes].find(n=>n.nodeType===1&&n.namespaceURI===NS&&n.localName==="pPr");
    if(sourcePPr)p.appendChild(sourcePPr.cloneNode(true));
    const r=xml.createElementNS(NS,"w:r");
    const rPr=firstRunProps(source);if(rPr)r.appendChild(rPr);
    const t=xml.createElementNS(NS,"w:t");t.setAttributeNS(XMLNS,"xml:space","preserve");t.textContent=text;
    r.appendChild(t);p.appendChild(r);
    setIndent(p,left,hanging);
    return p;
  }
  function replaceBlock(prefix,lines,layouts){
    const paragraphs=[...xml.getElementsByTagNameNS(NS,"p")];
    const source=paragraphs.find(p=>textOf(p).includes(prefix));if(!source||!source.parentNode)return;
    const parent=source.parentNode;
    lines.forEach((line,i)=>parent.insertBefore(newParagraphLike(source,line,layouts[i]||{}),source));
    parent.removeChild(source);
  }

  const addressLines=String(data.addressBlock||"").split("\n");
  if(addressLines.length>=3){
    // 12pt 中文約 240 twips／字；「通訊地址：」5 字，使用懸掛縮排讓自動換行對齊地址首字。
    replaceBlock("就學期間通訊（",addressLines,[
      {},
      // 「通訊地址：」5 個全形字寬約 1200 twips；配合表格儲存格位置後，頁面尺規約落在 4.9 cm。
      {left:1200,hanging:1200},
      {left:720,hanging:720}
    ]);
  }

  // 健康狀況「身體特殊症狀」下方勾選行，與標題中的「身」字起點對齊。
  // 「（一）」約 3 個全形字寬，使用 720 twips 相對縮排。
  const symptomParagraphs=[...xml.getElementsByTagNameNS(NS,"p")].filter(p=>{
    const txt=textOf(p);
    return ["癲癇","低血壓","脊柱側彎","惡性腫瘤","過敏"].some(key=>txt.includes(key));
  });
  symptomParagraphs.forEach(p=>setIndent(p,720,0));

  const certLines=String(data.certificateBlock||"").split("\n");
  if(certLines.length>=4){
    // 「身心障礙手冊（證明）：」約 11 個全形字寬；無／其他證明從「有」的核取方塊位置開始。
    replaceBlock("身心障礙手冊（證明）：",certLines,[
      {},
      {left:2640},
      // 「□無」：左縮排 4.45 cm（約 2523 twips）
      {left:2523},
      // 「□醫院診斷證明」：左縮排 6.99 cm（約 3963 twips）
      {left:3963}
    ]);
  }

  function elementChildren(node,name){
    return [...node.childNodes].filter(n=>n.nodeType===1&&n.namespaceURI===NS&&(!name||n.localName===name));
  }
  function nextElementSibling(node,name){
    let cur=node?.nextSibling||null;
    while(cur){if(cur.nodeType===1&&cur.namespaceURI===NS&&(!name||cur.localName===name))return cur;cur=cur.nextSibling;}
    return null;
  }
  function nextCell(tc){
    return nextElementSibling(tc,"tc");
  }
  function findCellByLabel(label){
    const compact=value=>String(value||"").replace(/[\s　]/g,"");
    return [...xml.getElementsByTagNameNS(NS,"tc")].find(tc=>compact(textOf(tc)).includes(compact(label)))||null;
  }
  function setCellParagraphLines(tc,value){
    if(!tc)return;
    const rawLines=String(value||"").replace(/\r\n?/g,"\n").split("\n").map(x=>x.trim()).filter(Boolean);
    if(!rawLines.length)return;

    // 新生 ISP 匯出：一般換行視為同一段文字；只有真正列點才另起段落。
    // 避免 AI 或貼上文字的「視覺換行」把正常句子切得零碎。
    const listPattern=/^(?:\d{1,2}\s*[.、．)]|[（(]\s*\d{1,2}\s*[）)]|[•●▪◆◇■□]|[-–—]\s+)/;
    const paragraphs=[];
    rawLines.forEach(line=>{
      const isList=listPattern.test(line);
      if(isList){
        paragraphs.push({text:line,isList:true});
        return;
      }
      if(!paragraphs.length){
        paragraphs.push({text:line,isList:false});
        return;
      }
      // 非列點內容直接接在上一段後面；若上一段是列點，視為該列點的續行。
      const prev=paragraphs[paragraphs.length-1];
      prev.text+=line;
    });

    const source=elementChildren(tc,"p")[0]||null;
    const sourcePPr=source?elementChildren(source,"pPr")[0]?.cloneNode(true):null;
    const sourceRPr=source?.getElementsByTagNameNS(NS,"rPr")[0]?.cloneNode(true)||null;
    elementChildren(tc).filter(n=>n.localName!=="tcPr").forEach(n=>tc.removeChild(n));
    paragraphs.forEach(item=>{
      const p=xml.createElementNS(NS,"w:p");
      if(sourcePPr)p.appendChild(sourcePPr.cloneNode(true));
      const run=xml.createElementNS(NS,"w:r");
      if(sourceRPr)run.appendChild(sourceRPr.cloneNode(true));
      const t=xml.createElementNS(NS,"w:t");t.setAttributeNS(XMLNS,"xml:space","preserve");t.textContent=item.text;
      run.appendChild(t);p.appendChild(run);tc.appendChild(p);
    });
  }
  const abilityParagraphFields=[
    ["健康狀況","abilityHealth"],["感官功能","abilitySensory"],["知覺動作","abilityMotor"],["認知能力","abilityCognitive"],
    ["溝通能力","abilityCommunication"],["學業能力","abilityAcademic"],["生活自理能力","abilitySelfCare"],["社會化及情緒行為能力","abilitySocialEmotional"]
  ];
  abilityParagraphFields.forEach(([label,key])=>{
    const value=String(data[key]||"");
    if(!value.includes("\n"))return;
    const labelCell=findCellByLabel(label);
    setCellParagraphLines(nextCell(labelCell),value);
  });

  function setCenteredSignatureCell(tc,name){
    if(!tc||!name)return;
    // 清掉簽名格內原本的空白段落，保留儲存格屬性。
    elementChildren(tc).filter(n=>n.localName!=="tcPr").forEach(n=>tc.removeChild(n));
    const p=xml.createElementNS(NS,"w:p");
    const pPr=xml.createElementNS(NS,"w:pPr");
    const jc=xml.createElementNS(NS,"w:jc");jc.setAttributeNS(NS,"w:val","center");
    pPr.appendChild(jc);p.appendChild(pPr);

    const r=xml.createElementNS(NS,"w:r");
    const rPr=xml.createElementNS(NS,"w:rPr");
    const rFonts=xml.createElementNS(NS,"w:rFonts");
    rFonts.setAttributeNS(NS,"w:ascii","DFKai-SB");
    rFonts.setAttributeNS(NS,"w:hAnsi","DFKai-SB");
    rFonts.setAttributeNS(NS,"w:eastAsia","標楷體");
    const b=xml.createElementNS(NS,"w:b");
    const sz=xml.createElementNS(NS,"w:sz");sz.setAttributeNS(NS,"w:val","32");
    const szCs=xml.createElementNS(NS,"w:szCs");szCs.setAttributeNS(NS,"w:val","32");
    rPr.appendChild(rFonts);rPr.appendChild(b);rPr.appendChild(sz);rPr.appendChild(szCs);
    r.appendChild(rPr);
    const t=xml.createElementNS(NS,"w:t");t.textContent=name;r.appendChild(t);
    p.appendChild(r);tc.appendChild(p);

    // 儲存格垂直置中。
    let tcPr=elementChildren(tc,"tcPr")[0];
    if(!tcPr){tcPr=xml.createElementNS(NS,"w:tcPr");tc.insertBefore(tcPr,tc.firstChild);}
    let vAlign=elementChildren(tcPr,"vAlign")[0];
    if(!vAlign){vAlign=xml.createElementNS(NS,"w:vAlign");tcPr.appendChild(vAlign);}
    vAlign.setAttributeNS(NS,"w:val","center");
  }

  // 資源教室輔導老師簽章欄：在下方簽章格多補一個空白段落，保留足夠蓋章高度。
  const counselorSignText=[...xml.getElementsByTagNameNS(NS,"t")].find(t=>(t.textContent||"").replace(/\s/g,"").includes("資源教室輔導老師簽章"));
  if(counselorSignText){
    let counselorTc=counselorSignText.parentNode;
    while(counselorTc&&!(counselorTc.namespaceURI===NS&&counselorTc.localName==="tc"))counselorTc=counselorTc.parentNode;
    let counselorTr=counselorTc;
    while(counselorTr&&!(counselorTr.namespaceURI===NS&&counselorTr.localName==="tr"))counselorTr=counselorTr.parentNode;
    const nextTr=nextElementSibling(counselorTr,"tr");
    if(nextTr){
      const cells=elementChildren(nextTr,"tc");
      const targetCell=cells[cells.length-1]||null;
      if(targetCell){
        const blankP=xml.createElementNS(NS,"w:p");
        const blankPPr=xml.createElementNS(NS,"w:pPr");
        blankP.appendChild(blankPPr);
        targetCell.appendChild(blankP);
      }
    }
  }

  // 找到「學生簽名」標題所在列，將下一列左側簽名格填入學生姓名。
  const signatureText=[...xml.getElementsByTagNameNS(NS,"t")].find(t=>(t.textContent||"").replace(/\s/g,"").includes("學生簽名"));
  if(signatureText){
    let tc=signatureText.parentNode;
    while(tc&&!(tc.namespaceURI===NS&&tc.localName==="tc"))tc=tc.parentNode;
    let tr=tc;
    while(tr&&!(tr.namespaceURI===NS&&tr.localName==="tr"))tr=tr.parentNode;
    const nextTr=nextElementSibling(tr,"tr");
    const signatureCell=nextTr?elementChildren(nextTr,"tc")[0]:null;
    setCenteredSignatureCell(signatureCell,String(data.studentName||"").trim());
  }

  zip.file("word/document.xml",new XMLSerializer().serializeToString(xml));
}

$("downloadBtn").onclick=async()=>{
  try{
    if (typeof window.PizZip === "undefined") throw new Error("Word 元件 PizZip 載入失敗，請重新整理頁面後再試");
    if (typeof window.docxtemplater === "undefined") throw new Error("Word 元件 Docxtemplater 載入失敗，請重新整理頁面後再試");
    if (typeof window.saveAs === "undefined") throw new Error("下載元件 FileSaver 載入失敗，請重新整理頁面後再試");
    const f=formData();
    const res=await fetch("./templates/ISP-template-v0.4.2.docx?v=1.0.12",{cache:"no-store"});
    if(!res.ok) throw new Error("無法讀取 ISP Word 母版");
    const buf=await res.arrayBuffer();
    const zip=new window.PizZip(buf);
    const docx=new window.docxtemplater(zip,{paragraphLoop:true,linebreaks:true,nullGetter:()=>""});
    const renderedData=exportData(f);
    docx.render(renderedData);
    patchNewbornIspWordLayout(docx.getZip(),renderedData);
    const blob=docx.getZip().generate({type:"blob",mimeType:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"});
    const safe=(f.studentName||"未命名").replace(/[\\/:*?"<>|]/g,"_");
    saveAs(blob,`${safe}_新生ISP總表.docx`);
  }catch(err){ console.error(err); alert(`Word 產生失敗：${err?.message||err}`); }
};

function semesterExportData(f){
  const strengthBlock=semesterStrengths.map(([name,label],index)=>`(${index+1})${label} ${["良好","尚可","弱"].map(x=>`${((x==="弱"&&["弱","待加強"].includes(f[name]))||f[name]===x)?"■":"□"}${x}`).join(" ")}`).join("\n");
  const analysisBlock=semesterAnalyses.map(([name,label,options],index)=>`(${index+1})${ratingLine(label,f[name],options)}`).join("\n");
  const strategyLines=String(f.serviceEvaluationSummary||"").split(/\n+/).map(line=>line.replace(/^\s*(?:[-•●▪◆]|(?:\d+|[一二三四五六七八九十]+)[.、）])\s*/,"").trim()).filter(Boolean);
  const supportItems=strategyLines.map((text,index)=>({text:`${index+1}. ${text}`}));
  return {...f,fillDateText:dateText(f.fillDate),strengthBlock,analysisBlock,supportItems};
}
$("downloadSemesterIspBtn").onclick=async()=>{
  try{
    if(typeof window.PizZip==="undefined"||typeof window.docxtemplater==="undefined"||typeof window.saveAs==="undefined")throw new Error("Word 下載元件尚未完成載入，請重新整理頁面後再試");
    const f=serializeForm($("semesterIspForm"));
    const res=await fetch("./templates/semester-isp-template.docx?v=1.6.2",{cache:"no-store"});
    if(!res.ok)throw new Error("無法讀取學期 ISP Word 母版");
    const zip=new window.PizZip(await res.arrayBuffer());
    const docx=new window.docxtemplater(zip,{paragraphLoop:true,linebreaks:true,nullGetter:()=>""});
    docx.render(semesterExportData(f));
    const blob=docx.getZip().generate({type:"blob",mimeType:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"});
    const safe=(f.studentName||"未命名").replace(/[\\/:*?"<>|]/g,"_");
    saveAs(blob,`${safe}_${f.academicYear||""}學年度第${f.semester||""}學期_ISP.docx`);
  }catch(error){console.error(error);alert(`Word 產生失敗：${error?.message||error}`);}
};

// 課表格式優化：資料只保存在目前頁面記憶體，不讀寫 Firestore。
const timetablePeriods=[
  {period:1,start:"0810",end:"0900",time:"08:10–09:00"},
  {period:2,start:"0910",end:"1000",time:"09:10–10:00"},
  {period:3,start:"1010",end:"1100",time:"10:10–11:00"},
  {period:4,start:"1110",end:"1200",time:"11:10–12:00"},
  {period:5,start:"1310",end:"1400",time:"13:10–14:00"},
  {period:6,start:"1410",end:"1500",time:"14:10–15:00"},
  {period:7,start:"1510",end:"1600",time:"15:10–16:00"},
  {period:8,start:"1610",end:"1700",time:"16:10–17:00"},
  {period:9,start:"1710",end:"1800",time:"17:10–18:00"},
  {period:10,start:"1745",end:"1830",time:"17:45–18:30"},
  {period:11,start:"1830",end:"1915",time:"18:30–19:15"},
  {period:12,start:"1915",end:"2000",time:"19:15–20:00"},
  {period:13,start:"2010",end:"2055",time:"20:10–20:55"},
  {period:14,start:"2055",end:"2140",time:"20:55–21:40"},
  {period:15,start:"2145",end:"2230",time:"21:45–22:30"}
];
let timetableClipboardHtml="";
let parsedTimetable=null;

function timetablePlainText(html){
  const holder=document.createElement("div");
  holder.innerHTML=html;
  holder.querySelectorAll("script,style,noscript").forEach(node=>node.remove());
  return holder.textContent||"";
}

function timetableCellLines(cell){
  const holder=document.createElement("div");
  holder.innerHTML=cell.innerHTML
    .replace(/<br\s*\/?>/gi,"\n")
    .replace(/<\/(?:div|p|li|section|article|h[1-6])>/gi,"\n");
  return (holder.textContent||"").split(/\n+/).map(line=>line.replace(/\u00a0/g," ").trim()).filter(Boolean);
}

function removeEnglishCourseName(line){
  return line
    .replace(/[A-Za-z][A-Za-z0-9\s.,()\/&:'’+\-]*/g," ")
    .replace(/\s+/g," ")
    .trim();
}

function splitTimetableTeacherLocation(text){
  const value=(text||"").replace(/\s+/g," ").trim();
  if(!value)return [];
  const parts=value.split(" ").filter(Boolean);
  const first=parts[0]||"";
  const compoundSurname=/^(歐陽|司馬|上官|諸葛|夏侯|東方|尉遲|公孫)/.test(first);
  const teacherLength=compoundSurname?4:3;
  const teacher=first.slice(0,teacherLength);
  const locationInFirst=first.slice(teacherLength);
  if(teacher.length>=2&&/(?:樓|館|校區|教室|實驗室)/.test(locationInFirst)){
    return [teacher,[locationInFirst,...parts.slice(1)].filter(Boolean).join(" ")];
  }
  if(parts.length>1)return [first,parts.slice(1).join(" ")];
  const location=value.slice(teacherLength);
  return teacher.length>=2&&/(?:樓|館|校區|教室|實驗室)/.test(location)?[teacher,location]:[value];
}

// 同時支援「四技旅館一甲」及校務系統常見的縮寫「四旅一甲」。
const timetableClassPattern=/(?:四技|二技|五專|二專|進修(?:部)?|碩士|碩研|博士)[\u3400-\u9fffA-Za-z0-9()（）／/、_-]*?[甲乙丙丁戊己]|技[\u3400-\u9fffA-Za-z0-9]{1,8}?[一二三四五六][甲乙丙丁戊己]|(?:日|夜)?[四二五][\u3400-\u9fffA-Za-z0-9]{1,8}?[一二三四五六][甲乙丙丁戊己]/;

function arrangeTimetableCourseLines(lines){
  const unique=[...new Set(lines.map(line=>line.trim()).filter(Boolean))];
  if(!unique.length)return [];
  const joined=unique.join(" ").replace(/\s+/g," ").trim();
  const classMatch=joined.match(timetableClassPattern);
  if(!classMatch)return unique;
  const className=classMatch[0].trim();
  const before=joined.slice(0,classMatch.index).trim();
  const after=joined.slice(classMatch.index+classMatch[0].length).trim();
  const teachingMode=before.match(/(同步遠距教學|非同步遠距教學|遠距教學|遠距授課|實體教學|實體授課)$/);
  const courseInfo=teachingMode
    ? [before.slice(0,teachingMode.index).trim(),teachingMode[0]].filter(Boolean)
    : before.split(/\s+/).filter(Boolean);
  return [...courseInfo,className,...splitTimetableTeacherLocation(after)];
}

function cleanTimetableCourse(cell){
  const ignored=/^(課程|Course|星期|Mon|Tue|Wed|Thu|Thr|Fri|Sat|Sun)$/i;
  const lines=timetableCellLines(cell)
    .map(removeEnglishCourseName)
    .map(line=>line.replace(/^[｜|]+|[｜|]+$/g,"").trim())
    .filter(line=>line&&!ignored.test(line));
  return arrangeTimetableCourseLines(lines).join("\n");
}

function timetablePeriodFromCell(cell){
  const text=(cell.textContent||"").replace(/\u00a0/g," ").trim();
  const firstLine=timetableCellLines(cell)[0]||"";
  const linePeriod=firstLine.match(/^(1[0-5]|[1-9])$/);
  if(linePeriod)return timetablePeriods.find(item=>item.period===Number(linePeriod[1]))||null;
  const leading=text.match(/^\s*(1[0-5]|[1-9])(?=\s|$|[^0-9])/);
  if(leading){
    const period=Number(leading[1]);
    const found=timetablePeriods.find(item=>item.period===period);
    if(found)return found;
  }
  const digits=text.replace(/\D/g,"");
  const twoDigit=Number(digits.slice(0,2));
  const compactPeriod=digits.length>=10&&twoDigit>=10&&twoDigit<=15?twoDigit:Number(digits[0]);
  return timetablePeriods.find(item=>item.period===compactPeriod)||null;
}

function validTimetableClass(value){
  const candidate=(value||"").replace(/\s+/g,"").trim();
  return candidate.match(timetableClassPattern)?.[0]||"";
}

function timetableClassFromSource(text,studentId){
  const normalized=(text||"").replace(/\u00a0/g," ");
  const must=normalized.match(/MUST\s*Stdinfo\s+([^\s]{2,30})\s+(?:[A-Za-z]\d{7,12}|\d{7,12})/i);
  const mustClass=validTimetableClass(must?.[1]);
  if(mustClass)return mustClass;

  const labeled=normalized.match(/(?:學生)?班級\s*[:：]?\s*([^\s]{2,30})/);
  const labeledClass=validTimetableClass(labeled?.[1]);
  if(labeledClass)return labeledClass;

  if(studentId){
    const beforeId=normalized.match(new RegExp("(" + timetableClassPattern.source + ")\\s*" + studentId,"i"));
    if(beforeId?.[1])return beforeId[1];
  }
  return "";
}

function inferTimetableClassFromCourses(courses){
  const uniqueCourses=[...new Set(Object.values(courses).filter(Boolean))];
  const counts=new Map();
  uniqueCourses.forEach(course=>{
    const className=course.match(timetableClassPattern)?.[0];
    if(className)counts.set(className,(counts.get(className)||0)+1);
  });
  const ranked=[...counts.entries()].sort((a,b)=>b[1]-a[1]);
  if(!ranked.length||ranked.length>1&&ranked[0][1]===ranked[1][1])return "";
  return ranked[0][0];
}

const timetableModeConfig={
  general:{days:[1,2,3,4,5,6],labels:["星期一","星期二","星期三","星期四","星期五","星期六"]},
  weekend:{days:[6,7],labels:["星期六","星期日"]}
};

function parseTimetableHtml(html,mode="general"){
  if(!html)throw new Error("沒有取得網站表格格式，請直接從網站按 Ctrl+A、Ctrl+C 後貼上。");
  const config=timetableModeConfig[mode]||timetableModeConfig.general;
  const holder=document.createElement("div");
  holder.innerHTML=html;
  const tables=[...holder.querySelectorAll("table")];
  const table=tables.find(item=>config.labels.every(day=>(item.textContent||"").includes(day)));
  if(!table)throw new Error(mode==="weekend"?"找不到包含星期六、星期日的課表，請確認已複製完整頁面。":"找不到課表。請確認貼上的是『本學期課表查詢』完整頁面。");
  const allText=(holder.textContent||"").replace(/\u00a0/g," ");
  const academic=allText.match(/(\d{3})\s*學年[\s\S]{0,20}?第?\s*([123])\s*學期/);
  const id=allText.match(/學號\s*(?:\(\s*Std\.?\s*ID\s*\))?\s*[:：]?\s*([A-Za-z]\d{7,12}|\d{7,12})/i);
  const name=allText.match(/姓名\s*(?:\(\s*Name\s*\))?\s*[:：]?\s*([\u3400-\u9fffO○〇]{2,10})/i);
  const explicitStudentClass=timetableClassFromSource(allText,id?.[1]||"");
  const rows=[...table.rows];
  const header=rows.find(row=>config.labels.every(day=>(row.textContent||"").includes(day)));
  if(!header)throw new Error("課表星期欄位無法辨識。");
  const headers=[...header.cells].map(cell=>(cell.textContent||"").replace(/\s+/g,""));
  const dayIndexes=config.labels.map(day=>headers.findIndex(text=>text.includes(day)));
  if(dayIndexes.some(index=>index<0))throw new Error(`課表缺少${config.labels.join("、")}欄位，請重新複製完整頁面。`);
  const courses={};
  timetablePeriods.forEach(item=>{for(let day=1;day<=7;day++)courses[`p${item.period}d${day}`]=""});
  for(const row of rows){
    if(row===header||row.cells.length<Math.max(...dayIndexes)+1)continue;
    const period=timetablePeriodFromCell(row.cells[0]);
    if(!period)continue;
    dayIndexes.forEach((cellIndex,dayOffset)=>{
      const dayNumber=config.days[dayOffset];
      courses[`p${period.period}d${dayNumber}`]=cleanTimetableCourse(row.cells[cellIndex]);
    });
  }
  return {
    academicYear:academic?.[1]||"",
    semester:academic?.[2]||"",
    studentId:id?.[1]||"",
    studentName:name?.[1]?.replace(/[｜|].*$/,"")||"",
    studentClass:explicitStudentClass||inferTimetableClassFromCourses(courses),
    classSource:explicitStudentClass?"document":"inferred",
    timetableMode:mode,
    courses
  };
}

function renderTimetablePreview(data){
  $("timetableMeta").textContent=`${data.academicYear||"未辨識"}學年第${data.semester||"未辨識"}學期　學號：${data.studentId||"未辨識"}　姓名：${data.studentName||"未辨識"}`;
  $("timetableStudentClass").value=data.studentClass||"";
  $("timetableClassHint").textContent=data.classSource==="document"
    ?"已從學生資料辨識班級。"
    :data.studentClass?"目前依課程班級多數推測，下載前請確認。":"未辨識到班級，請先輸入再下載。";
  const config=timetableModeConfig[data.timetableMode]||timetableModeConfig.general;
  $("timetablePreviewHead").innerHTML=`<tr><th>節次／時間</th>${config.labels.map(label=>`<th>${label}</th>`).join("")}</tr>`;
  const body=$("timetablePreviewBody");body.innerHTML="";
  const visiblePeriods=timetablePeriods.filter(item=>config.days.some(day=>data.courses[`p${item.period}d${day}`]));
  for(const item of visiblePeriods){
    const row=document.createElement("tr");
    const periodCell=document.createElement("td");periodCell.textContent=`${item.period}\n${item.time}`;row.appendChild(periodCell);
    for(const day of config.days){const cell=document.createElement("td");cell.textContent=data.courses[`p${item.period}d${day}`]||"";row.appendChild(cell);}
    body.appendChild(row);
  }
  $("timetablePreview").classList.remove("hidden");
}

function runTimetableParsing(){
  const status=$("timetableStatus");status.classList.remove("error");
  try{
    parsedTimetable=parseTimetableHtml(timetableClipboardHtml,$("timetableType").value);
    renderTimetablePreview(parsedTimetable);
    status.textContent="課表已完成整理。請確認預覽後下載 Word。";
  }catch(error){parsedTimetable=null;$("timetablePreview").classList.add("hidden");status.textContent=error.message;status.classList.add("error");}
}

$("openTimetableBtn").onclick=()=>showPage("timetable");
$("timetablePaste").addEventListener("paste",event=>{
  event.preventDefault();
  timetableClipboardHtml=event.clipboardData?.getData("text/html")||"";
  const plain=event.clipboardData?.getData("text/plain")||timetablePlainText(timetableClipboardHtml);
  $("timetablePaste").textContent=plain;
  $("timetableStatus").textContent="已貼上內容，請按「格式優化」。";
  $("timetableStatus").classList.remove("error");
  $("timetablePreview").classList.add("hidden");parsedTimetable=null;
});
$("parseTimetableBtn").onclick=runTimetableParsing;
$("timetableType").addEventListener("change",()=>{
  parsedTimetable=null;
  $("timetablePreview").classList.add("hidden");
  $("timetableStatus").textContent="課表類型已變更，請重新按「格式優化」。";
  $("timetableStatus").classList.remove("error");
});
$("timetableStudentClass").addEventListener("input",event=>{
  if(!parsedTimetable)return;
  parsedTimetable.studentClass=event.target.value.trim();
  parsedTimetable.classSource="manual";
  $("timetableClassHint").textContent="已使用人工確認的學生班級。";
});
$("clearTimetableBtn").onclick=()=>{timetableClipboardHtml="";parsedTimetable=null;$("timetablePaste").textContent="";$("timetableStatus").textContent="";$("timetablePreview").classList.add("hidden");};
$("downloadTimetableBtn").onclick=async()=>{
  if(!parsedTimetable){alert("請先貼上課表並完成格式優化。");return;}
  parsedTimetable.studentClass=$("timetableStudentClass").value.trim();
  if(!parsedTimetable.studentClass){alert("請先確認並輸入學生班級，再下載 Word。");return;}
  try{
    const weekendMode=parsedTimetable.timetableMode==="weekend";
    const template=weekendMode?"timetable-weekend-template.docx":"timetable-template.docx";
    const response=await fetch(`./templates/${template}?v=1.4.0`,{cache:"no-store"});
    if(!response.ok)throw new Error("無法讀取課表 Word 母版");
    const zip=new window.PizZip(await response.arrayBuffer());
    const word=new window.docxtemplater(zip,{paragraphLoop:true,linebreaks:true,nullGetter:()=>""});
    const periodVisibility={};
    const outputDays=weekendMode?[6,7]:[1,2,3,4,5,6];
    for(let period=1;period<=15;period++)periodVisibility[`show${period}`]=outputDays.some(day=>parsedTimetable.courses[`p${period}d${day}`]);
    word.render({...parsedTimetable,...parsedTimetable.courses,...periodVisibility});
    const blob=word.getZip().generate({type:"blob",mimeType:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"});
    const safe=(parsedTimetable.studentName||parsedTimetable.studentId||"未命名").replace(/[\\/:*?"<>|]/g,"_");
    saveAs(blob,`${safe}_課表.docx`);
  }catch(error){console.error(error);alert(`Word 產生失敗：${error?.message||error}`);}
};

// 成績格式優化：同一入口自動辨識期中／學期，內容僅保存在頁面記憶體。
let gradeClipboardHtml="";
let gradeClipboardText="";
let parsedGrade=null;
const gradeEscape=value=>String(value??"").replace(/[&<>"']/g,char=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));

function gradeCellText(cell){
  return (cell?.innerText||cell?.textContent||"").replace(/\u00a0/g," ").replace(/[ \t]+/g," ").trim();
}

function gradeRowsFromClipboard(html,plain){
  const rows=[];
  if(html){
    const doc=new DOMParser().parseFromString(html,"text/html");
    doc.querySelectorAll("table").forEach(table=>{
      const tableRows=[];
      table.querySelectorAll(":scope > thead > tr, :scope > tbody > tr, :scope > tfoot > tr, :scope > tr").forEach(row=>{
        const cells=[...row.children].filter(cell=>/^(TD|TH)$/.test(cell.tagName)).map(gradeCellText);
        if(cells.length)tableRows.push(cells);
      });
      if(tableRows.length)rows.push(tableRows);
    });
  }
  if(!rows.length&&plain){
    const tabRows=plain.split(/\r?\n/).map(line=>line.split("\t").map(value=>value.trim())).filter(row=>row.length>1);
    if(tabRows.length)rows.push(tabRows);
  }
  return rows;
}

function gradeHeaderIndex(row,patterns,excluded=[]){
  return row.findIndex(cell=>patterns.some(pattern=>pattern.test(cell))&&!excluded.some(pattern=>pattern.test(cell)));
}

function cleanChineseCourseName(value){
  return value
    .split(/\r?\n/)
    .map(line=>line.replace(/[A-Za-z][A-Za-z0-9 .,'&/:()\-]*/g," ").replace(/\s+/g," ").trim())
    .filter(line=>/[\u3400-\u9fff]/.test(line))
    .join(" ")
    .replace(/\s*[-–—]\s*$/g,"")
    .trim();
}

function cleanChineseValue(value){
  const chinese=(value||"").match(/[\u3400-\u9fff]+(?:[／/、－-][\u3400-\u9fff]+)*/g);
  return chinese?chinese.join(""):String(value||"").trim();
}

function gradeMetadata(text){
  const normalized=(text||"").replace(/\s+/g," ");
  const year=normalized.match(/(\d{2,3})\s*學年/);
  const semester=normalized.match(/(?:第\s*)?([12])\s*學期/);
  const studentId=normalized.match(/(?:學號(?:\s*\(\s*Std\.?\s*ID\s*\))?|Std\.?\s*ID)\s*[:：]?\s*([A-Za-z0-9_-]+)/i);
  const studentName=normalized.match(/(?:姓名(?:\s*\(\s*Name\s*\))?|Name)\s*[:：]?\s*([^\s｜|]+)/i);
  return {academicYear:year?.[1]||"",semester:semester?.[1]||"",studentId:studentId?.[1]||"",studentName:studentName?.[1]||""};
}

function findGradeTable(tables){
  for(const rows of tables){
    const headerIndex=rows.findIndex(row=>row.some(cell=>/課號|Course\s*ID/i.test(cell))&&row.some(cell=>/課名|Course\s*Title/i.test(cell)));
    if(headerIndex>=0)return {rows,headerIndex};
  }
  return null;
}

function parseGradeClipboard(html,plain){
  const tables=gradeRowsFromClipboard(html,plain);
  const target=findGradeTable(tables);
  if(!target)throw new Error("沒有辨識到成績表格，請重新圈選包含欄位標題與成績內容的範圍再複製。");
  const header=target.rows[target.headerIndex];
  const type=header.some(cell=>/期中成績|Mid\s*Term/i.test(cell))?"midterm":"semester";
  const courseIdIndex=gradeHeaderIndex(header,[/課號/i,/Course\s*ID/i]);
  const courseNameIndex=gradeHeaderIndex(header,[/^\s*課名/i]);
  const unitsIndex=gradeHeaderIndex(header,[/學分/i,/Units?/i]);
  const selectionIndex=gradeHeaderIndex(header,[/選別/i,/Required|Elective/i]);
  const classIndex=gradeHeaderIndex(header,[/班別/i,/Class/i]);
  const midtermIndex=gradeHeaderIndex(header,[/期中成績/i,/Mid\s*Term/i]);
  const finalIndex=gradeHeaderIndex(header,[/學期成績/i,/Final/i]);
  const scoreIndex=gradeHeaderIndex(header,[/^\s*成績/i,/Score/i]);
  if(courseIdIndex<0||courseNameIndex<0)throw new Error("成績欄位不完整，請將課號與課名欄位一起圈選複製。");
  const courses=target.rows.slice(target.headerIndex+1).map(row=>({
    courseId:(row[courseIdIndex]||"").replace(/\s+/g," ").trim(),
    courseName:cleanChineseCourseName(row[courseNameIndex]||""),
    className:classIndex>=0?cleanChineseValue(row[classIndex]):"",
    selection:selectionIndex>=0?cleanChineseValue(row[selectionIndex]):"",
    units:unitsIndex>=0?(row[unitsIndex]||"").trim():"",
    midterm:midtermIndex>=0?(row[midtermIndex]||"").trim():"",
    final:finalIndex>=0?(row[finalIndex]||"").trim():"",
    score:scoreIndex>=0?(row[scoreIndex]||"").trim():""
  })).filter(course=>course.courseId&&!/課號|Course\s*ID/i.test(course.courseId)&&course.courseName);
  if(!courses.length)throw new Error("已找到成績欄位，但沒有辨識到課程內容；請確認圈選範圍包含課程資料列。");
  const result={type,courses,...gradeMetadata(plain||timetablePlainText(html))};
  if(type==="semester"){
    const summaryHeaders=["共修學分","實得學分","未過學分","總分","平均","操行","名次"];
    const summary={};
    for(const rows of tables){
      const index=rows.findIndex(row=>summaryHeaders.filter(label=>row.some(cell=>cell.includes(label))).length>=3);
      if(index<0)continue;
      const values=rows[index+1]||[];
      summaryHeaders.forEach((label,position)=>{
        const column=rows[index].findIndex(cell=>cell.includes(label));
        summary[["totalUnits","earnedUnits","failedUnits","totalScore","average","conduct","rank"][position]]=column>=0?(values[column]||"").trim():"";
      });
      break;
    }
    Object.assign(result,{totalUnits:"",earnedUnits:"",failedUnits:"",totalScore:"",average:"",conduct:"",rank:""},summary);
  }
  return result;
}

function renderGradePreview(data){
  $("gradeMeta").textContent=`${data.academicYear||"未辨識"}學年第${data.semester||"未辨識"}學期　學號：${data.studentId||"未辨識"}　姓名：${data.studentName||"未辨識"}　｜　${data.type==="midterm"?"期中成績":"學期成績"}`;
  const headers=data.type==="midterm"?["課號","課名","班別","選別","學分","期中成績","學期成績"]:["課號","課名","學分","選別","成績"];
  const fields=data.type==="midterm"?["courseId","courseName","className","selection","units","midterm","final"]:["courseId","courseName","units","selection","score"];
  $("gradePreviewHead").innerHTML=`<tr>${headers.map(header=>`<th>${header}</th>`).join("")}</tr>`;
  $("gradePreviewBody").innerHTML=data.courses.map(course=>`<tr>${fields.map(field=>`<td${["midterm","final","score"].includes(field)&&isFailingGrade(course[field])?' class="grade-failing"':""}>${gradeEscape(course[field]??"")}</td>`).join("")}</tr>`).join("");
  if(data.type==="semester"){
    $("gradeSummaryBody").innerHTML=`<tr>${["totalUnits","earnedUnits","failedUnits","totalScore","average","conduct","rank"].map(field=>`<td>${gradeEscape(data[field]||"")}</td>`).join("")}</tr>`;
    $("gradeSummaryWrap").classList.remove("hidden");
  }else $("gradeSummaryWrap").classList.add("hidden");
  $("gradePreview").classList.remove("hidden");
}

$("openGradeBtn").onclick=()=>showPage("grade");
$("gradePaste").addEventListener("paste",event=>{
  event.preventDefault();
  gradeClipboardHtml=event.clipboardData?.getData("text/html")||"";
  gradeClipboardText=event.clipboardData?.getData("text/plain")||timetablePlainText(gradeClipboardHtml);
  $("gradePaste").textContent=gradeClipboardText;
  $("gradeStatus").textContent="已貼上內容，請按「格式優化」。";
  $("gradeStatus").classList.remove("error");
  $("gradePreview").classList.add("hidden");parsedGrade=null;
});
$("parseGradeBtn").onclick=()=>{
  const status=$("gradeStatus");status.classList.remove("error");
  try{
    parsedGrade=parseGradeClipboard(gradeClipboardHtml,gradeClipboardText||$("gradePaste").innerText);
    renderGradePreview(parsedGrade);
    status.textContent=`已辨識為${parsedGrade.type==="midterm"?"期中":"學期"}成績，共 ${parsedGrade.courses.length} 門課。`;
  }catch(error){parsedGrade=null;$("gradePreview").classList.add("hidden");status.textContent=error.message;status.classList.add("error");}
};
$("clearGradeBtn").onclick=()=>{gradeClipboardHtml="";gradeClipboardText="";parsedGrade=null;$("gradePaste").textContent="";$("gradeStatus").textContent="";$("gradePreview").classList.add("hidden");};
$("downloadGradeBtn").onclick=async()=>{
  if(!parsedGrade){alert("請先貼上成績並完成格式優化。");return;}
  try{
    const template=parsedGrade.type==="midterm"?"grade-midterm-template.docx":"grade-semester-template.docx";
    const response=await fetch(`./templates/${template}?v=1.2.1`,{cache:"no-store"});
    if(!response.ok)throw new Error("無法讀取成績 Word 母版");
    const zip=new window.PizZip(await response.arrayBuffer());
    const word=new window.docxtemplater(zip,{paragraphLoop:true,linebreaks:true,nullGetter:()=>""});
    word.render(parsedGrade);
    styleFailingGradeCells(word.getZip());
    const blob=word.getZip().generate({type:"blob",mimeType:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"});
    const safe=(parsedGrade.studentName||parsedGrade.studentId||"未命名").replace(/[\\/:*?"<>|]/g,"_");
    saveAs(blob,`${safe}_${parsedGrade.type==="midterm"?"期中":"學期"}成績.docx`);
  }catch(error){console.error(error);alert(`Word 產生失敗：${error?.message||error}`);}
};

// ISP 簽收表：一次解析多份整理後課表，所有資料只留在目前頁面記憶體。
let receiptStudents=[];
const WORD_NS="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const receiptClassPattern=timetableClassPattern;

function maskReceiptStudentName(name){
  const chars=Array.from((name||"").trim());
  if(chars.length<2)return name||"";
  return `${chars[0]}○${chars.slice(2).join("")}`;
}

function wordNodeText(node){
  let output="";
  for(const child of node.childNodes||[]){
    if(child.localName==="t")output+=child.textContent||"";
    else if(child.localName==="br"||child.localName==="cr")output+="\n";
    else{
      output+=wordNodeText(child);
      if(child.localName==="p")output+="\n";
    }
  }
  return output.replace(/\u00a0/g," ");
}

function parseReceiptCourseCell(cell){
  // Word 畫面可能自動折行，但 XML 仍是一整段；依班級位置拆出各欄資料。
  const text=wordNodeText(cell).replace(/\u00a0/g," ").replace(/\s+/g," ").trim();
  const classMatch=text.match(receiptClassPattern);
  if(!classMatch||!classMatch.index)return null;
  const className=classMatch[0];
  const before=text.slice(0,classMatch.index).trim();
  const after=text.slice(classMatch.index+classMatch[0].length).trim();
  const teacher=splitTimetableTeacherLocation(after)[0]||"";
  const courseName=before
    .replace(/\s+(?=(?:同步遠距教學|非同步遠距教學|遠距教學|遠距授課|實體教學|實體授課)$)/,"－")
    .trim();
  if(!courseName)return null;
  return {courseName,className,teacher};
}

async function parseReceiptTimetableFile(file){
  const zip=new window.PizZip(await file.arrayBuffer());
  const xmlFile=zip.file("word/document.xml");
  if(!xmlFile)throw new Error("不是可辨識的 Word 課表");
  const xml=new DOMParser().parseFromString(xmlFile.asText(),"application/xml");
  if(xml.getElementsByTagName("parsererror").length)throw new Error("Word 內容無法讀取");
  const allText=[...xml.getElementsByTagNameNS(WORD_NS,"t")].map(node=>node.textContent||"").join(" ").replace(/\s+/g," ");
  const paragraphTexts=[...xml.getElementsByTagNameNS(WORD_NS,"p")].map(node=>wordNodeText(node).replace(/\s+/g," ").trim()).filter(Boolean);
  const studentInfoText=paragraphTexts.find(text=>/學號/.test(text)&&/姓名/.test(text))||allText;
  const academic=allText.match(/(\d{2,3})\s*學年[\s\S]{0,30}?第?\s*([123])\s*學期/);
  const id=studentInfoText.match(/學號\s*(?:\(\s*Std\.?\s*ID\s*\))?\s*[:：]?\s*([A-Za-z]\d{7,12}|\d{7,12})/i);
  const name=studentInfoText.match(/姓名\s*(?:\(\s*Name\s*\))?\s*[:：]?\s*([\u3400-\u9fffO○〇]{2,10})/i);
  const classInfo=studentInfoText.match(/班級\s*[:：]?\s*((?:四技|二技|五專|二專|進修(?:部)?|碩士|碩研|博士)[\u3400-\u9fffA-Za-z0-9()（）／/、_-]*?[甲乙丙丁戊己])/);
  const tables=[...xml.getElementsByTagNameNS(WORD_NS,"tbl")];
  if(!tables.length)throw new Error("找不到課表表格");
  const rows=[...tables[0].getElementsByTagNameNS(WORD_NS,"tr")];
  const courses=[];
  const seen=new Set();
  rows.slice(1).forEach(row=>{
    const cells=[...row.childNodes].filter(node=>node.localName==="tc");
    cells.slice(1).forEach(cell=>{
      const course=parseReceiptCourseCell(cell);
      if(!course)return;
      const key=`${course.courseName}|${course.className}|${course.teacher}`;
      if(!seen.has(key)){seen.add(key);courses.push(course);}
    });
  });
  if(!courses.length)throw new Error("沒有辨識到課程資料");
  const classCounts=new Map();
  courses.forEach(course=>{if(course.className)classCounts.set(course.className,(classCounts.get(course.className)||0)+1);});
  const rankedClasses=[...classCounts.entries()].sort((a,b)=>b[1]-a[1]);
  const explicitClass=(classInfo?.[1]||"").trim();
  const inferredClass=!explicitClass&&rankedClasses.length&&(
    rankedClasses.length===1||rankedClasses[0][1]>rankedClasses[1][1]
  )?rankedClasses[0][0]:"";
  return {
    key:id?.[1]||`${name?.[1]||file.name}-${file.size}`,
    fileName:file.name,
    academicYear:academic?.[1]||"",
    semester:academic?.[2]||"",
    studentId:id?.[1]||"",
    studentName:(name?.[1]||"").replace(/[｜|].*$/,"").trim(),
    studentClass:explicitClass||inferredClass,
    classSource:explicitClass?"document":inferredClass?"inferred":"missing",
    courses
  };
}

function receiptStudentStatus(student){
  if(!student.studentName)return {type:"error",text:"學生姓名未辨識"};
  if(student.courses.some(course=>!course.teacher))return {type:"error",text:"任課老師未辨識"};
  if(!student.studentClass)return {type:"warning",text:"班級待確認"};
  if(student.classSource==="inferred")return {type:"warning",text:"班級為推測值"};
  return {type:"ok",text:"辨識完成"};
}

function renderReceiptReview(){
  const body=$("receiptReviewBody");body.innerHTML="";
  receiptStudents.forEach(student=>{
    const teachers=new Set(student.courses.map(course=>course.teacher).filter(Boolean));
    const status=receiptStudentStatus(student);
    const row=document.createElement("tr");
    row.innerHTML=`<td>${gradeEscape(student.fileName)}</td><td>${gradeEscape(maskReceiptStudentName(student.studentName)||"未辨識")}</td><td><input class="receipt-class-input" value="${gradeEscape(student.studentClass)}" aria-label="${gradeEscape(student.studentName)}的班級"></td><td>${student.courses.length}</td><td>${teachers.size}</td><td><span class="receipt-state ${status.type}">${status.text}</span></td><td><button type="button" class="delete-doc receipt-remove">移除</button></td>`;
    row.querySelector(".receipt-class-input").addEventListener("change",event=>{student.studentClass=event.target.value.trim();student.classSource="manual";renderReceiptReview();});
    row.querySelector(".receipt-remove").onclick=()=>{receiptStudents=receiptStudents.filter(item=>item!==student);renderReceiptReview();};
    body.appendChild(row);
  });
  const years=[...new Set(receiptStudents.map(item=>item.academicYear).filter(Boolean))];
  const semesters=[...new Set(receiptStudents.map(item=>item.semester).filter(Boolean))];
  if(!$('receiptAcademicYear').value&&years.length)$('receiptAcademicYear').value=years[0];
  if(semesters.length===1)$('receiptSemester').value=semesters[0];
  const issues=[];
  if(years.length>1)issues.push(`包含不同學年度：${years.join("、")}`);
  if(semesters.length>1)issues.push(`包含不同學期：${semesters.join("、")}`);
  const pending=receiptStudents.filter(item=>receiptStudentStatus(item).type!=="ok").length;
  if(pending)issues.push(`有 ${pending} 位學生需要確認`);
  $("receiptWarning").textContent=issues.join("；");
  $("receiptWarning").classList.toggle("hidden",!issues.length);
  $("receiptReview").classList.toggle("hidden",!receiptStudents.length);
}

async function readReceiptFiles(){
  const files=[...$("receiptFiles").files];
  const status=$("receiptStatus");status.classList.remove("error");
  if(!files.length){status.textContent="請先選取整理後的 Word 課表。";status.classList.add("error");return;}
  const parsed=[];const errors=[];
  for(const file of files){
    status.textContent=`正在讀取 ${file.name}…`;
    try{parsed.push(await parseReceiptTimetableFile(file));}
    catch(error){errors.push(`${file.name}：${error.message}`);}
  }
  const unique=new Map(receiptStudents.map(item=>[item.key,item]));
  parsed.forEach(item=>unique.set(item.key,item));
  receiptStudents=[...unique.values()];
  renderReceiptReview();
  status.textContent=`完成讀取 ${parsed.length} 份課表，目前共有 ${receiptStudents.length} 位學生。${errors.length?` ${errors.length} 份失敗：${errors.join("；")}`:""}`;
  status.classList.toggle("error",Boolean(errors.length));
}

function receiptExportData(){
  const academicYear=$("receiptAcademicYear").value.trim();
  const semester=$("receiptSemester").value;
  if(!receiptStudents.length)throw new Error("請先匯入課表");
  if(!academicYear)throw new Error("請填寫學年度");
  const missingClass=receiptStudents.filter(item=>!item.studentClass);
  if(missingClass.length)throw new Error(`仍有 ${missingClass.length} 位學生缺少班級`);
  const missingTeacher=receiptStudents.flatMap(item=>item.courses.filter(course=>!course.teacher));
  if(missingTeacher.length)throw new Error("仍有課程缺少任課老師，請重新確認課表");
  return {academicYear,semester,students:receiptStudents};
}

const receiptThinBorder={top:{style:"thin",color:{argb:"FF000000"}},left:{style:"thin",color:{argb:"FF000000"}},bottom:{style:"thin",color:{argb:"FF000000"}},right:{style:"thin",color:{argb:"FF000000"}}};
function styleReceiptRange(sheet,fromRow,toRow,fromCol,toCol,{fill=null,bold=false,size=12}={}){
  for(let row=fromRow;row<=toRow;row++)for(let col=fromCol;col<=toCol;col++){
    const cell=sheet.getCell(row,col);
    cell.font={name:"標楷體",size,bold};
    cell.alignment={horizontal:"center",vertical:"middle",wrapText:true};
    cell.border=receiptThinBorder;
    if(fill)cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:fill}};
  }
}
function setupReceiptSheet(sheet){
  sheet.pageSetup={paperSize:9,orientation:"portrait",fitToPage:true,fitToWidth:1,fitToHeight:0,margins:{left:0.35,right:0.35,top:0.45,bottom:0.45,header:0.2,footer:0.2}};
  sheet.properties.defaultRowHeight=24;
  sheet.views=[{showGridLines:false}];
}
function uniqueReceiptSheetName(name,used){
  const base=(name||"未命名").replace(/[\\/?*\[\]:]/g,"_").slice(0,31)||"未命名";
  let result=base,index=2;
  while(used.has(result)){const suffix=`_${index++}`;result=`${base.slice(0,31-suffix.length)}${suffix}`;}
  used.add(result);return result;
}

async function buildTeacherReceiptWorkbook(data){
  const workbook=new window.ExcelJS.Workbook();
  workbook.creator="明新科技大學資源教室";
  const byTeacher=new Map();
  data.students.forEach(student=>student.courses.forEach(course=>{
    if(!byTeacher.has(course.teacher))byTeacher.set(course.teacher,[]);
    const rows=byTeacher.get(course.teacher);
    const key=`${course.courseName}|${student.studentClass}|${student.key}`;
    if(!rows.some(item=>item.key===key))rows.push({key,courseName:course.courseName,studentClass:student.studentClass,studentName:maskReceiptStudentName(student.studentName)});
  }));
  const used=new Set();
  [...byTeacher.entries()].sort(([a],[b])=>a.localeCompare(b,"zh-Hant")).forEach(([teacher,records])=>{
    const sheet=workbook.addWorksheet(uniqueReceiptSheetName(teacher,used));setupReceiptSheet(sheet);
    sheet.columns=[{width:18},{width:18},{width:18},{width:18},{width:20}];
    sheet.mergeCells("A1:A2");sheet.mergeCells("B1:B2");sheet.mergeCells("C1:E2");
    sheet.getCell("A1").value=`${data.academicYear}學年度`;sheet.getCell("B1").value=data.semester==="3"?"暑期":`第${data.semester}學期`;sheet.getCell("C1").value="個別化支持計畫（ISP）簽收單";
    styleReceiptRange(sheet,1,2,1,5,{bold:true,size:14});sheet.getRow(1).height=30;sheet.getRow(2).height=30;
    sheet.getCell("A7").value="致：";sheet.getCell("B7").value=teacher;sheet.getCell("C7").value="老師";
    ["A7","B7","C7"].forEach(address=>{const cell=sheet.getCell(address);cell.font={name:"標楷體",size:12,bold:true};cell.alignment={horizontal:"center",vertical:"middle"};});
    sheet.mergeCells("A10:C11");sheet.mergeCells("D10:D11");sheet.mergeCells("E10:E11");
    sheet.getCell("A10").value="課程";sheet.getCell("D10").value="班級";sheet.getCell("E10").value="學生";styleReceiptRange(sheet,10,11,1,5,{fill:"FFD9EAF7",bold:true});
    const sorted=[...records].sort((a,b)=>`${a.courseName}|${a.studentClass}|${a.studentName}`.localeCompare(`${b.courseName}|${b.studentClass}|${b.studentName}`,"zh-Hant"));
    let row=12;
    sorted.forEach(record=>{sheet.getCell(row,1).value=record.courseName;sheet.getCell(row,4).value=record.studentClass;sheet.getCell(row,5).value=record.studentName;styleReceiptRange(sheet,row,row,1,5);sheet.getRow(row).height=30;row++;});
    let groupStart=12;
    for(let index=1;index<=sorted.length;index++){
      const previous=sorted[index-1],current=sorted[index];
      if(index===sorted.length||current.courseName!==previous.courseName||current.studentClass!==previous.studentClass){
        const groupEnd=11+index;
        sheet.mergeCells(groupStart,1,groupEnd,3);
        if(groupEnd>groupStart)sheet.mergeCells(groupStart,4,groupEnd,4);
        groupStart=groupEnd+1;
      }
    }
    sheet.getCell(row+2,3).value="老師簽名：";sheet.mergeCells(row+2,4,row+2,5);styleReceiptRange(sheet,row+2,row+2,3,5,{bold:true});sheet.getRow(row+2).height=36;
    sheet.pageSetup.printArea=`A1:E${row+2}`;
  });
  return workbook;
}

async function buildStudentReceiptWorkbook(data){
  const workbook=new window.ExcelJS.Workbook();
  workbook.creator="明新科技大學資源教室";
  const used=new Set();
  [...data.students].sort((a,b)=>a.studentName.localeCompare(b.studentName,"zh-Hant")).forEach(student=>{
    const masked=maskReceiptStudentName(student.studentName);
    const sheet=workbook.addWorksheet(uniqueReceiptSheetName(masked,used));setupReceiptSheet(sheet);
    sheet.columns=[{width:8},{width:18},{width:18},{width:18},{width:18},{width:18}];
    sheet.mergeCells("A1:B2");sheet.mergeCells("C1:C2");sheet.mergeCells("D1:F2");
    sheet.getCell("A1").value=`${data.academicYear}學年度`;sheet.getCell("C1").value=data.semester==="3"?"暑期":`第${data.semester}學期`;sheet.getCell("D1").value="個別化支持計畫（ISP）簽收單";
    styleReceiptRange(sheet,1,2,1,6,{bold:true,size:14});sheet.getRow(1).height=30;sheet.getRow(2).height=30;
    sheet.getCell("A4").value="班級：";sheet.getCell("B4").value=student.studentClass;sheet.getCell("C4").value="學生：";sheet.getCell("D4").value=masked;
    for(let col=1;col<=4;col++){const cell=sheet.getCell(4,col);cell.font={name:"標楷體",size:12,bold:true};cell.alignment={horizontal:"center",vertical:"middle"};}
    sheet.mergeCells("A7:A8");sheet.mergeCells("B7:D8");sheet.mergeCells("E7:E8");sheet.mergeCells("F7:F8");
    sheet.getCell("A7").value="序號";sheet.getCell("B7").value="課程";sheet.getCell("E7").value="授課教師";sheet.getCell("F7").value="簽收";styleReceiptRange(sheet,7,8,1,6,{fill:"FFD9EAF7",bold:true});
    const byTeacher=new Map();
    student.courses.forEach(course=>{if(!byTeacher.has(course.teacher))byTeacher.set(course.teacher,[]);const list=byTeacher.get(course.teacher);if(!list.includes(course.courseName))list.push(course.courseName);});
    let row=9,index=1;
    [...byTeacher.entries()].sort(([a],[b])=>a.localeCompare(b,"zh-Hant")).forEach(([teacher,courses])=>{
      sheet.getCell(row,1).value=index++;sheet.mergeCells(row,2,row,4);sheet.getCell(row,2).value=courses.join("\n");sheet.getCell(row,5).value=teacher;sheet.getCell(row,6).value="";styleReceiptRange(sheet,row,row,1,6);sheet.getRow(row).height=Math.max(30,courses.length*22);row++;
    });
    sheet.pageSetup.printArea=`A1:F${Math.max(row-1,9)}`;
  });
  return workbook;
}

async function saveReceiptWorkbook(workbook,fileName){
  if(!window.ExcelJS)throw new Error("Excel 元件載入失敗，請重新整理頁面後再試");
  const buffer=await workbook.xlsx.writeBuffer();
  saveAs(new Blob([buffer],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}),fileName);
}

$("openIspReceiptBtn").onclick=()=>showPage("ispReceipt");
$("parseReceiptFilesBtn").onclick=readReceiptFiles;
$("clearReceiptFilesBtn").onclick=()=>{receiptStudents=[];$("receiptFiles").value="";$("receiptStatus").textContent="";$("receiptAcademicYear").value="";$("receiptReview").classList.add("hidden");};
$("downloadTeacherReceiptBtn").onclick=async()=>{try{const data=receiptExportData();await saveReceiptWorkbook(await buildTeacherReceiptWorkbook(data),`${data.academicYear}-${data.semester}_ISP簽收單_以老師為主.xlsx`);}catch(error){alert(error.message);}};
$("downloadStudentReceiptBtn").onclick=async()=>{try{const data=receiptExportData();await saveReceiptWorkbook(await buildStudentReceiptWorkbook(data),`${data.academicYear}-${data.semester}_ISP簽收單_以學生為主.xlsx`);}catch(error){alert(error.message);}};

let teacherContactSaveQueue=Promise.resolve();
for(const id of ["teacherSummaryAdvisor","teacherSummaryCounselor","teacherSummaryExtension"]){
  $(id)?.addEventListener("change",()=>{teacherContactSaveQueue=teacherContactSaveQueue.then(()=>persistNewbornTeacherSummaryNow()).then(ok=>{if(!ok)alert("摘要欄位儲存失敗，請按儲存草稿再試。");});});
}

