// New cases receive a snapshot. Existing cases never follow later SOP changes automatically.
export const defaultSop = Object.freeze([
 ['approval','核銷簽呈紙'],['report','成果報告書'],['attendance','簽到表'],
 ['photos','活動照片'],['feedback','活動回饋表'],['settlement','經費結算表'],
 ['voucher','黏貼憑證'],['purchase','請購單'],['budget','活動預算表'],
 ['plan','活動計畫書'],['insurance','保險名單－核銷用']
].map(([id,label])=>Object.freeze({id,label})));
export function validTemplate(value){
 if(!Array.isArray(value)||value.length<1||value.length>50)return false;
 const seen=new Set();
 return value.every(r=>r&&typeof r.id==='string'&&/^[a-zA-Z0-9_-]{1,90}$/.test(r.id)&&!seen.has(r.id)&&seen.add(r.id)&&typeof r.label==='string'&&r.label.trim().length>0&&r.label.length<=120);
}
export function getSop(value){
 return (validTemplate(value)?value:defaultSop).map(({id,label})=>({id,label}));
}
export function newChecklist(template){return getSop(template).map(({id,label})=>({id,label,status:'pending',note:''}));}
export function caseChecklist(stored,template){
 if(!Array.isArray(stored))return newChecklist(template);
 // Do not rewrite saved labels/order or inject newly added SOP items into an existing case.
 return stored.map(r=>({...r}));
}
export function checklistCounts(rows){
 const complete=rows.filter(r=>r.status==='complete').length,notRequired=rows.filter(r=>r.status==='notRequired').length,total=rows.length;
 return {total,complete,notRequired,pending:total-complete-notRequired,handled:complete+notRequired};
}
export function updateStatus(rows,id,status){
 if(!['pending','complete','notRequired'].includes(status))throw new Error('不支援的檢核狀態');
 return rows.map(r=>r.id===id?{...r,status}:r);
}
