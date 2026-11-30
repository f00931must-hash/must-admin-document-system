const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {JSDOM}=require('jsdom'),PizZip=require('pizzip'),Docxtemplater=require('docxtemplater');
const root=path.resolve(__dirname,'..'),ns='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const dom=new JSDOM('');
const source=fs.readFileSync(path.join(root,'grade-failing-style.mjs'),'utf8').replaceAll('export function','function');
const {isFailingGrade,styleFailingGradeCells}=vm.runInNewContext(source+';({isFailingGrade,styleFailingGradeCells})',{DOMParser:dom.window.DOMParser,XMLSerializer:dom.window.XMLSerializer});
test('numeric failing scores only; blanks and P do not become zero',()=>{
 for(const v of [0,'0',' 59 ',59.5,'12.5'])assert.equal(isFailingGrade(v),true);
 for(const v of ['',null,undefined,'P','通過','—','缺考',60,100,-1,'2/3'])assert.equal(isFailingGrade(v),false);
});
for(const type of ['midterm','semester'])test(`${type}: rendered real Word template marks only failing score cells`,()=>{
 const values=['0','59','60','100','','P','59.5'];
 const courses=values.map((v,i)=>({courseId:'C'+i,courseName:'測試課程',className:'一甲',selection:'必',units:'3',midterm:v,final:i===0?'80':v,score:v}));
 const word=new Docxtemplater(new PizZip(fs.readFileSync(path.join(root,`templates/grade-${type}-template.docx`))),{paragraphLoop:true,linebreaks:true,nullGetter:()=>''});
 word.render({courses,totalUnits:'12',earnedUnits:'9',failedUnits:'3',totalScore:'50',average:'50',conduct:'50',rank:'1'});
 const zip=word.getZip(),before=zip.file('word/document.xml').asText();styleFailingGradeCells(zip);
 const xml=new dom.window.DOMParser().parseFromString(zip.file('word/document.xml').asText(),'application/xml');
 const rows=[...xml.getElementsByTagNameNS(ns,'tr')];
 const cells=r=>[...r.children].filter(n=>n.localName==='tc');
 const text=n=>[...n.getElementsByTagNameNS(ns,'t')].map(t=>t.textContent).join('');
 const scoreCols=type==='midterm'?[5,6]:[4];
 values.forEach((v,i)=>cells(rows[i+1]).forEach((cell,col)=>{
   const fail=scoreCols.includes(col)&&isFailingGrade(text(cell));
   const shades=[...cell.getElementsByTagNameNS(ns,'shd')].filter(n=>n.getAttributeNS(ns,'fill')==='E7E6E6');
   const reds=[...cell.getElementsByTagNameNS(ns,'color')].filter(n=>n.getAttributeNS(ns,'val')==='C00000');
   assert.equal(shades.length>0,fail,`${i}/${col} background`);assert.equal(reds.length>0,fail,`${i}/${col} color`);
 }));
 if(type==='semester')assert.equal(cells(rows.at(-1)).some(c=>[...c.getElementsByTagNameNS(ns,'color')].some(n=>n.getAttributeNS(ns,'val')==='C00000')),false);
 const beforeXml=new dom.window.DOMParser().parseFromString(before,'application/xml');assert.equal(text(xml),text(beforeXml),'All original text retained');
 // It remains a valid zipped DOCX after styling.
 assert.ok(new PizZip(zip.generate({type:'nodebuffer'})).file('word/document.xml'));
});
test('preview highlights score fields and retains zero, not credits',()=>{
 const app=fs.readFileSync(path.join(root,'app-core.js'),'utf8');const start=app.indexOf('function renderGradePreview('),end=app.indexOf('\n$("openGradeBtn")',start);const nodes={};
 const $=id=>nodes[id]||(nodes[id]={innerHTML:'',classList:{add(){},remove(){}}});
 vm.runInNewContext(app.slice(start,end)+';renderGradePreview({type:"semester",courses:[{courseId:"C",courseName:"課程",units:"3",score:0}]});',{$,gradeEscape:String,isFailingGrade});
 assert.match(nodes.gradePreviewBody.innerHTML,/<td class="grade-failing">0<\/td>/);assert.doesNotMatch(nodes.gradePreviewBody.innerHTML,/<td class="grade-failing">3/);
});
