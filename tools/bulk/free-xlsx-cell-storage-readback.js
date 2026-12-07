(() => {
'use strict';
const NS='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const strict='http://purl.oclc.org/ooxml/spreadsheetml/main';
const sample=[['B2','text','00125'],['B3','number','125'],['B4','text','125'],['B5','formula',null],['B6','shared',null]];
const demo='cell\texpected_text\nB2\t00125\nB3\t00125\nB4\t00125\nB5\t00125\nB6\t00125';
const fixture='<worksheet xmlns="'+NS+'"><sheetData>'+
 '<row r="2"><c r="B2" t="inlineStr"><is><t>00125</t></is></c></row>'+
 '<row r="3"><c r="B3" t="n" s="1"><v>125</v></c></row>'+
 '<row r="4"><c r="B4" t="inlineStr"><is><t>125</t></is></c></row>'+
 '<row r="5"><c r="B5" t="str"><f>TEXT(125,&quot;00000&quot;)</f><v>00125</v></c></row>'+
 '<row r="6"><c r="B6" t="s"><v>0</v></c></row>'+
 '</sheetData></worksheet>';
const displayFixture=fixture.replace(/<row r="4">[\s\S]*<\/sheetData>/,'</sheetData>');
const displayCapture=JSON.stringify(sample.slice(0,2));
const quantityDemo='cell\texpected_number\nB2\t12\nC2\t10\nB3\t7\nC3\t7';
const mixedDemo='cell\tkind\texpected\nA3\ttext\tB2\nB3\tnumber\t7\nC3\tnumber\t7';
const quantityCaptures=['number','text'].map(type=>JSON.stringify([
 ['A1','text','Batch'],['B1','text','Planned'],['C1','text','Shipped'],
 ['A2','text','A1'],['B2','number','12'],['C2','number','10'],
 ['A3','text','B2'],['B3',type,type==='text'?'07':'7'],['C3',type,type==='text'?'07':'7']
]));
const norm=s=>String(s??'').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').replace(/\n$/,'');
function addr(s){
 const m=typeof s==='string'&&/^([A-Z]{1,3})([1-9]\d{0,6})$/.exec(s);
 return !!m&&+m[2]<=1048576&&[...m[1]].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0)<=16384;
}
const kinds=new Set(['text','number','formula','shared','unsupported']);
function validated(text){
 let data;
 try{data=JSON.parse(text);}catch{throw Error('Open a local UTF-8 worksheet XML first.');}
 if(!Array.isArray(data)||data.length>3000)throw Error('Worksheet capture limit is 3,000 cells.');
 const map=new Map();
 for(const row of data){
  if(!Array.isArray(row)||row.length!==3)throw Error('Malformed cell capture.');
  const [ref,kind,value]=row;
  if(!addr(ref)||!kinds.has(kind)||map.has(ref))throw Error('Worksheet contains an invalid or duplicate cell address.');
  if((kind==='text'||kind==='number')?(typeof value!=='string'||value.length>2048):value!==null)
   throw Error('Unsupported stored value or cell content exceeds 2,048 characters.');
  map.set(ref,[kind,value]);
 }
 return map;
}
function readXml(xml){
 if(/<!\s*(?:DOCTYPE|ENTITY)/i.test(xml))throw Error('DTD and entity declarations are not supported.');
 const doc=new DOMParser().parseFromString(xml,'application/xml'),root=doc.documentElement,ns=root?.namespaceURI;
 if(root?.localName!=='worksheet'||![NS,strict].includes(ns)||doc.getElementsByTagNameNS('*','parsererror').length)
  throw Error('Open an extracted worksheet XML, not workbook.xml or sharedStrings.xml.');
 const named=(elt,name)=>[...elt.children].filter(c=>c.namespaceURI===ns&&c.localName===name);
 const data=named(root,'sheetData');
 if(data.length!==1)throw Error('Expected exactly one sheetData element.');
 const rows=[];
 for(const r of named(data[0],'row'))for(const c of named(r,'c')){
  if(rows.length>=3000)throw Error('Worksheet capture limit is 3,000 cells.');
  const ref=c.getAttribute('r'),type=c.getAttribute('t')??'n';
  let kind='unsupported',value=null;
  if(named(c,'f').length)kind='formula';
  else if(type==='s')kind='shared';
  else if(type==='inlineStr'){
   const containers=named(c,'is'),children=containers.length===1?[...containers[0].children]:[];
   if(children.length&&children.every(x=>x.namespaceURI===ns&&['t','r'].includes(x.localName))){
    const parts=children.map(x=>x.localName==='t'?x:named(x,'t').length===1?named(x,'t')[0]:null);
    if(parts.every(p=>p&&!p.children.length)){
     const raw=parts.map(p=>p.textContent).join('');
     if(!/_x[0-9a-f]{4}_/i.test(raw)){kind='text';value=raw;}
    }
   }
  }else if(type==='n'){
   const nodes=named(c,'v'),raw=nodes.length===1&&!nodes[0].children.length?nodes[0].textContent:'';
   if(/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw)){kind='number';value=raw;}
  }
  rows.push([ref,kind,value]);
 }
 const text=JSON.stringify(rows);validated(text);return text;
}
function decimal(raw){
 if(raw.length>128)return null;
 const m=/^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d{1,6}))?$/.exec(raw);
 if(!m)return null;
 const fraction=m[3]??m[4]??'';
 const digits=((m[2]??'')+fraction).replace(/^0+/,'');
 if(!digits)return '0';
 const significant=digits.replace(/0+$/,'');
 return (m[1]==='-'?'-':'')+significant+'e'+(Number(m[5]??'0')-fraction.length+digits.length-significant.length);
}
function plan(raw){
 const text=norm(raw);
 if(text.length>100000)throw Error('Limit expected TSV to 100,000 characters.');
 const lines=text.split('\n');
 const modes=new Map([['cell\texpected_number','number'],['cell\texpected_text','text'],['cell\tkind\texpected','mixed']]);
 const mode=modes.get(lines[0]);
 if(!mode||lines.length<2||lines.length>501)throw Error('Use an exact TSV header and 1–500 expected cells.');
 const seen=new Set();
 const checks=lines.slice(1).map((row,i)=>{
  const parts=row.split('\t'),mixed=mode==='mixed',ref=parts[0],type=mixed?parts[1]:mode,value=parts[mixed?2:1];
  if(parts.length!==(mixed?3:2)||!addr(ref)||seen.has(ref)||value.length>2048||/[\x00-\x1f\x7f]/.test(value))
   throw Error('Expected TSV line '+(i+2)+': use a unique A1 cell and a single-line value in the correct columns.');
  if(type!=='text'&&type!=='number')throw Error('Expected TSV line '+(i+2)+': kind must be text or number.');
  const wanted=type==='number'?decimal(value):value;
  if(wanted===null)throw Error('Expected TSV line '+(i+2)+': enter a decimal number with no currency, group separators or spaces.');
  seen.add(ref);return [ref,type,wanted];
 });
 return checks;
}
function assess({capture,expected}){
 const map=validated(capture);
 return plan(expected).map(([ref,type,want])=>{
  const [kind,value]=map.get(ref)??['missing',null],numeric=type==='number';
  const readNumber=numeric&&kind==='number'?decimal(value):null;
  const result=numeric?({text:'TEXT_NOT_NUMBER',formula:'FORMULA_NOT_NUMBER',shared:'SHARED_STRING_UNRESOLVED',missing:'CELL_MISSING',unsupported:'UNSUPPORTED_STORAGE',
   number:readNumber===null?'UNSUPPORTED_NUMBER':readNumber===want?'NUMBER_MATCH':'NUMBER_DIFF'})[kind]:
   kind==='text'?(value===want?'TEXT_MATCH':'TEXT_DIFF'):
   kind==='number'?(value===want?'NUMERIC_SAME_LITERAL':'NUMERIC_DIFF'):
   {formula:'FORMULA_NOT_TEXT',shared:'SHARED_STRING_UNRESOLVED',missing:'CELL_MISSING',unsupported:'UNSUPPORTED_STORAGE'}[kind];
  return [ref,type,result];
 });
}
const rawSample=JSON.stringify(sample);
globalThis.KitPack=[{
 id:'xlsx-worksheet-literal-cell-storage-review',
 title:'Excel worksheet: literal text vs number or formula storage',
 zh:'Excel 工作表：原文本与数字／公式存储核对',
 desc:'Compare approved text or numbers with one worksheet part in a local XLSX or XML file. Distinguish numeric, formula and unresolved shared-string cells. No upload or formula evaluation.',
 zhDesc:'离线核对 XLSX 或 XML 工作表的存储值与预期原文或数字，区分数值、公式和未解析共享字符串；不上传、不计算公式。',
 evidence:['https://github.com/RichardSteltronic/ResxBridge/discussions/1#discussioncomment-20172054',
  'https://github.com/docling-project/docling/issues/5717','https://github.com/Salk-Harnessing-Plants-Initiative/bloom-desktop/issues/523'],
 fields:[['capture','Local worksheet XML readback',rawSample,'area'],['expected','Expected cell and value TSV',demo,'area']],
 fixture,displayFixture,quantityDemo,mixedDemo,isFictionalRun:({capture,expected})=>capture===rawSample||capture===displayCapture||
   ([quantityDemo,mixedDemo].includes(norm(expected))&&quantityCaptures.includes(capture)),
 validateTsvFile(_key,text){plan(text);},
 holdFailedFileInputs:true,
 offlineInvalidFile:'xlsx-literal-file',
 async readLocal(file,cancel=()=>false,path){
  const sig=new Uint8Array(await file.slice(0,4).arrayBuffer());
  const zipped=/\.xlsx$/i.test(file.name??'')||sig.join(',')==='80,75,3,4';
  if(zipped&&!/^xl\/worksheets\/sheet[1-9]\d{0,5}\.xml$/.test(path??''))
   throw Error('Enter the exact worksheet part path, such as xl/worksheets/sheet1.xml. For other layouts, open the extracted XML.');
  if(!zipped&&(!file.size||file.size>524288))throw Error('Choose XLSX or an extracted worksheet XML up to 512 KiB.');
  const bytes=zipped?await globalThis.KitWorksheetZip(file,cancel,path):await file.arrayBuffer();
  if(cancel())return '';
  let text;
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}catch{throw Error('Choose UTF-8 worksheet XML.');}
  return readXml(text);
 },
 run(inputs){
  const verdicts=assess(inputs);
  return ['Expected cells checked: '+verdicts.length+'.',...verdicts.map(([ref,,result])=>ref+': '+result),
   'Reports storage only, not formatted display or import acceptance. Values are not included.'].join('\n');
 },
 reviewCsv(inputs){
  return ['cell,expected_kind,review_code',...assess(inputs).filter(([,,status])=>!['TEXT_MATCH','NUMBER_MATCH'].includes(status)).map(row=>row.join(','))].join('\r\n')+'\r\n';
 },
 expected:'Expected cells checked: 5.\nB2: TEXT_MATCH\nB3: NUMERIC_DIFF\nB4: TEXT_DIFF\nB5: FORMULA_NOT_TEXT\nB6: SHARED_STRING_UNRESOLVED\nReports storage only, not formatted display or import acceptance. Values are not included.',
}];
})();
