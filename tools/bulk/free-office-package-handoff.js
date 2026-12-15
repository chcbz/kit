(() => {
'use strict';
const ecma='https://ecma-international.org/publications-and-standards/standards/ecma-376/';
const poi='https://github.com/apache/poi/blob/trunk/poi-ooxml/src/main/java/org/apache/poi/openxml4j/opc/';
const learn=name=>'https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.'+name+'?view=openxml-3.0.1';
const f=(key,label,value,type='text')=>[key,label,value,type];
function parts(raw,label,root=false){
  const s=String(raw??'').trim();
  if(root&&s==='/')return [];
  if(s.toLowerCase()==='/[content_types].xml')throw Error('The content-types stream is not a part.');
  if(!s.startsWith('/')||s.length>4096)throw Error(label+' requires an absolute, unescaped package part name starting with /.');
  const items=s.slice(1).split('/');
  if(items.some(x=>!/^[A-Za-z0-9_.~-]+$/.test(x)||x.endsWith('.')))throw Error(label+' contains an unsupported or invalid part-name segment.');
  return items;
}
function relationship(items){return items.length>=2&&items.at(-2).toLowerCase()==='_rels'&&/\.rels$/i.test(items.at(-1));}
function number(raw,label,a=0,b=2147483647){
  const s=String(raw??'').trim();
  if(!/^-?\d{1,10}$/.test(s)||Number(s)<a||Number(s)>b)throw Error(label+' requires an integer from '+a+' to '+b+'.');
  return Number(s);
}
const cropExamples={zeroWidth:{edges:'<a:srcRect l="60000" r="40000"/>'},sliver:{edges:'<a:srcRect l="60000" r="39999"/>'}};
function cropEdges(raw){
  const s=String(raw??'').trim();
  if(!s.startsWith('<'))return s.split(',');
  const invalid=()=>Error('Paste one self-closing a:srcRect with unique integer l, t, r, b attributes, or enter four comma-separated integers.');
  if(s.length>512||!s.startsWith('<a:srcRect'))throw invalid();
  const attr=/[ \t\r\n]+([ltrb])[ \t\r\n]*=[ \t\r\n]*(["'])(-?\d{1,10})\2/y;
  const values={};
  let pos='<a:srcRect'.length;
  while(true){
    attr.lastIndex=pos;
    const m=attr.exec(s);
    if(!m)break;
    if(Object.hasOwn(values,m[1]))throw invalid();
    values[m[1]]=m[3];
    pos=attr.lastIndex;
  }
  if(!/^[ \t\r\n]*\/>$/.test(s.slice(pos)))throw invalid();
  return [...'ltrb'].map(k=>values[k]??'0');
}
function cell(raw){
  const m=/^([A-Za-z]{1,3})([1-9]\d{0,6})$/.exec(String(raw).trim());
  if(!m)throw Error('Use a plain A1 cell reference without sheet name, range, or $ signs.');
  const col=[...m[1].toUpperCase()].reduce((n,c)=>n*26+c.charCodeAt(0)-64,0),row=Number(m[2]);
  if(col>16384||row>1048576)throw Error('Cell reference exceeds the supported Excel worksheet grid.');
  return {col,row,ref:m[1].toUpperCase()+row};
}
function lines(raw,label,max){
  const s=String(raw??'').trim(),a=s===''?[]:s.split(/\r?\n/).filter(x=>x.trim());
  if(a.length>max)throw Error('Use at most '+max+' '+label+' lines.');
  return a;
}
const mm=n=>(n/1440*25.4).toFixed(3);
function gcd(a,b){while(b)[a,b]=[b,a%b];return a;}
const wordNS='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const strictWordNS='http://purl.oclc.org/ooxml/wordprocessingml/main';
const packageRelationships='http://schemas.openxmlformats.org/package/2006/relationships';
const wordOfficeRelationships=new Set(['http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument',
 'http://purl.oclc.org/ooxml/officeDocument/relationships/officeDocument']);
function wordXml(bytes,label){
 let xml;
 try{xml=new TextDecoder('utf-8',{fatal:true}).decode(bytes);}
 catch{throw Error('Choose UTF-8 '+label+' XML.');}
 if(/<!DOCTYPE/i.test(xml))throw Error('DOCTYPE declarations are not supported.');
 return xml;
}
function wordMainPart(bytes){
 const label='package relationships',doc=new DOMParser().parseFromString(wordXml(bytes,label),'application/xml'),root=doc.documentElement;
 if(root?.namespaceURI!==packageRelationships||root.localName!=='Relationships'||
    doc.getElementsByTagNameNS('http://www.mozilla.org/newlayout/xml/parsererror.xml','parsererror').length)
  throw Error('Choose a DOCX with well-formed package relationships.');
 const choices=Array.from(root.children).filter(e=>e.namespaceURI===packageRelationships&&e.localName==='Relationship'&&
  wordOfficeRelationships.has(e.getAttribute('Type')));
 if(choices.length!==1)throw Error('Expected one package relationship to the main Word document.');
 const mode=choices[0].getAttribute('TargetMode'),target=(choices[0].getAttribute('Target')||'').replace(/^\//,'');
 if((mode!==null&&mode!=='Internal')||target.length>1024||!target.endsWith('.xml')||
    target.split('/').some(s=>!/^[\w.~-]+$/.test(s)||s.endsWith('.')))
  throw Error('Only an unescaped, internal Word XML part path is supported.');
 return target;
}
const placeholderFixture=`<w:document xmlns:w="${wordNS}"><w:body>
 <w:p><w:r><w:t>{{ account }}</w:t></w:r></w:p>
 <w:p><w:r><w:t>{{ ship</w:t></w:r><w:r><w:rPr><w:b/></w:rPr><w:t>_date }}</w:t></w:r></w:p>
 <w:p><w:r><w:t>{{ pay</w:t><w:tab/><w:t>ment }}</w:t></w:r></w:p>
</w:body></w:document>`;
const placeholderDemo='{"count":3,"skipped":1,"whole":1,"hits":[[2,1,2]],"fictional":true}';
function placeholderRuns(segments){
 const text=segments.map(s=>s[1]).join(''),hits=[];
 let ix=0,end=segments[0]?.[1].length??0,whole=0;
 const advance=at=>{while(at>=end&&ix+1<segments.length)end+=segments[++ix][1].length;return segments[ix][0];};
 for(const m of text.matchAll(/(?<!\{)\{\{[ \t]*[A-Za-z_][A-Za-z0-9_]{0,63}[ \t]*\}\}(?!\})/g)){
  const start=advance(m.index),last=advance(m.index+m[0].length-1);
  if(start===last)whole++;else hits.push([start,last]);
 }
 return {whole,hits};
}
function inventoryPlaceholders(xml){
 if(/<!\s*(?:DOCTYPE|ENTITY)/i.test(xml))throw Error('DTD and entity declarations are not supported.');
 const doc=new DOMParser().parseFromString(xml,'application/xml'),root=doc.documentElement,ns=root?.namespaceURI;
 if(![wordNS,strictWordNS].includes(ns)||root.localName!=='document'||doc.getElementsByTagNameNS('*','parsererror').length)
  throw Error('Choose the main WordprocessingML document part.');
 const w=(n,name)=>n.namespaceURI===ns&&n.localName===name;
 const bodies=[...root.children].filter(n=>w(n,'body'));
 if(bodies.length!==1)throw Error('Expected exactly one Word document body.');
 const paragraphs=[...bodies[0].getElementsByTagNameNS(ns,'p')];
 if(paragraphs.length>5000)throw Error('Review at most 5,000 main-part paragraph positions.');
 let whole=0,skipped=0;
 const hits=[];
 for(const [i,p] of paragraphs.entries()){
  let parent=p.parentElement;
  while(parent!==bodies[0]&&parent?.namespaceURI===ns&&['tbl','tr','tc'].includes(parent.localName))parent=parent.parentElement;
  const plain=[...p.children].every(n=>w(n,'pPr')||w(n,'r')&&[...n.children].every(c=>w(c,'rPr')||w(c,'t')&&!c.children.length));
  if(parent!==bodies[0]||!plain){skipped++;continue;}
  const segments=[...p.children].filter(n=>w(n,'r')).map((r,j)=>[j+1,[...r.children].filter(t=>w(t,'t')).map(t=>t.textContent).join('')]).filter(s=>s[1].length);
  const found=placeholderRuns(segments);
  whole+=found.whole;
  for(const [first,last] of found.hits)hits.push([i+1,first,last]);
  if(hits.length>2000)throw Error('Over 2,000 split variable matches; inspect a smaller document.');
 }
 return {count:paragraphs.length,skipped,whole,hits};
}
function reviewedPlaceholders(capture){
 let x;try{x=JSON.parse(capture);}catch{}
 const small=(v,max)=>Number.isInteger(v)&&v>=0&&v<=max;
 if(!small(x?.count,5000)||!small(x.skipped,x.count)||!small(x.whole,524288)||!Array.isArray(x.hits)||x.hits.length>2000||
    x.hits.some(a=>!Array.isArray(a)||a.length!==3||!small(a[0],x.count)||!a[0]||!small(a[1],524288)||!a[1]||!small(a[2],524288)||a[2]<=a[1]))
  throw Error('Open a local Word document or load the fictional example first.');
 return x;
}
const tableRepeatFixture=(corrected)=>`<w:tbl xmlns:w="${wordNS}">
 <w:tblPr><w:tblLook w:firstRow="1"/></w:tblPr>
 <w:tblGrid><w:gridCol w:w="3000"/></w:tblGrid>
 <w:tr><w:trPr><w:tblHeader/></w:trPr><w:tc><w:p><w:r><w:t>Fictional title band</w:t></w:r></w:p></w:tc></w:tr>
 <w:tr><w:trPr><w:tblHeader w:val="${corrected?'true':'0'}"/></w:trPr><w:tc><w:p><w:r><w:t>Fictional second band</w:t></w:r></w:p></w:tc></w:tr>
 <w:tr><w:trPr>${corrected?'':'<w:tblHeader w:val="on"/>'}</w:trPr><w:tc><w:p><w:r><w:t>Fictional data</w:t></w:r></w:p></w:tc></w:tr>
</w:tbl>`;
const tableDocument=table=>`<?xml version="1.0" encoding="UTF-8"?>
<w:document xmlns:w="${wordNS}"><w:body>${table}</w:body></w:document>`;
function readTableHeaderFlags(xml){
 if(/<!DOCTYPE/i.test(xml))throw Error('DOCTYPE declarations are not supported.');
 const doc=new DOMParser().parseFromString(xml,'application/xml'),root=doc.documentElement,ns=root?.namespaceURI;
 if(![wordNS,strictWordNS].includes(ns)||doc.getElementsByTagNameNS('http://www.mozilla.org/newlayout/xml/parsererror.xml','parsererror').length)
  throw Error('Select well-formed WordprocessingML table XML.');
 const children=(node,name)=>Array.from(node.children).filter(x=>x.namespaceURI===ns&&x.localName===name);
 let table=root;
 if(root.localName==='document'){
  const body=children(root,'body');
  const tables=body.length===1?children(body[0],'tbl'):[];
  if(tables.length!==1)throw Error('Use document.xml with exactly one direct body table, or extract the intended w:tbl element.');
  table=tables[0];
 }
 if(table.localName!=='tbl')throw Error('Choose a w:tbl element or word/document.xml.');
 if(Array.from(table.children).some(n=>n.namespaceURI!==ns||!['tblPr','tblGrid','tr'].includes(n.localName)))
  throw Error('Unsupported table-level markup. Use a plain table with direct rows and no row wrappers.');
 const rows=children(table,'tr');
 if(!rows.length||rows.length>2000)throw Error('Use a table with 1–2,000 direct rows.');
 return rows.map((row,i)=>{
   const props=children(row,'trPr'),flags=props.length===1?children(props[0],'tblHeader'):[];
   if(props.length>1||flags.length>1)throw Error('Ambiguous repeat declaration on row '+(i+1)+'.');
   if(!flags.length)return '0';
   const flag=flags[0],v=flag.getAttributeNS(ns,'val');
   if(flag.children.length||Array.from(flag.attributes).some(a=>a.localName==='val'&&a.namespaceURI!==ns))
    throw Error('Unsupported repeat declaration on row '+(i+1)+'.');
   if(v===null||['1','true','on'].includes(v))return '1';
   if(['0','false','off'].includes(v))return '0';
   throw Error('Unsupported repeat value on row '+(i+1)+'.');
 }).join('');
}
function tableHeaderReview({capture,planned}){
 let data;
 try{data=JSON.parse(capture);}catch{}
 const flags=typeof data?.flags==='string'?data.flags:'';
 if(!/^[01]{1,2000}$/.test(flags))throw Error('Open a local table XML file or load the fictional example first.');
 const expect=String(planned??'').trim(),target=expect===''?null:number(expect,'Approved repeating rows',0,2000);
 const prefix=flags.indexOf('0')===-1?flags.length:flags.indexOf('0'),hits=[];
 for(let i=prefix;i<flags.length;i++)if(flags[i]==='1')hits.push([i+1,'marked_after_gap']);
 if(target!==null&&prefix!==target)hits.push([Math.min(prefix,target)+1,prefix<target?'short_of_approved_prefix':'longer_than_approved_prefix']);
 return {flags,prefix,target,hits};
}
globalThis.KitPack=[
  {id:'opc-relationships-sidecar-path',title:'Office OPC relationships sidecar path',zh:'Office OPC 关系旁路文件位置',
   desc:'Find the ZIP member that stores relationships for the package root or one source part. This computes a location, not whether the sidecar actually exists.',
   zhDesc:'根据包根或一个源部件名称，求其关系 ZIP 成员的位置。只计算位置，不判断成员是否实际存在。',
   evidence:[ecma,poi+'PackagingURIHelper.java'],fields:[f('source','Source part or / for the package root','/ppt/slides/slide1.xml')],
   run({source}){
     const a=parts(source,'Source',true);
     if(relationship(a))throw Error('A relationships part cannot itself be the relationship source.');
     const side=a.length?[...a.slice(0,-1),'_rels',a.at(-1)+'.rels'].join('/'):'_rels/.rels';
     return 'Expected ZIP member (without a leading slash): '+side+'.';
   },expected:'Expected ZIP member (without a leading slash): ppt/slides/_rels/slide1.xml.rels.'},
  {id:'opc-internal-target-part-readback',title:'Office OPC internal target part readback',zh:'Office OPC 内部目标部件读回',
   desc:'Resolve a plain internal relationship target relative to the source part, not the .rels sidecar. Optionally compare a ZIP member name by OPC ASCII part-name equivalence; not for encoded names, fragments or external relationships.',
   zhDesc:'以内部联系的源部件为基准解析无转义目标，而不是以 .rels 文件为基准；可按 OPC ASCII 等价规则对照 ZIP 成员。不支持外部关系、转义或片段。',
   evidence:['https://learn.microsoft.com/en-us/previous-versions/windows/desktop/opc/open-packaging-conventions-overview',ecma,poi+'PackagePartName.java'],
   fields:[f('source','Source part or / for package root','/ppt/slides/slide1.xml'),f('target','Internal target path','../media/image1.png'),f('member','Observed ZIP member (optional)','ppt/media/image1.png')],
   run({source,target,member}){
     const from=parts(source,'Source',true),raw=String(target??'').trim(),absolute=raw.startsWith('/');
     if(relationship(from))throw Error('Use the original source part, not its relationships sidecar.');
     if(!raw||raw.length>4096||raw.endsWith('/')||raw.startsWith('//'))throw Error('Supply one unescaped internal target part path.');
     const input=(absolute?raw.slice(1):raw).split('/'),result=absolute?[]:from.slice(0,-1);
     if(input.at(-1)==='.'||input.at(-1)==='..')throw Error('Target must identify a part, not a directory.');
     for(const p of input){
       if(p==='..'){if(!result.length)throw Error('Target attempts to go above the package root.');result.pop();}
       else if(p!=='.'){if(!/^[A-Za-z0-9_.~-]+$/.test(p)||p.endsWith('.'))throw Error('Target contains an unsupported or invalid segment.');result.push(p);}
     }
     const path='/'+result.join('/'),observed=String(member??'').trim();
     const compare=observed?'/'+parts(observed.startsWith('/')?observed:'/'+observed,'Observed member').join('/'):'';
     return 'Resolved part: '+path+'.'+(compare?'\nObserved member '+(compare.toLowerCase()===path.toLowerCase()?'matches by OPC part-name equivalence.':'does not match the resolved part name.'):'');
   },expected:'Resolved part: /ppt/media/image1.png.\nObserved member matches by OPC part-name equivalence.'},
  {id:'opc-content-type-precedence-review',title:'Office OPC content type precedence review',zh:'Office OPC 部件内容类型优先级',
   desc:'Find the declared content type of one part from copied Default and Override rows. An Override wins over a matching Default extension. Does not inspect binary payload or parse XML.',
   zhDesc:'从复制的 Default 与 Override 行求一个部件的声明类型。部件专用 Override 优先于扩展名 Default。不解包或核对实际内容。',
   evidence:[ecma,poi+'internal/ContentTypeManager.java'],fields:[f('part','Absolute part name','/Word/Document.XML'),
     f('map','Default extension MIME or Override /part MIME, one per line','Default xml application/xml\nOverride /word/document.xml application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml','area')],
   run({part,map}){
     const a=parts(part,'Part'),partName='/'+a.join('/').toLowerCase(),last=a.at(-1),dot=last.lastIndexOf('.'),ext=dot<0?'':last.slice(dot+1).toLowerCase();
     const defaults=new Map(),overrides=new Map();
     for(const row of lines(map,'manifest',1000)){
       const m=/^(default|override)\s+(\S+)\s+([A-Za-z0-9!#$&^_.+-]+\/[A-Za-z0-9!#$&^_.+-]+)\s*$/i.exec(row.trim());
       if(!m)throw Error('Use Default or Override, a key, and a bare MIME type on each line.');
       const def=m[1].toLowerCase()==='default',bag=def?defaults:overrides,key=def?m[2].toLowerCase():'/'+parts(m[2],'Override part').join('/').toLowerCase();
       if(def&&!/^[a-z0-9_~-]+$/.test(key))throw Error('Default extension is written without a dot.');
       if(bag.has(key))throw Error('Duplicate '+(def?'Default extension: ':'Override part: ')+key+'.');
       bag.set(key,m[3]);
     }
     if(overrides.has(partName))return 'Declared content type: '+overrides.get(partName)+' (Override).';
     if(defaults.has(ext))return 'Declared content type: '+defaults.get(ext)+' (Default for .'+ext+').';
     return 'No declaration found for the supplied part in the supplied rows.';
   },expected:'Declared content type: application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml (Override).'},
  {id:'xlsx-shared-string-index-bounds',title:'XLSX shared string index bounds',zh:'XLSX 共享字符串索引越界核对',
   desc:'Compare copied t=s cell indices with the actual number of si entries. The shared string index is zero-based; use the counted entries, not the optional sst count attribute.',
   zhDesc:'核对复制的 t=s 单元格索引是否落在已实数的 si 条目范围内。索引从零开始，请填实际条目数，而非可选 sst count 属性。',
   evidence:['https://learn.microsoft.com/en-us/office/open-xml/spreadsheet/working-with-the-shared-string-table',learn('spreadsheet.sharedstringtable')],
   fields:[f('entries','Actual number of si entries','7'),f('rows','One A1 cell and its integer shared index per line','B2 0\nB3 6\nB4 7','area')],
   quickDemos:{"broken": {"entries": "2", "rows": "A1 0\nA2 1\nA3 2"}, "valid": {"entries": "2", "rows": "A1 0\nA2 1\nA3 0"}},
   isFictionalRun(input){return Object.values(this.quickDemos).some(d=>Object.entries(d).every(([k,v])=>input[k]===v));},
   run({entries,rows}){
     const n=number(entries,'Entry count',0,4294967295),checks=lines(rows,'cell',1500);
     if(!checks.length)throw Error('Supply at least one t=s cell row.');
     const issues=[],seen=new Set();
     for(const line of checks){
       const m=/^\s*(\S+)\s+(\S+)\s*$/.exec(line);
       if(!m)throw Error('Use exactly one A1 reference and one index per row.');
       const {ref}=cell(m[1]),i=number(m[2],'Cell index',0,4294967295);
       if(seen.has(ref))throw Error('Repeat cell '+ref+' only once.');
       seen.add(ref);
       if(i>=n)issues.push(ref+': index '+i+' is outside the table.');
     }
     return (n?'Valid index range: 0 through '+(n-1)+'.':'The table is empty; there are no valid indices.')+'\nChecked '+seen.size+' cell(s); '+issues.length+' out of bounds.'+
       (issues.length?'\n'+issues.join('\n'):'');
   },expected:'Valid index range: 0 through 6.\nChecked 3 cell(s); 1 out of bounds.\nB4: index 7 is outside the table.'},
  {id:'xlsx-sheet-dimension-bounds-review',title:'XLSX sheet dimension bounds review',zh:'XLSX 工作表维度边界核对',
   desc:'Find which supplied worksheet cells lie outside an advertised dimension ref. Cells with formatting may count as used; a fit is not proof that the dimension is tight or complete.',
   zhDesc:'按可选 dimension ref 查出复制的工作表单元格哪些超出范围。带格式单元格也可能算作已用，命中不证明范围最紧或清单完整。',
   evidence:[learn('spreadsheet.sheetdimension'),'https://support.microsoft.com/en-us/office/excel-specifications-and-limits-1672b34d-7043-467e-8e27-269d656771c3'],
   fields:[f('ref','Worksheet dimension ref (A1 or A1:Z99)','A1:D12'),f('observed','Observed plain A1 references, comma-separated','A1,D12,E8,C13')],
   quickDemos:{dimShort:{ref:'A1:A1',observed:'A1,C1,B3'},dimFull:{ref:'A1:C3',observed:'A1,C1,B3'},dimReverse:{ref:'A1:C3',observed:'C1,A1,B3'}},
   isFictionalRun:({ref,observed})=>['A1:A1','A1:C3'].includes(String(ref).trim().toUpperCase())&&
     ['A1,C1,B3','C1,A1,B3'].includes(String(observed).replace(/\s/g,'').toUpperCase()),
   run({ref,observed}){
     const a=String(ref??'').trim().split(':').map(cell);
     if(a.length>2)throw Error('Supply a single cell or one rectangular A1 range.');
     const p=a[0],q=a.at(-1);
     if(p.row>q.row||p.col>q.col)throw Error('The first reference must be the top-left corner.');
     const input=String(observed??'').split(',');
     if(input.length>2000)throw Error('Use up to 2,000 observed cells.');
     const cells=input.map(cell),lastInRow=new Map(),reversals=[];
     for(const c of cells){
       const prior=lastInRow.get(c.row);
       if(prior&&prior.col>c.col)reversals.push(prior.ref+' before '+c.ref);
       lastInRow.set(c.row,c);
     }
     const items=Array.from(new Map(cells.map(c=>[c.ref,c])).values());
     const bad=items.filter(c=>c.col<p.col||c.col>q.col||c.row<p.row||c.row>q.row);
     const cols=items.map(c=>c.col),rows=items.map(c=>c.row);
     function address(col,row){
       let name='';
       while(col){col--;name=String.fromCharCode(65+col%26)+name;col=Math.floor(col/26);}
       return name+row;
     }
     const first=address(Math.min(...cols),Math.min(...rows)),last=address(Math.max(...cols),Math.max(...rows));
     return 'Dimension covers '+(q.col-p.col+1)+' columns × '+(q.row-p.row+1)+' rows.\nObserved distinct cells: '+items.length+'.\n'+
       (bad.length?'Outside dimension: '+bad.map(c=>c.ref).join(', ')+'.':'All listed cells fit inside the dimension.')+
       '\nBounding range of listed cells only: '+first+':'+last+'.'+
       (reversals.length?'\nColumn order reversals: '+reversals.length+' (first: '+reversals[0]+'). If copied in XML order, check the row before resetting dimensions.':'');
   },expected:'Dimension covers 4 columns × 12 rows.\nObserved distinct cells: 4.\nOutside dimension: E8, C13.\nBounding range of listed cells only: A1:E13.'},
  {id:'docx-section-body-twip-budget',title:'DOCX section body twip budget',zh:'DOCX 节页面正文缇宽高预算',
   desc:'Subtract four nonnegative base margins from the stored page dimensions. Report a base rectangle in twips and mm, ignoring headers, footers, gutters, mirrored pages and section layout.',
   zhDesc:'从存储的页面宽高扣除四个非负基础页边距，以缇与毫米报告正文矩形。不计算页眉、页脚、装订线、镜像页或节排版。',
   evidence:[learn('wordprocessing.pagesize'),learn('wordprocessing.pagemargin')],
   fields:[f('w','Page width in twips','12240'),f('h','Page height in twips','15840'),f('edges','Left,right,top,bottom margins in twips','1440,1440,1080,1080')],
   run({w,h,edges}){
     const a=number(w,'Page width',1),b=number(h,'Page height',1),m=String(edges??'').split(',').map((x,i)=>number(x,'Margin '+(i+1)));
     if(m.length!==4)throw Error('Enter four nonnegative margins as left,right,top,bottom.');
     const x=a-m[0]-m[1],y=b-m[2]-m[3];
     if(x<=0||y<=0)return 'No positive base body rectangle: remaining width '+x+' twips; remaining height '+y+' twips.';
     return 'Base body size: '+x+' × '+y+' twips.\nPhysical size: '+mm(x)+' × '+mm(y)+' mm (rounded).';
   },expected:'Base body size: 9360 × 13680 twips.\nPhysical size: 165.100 × 241.300 mm (rounded).'},
  {id:'docx-table-grid-width-tieout',title:'DOCX table grid width tie-out',zh:'DOCX 表格网格声明宽度核对',
   desc:'Add the explicit integer twip widths of copied w:gridCol entries and compare to an independent width budget. A grid is a set of initial logical columns, not the rendered table after layout.',
   zhDesc:'加总复制的 w:gridCol 整数缇声明宽度，与独立宽度预算对照。网格是初始逻辑列，不是排版后的实际表宽。',
   evidence:[learn('wordprocessing.gridcolumn'),learn('wordprocessing.tablegrid')],fields:[f('widths','Comma-separated explicit grid-column widths in twips','3200,3070,3100'),f('budget','Reference width in twips','9360')],
   run({widths,budget}){
     const a=String(widths??'').split(',');
     if(a.length>500)throw Error('Use up to 500 explicit grid widths.');
     const widthsAndPositions=a.map((x,i)=>number(x,'Grid column '+(i+1)));
     const zero=widthsAndPositions.flatMap((w,i)=>w===0?[i+1]:[]);
     const total=widthsAndPositions.reduce((s,w)=>s+w,0),ref=number(budget,'Reference width',1),delta=total-ref;
     return a.length+' grid columns: '+total+' twips ('+mm(total)+' mm).\n'+
       (delta===0?'Grid total matches the supplied width.':'Grid minus supplied width: '+delta+' twips.')+
       (zero.length?'\nZero-width grid columns: '+zero.join(', ')+'. Review original cells separately.':'');
   },expected:'3 grid columns: 9370 twips (165.276 mm).\nGrid minus supplied width: 10 twips.'},
  {id:'docx-table-repeating-header-readback',title:'DOCX repeating table header row check',zh:'DOCX 表格跨页重复表头核对',
   desc:'Open a local DOCX with one body table or an extracted table XML. Check the leading repeat rows and marks ignored after a gap without rendering Word pages.',
   zhDesc:'本地打开含一张正文表格的 DOCX 或提取的表格 XML，核对连续重复表头与间断后被忽略的声明。不模拟 Word 分页。',
   evidence:[learn('wordprocessing.tableheader'),'https://github.com/docling-project/docling/pull/5672','https://github.com/Unstructured-IO/unstructured/pull/4885'],
   fields:[f('capture','Local table repeat flags','{"flags":"101","fictional":true}','area'),f('planned','Approved repeating header rows (optional)','2')],
   exampleIgnoreFields:['planned'],fixture:tableRepeatFixture(false),repairedFixture:tableRepeatFixture(true),
   documentFixture:tableDocument(tableRepeatFixture(false)),repairedDocumentFixture:tableDocument(tableRepeatFixture(true)),
   async readLocal(file,canceled=()=>false){
     const head=new Uint8Array(await file.slice(0,4).arrayBuffer());
     const packed=/\.docx$/i.test(file.name||'')||head.join(',')==='80,75,3,4';
     if(!file.size||!packed&&file.size>512*1024)throw Error('Choose a DOCX or one nonempty XML file up to 512 KiB.');
     const bytes=packed?await globalThis.KitWordDocumentZip(file,canceled,wordMainPart):await file.arrayBuffer();
     const xml=wordXml(bytes,'WordprocessingML');
     const shape=value=>value.trim().replace(/>\s+</g,'><');
     return JSON.stringify({flags:readTableHeaderFlags(xml),
      fictional:[this.fixture,this.repairedFixture,this.documentFixture,this.repairedDocumentFixture].some(value=>shape(value)===shape(xml))});
   },
   isFictionalRun({capture}){try{return JSON.parse(capture)?.fictional===true;}catch{return false;}},
   run(input){
     const {flags,prefix,target,hits}=tableHeaderReview(input);
     const issueLabels={marked_after_gap:'repeat mark is after a row without repetition and is ignored',
       short_of_approved_prefix:'approved repeating header prefix stops before this position',
       longer_than_approved_prefix:'repeating beyond the approved header prefix'};
     return ['Direct table rows: '+flags.length+'.',
      'Declared repeat marks: '+[...flags].filter(x=>x==='1').length+'. Effective leading repeat rows: '+prefix+'.',
      target===null?'Approved count not supplied.':'Approved leading repeat rows: '+target+'.',
      'Findings: '+hits.length+'.',...hits.slice(0,80).map(([row,code])=>'Row position '+row+': '+issueLabels[code]+'.'),
      ...(hits.length>80?['Showing 80 findings; download the CSV for all positions.']:[])].join('\n');
   },
   reviewCsv(input){
     return ['row_position,issue',...tableHeaderReview(input).hits.map(row=>row.join(','))].join('\r\n')+'\r\n';
   },
   expected:'Direct table rows: 3.\nDeclared repeat marks: 2. Effective leading repeat rows: 1.\nApproved leading repeat rows: 2.\nFindings: 2.\nRow position 3: repeat mark is after a row without repetition and is ignored.\nRow position 2: approved repeating header prefix stops before this position.'},
  {id:'docx-template-variable-run-split-review',title:'DOCX template variable split-run check',zh:'DOCX 模板变量跨文本段核对',
   desc:'Find plain {{ variable }} markers divided across Word text runs before a template handoff. Locally checks the DOCX main part or its XML. Does not render, insert values, or validate template syntax.',
   zhDesc:'本地打开 DOCX 或正文 XML，定位被拆进多个文本段的简单双花括号变量。不渲染、不填值、不验证模板语法。',
   evidence:['https://docxtpl.readthedocs.io/en/latest/#restrictions','https://github.com/ivanbicalho/python-docx-replace#second-way-not-all-keys','https://github.com/Particle-Academy/fancy-template/issues/1'],
   fields:[f('capture','Local paragraph and run positions',placeholderDemo,'area')],
   placeholderFixture,placeholderRuns,inventoryPlaceholders,
   async readLocal(file,canceled=()=>false){
    const head=new Uint8Array(await file.slice(0,4).arrayBuffer()),packed=/\.docx$/i.test(file.name||'')||head.join(',')==='80,75,3,4';
    if(!file.size||!packed&&file.size>512*1024)throw Error('Choose a DOCX or the UTF-8 main XML part up to 512 KiB.');
    const bytes=packed?await globalThis.KitWordDocumentZip(file,canceled,wordMainPart):await file.arrayBuffer();
    if(canceled())return '';
    const xml=wordXml(bytes,'WordprocessingML');
    return JSON.stringify({...inventoryPlaceholders(xml),fictional:xml.trim()===placeholderFixture.trim()});
   },
   isFictionalRun({capture}){try{return JSON.parse(capture)?.fictional===true;}catch{return false;}},
   run({capture}){
    const {count,skipped,whole,hits}=reviewedPlaceholders(capture);
    return ['Main-part paragraph positions: '+count+'. Skipped outside the supported plain-text scope: '+skipped+'.',
      'Simple variables within one run: '+whole+'. Simple variables split across runs: '+hits.length+'.',
      ...hits.slice(0,80).map(([p,a,b])=>'Paragraph '+p+': direct runs '+a+'–'+b+'.'),
      ...(hits.length>80?['Showing 80 findings; download the CSV for all positions.']:[]),
      'Only plain main-body paragraphs and table-cell paragraphs were inspected. No substitution or compatibility result.'].join('\n');
   },
   reviewCsv({capture}){return ['paragraph_position,first_run,last_run,issue',...reviewedPlaceholders(capture).hits.map(row=>row.join(',')+',split_variable')].join('\r\n')+'\r\n';},
   expected:'Main-part paragraph positions: 3. Skipped outside the supported plain-text scope: 1.\nSimple variables within one run: 1. Simple variables split across runs: 1.\nParagraph 2: direct runs 1–2.\nOnly plain main-body paragraphs and table-cell paragraphs were inspected. No substitution or compatibility result.'},
  {id:'pptx-slide-emu-size-readback',title:'PPTX slide size EMU readback',zh:'PPTX 幻灯片尺寸核对',
   desc:'Read the exact slide dimensions in a local PPTX. Compare with a baseline and catch a physical size change even when both files have the same aspect ratio.',
   zhDesc:'读取本地 PPTX 的准确幻灯片尺寸，可比较基准文件，发现宽高比例不变但实际尺寸改变的情况。',
   evidence:[learn('presentation.slidesize'),learn('drawing.extents')],fields:[f('cx','Current width (cx in EMU)','12192000'),f('cy','Current height (cy in EMU)','6858000'),f('ratio','Optional expected ratio, width:height','16:9'),f('baseline','Optional baseline width,height in EMU','')],
   exampleIgnoreFields:['ratio'],
   isFictionalRun({cx,cy,baseline}){
     const pairs=['12192000,6858000','9144000,5143500'];
     return pairs.includes(cx+','+cy)&&(!baseline||pairs.includes(baseline));
   },
   run({cx,cy,ratio,baseline}){
     const x=number(cx,'cx',1),y=number(cy,'cy',1),d=gcd(x,y),a=x/d,b=y/d,s=String(ratio??'').trim();
     let note='';
     if(s){
       const p=s.split(':');if(p.length!==2)throw Error('Expected ratio takes the form width:height.');
       const i=number(p[0],'Ratio width',1),j=number(p[1],'Ratio height',1),v=gcd(i,j);
       note='\nExpected ratio '+(a===i/v&&b===j/v?'matches.':'does not match.');
     }
     const inch=(w,h)=>(w/914400).toFixed(4)+' × '+(h/914400).toFixed(4)+' inches (rounded).';
     const summary='Aspect: '+a+':'+b+'.\nPhysical size: '+inch(x,y)+note;
     const prior=String(baseline??'').trim();
     if(!prior)return summary;
     if(prior==='unreadable')throw Error('Choose a valid baseline file or clear the optional baseline.');
     const pair=prior.split(',');
     if(pair.length!==2)throw Error('Enter baseline width,height in EMU.');
     const w=number(pair[0],'Baseline width',1),h=number(pair[1],'Baseline height',1),g=gcd(w,h);
     const sameAspect=a===w/g&&b===h/g;
     return summary+'\nCurrent canvas: '+x+' × '+y+' EMU.\nBaseline canvas: '+w+' × '+h+' EMU; '+inch(w,h)+
       '\nExact canvas: '+(w===x&&h===y?'unchanged.':sameAspect?'changed, same aspect ratio.':'changed, different aspect ratio.')+
       '\nCurrent minus baseline: '+(x-w)+' EMU wide; '+(y-h)+' EMU high. This does not compare slide content or layout.';
   },expected:'Aspect: 16:9.\nPhysical size: 13.3333 × 7.5000 inches (rounded).\nExpected ratio matches.'},
  {id:'drawingml-source-crop-span-review',title:'DrawingML source crop span review',zh:'DrawingML 源图裁切剩余跨度',
   desc:'Convert DrawingML a:srcRect offsets from integer thousandths of a percent and show the remaining normalized source span. Positive values inset, negative ones outset. Does not approximate resampling or renderer behavior.',
   zhDesc:'将 a:srcRect 的千分之一百分点整数偏移换成裁切后的归一化源图跨度。正数内缩，负数外扩。不推算采样或渲染行为。',
   evidence:[learn('drawing.sourcerectangle'),ecma],fields:[f('edges','a:srcRect tag or left,top,right,bottom (100000 = 100%)','12500,-5000,25000,10000','area')],
   quickDemos:cropExamples,
   isFictionalRun:({edges})=>Object.values(cropExamples).some(x=>x.edges===String(edges).trim()),
   run({edges}){
     const a=cropEdges(edges);
     if(a.length!==4)throw Error('Use four integer offsets as left,top,right,bottom.');
     const [l,t,r,b]=a.map((x,i)=>number(x,'Edge '+(i+1),-2147483648));
     const w=100000-l-r,h=100000-t-b,p=x=>(x/1000).toFixed(3)+'%';
     return 'Remaining source span: '+p(w)+' width × '+p(h)+' height.\n'+
       (w<=0||h<=0?'At least one span is zero or inverted.':[l,t,r,b].some(x=>x<0)?'Some offsets extend outward beyond the original source.':'All supplied offsets are inward or zero.');
   },expected:'Remaining source span: 62.500% width × 95.000% height.\nSome offsets extend outward beyond the original source.'},
];
})();
