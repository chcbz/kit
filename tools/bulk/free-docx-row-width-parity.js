(() => {
'use strict';
const word='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const strict='http://purl.oclc.org/ooxml/wordprocessingml/main';
const demo={grid:[2000,2000,2000,2000],rows:[
 [0,0,[[1,533],[1,1066],[1,1600],[1,4800]]],
 [0,0,[[2,4000],[2,4000]]],
 [1,1,[[1,1900],[1,null]]],
]};
const rawDemo=JSON.stringify(demo);
const fixture='<w:tbl xmlns:w="'+word+'"><w:tblGrid>'+
 demo.grid.map(w=>'<w:gridCol w:w="'+w+'"/>').join('')+'</w:tblGrid>'+
 demo.rows.map(([before,after,cells])=>'<w:tr><w:trPr>'+
 '<w:gridBefore w:val="'+before+'"/><w:gridAfter w:val="'+after+'"/>'+
 '</w:trPr>'+cells.map(([span,w])=>'<w:tc><w:tcPr><w:gridSpan w:val="'+span+'"/>'+
 (w===null?'<w:tcW w:w="5000" w:type="pct"/>':'<w:tcW w:w="'+w+'" w:type="dxa"/>')+
 '</w:tcPr><w:p/></w:tc>').join('')+'</w:tr>').join('')+'</w:tbl>';
const unsigned=(x,max)=>Number.isInteger(x)&&x>=0&&x<=max;
function checked(text){
 let x;try{x=JSON.parse(text);}catch{throw Error('Open a local table XML or run the fictional example.');}
 if(!Array.isArray(x?.grid)||!x.grid.length||x.grid.length>500||!x.grid.every(w=>unsigned(w,10000000))||
    !Array.isArray(x.rows)||!x.rows.length||x.rows.length>300)
  throw Error('Use one table with explicit grid widths (max 500 columns and 300 direct rows).');
 for(const row of x.rows){
  const [before,after,cells]=Array.isArray(row)?row:[];
  if(row===null||!unsigned(before,500)||!unsigned(after,500)||!Array.isArray(cells)||!cells.length||cells.length>500||
     cells.some(c=>!Array.isArray(c)||c.length!==2||!unsigned(c[0],500)||!c[0]||(c[1]!==null&&!unsigned(c[1],10000000))))
   throw Error('Invalid row grid span, omitted-column count or explicit twip value.');
 }
 return x;
}
function readXml(xml){
 if(/<!\s*(?:DOCTYPE|ENTITY)/i.test(xml))throw Error('DTD and entity declarations are not supported.');
 const doc=new DOMParser().parseFromString(xml,'application/xml'),root=doc.documentElement,ns=root?.namespaceURI;
 if(root?.localName!=='tbl'||![word,strict].includes(ns)||doc.getElementsByTagNameNS('*','parsererror').length)
  throw Error('Open an extracted w:tbl XML with its WordprocessingML namespace.');
 const nodes=(p,name)=>p?[...p.children].filter(c=>c.namespaceURI===ns&&c.localName===name):[];
 const one=(p,name)=>{
  const a=nodes(p,name);
  if(a.length>1)throw Error('Duplicate '+name+' declaration in the supplied table.');
  return a[0];
 };
 const value=(p,name)=>p?.getAttributeNS(ns,name)??null;
 const int=(text,max)=>{
  if(text===null||!/^\d{1,8}$/.test(text)||!unsigned(Number(text),max))throw Error('Expected an explicit nonnegative integer declaration.');
  return Number(text);
 };
 const grid=nodes(one(root,'tblGrid'),'gridCol').map(n=>int(value(n,'w'),10000000));
 const rows=nodes(root,'tr').map(row=>{
  const trPr=one(row,'trPr'),optional=(p,name,otherwise)=>{
   const el=one(p,name);return el?int(value(el,'val'),500):otherwise;
  };
  const cells=nodes(row,'tc').map(cell=>{
   const pr=one(cell,'tcPr'),w=one(pr,'tcW');
   return [optional(pr,'gridSpan',1),value(w,'type')==='dxa'?int(value(w,'w'),10000000):null];
  });
  return [optional(trPr,'gridBefore',0),optional(trPr,'gridAfter',0),cells];
 });
 const text=JSON.stringify({grid,rows});checked(text);return text;
}
function run({capture}){
 const {grid,rows}=checked(capture),total=grid.reduce((a,b)=>a+b,0),out=[];
 const sum=(start,end)=>grid.slice(start,end).reduce((a,b)=>a+b,0);
 for(const [i,w] of grid.entries())if(w===0)out.push('Grid column '+(i+1)+': ZERO_GRID_WIDTH.');
 let compared=0,unknown=0,excluded=0;
 for(const [i,[before,after,cells]] of rows.entries()){
  const occupied=cells.reduce((s,c)=>s+c[0],0);
  if(before+occupied+after!==grid.length){excluded++;out.push('Row '+(i+1)+': GRID_SPAN_OUT_OF_SCOPE; no cell widths compared.');continue;}
  let pos=before;
  for(const [j,[span,width]] of cells.entries()){
   const g=sum(pos,pos+span),cols=span===1?''+(pos+1):(pos+1)+'–'+(pos+span);pos+=span;
   if(width===null){unknown++;continue;}
   compared++;
   if(width!==g)out.push('Row '+(i+1)+', cell '+(j+1)+' / grid '+cols+': tcW '+width+' vs '+g+' twips (difference '+(width-g)+').');
  }
  if(cells.every(c=>c[1]!==null)){
   const delta=cells.reduce((s,c)=>s+c[1],0)-sum(before,grid.length-after);
   if(delta!==0)out.push('Row '+(i+1)+': preferred-width total differs from occupied grid by '+delta+' twips.');
  }
 }
 return [`Grid: ${grid.length} columns, ${total} twips. Compared cells: ${compared}; non-dxa or absent: ${unknown}; rows excluded: ${excluded}.`,
  ...out.slice(0,100),...(out.length>100?['Showing first 100 of '+out.length+' findings.']:[]),
  'Direct rows and cells only. Declarations may intentionally differ; no AutoFit, merge rendering or page layout was tested.'].join('\n');
}
globalThis.KitPack=[{
 id:'docx-table-cell-grid-preferred-width-review',
 title:'Word table cell preferred widths vs declared grid',
 zh:'Word 表格单元格首选宽度与网格核对',
 desc:'Open one extracted Word table XML and compare explicit cell twips with their grid segments. Includes merged spans and skipped edge columns without pretending to render Word.',
 zhDesc:'本地读取提取的 Word 表格 XML，按跨列和两端省略列，把单元格显式缇宽与网格对应段对照。不模拟 Word 排版。',
 evidence:['https://github.com/storytold/wordcraft/issues/6769','https://github.com/superdoc/docx-editor/issues/4016'],
 fields:[['capture','Local Word table width readback',rawDemo,'area']],
 fixture,offlineInvalidFile:'docx-cell-grid-file',isFictionalRun:({capture})=>capture===rawDemo,
 async readLocal(file,cancel){
  if(!file.size||file.size>524288)throw Error('Choose one UTF-8 w:tbl XML up to 512 KiB.');
  const buffer=await file.arrayBuffer();if(cancel?.())return '';
  let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(buffer);}catch{throw Error('Choose UTF-8 Word table XML.');}
  return readXml(text);
 },
 run,
 expected:'Grid: 4 columns, 8000 twips. Compared cells: 7; non-dxa or absent: 1; rows excluded: 0.\nRow 1, cell 1 / grid 1: tcW 533 vs 2000 twips (difference -1467).\nRow 1, cell 2 / grid 2: tcW 1066 vs 2000 twips (difference -934).\nRow 1, cell 3 / grid 3: tcW 1600 vs 2000 twips (difference -400).\nRow 1, cell 4 / grid 4: tcW 4800 vs 2000 twips (difference 2800).\nRow 1: preferred-width total differs from occupied grid by -1 twips.\nRow 3, cell 1 / grid 2: tcW 1900 vs 2000 twips (difference -100).\nDirect rows and cells only. Declarations may intentionally differ; no AutoFit, merge rendering or page layout was tested.',
}];
})();
