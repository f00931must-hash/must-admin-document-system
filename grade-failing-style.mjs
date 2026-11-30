// Blank and nonnumeric grades (such as P) are not failing numeric scores.
export function isFailingGrade(value){
  const text=String(value??'').trim();
  return /^\d+(?:\.\d+)?$/.test(text)&&Number(text)<60;
}
export function styleFailingGradeCells(zip){
  const file=zip.file('word/document.xml');if(!file)return;
  const ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const xml=new DOMParser().parseFromString(file.asText(),'application/xml');
  const children=(node,name)=>[...node.childNodes].filter(n=>n.nodeType===1&&n.namespaceURI===ns&&n.localName===name);
  const text=node=>[...node.getElementsByTagNameNS(ns,'t')].map(t=>t.textContent||'').join('').trim();
  const property=(parent,name)=>{let node=children(parent,name)[0];if(!node){node=xml.createElementNS(ns,'w:'+name);parent.insertBefore(node,parent.firstChild)}return node};
  for(const table of [...xml.getElementsByTagNameNS(ns,'tbl')]){
    let columns=[];
    for(const row of children(table,'tr')){
      const cells=children(row,'tc'),labels=cells.map(text);
      if(labels.includes('課號')&&labels.includes('課名')){columns=labels.flatMap((s,i)=>['期中成績','學期成績','成績'].includes(s)?[i]:[]);continue}
      for(const index of columns){
        const cell=cells[index];if(!cell||!isFailingGrade(text(cell)))continue;
        const shading=property(property(cell,'tcPr'),'shd');
        shading.setAttributeNS(ns,'w:val','clear');shading.setAttributeNS(ns,'w:fill','E7E6E6');
        shading.removeAttributeNS(ns,'themeFill');shading.removeAttributeNS(ns,'themeFillTint');shading.removeAttributeNS(ns,'themeFillShade');
        for(const run of [...cell.getElementsByTagNameNS(ns,'r')]){
          const color=property(property(run,'rPr'),'color');color.setAttributeNS(ns,'w:val','C00000');
          color.removeAttributeNS(ns,'themeColor');color.removeAttributeNS(ns,'themeTint');color.removeAttributeNS(ns,'themeShade');
        }
      }
    }
  }
  zip.file('word/document.xml',new XMLSerializer().serializeToString(xml));
}
