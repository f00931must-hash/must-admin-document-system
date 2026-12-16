// Presentation layer only. Uses existing rendered nodes and existing action handlers.
// No database imports, requests, storage writes or replacement of document records.
(()=>{
 const $=id=>document.getElementById(id),app=$('appView');if(!app)return;
 const sidebar=app.querySelector('.sidebar');
 app.classList.add('rail-expanded');
 const toggle=document.createElement('button');toggle.type='button';toggle.className='design-rail-toggle';toggle.textContent='☰';toggle.setAttribute('aria-label','收合功能選單');toggle.setAttribute('aria-expanded','true');
 sidebar.querySelector('h2').after(toggle);toggle.onclick=()=>{const expanded=app.classList.toggle('rail-expanded');toggle.setAttribute('aria-expanded',String(expanded));toggle.setAttribute('aria-label',expanded?'收合功能選單':'展開功能選單')};
 const icons={home:'▦',mine:'▤',semesterIsp:'▤',timetable:'▦',grade:'▥',ispReceipt:'▧',teacherContacts:'✉',voucher:'▧',voucherSettingsPage:'⚙'};
 sidebar.querySelectorAll('.nav[data-view]').forEach(button=>{const label=button.dataset.view==='mine'?'ISP':button.dataset.view==='timetable'?'格式優化':button.textContent.replace(/^[^\p{L}\p{N}]+/u,'').trim();button.textContent='';const icon=document.createElement('span');icon.className='design-nav-icon';icon.textContent=icons[button.dataset.view];icon.setAttribute('aria-hidden','true');const text=document.createElement('span');text.className='design-nav-label';text.textContent=label;button.append(icon,text);button.title=label;button.setAttribute('aria-label',label)});
 const semesterNav=sidebar.querySelector('[data-view="semesterIsp"]');semesterNav.classList.add('design-secondary-nav');
 for(const id of ['mine','semesterIsp']){
  const tabs=document.createElement('div');tabs.className='design-isp-tabs';tabs.setAttribute('aria-label','ISP 文件類別');
  for(const [view,label]of [['mine','新生 ISP 總表'],['semesterIsp','學期 ISP 表單']]){const b=document.createElement('button');b.type='button';b.textContent=label;b.className=view===id?'active':'';b.setAttribute('aria-current',view===id?'page':'false');b.onclick=()=>sidebar.querySelector(`[data-view="${view}"]`).click();tabs.append(b)}
  $(id).prepend(tabs);
 }
 // Group format tools in the navigation while retaining both original pages and handlers.
 const formatNav=sidebar.querySelector('[data-view="timetable"]');
 sidebar.querySelector('[data-view="grade"]').classList.add('design-secondary-nav');
 for(const id of ['timetable','grade']){
  const tabs=document.createElement('div');tabs.className='design-isp-tabs design-format-tabs';tabs.setAttribute('aria-label','格式優化類別');
  for(const [view,label]of [['timetable','課表格式優化'],['grade','成績格式優化']]){
   const button=document.createElement('button');button.type='button';button.textContent=label;button.className=view===id?'active':'';button.setAttribute('aria-current',view===id?'page':'false');
   button.onclick=()=>sidebar.querySelector(`[data-view="${view}"]`).click();tabs.append(button);
  }
  $(id).prepend(tabs);
 }
 const dialog=document.createElement('dialog');dialog.className='design-student-dialog';dialog.setAttribute('aria-labelledby','design-student-title');document.body.append(dialog);
 let selected=null,originFocus=null,cardAnimation=null,closingCard=false;
 const reducedMotion=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
 function cardFrames(){
  if(!originFocus?.isConnected)return null;
  const source=originFocus.getBoundingClientRect(),target=dialog.getBoundingClientRect();
  if(!source.width||!target.width||source.bottom<0||source.top>window.innerHeight)return null;
  const x=source.left+source.width/2-target.left-target.width/2;
  const y=source.top+24-target.top-target.height/2;
  const sx=Math.min(1,source.width/target.width),sy=Math.min(1,48/target.height);
  return [
   {transform:`translate(${x}px,${y}px) scale(${sx},${sy}) rotate(-1.5deg)`,opacity:.85,offset:0},
   {transform:`translate(${x}px,${y-32}px) scale(${sx*1.04},${Math.max(sy,.24)}) rotate(1deg)`,opacity:1,offset:.22},
   {transform:'translate(0,0) scale(1) rotate(0deg)',opacity:1,offset:1}
  ];
 }
 function animateCardOut(){
  if(reducedMotion()||!dialog.animate)return;
  const frames=cardFrames();if(!frames)return;
  cardAnimation?.cancel();dialog.classList.add('design-card-opening');
  const animation=dialog.animate(frames,{duration:440,easing:'cubic-bezier(.2,.75,.25,1)'});cardAnimation=animation;
  animation.finished.then(()=>{if(cardAnimation===animation){dialog.classList.remove('design-card-opening');cardAnimation=null}},()=>{});
 }
 function closeDialog({immediate=false}={}){
  if(closingCard&&!immediate)return;
  cardAnimation?.cancel();cardAnimation=null;dialog.classList.remove('design-card-opening');
  const finish=()=>{dialog.close();closingCard=false;if(originFocus?.isConnected)originFocus.focus()};
  const frames=!immediate&&!reducedMotion()&&dialog.animate&&dialog.open?cardFrames():null;
  if(!frames){finish();return}
  closingCard=true;
  const animation=dialog.animate([...frames].reverse().map(({offset,...frame})=>frame),{duration:260,easing:'cubic-bezier(.4,0,.65,1)'});cardAnimation=animation;
  animation.finished.then(()=>{if(cardAnimation===animation){cardAnimation=null;finish()}},()=>{});
 }
 function showActions(card){
  if(!card.isConnected||closingCard)return;
  selected?.classList.remove('design-selected');selected=card;card.classList.add('design-selected');originFocus=card;
  const build=()=>{
   dialog.replaceChildren();const close=document.createElement('button');close.type='button';close.className='design-dialog-close';close.textContent='×';close.setAttribute('aria-label','關閉學生操作');close.onclick=closeDialog;
   const title=document.createElement('h2');title.id='design-student-title';title.textContent=card.dataset.cardName;
   const meta=document.createElement('p');meta.className='design-dialog-meta';meta.textContent=card.querySelector('.doc-meta')?.textContent||card.dataset.cardDepartment;
   dialog.append(close,title,meta);
   const selectors=document.createElement('div');selectors.className='design-dialog-selectors';
   card.querySelectorAll('select').forEach(source=>{const label=document.createElement('label');label.textContent=source.closest('label')?.childNodes[0]?.textContent||'選擇表單';const mirror=source.cloneNode(true);mirror.removeAttribute('id');mirror.value=source.value;mirror.onchange=()=>{source.value=mirror.value;source.dispatchEvent(new Event('change',{bubbles:true}));build()};label.append(mirror);selectors.append(label)});dialog.append(selectors);
   const actions=document.createElement('div');actions.className='design-dialog-actions';
   card.querySelectorAll('button').forEach(source=>{
    let node=source;while(node&&node!==card){if(node.hidden||node.style.display==='none')return;node=node.parentElement}
    const b=document.createElement('button');b.type='button';b.className=source.classList.contains('delete-doc')?'delete-doc':'secondary';b.textContent=source.textContent;b.disabled=source.disabled;
    b.onclick=()=>{if(!card.isConnected||!source.isConnected||source.disabled){closeDialog({immediate:true});return}closeDialog({immediate:true});source.click()};actions.append(b);
   });dialog.append(actions);
  };build();dialog.dataset.cardColor=card.dataset.cardColor||'blue';if(!dialog.open){dialog.showModal();animateCardOut()}
 }
 dialog.addEventListener('cancel',event=>{event.preventDefault();closeDialog()});
 const colors=['blue','green','purple','sand'];
 function enhanceRack(list){
  let scheduled=false;const refresh=()=>{
   scheduled=false;
   const cards=[...list.children].filter(n=>n.classList.contains('doc-item')&&n.querySelector('button')&&n.querySelector('strong'));
   const visible=cards.filter(n=>n.style.display!=='none');
   const dept=card=>card.dataset.department||card.querySelector('[data-department]')?.dataset.department||'未填系別';
   const departments=[...new Set(visible.map(dept))].sort((a,b)=>a.localeCompare(b,'zh-Hant'));
   list.classList.toggle('design-rack',cards.length>0);
   let headings=[...list.querySelectorAll(':scope > .design-dept-heading')];
   const signature=JSON.stringify(departments.map(d=>[d,visible.filter(c=>dept(c)===d).length]));
   if(list.dataset.headingSignature!==signature){headings.forEach(h=>h.remove());departments.forEach((d,i)=>{const h=document.createElement('div');h.className='design-dept-heading '+colors[i%4];h.style.gridColumn=String(i+1);h.style.gridRow='1';const name=document.createElement('strong');name.textContent=d;const count=document.createElement('span');count.textContent=visible.filter(c=>dept(c)===d).length+' 位';h.append(name,count);list.append(h)});list.dataset.headingSignature=signature}
   const rows=new Map();cards.forEach(card=>{
    const name=card.querySelector('strong')?.textContent.split('｜')[0].trim()||'未命名';
    if(card.dataset.cardName!==name)card.dataset.cardName=name;
    card.dataset.cardDepartment=dept(card);
    if(!card.classList.contains('design-rack-card')){card.classList.add('design-rack-card');card.tabIndex=0;card.setAttribute('role','button');card.setAttribute('aria-haspopup','dialog');card.setAttribute('aria-label',name+'，開啟操作');card.addEventListener('click',event=>{if(event.target.closest('button,select,input'))return;showActions(card)});card.addEventListener('keydown',event=>{if(event.target===card&&['Enter',' '].includes(event.key)){event.preventDefault();showActions(card)}})}
    if(card.style.display==='none')return;
    const col=departments.indexOf(dept(card)),row=(rows.get(col)||1)+1;rows.set(col,row);
    if(card.style.gridColumn!==String(col+1))card.style.gridColumn=String(col+1);
    if(card.style.gridRow!==String(row))card.style.gridRow=String(row);
    const color=colors[col%4];if(card.dataset.cardColor!==color)card.dataset.cardColor=color;
   });
   if(selected&&!selected.isConnected&&dialog.open)closeDialog();
   list.classList.toggle('design-can-drag',list.scrollWidth>list.clientWidth+1);
  };
  const schedule=()=>{if(!scheduled){scheduled=true;requestAnimationFrame(refresh)}};
  // Keep direct list children intact for existing filters and semester grouping.
  new MutationObserver(schedule).observe(list,{childList:true,subtree:true,attributes:true,attributeFilter:['style']});
  if(typeof ResizeObserver!=='undefined')new ResizeObserver(schedule).observe(list);
  let drag=null,suppress=false;
  list.addEventListener('pointerdown',e=>{suppress=false;if(e.pointerType!=='mouse'||e.button!==0||list.scrollWidth<=list.clientWidth+1||e.target.closest('button,select,input'))return;drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:list.scrollLeft,moved:false}});
  const finish=e=>{if(!drag||e.pointerId!==drag.id)return;const prior=drag;drag=null;suppress=prior.moved;list.classList.remove('design-dragging');if(list.hasPointerCapture?.(prior.id))list.releasePointerCapture(prior.id)};
  list.addEventListener('pointermove',e=>{if(!drag||drag.id!==e.pointerId)return;if(!(e.buttons&1)){finish(e);return}const dx=e.clientX-drag.x,dy=e.clientY-drag.y;if(!drag.moved){if(Math.abs(dy)>8&&Math.abs(dy)>Math.abs(dx)){drag=null;return}if(Math.abs(dx)<8)return;drag.moved=true;list.setPointerCapture?.(e.pointerId);list.classList.add('design-dragging');window.getSelection()?.removeAllRanges()}e.preventDefault();list.scrollLeft=drag.left-dx});
  window.addEventListener('pointerup',finish);window.addEventListener('pointercancel',finish);list.addEventListener('lostpointercapture',finish);window.addEventListener('blur',()=>{if(drag)finish({pointerId:drag.id})});
  list.addEventListener('click',e=>{if(suppress&&e.detail!==0){e.preventDefault();e.stopImmediatePropagation();suppress=false}},true);list.addEventListener('dragstart',e=>{if(drag)e.preventDefault()});schedule();
 }
 ['docList','semesterIspList'].forEach(id=>{if($(id))enhanceRack($(id))});
 const updateNav=()=>{formatNav.classList.toggle('design-format-active',['timetable','grade'].some(id=>!$(id).classList.contains('hidden')));const ispVisible=['mine','semesterIsp','ispEditor','semesterIspEditor'].some(id=>$(id)&&!$(id).classList.contains('hidden'));sidebar.querySelector('[data-view="mine"]').classList.toggle('design-isp-active',ispVisible)};
 for(const page of document.querySelectorAll('.page'))new MutationObserver(updateNav).observe(page,{attributes:true,attributeFilter:['class']});updateNav();
})();

