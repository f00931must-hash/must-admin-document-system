import {amountCells} from './voucher-core.mjs?v=3';

// Register each system-generated document here when its print renderer is ready.
// Never infer printability from a label or from a "complete" mark alone.
export const printGenerators=Object.freeze({voucher:renderVoucherPages});
export function printableItems(checklist,generators=printGenerators){
 return checklist.filter(item=>item.status==='complete'&&Object.hasOwn(generators,item.id)&&typeof generators[item.id]==='function');
}
const W=595.303955078125,H=841.8897705078125;
const fontFamily='"DFKai-SB","標楷體","Noto Serif CJK TC","Microsoft JhengHei",serif';
function font(ctx,size){ctx.font=size+'px '+fontFamily;}
export function wrapMeasured(ctx,value,width,followingWidth=width){
 const lines=[];let line='';
 for(const c of String(value??'').replace(/\r\n?/g,'\n')){
  if(c==='\n'){lines.push(line);line='';continue;}
  const limit=lines.length?followingWidth:width;
  if(ctx.measureText(line+c).width>limit){
   if(!line)throw new Error('文字超出欄位寬度。');
   lines.push(line);line=c;
   if(ctx.measureText(line).width>followingWidth)throw new Error('文字超出欄位寬度。');
  }else line+=c;
 }
 lines.push(line);return lines;
}
function fit(ctx,value,width,sizes,maxLines,followingWidth=width){
 for(const size of sizes){
  font(ctx,size);const lines=wrapMeasured(ctx,value,width,followingWidth);
  if(lines.length<=maxLines)return {lines,size};
 }
 throw new Error('文字超出財務公版欄位容量，請縮短內容或改用 Word 原版調整。');
}
function write(ctx,value,x,y,width,sizes,maxLines,lineHeight,nextX=x,nextWidth=width){
 const {lines,size}=fit(ctx,value,width,sizes,maxLines,nextWidth);font(ctx,size);
 lines.forEach((line,i)=>ctx.fillText(line,i?nextX:x,y+i*lineHeight));
}
export function drawVoucher(ctx,master,v){
 ctx.drawImage(master,0,0,W,H);ctx.fillStyle='#000';ctx.textBaseline='alphabetic';ctx.textAlign='left';
 if(!v.budget||!v.project||!v.amount||!/^[0-9]{1,8}$/.test(v.amount))throw new Error('請填妥預算類別、計畫名稱及金額。');
 write(ctx,v.budget,92.5,205.6,100,[11],1,11);
 write(ctx,v.project,259.75,205.6,310,[11,10,9,8],2,10.5,264.75,305);
 write(ctx,v.purpose,279.95,248.9,278,[10,9,8],3,11.1);
 ctx.textAlign='center';
 const number=fit(ctx,v.number,78,[10,9,8],1);font(ctx,number.size);ctx.fillText(number.lines[0],75.3,265.5);
 font(ctx,10);amountCells(v.amount).forEach((digit,i)=>ctx.fillText(digit,125.55+i*18,275.45));
}
async function loadMaster(){
 const img=new Image();img.src=new URL('./templates/voucher-print-master.png',import.meta.url).href;
 await img.decode();return img;
}
async function renderVoucherPages(data){
 if(!Array.isArray(data.sheets)||!data.sheets.length)throw new Error('尚未製作黏貼憑證。');
 const master=await loadMaster(),canvas=document.createElement('canvas');
 canvas.width=master.naturalWidth;canvas.height=master.naturalHeight;
 const ctx=canvas.getContext('2d');if(!ctx)throw new Error('瀏覽器無法建立列印版面。');
 ctx.setTransform(canvas.width/W,0,0,canvas.height/H,0,0);
 const pages=[];
 for(let i=0;i<data.sheets.length;i++){
  try{drawVoucher(ctx,master,data.sheets[i]);pages.push(canvas.toDataURL('image/png'));}
  catch(e){throw new Error('黏貼憑證第 '+(i+1)+' 張：'+e.message);}
 }
 return pages;
}
export async function renderPrintPages(items,data,generators=printGenerators){
 const pages=[];
 for(const item of items){
  const rendered=await generators[item.id](data);
  if(!rendered?.length)throw new Error(item.label+' 尚未有可列印的內容。');
  pages.push(...rendered);
 }
 return pages;
}
// A new window is opened directly from the click, before async document rendering.
export function openPrintWindow(){
 const popup=window.open('','_blank');
 if(!popup)throw new Error('瀏覽器阻擋了列印視窗，請允許彈出式視窗後重試。');
 popup.document.open();
 popup.document.write('<!doctype html><html lang="zh-Hant"><head><meta charset="utf-8"><title>核銷文件列印</title><style>@page{size:A4;margin:0}*{box-sizing:border-box}body{margin:0;background:#e9eef2;color:#23333f;font-family:system-ui,sans-serif}.toolbar{position:sticky;top:0;background:white;padding:14px 18px;display:flex;align-items:center;gap:12px;flex-wrap:wrap;box-shadow:0 1px 5px #b9c4cc;z-index:1}.toolbar span{flex:1}button{cursor:pointer;padding:9px 16px;border:1px solid #287d66;border-radius:7px;background:#287d66;color:white;font-size:14px}button:disabled{opacity:.5;cursor:default}.sheet{width:210mm;height:296.8mm;margin:16px auto;background:white;box-shadow:0 2px 12px #9caab7}.sheet img{display:block;width:100%;height:100%;object-fit:contain}@media screen and (max-width:820px){.sheet{width:100%;height:auto;aspect-ratio:210/297}}@media print{body{background:white}.toolbar{display:none}.sheet{width:210mm;height:296.8mm;margin:0;box-shadow:none;break-after:page;page-break-after:always}.sheet:last-child{break-after:auto;page-break-after:auto}}</style></head><body><div class="toolbar"><span id="status">正在準備列印文件…</span><button id="print" disabled>列印</button><button id="close">關閉</button></div><main id="pages"></main></body></html>');
 popup.document.close();popup.document.getElementById('close').onclick=()=>popup.close();return popup;
}
export async function showPrintPages(popup,pages){
 if(popup.closed)throw new Error('列印視窗已關閉。');
 const d=popup.document,main=d.getElementById('pages');
 for(const [i,url] of pages.entries()){
  const sheet=d.createElement('div');sheet.className='sheet';const img=d.createElement('img');img.alt='核銷文件第 '+(i+1)+' 頁';img.src=url;sheet.append(img);main.append(sheet);await img.decode();
 }
 if(popup.closed)throw new Error('列印視窗已關閉。');
 d.getElementById('status').textContent='共 '+pages.length+' 頁 · A4 列印預覽';
 const button=d.getElementById('print');button.disabled=false;button.onclick=()=>popup.print();
 popup.focus();popup.print();
}
