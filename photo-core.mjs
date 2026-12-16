import {escapeXml} from './voucher-core.mjs?v=3';
export const photoFields=['year','semester','activity'];
export const blankPhoto=()=>({data:'',width:0,height:0,caption:''});
export const blankPhotos=()=>({year:'',semester:'1',activity:'',items:Array.from({length:4},blankPhoto)});
export function normalizePhotos(value){
 const p=value&&typeof value==='object'?value:{};
 return {...blankPhotos(),...p,items:Array.from({length:4},(_,i)=>({...blankPhoto(),...(p.items?.[i]||{})}))};
}
export function validatePhotos(data){
 const p=normalizePhotos(data);
 if(!/^\d{1,3}$/.test(p.year)||Number(p.year)<1)throw new Error('活動照片：請輸入民國學年度。');
 if(!['1','2'].includes(p.semester))throw new Error('活動照片：請選擇學期。');
 if(!String(p.activity).trim()||String(p.activity).length>50)throw new Error('活動照片：請填寫活動名稱（最多 50 字）。');
 for(const [i,v] of p.items.entries()){
  if(!/^\/9j\/[A-Za-z0-9+/=]+$/.test(v.data)||v.data.length>160000||!Number.isInteger(v.width)||!Number.isInteger(v.height)||v.width<1||v.height<1||v.width>1800||v.height>1800)throw new Error('活動照片：請確認第 '+(i+1)+' 張照片已上傳。');
  if(!String(v.caption).trim()||String(v.caption).length>70)throw new Error('活動照片：請填寫第 '+(i+1)+' 張剪影說明（最多 70 字）。');
 }
 return p;
}
// 110 KiB per JPEG leaves substantial room in the existing Firestore case document.
export async function preparePhoto(file){
 if(!file||!(/^image\/(jpeg|png|webp|gif|bmp|heic|heif)$/i.test(file.type)||/\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(file.name)))throw new Error('請選擇可辨識的圖片檔。');
 if(file.size>25*1024*1024)throw new Error('單張原始照片請勿超過 25 MB。');
 const url=URL.createObjectURL(file);
 try{
  const img=new Image();img.src=url;await img.decode();
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{alpha:false});
  if(!ctx||!img.naturalWidth||!img.naturalHeight)throw new Error('無法讀取照片。');
  const original=Math.max(img.naturalWidth,img.naturalHeight);
  let edge=Math.min(1800,original);
  for(;;){
   const scale=edge/original,w=Math.max(1,Math.round(img.naturalWidth*scale)),h=Math.max(1,Math.round(img.naturalHeight*scale));
   canvas.width=w;canvas.height=h;ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(img,0,0,w,h);
   for(const quality of [.88,.8,.72,.64,.56,.48]){
    const base64=canvas.toDataURL('image/jpeg',quality).split(',')[1];
    if(base64.length<=150000)return {data:base64,width:w,height:h};
   }
   if(edge<=700)throw new Error('照片無法縮至儲存上限，請改用較小的圖片。');
   edge=Math.max(700,Math.floor(edge*.85));
  }
 }catch(e){throw new Error(e.message||'無法讀取此圖片，請改用 JPG 或 PNG。');}
 finally{URL.revokeObjectURL(url);}
}
// Physical dimensions are calculated from original aspect ratio, not the image's DPI.
export function photoExtent(width,height,maxW=9400,maxH=5600){
 const scale=Math.min(maxW/width,maxH/height);
 return {cx:Math.round(width*scale*635),cy:Math.round(height*scale*635)};
}
const font='<w:rFonts w:ascii="標楷體" w:hAnsi="標楷體" w:eastAsia="標楷體" w:cs="標楷體"/>';
const rp=(size,bold=false)=>'<w:rPr>'+font+'<w:sz w:val="'+size+'"/><w:szCs w:val="'+size+'"/>'+(bold?'<w:b/>':'')+'</w:rPr>';
const text=(s,size,bold=false)=>'<w:r>'+rp(size,bold)+'<w:t xml:space="preserve">'+escapeXml(s)+'</w:t></w:r>';
const ppr=(center,extra='',line=300)=>'<w:pPr>'+extra+'<w:snapToGrid w:val="0"/><w:spacing w:before="0" w:after="0" w:line="'+line+'" w:lineRule="auto"/><w:jc w:val="'+(center?'center':'left')+'"/></w:pPr>';
function drawing(v,i){
 const {cx,cy}=photoExtent(v.width,v.height),id=20001+i,rel='rIdReimbursementPhoto'+(i+1);
 return '<w:r>'+rp(24)+'<w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:effectExtent l="0" t="0" r="0" b="0"/><wp:docPr id="'+id+'" name="活動照片 '+(i+1)+'"/><wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="'+id+'" name="活動照片 '+(i+1)+'"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="'+rel+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>';
}
const border=['top','left','bottom','right','insideH','insideV'].map(k=>'<w:'+k+' w:val="single" w:sz="8" w:color="000000"/>').join('');
function row(content,height){
 return '<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="'+height+'" w:hRule="exact"/></w:trPr><w:tc><w:tcPr><w:tcW w:w="9638" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr>'+content+'</w:tc></w:tr>';
}
function table(items,offset){
 const rows=items.map((v,i)=>row('<w:p>'+ppr(true,'',240)+drawing(v,offset+i)+'</w:p>',5900)+row('<w:p>'+ppr(false,'',240)+text('剪影說明：'+v.caption.replace(/\s*\r?\n\s*/g,' '),24)+'</w:p>',760)).join('');
 return '<w:tbl><w:tblPr><w:tblW w:w="9638" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>'+border+'</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="50" w:type="dxa"/><w:left w:w="85" w:type="dxa"/><w:bottom w:w="50" w:type="dxa"/><w:right w:w="85" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid><w:gridCol w:w="9638"/></w:tblGrid>'+rows+'</w:tbl>';
}
export function photoDocumentParts(data){
 const p=validatePhotos(data),activity=String(p.activity).trim(),name=activity.startsWith('「')?activity:'「'+activity+'」',title=p.year+'學年度第'+p.semester+'學期資源教室'+name+'活動照片';
 const titleP=(i)=>'<w:p>'+ppr(true,(i?'<w:pageBreakBefore/>':''),260)+text(title,30,true)+'</w:p>';
 const body=titleP(0)+table(p.items.slice(0,2),0)+titleP(1)+table(p.items.slice(2,4),2)+'<w:p><w:pPr><w:spacing w:before="0" w:after="0" w:line="20" w:lineRule="exact"/><w:rPr><w:sz w:val="2"/></w:rPr></w:pPr></w:p>';
 const section='<w:sectPr><w:headerReference w:type="default" r:id="rIdReimbursementBlankHeader"/><w:footerReference w:type="default" r:id="rId9"/><w:type w:val="nextPage"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="851" w:right="1134" w:bottom="851" w:left="1134" w:header="0" w:footer="0" w:gutter="0"/><w:cols w:space="425"/><w:docGrid w:type="default"/></w:sectPr>';
 return {body,section,items:p.items};
}
export function addPhotoParts(zip,items){
 let rels=zip.file('word/_rels/document.xml.rels').asText(),types=zip.file('[Content_Types].xml').asText();
 if(!/Extension="jpg"/i.test(types))types=types.replace('</Types>','<Default Extension="jpg" ContentType="image/jpeg"/></Types>');
 const relationship='http://schemas.openxmlformats.org/officeDocument/2006/relationships/image';
 for(const [i,v] of items.entries()){
  const name='reimbursement-photo'+(i+1)+'.jpg';
  zip.file('word/media/'+name,v.data,{base64:true});
  rels=rels.replace('</Relationships>','<Relationship Id="rIdReimbursementPhoto'+(i+1)+'" Type="'+relationship+'" Target="media/'+name+'"/></Relationships>');
 }
 zip.file('word/_rels/document.xml.rels',rels);zip.file('[Content_Types].xml',types);
}
