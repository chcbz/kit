(() => {
'use strict';
const word='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const strict='http://purl.oclc.org/ooxml/wordprocessingml/main';
const cap=2000;
const fixture=(last)=>'<w:document xmlns:w="'+word+'"><w:body>'+[6,6,last,last].map(id=>
  '<w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="'+id+'"/></w:numPr></w:pPr><w:r><w:t>Fictional item</w:t></w:r></w:p>').join('')+
  '<w:sectPr/></w:body></w:document>';
const demo=JSON.stringify([[6,0],[6,0],[7,0],[7,0],'skip']);
const control=JSON.stringify([[6,0],[6,0],[6,0],[6,0],'skip']);
const int=(v,max)=>Number.isInteger(v)&&v>=0&&v<=max;
function inspect(text){
  if(/<!\s*(?:DOCTYPE|ENTITY)/i.test(text))throw Error('DTD and entity declarations are not supported.');
  const doc=new DOMParser().parseFromString(text,'application/xml'),root=doc.documentElement,ns=root?.namespaceURI;
  if(root?.localName!=='document'||![word,strict].includes(ns)||doc.getElementsByTagNameNS('*','parsererror').length)
    throw Error('Open the extracted UTF-8 word/document.xml from one DOCX.');
  const direct=(p,name)=>p?[...p.children].filter(x=>x.namespaceURI===ns&&x.localName===name):[];
  const exactly=(p,name)=>{
    const a=direct(p,name);
    if(a.length>1)throw Error('Duplicate direct '+name+' declaration. No partial result.');
    return a[0];
  };
  const body=exactly(root,'body');
  if(!body||body.children.length>cap)throw Error('Use one body with no more than 2,000 direct elements.');
  const val=(node,max)=>{
    const v=node?.getAttributeNS(ns,'val');
    if(!/^\d{1,10}$/.test(v??'')||!int(Number(v),max))return null;
    return Number(v);
  };
  return JSON.stringify([...body.children].map(node=>{
    if(node.namespaceURI!==ns||node.localName!=='p')return 'skip';
    const n=exactly(exactly(node,'pPr'),'numPr');
    if(!n)return 'unspecified';
    const id=val(exactly(n,'numId'),2147483647);
    if(id===0)return 'off';
    const level=val(exactly(n,'ilvl'),8);
    return id===null||level===null?'unresolved':[id,level];
  }));
}
function run({capture}){
  let rows;try{rows=JSON.parse(capture);}catch{}
  if(!Array.isArray(rows)||rows.length>cap||rows.some(x=>Array.isArray(x)?
    x.length!==2||!int(x[0],2147483647)||x[0]===0||!int(x[1],8):
    !['skip','unspecified','off','unresolved'].includes(x)))throw Error('Open extracted word/document.xml or load the example.');
  let eligible=0,unchanged=0,changed=0,levelChanges=0;
  const positions=[];
  for(let i=1;i<rows.length;i++){
    const a=rows[i-1],b=rows[i];
    if(!Array.isArray(a)||!Array.isArray(b))continue;
    if(a[1]!==b[1]){levelChanges++;continue;}
    eligible++;
    if(a[0]===b[0])unchanged++;
    else{changed++;if(positions.length<100)positions.push('Body blocks '+i+' → '+(i+1)+': DIFFERENT_INSTANCE_SAME_LEVEL.');}
  }
  return [
    'Adjacent explicit same-level pairs: '+eligible+'. Same instance: '+unchanged+'; different instance: '+changed+'.',
    'Skipped adjacent explicit pairs at different levels: '+levelChanges+'. Body blocks with unresolved direct numbering: '+rows.filter(x=>x==='unresolved').length+'.',
    ...positions,...(changed>positions.length?['Showing the first 100 boundary positions.']:[]),
    'Positions count all direct body elements. No table cells, styles, numbering definitions, rendered labels or restart rules were checked.',
  ].join('\n');
}
globalThis.KitPack=[{
 id:'docx-adjacent-numbering-instance-review',title:'Word adjacent numbered list instance boundary check',zh:'Word 相邻编号列表实例边界核对',
 desc:'Open a local DOCX or its extracted main XML. Find adjacent body paragraphs with the same explicit list level but different list instances, before you check whether an HTML export merged them.',
 zhDesc:'本地打开 DOCX 或提取的正文 XML，定位相邻正文段落同层级但编号实例不同的边界，再检查 HTML 导出是否误合并。',
 evidence:['https://github.com/storytold/wordcraft/issues/7133','https://github.com/dolanmiu/docx/pull/3780'],
 fields:[['capture','Local Word numbering instance readback',demo,'area']],
 fixture:fixture(7),controlFixture:fixture(6),isFictionalRun:({capture})=>capture===demo||capture===control,
 async readLocal(file,cancel=()=>false){
   if(!file.size)throw Error('Open a nonempty DOCX or extracted UTF-8 main XML up to 512 KiB.');
   const head=new Uint8Array(await file.slice(0,4).arrayBuffer());
   if(cancel())return '';
   const packed=/\.docx$/i.test(file.name||'')||head.join(',')==='80,75,3,4';
   if(!packed&&file.size>524288)throw Error('Extracted main XML must be no more than 512 KiB.');
   const bytes=packed?await globalThis.KitWordDocumentZip(file,cancel,globalThis.KitWordMainPart):await file.arrayBuffer();
   if(cancel())return '';
   let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw Error('Expected UTF-8 XML.');}
   return inspect(text);
 },
 run,
 expected:'Adjacent explicit same-level pairs: 3. Same instance: 2; different instance: 1.\nSkipped adjacent explicit pairs at different levels: 0. Body blocks with unresolved direct numbering: 0.\nBody blocks 2 → 3: DIFFERENT_INSTANCE_SAME_LEVEL.\nPositions count all direct body elements. No table cells, styles, numbering definitions, rendered labels or restart rules were checked.',
}];
})();
