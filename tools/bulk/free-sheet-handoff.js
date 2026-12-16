(() => {
'use strict';
const ms='https://support.microsoft.com/en-us/office/';
const limits=ms+'1672b34d-7043-467e-8e27-269d656771c3';
const f=(k,l,v,t='text')=>[k,l,v,t];
const epochPairs='2024-01-01\t2019-12-31\n2024-01-02\t2024-01-02\n2024-02-01\t2024-02-02\n';
const epochPairsControl='2024-01-01\t2024-01-01\n2024-01-02\t2024-01-02\n2024-02-01\t2024-02-01\n';
const epochPairCodes={epoch_signature_early:'imported date is 1,462 days earlier',epoch_signature_late:'imported date is 1,462 days later',other_day_difference:'different calendar date without the 1,462-day signature',invalid_date_pair:'not exactly two supported Gregorian dates'};
function epochPairsAudit(input){
  const stamp=s=>{
    if(!/^(?:19|[2-9][0-9])[0-9]{2}-[0-9]{2}-[0-9]{2}$/.test(s??''))return NaN;
    const ms=Date.parse(s+'T00:00:00Z');
    return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,10)===s?ms:NaN;
  };
  const offsets=new Set(),findings=[],counts={valid:0,equal:0,epoch_signature_early:0,epoch_signature_late:0,other_day_difference:0,invalid_date_pair:0};
  rows(input).forEach((raw,i)=>{
    const line=i===0?raw.replace(/^\uFEFF/,''):raw;
    if(line==='')return;
    const parts=line.split('\t');
    const delta=parts.length===2?(stamp(parts[1])-stamp(parts[0]))/86400000:NaN;
    const code=Number.isNaN(delta)?'invalid_date_pair':delta===-1462?'epoch_signature_early':delta===1462?'epoch_signature_late':delta===0?'equal':'other_day_difference';
    if(code!=='invalid_date_pair'){counts.valid++;offsets.add(delta);}
    counts[code]++;
    if(code!=='equal')findings.push([i+1,code,delta]);
  });
  if(!counts.valid)throw Error('Provide at least one valid date pair. Use two tab-separated YYYY-MM-DD dates from 1900 to 9999, without a header.');
  return {findings,counts,offsets};
}
function epochPairsReport({pairs}){
  const {findings,counts:c,offsets}=epochPairsAudit(pairs);
  const hint=offsets.size>1?'Mixed offsets: do not apply one correction to the whole column. Verify row alignment and check the source date systems.':
    offsets.has(-1462)?'All comparable dates are early. Check whether 1904 serials were read using the 1900 system.':
    offsets.has(1462)?'All comparable dates are late. Check whether 1900 serials were read using the 1904 system.':'';

  return ['Comparable pairs: '+c.valid+'; unchanged: '+c.equal+'; 1462 days early: '+c.epoch_signature_early+'; 1462 days late: '+c.epoch_signature_late+'; other difference: '+c.other_day_difference+'; invalid rows: '+c.invalid_date_pair+'.',
    ...(hint?[hint]:[]),
    ...findings.slice(0,100).map(([i,reason,delta])=>{
      const days=Math.abs(delta);
      const distance=reason==='other_day_difference'?'; imported date is '+days+(days===1?' day ':' days ')+(delta<0?'earlier':'later'):'';
      return 'Line '+i+': '+epochPairCodes[reason]+distance+'.';
    }),
    ...(findings.length>100?['Showing the first 100 findings; CSV includes all findings.']:[]),
    'An exact shift suggests an epoch mismatch; it does not prove the cause. No workbook, timestamps, durations or keys were checked.'
  ].join('\n');
}
function worksheetPlan({count,headers,columns}){
  const n=whole(count,'Data records'),h=whole(headers,'Header rows',1048576n),c=whole(columns,'Columns');
  if(!c||h===1048576n)throw Error('Provide at least one column and leave room for data rows.');
  const capacity=1048576n-h;
  return {n,h,c,capacity,sheets:n?(n+capacity-1n)/capacity:1n};
}
function whole(raw,label,max=999999999999n){
  const s=String(raw??'').trim();
  if(!/^\d{1,12}$/.test(s)||BigInt(s)>max)throw Error(label+' needs a whole number from 0 to '+max+'.');
  return BigInt(s);
}
function rows(raw,max=1200){
  const s=String(raw??'');
  if(!s.trim()||s.length>200000)throw Error('Paste nonempty text of at most 200,000 characters.');
  const a=s.split(/\r\n?|\n/);
  if(a.length-(a.at(-1)===''?1:0)>max)throw Error('Supply at most '+max+' lines.');
  return a;
}
function cell(raw,label,isRef=false){
  const p=(isRef?/^(\$?)([A-Z]{1,3})(\$?)([1-9]\d{0,6})$/:/^()([A-Z]{1,3})()([1-9]\d{0,6})$/).exec(String(raw??'').trim().toUpperCase());
  if(!p)throw Error(label+' needs one A1-style cell address.');
  let col=0;
  for(const char of p[2])col=col*26+char.charCodeAt(0)-64;
  const row=+p[4];
  if(col>16384||row>1048576)throw Error(label+' is beyond the Excel sheet grid.');
  return {col,row,fixCol:p[1],fixRow:p[3]};
}
function letters(v){
  let out='';
  while(v){v--;out=String.fromCharCode(65+v%26)+out;v=Math.floor(v/26);}
  return out;
}
const gridExamples={
  lastRow:{from:'B2',to:'B3',ref:'C1048576'},
  fixedRow:{from:'B2',to:'B3',ref:'C$1048576'}
};
const billingControl='{"usage_units":100,"batch":"sample"}\n{"usage_units":100,"batch":"sample"}\n{"usage_units":275,"batch":"sample"}';
const countBatch=n=>({json:['a','b','c'].slice(0,n).map(id=>JSON.stringify({id})).join('\n'),expectedCount:'3'});
const countDemos={shortBatch:countBatch(2),fullBatch:countBatch(3)};
const billingFixtures={cut:billingControl.slice(0,-1),control:billingControl};
// OpenChronology v0.4 public fixtures (CC BY 4.0), with final newlines omitted.
// https://github.com/knoj/openchronology/tree/92c3533d446b501c4d18d4728e6739824e3030f8/spec/tests/v0.4/chronstream
const chronHeader='{"record_type":"header","schema_version":"0.4","title":"Stream validation fixture","default_universe":"real","default_calendar":"gregorian"}';
const chronFixtures={
 splitEvent:[chronHeader,
  '{"record_type":"event","id":"3f6d2a9e-8b41-4c7a-9e2f-5d1b7c0a4e63","type":"event",',
  '"content":{"title":"Split event"},"temporal":{"start_value":"2026-12-05","precision":"day"}}'].join('\n'),
 secondHeader:chronHeader+'\n{"record_type":"header","schema_version":"0.4","title":"Second header (invalid position)","default_universe":"real","default_calendar":"gregorian"}'
};
function ndjsonFramingAudit({json,expectedCount}){
  const raw=String(json??'');
  if(raw.startsWith('\uFEFF'))throw Error('Remove the byte-order mark before checking the first line.');
  const text=String(expectedCount??'').trim(),expected=text?Number(whole(text,'Expected complete object count',1200n)):null;
  const list=rows(raw),issues=[];
  let objects=0,last=0;
  for(const [i,line] of list.entries()){
    if(!line.trim())continue;
    last=i+1;
    let value;
    try{value=JSON.parse(line);}catch{issues.push([last,'invalid_json']);continue;}
    if(value===null||typeof value!=='object'||Array.isArray(value))issues.push([last,'not_object']);
    else objects++;
  }
  return {objects,issues,expected,tail:issues.some(([n,code])=>n===last&&code==='invalid_json')?last:0};
}
const workbookNS=['http://schemas.openxmlformats.org/spreadsheetml/2006/main','http://purl.oclc.org/ooxml/spreadsheetml/main'];
const officeDocumentTypes=['http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument','http://purl.oclc.org/ooxml/officeDocument/relationships/officeDocument'];
const relsNS='http://schemas.openxmlformats.org/package/2006/relationships';
const xmlFixture=(declaration)=>'<workbook xmlns="'+workbookNS[0]+'">'+(declaration?'<workbookPr date1904="1"/>':'')+'<sheets/></workbook>\n';
const xmlDate1900=xmlFixture(true).replace('date1904="1"','date1904="0"');
const xmlDateOmitted=xmlFixture(true).replace(' date1904="1"','');
const dateSample=code=>({capture:JSON.stringify({code,example:true})});
const xlsxWorkbookFixture=(declaration)=>'<workbook xmlns="'+workbookNS[0]+'" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><workbookPr'+(declaration?' date1904="1"':'')+'/><sheets><sheet name="Kit fictional epoch demo" sheetId="1" r:id="rId1"/></sheets></workbook>\n';
function workbookXml(buf,label){
  let text;
  try{text=new TextDecoder('utf-8',{fatal:true}).decode(buf);}catch{throw Error('Use UTF-8 '+label+' XML.');}
  if(/<!DOCTYPE/i.test(text))throw Error('DOCTYPE declarations are not supported.');
  const encoding=text.match(/^<\?xml\s[^?]*\bencoding\s*=\s*(['"])([^'"]+)\1/i)?.[2];
  if(encoding&&encoding.toLowerCase()!=='utf-8')throw Error('Use UTF-8 '+label+' XML.');
  const doc=new DOMParser().parseFromString(text,'application/xml'),root=doc.documentElement;
  if(!root||root.localName==='parsererror'||doc.getElementsByTagNameNS('http://www.mozilla.org/newlayout/xml/parsererror.xml','parsererror').length)
    throw Error('The '+label+' is not well-formed XML.');
  return {root,text};
}
function workbookPart(data){
  const {root}=workbookXml(data,'package relationships');
  if(root.namespaceURI!==relsNS||root.localName!=='Relationships')throw Error('Expected the OOXML package relationships part.');
  const candidates=Array.from(root.children).filter(e=>e.namespaceURI===relsNS&&e.localName==='Relationship'&&officeDocumentTypes.includes(e.getAttribute('Type')));
  if(candidates.length!==1)throw Error('Expected exactly one workbook relationship.');
  const rel=candidates[0],mode=rel.getAttribute('TargetMode'),raw=(rel.getAttribute('Target')||'').replace(/^\//,'');
  if(mode!==null&&mode!=='Internal'||!raw||raw.length>1024||/[\u0000-\u0020\u007f\\:?#]/.test(raw))
    throw Error('Only an internal workbook part is supported.');
  const parts=raw.split('/').map(s=>{
    let name;
    try{name=decodeURIComponent(s);}catch{throw Error('Invalid workbook part address.');}
    if(!name||name==='.'||name==='..'||/[\u0000-\u001F\u007f/\\]/.test(name))throw Error('Invalid workbook part address.');
    return name;
  });
  return parts.join('/');
}
async function readWorkbookPart(file,canceled=()=>false){
  const signature=new Uint8Array(await file.slice(0,4).arrayBuffer());
  const isZip=/\.xlsx$/i.test(file.name||'')||signature.join(',')==='80,75,3,4';
  if(!isZip&&(!file.size||file.size>524288))throw Error('Choose XLSX or a UTF-8 workbook.xml up to 512 KiB.');
  const bytes=isZip?await globalThis.KitWorkbookZip(file,canceled,workbookPart):await file.arrayBuffer();
  if(canceled())throw Error('Local read canceled.');
  const {root,text}=workbookXml(bytes,'workbook');
  if(root.localName!=='workbook'||!workbookNS.includes(root.namespaceURI))throw Error('Expected a SpreadsheetML workbook element.');
  return {root,text};
}
async function readWorkbookDate(file,canceled=()=>false){
  const {root,text}=await readWorkbookPart(file,canceled);
  const props=Array.from(root.children).filter(e=>e.localName==='workbookPr'&&e.namespaceURI===root.namespaceURI);
  if(props.length>1)throw Error('More than one workbookPr is present; the date system is ambiguous.');
  const attr=props[0]?.getAttribute('date1904');
  const value=attr?.replace(/^[\t\r\n ]+|[\t\r\n ]+$/g,'');
  const code=attr==null?(props.length?'no-attribute':'no-properties'):value==='true'||value==='1'?'explicit-1904':
    value==='false'||value==='0'?'explicit-1900':null;
  if(!code)throw Error('date1904 is not an XML boolean; no date system was guessed.');
  return JSON.stringify({code,...([xmlFixture(true),xmlFixture(false),xmlDate1900,xmlDateOmitted,xlsxWorkbookFixture(true),xlsxWorkbookFixture(false)].includes(text)?{example:true}:{})});
}
function dateDeclaration({capture}){
  let code;
  try{code=JSON.parse(capture)?.code;}catch{}
  const statuses={
    'explicit-1904':'1904 date system (explicit date1904 true).',
    'explicit-1900':'1900 date system (explicit date1904 false).',
    'no-attribute':'1900 date system (default; workbookPr has no date1904).',
    'no-properties':'1900 date system (default; workbookPr is absent).',
  };
  if(!Object.hasOwn(statuses,code))throw Error('Open a local XLSX or workbook.xml, or run the fictional example.');
  return 'Workbook declaration: '+statuses[code]+'\nWorksheet values, formulas and the receiving importer were not checked.';
}
const foldAscii=s=>s.replace(/[A-Z]/g,c=>c.toLowerCase());
const demoScopes=[{sheets:['FictionalOrders','FictionalArchive'],names:[['Qty','0'],['Qty','1'],['Tax',null]]},
 {sheets:['FictionalArchive','FictionalOrders'],names:[['Qty','1'],['Qty',null],['Tax',null],['Broken','2']]}];
const scopeXml=({sheets,names})=>'<workbook xmlns="'+workbookNS[0]+'" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets>'+sheets.map((s,i)=>'<sheet name="'+s+'" sheetId="'+(i+11)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets><definedNames>'+names.map(([n,id])=>'<definedName name="'+n+'"'+(id===null?'':' localSheetId="'+id+'"')+'>1</definedName>').join('')+'</definedNames></workbook>\n';
const scopeFixtures=demoScopes.map(scopeXml);
const printScopeXml=local=>'<workbook xmlns="'+workbookNS[0]+'"><sheets><sheet name="FictionalPlan" sheetId="1"/></sheets><definedNames><definedName name="_xlnm.Print_Area"'+(local?' localSheetId="0"':'')+'>FictionalPlan!$A$1:$J$43</definedName></definedNames></workbook>\n';
const printScopeFixtures=[printScopeXml(true),printScopeXml(false)];
const printBoundsFixture={areas:'$A$1:$J$21',blocks:'A3:J20\nB23:I39'};
function printRects(raw,label){
 return rows(raw,100).flatMap((line,i)=>{
  if(!line.trim())return [];
  const p=line.trim().split(':');
  if(p.length>2)throw Error(label+' line '+(i+1)+': use one same-sheet rectangle per line.');
  const [a,b]=[cell(p[0],label+' line '+(i+1),true),cell(p.at(-1),label+' line '+(i+1),true)];
  if(a.col>b.col||a.row>b.row)throw Error(label+' line '+(i+1)+': use top-left followed by bottom-right.');
  return [{left:a.col,top:a.row,right:b.col,bottom:b.row,line:i+1}];
 });
}
const encloses=(a,b)=>a.left<=b.left&&a.top<=b.top&&a.right>=b.right&&a.bottom>=b.bottom;
const overlaps=(a,b)=>a.left<=b.right&&a.right>=b.left&&a.top<=b.bottom&&a.bottom>=b.top;
function scopeProjection(capture){
 let o;try{o=JSON.parse(capture);}catch{}
 const text=(s,max)=>typeof s==='string'&&s.length<=max&&!/[\u0000-\u001f\u007f]/.test(s);
 if(!Array.isArray(o?.sheets)||!o.sheets.length||o.sheets.length>1000||!o.sheets.every(s=>text(s,255)&&s.trim())||
    new Set(o.sheets.map(foldAscii)).size!==o.sheets.length||!Array.isArray(o.names)||o.names.length>1000||
    !o.names.every(a=>Array.isArray(a)&&a.length===2&&(a[0]===null||text(a[0],255))&&(a[1]===null||text(a[1],32))))
  throw Error('Use a workbook with 1–1,000 unambiguous sheet labels and up to 1,000 bounded defined names.');
 return o;
}
function scopeAudit(raw,side){
 const o=scopeProjection(raw),groups=new Map(),issues=[];
 for(const [i,[name,scope]] of o.names.entries()){
  let sheet=0,code='';
  if(scope!==null){
   const clean=scope.trim();
   if(!/^\+?\d{1,10}$/.test(clean)||+clean>4294967295)code='invalid_local_sheet_id';
   else if(+clean>=o.sheets.length)code='sheet_index_out_of_bounds';
   else sheet=+clean+1;
  }
  if(!name||!name.trim())code=code||'missing_name';
  if(code){issues.push([side,i+1,sheet,code]);continue;}
  const key=JSON.stringify([foldAscii(name),sheet?foldAscii(o.sheets[sheet-1]):null]);
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push([side,i+1,sheet]);
 }
 for(const group of groups.values())if(group.length>1)for(const item of group)issues.push([...item,'duplicate_name_in_scope']);
 return {count:o.names.length,groups,issues};
}
function scopeCompare({current,baseline}){
 const after=scopeAudit(current,'current'),before=baseline?scopeAudit(baseline,'baseline'):null;
 const issues=[...after.issues,...(before?.issues??[])];
 if(before){
  for(const [key,g] of before.groups)if(g.length===1&&!after.groups.has(key))issues.push([...g[0],'scope_absent_in_current']);
  for(const [key,g] of after.groups)if(g.length===1&&!before.groups.has(key))issues.push([...g[0],'scope_absent_in_baseline']);
 }
 return {after,before,issues};
}
globalThis.KitPack=[
  {id:'xlsx-defined-name-scope-review',title:'XLSX defined-name scope migration check',zh:'XLSX 定义名称作用域迁移核对',
   desc:'Open a local workbook and optionally compare a baseline. Find invalid localSheetId indexes or duplicate named ranges in the same scope. Compare scope by sheet label, not by tab position alone.',
   zhDesc:'本地打开工作簿，可选迁移前版本。标记越界的 localSheetId、同一作用域中的重名，并按工作表名称比较迁移前后作用域而非单看位置。',
   evidence:['https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.spreadsheet.definedname.localsheetid','https://github.com/javelin/xlnt/issues/10','https://github.com/shuairongzeng/genoffice/issues/103'],
   fields:[f('current','Current workbook capture',JSON.stringify({...demoScopes[1],example:true}),'area'),f('baseline','Optional baseline workbook capture',JSON.stringify({...demoScopes[0],example:true}),'area')],
   scopeFixtures,printScopeFixtures,maxInputChars:400000,
   async readLocal(file,canceled){
    const {root,text}=await readWorkbookPart(file,canceled);
    const children=(node,kind)=>Array.from(node.children).filter(e=>e.namespaceURI===root.namespaceURI&&e.localName===kind);
    const tabs=children(root,'sheets'),names=children(root,'definedNames');
    if(tabs.length!==1||names.length>1)throw Error('Expected one sheets section and at most one definedNames section.');
    const sheets=children(tabs[0],'sheet'),defs=names.length?children(names[0],'definedName'):[];
    if(sheets.length!==tabs[0].children.length||(names.length&&defs.length!==names[0].children.length))throw Error('Unexpected nested content in a sheets or definedNames section.');
    const capture=JSON.stringify({sheets:sheets.map(e=>e.getAttribute('name')),names:defs.map(e=>[e.getAttribute('name'),e.getAttribute('localSheetId')]),example:[...scopeFixtures,...printScopeFixtures].includes(text)});
    if(capture.length>400000)throw Error('Workbook scope metadata is too large for this check.');
    scopeProjection(capture);return capture;
   },
   isFictionalRun({current,baseline}){try{return scopeProjection(current).example===true&&(!baseline||scopeProjection(baseline).example===true);}catch{return false;}},
   run(input){
    const {after,before,issues}=scopeCompare(input);
    return ['Current defined names: '+after.count+'.'+(before?' Baseline: '+before.count+'.':' No baseline supplied.'),'Findings: '+issues.length+'.',
     ...issues.slice(0,60).map(([side,row,sheet,code])=>side+' name '+row+(sheet?' (sheet position '+sheet+')':'')+': '+code+'.'),
     ...(issues.length>60?['First 60 shown. Download the CSV for all findings.']:[]),
     'Matching uses sheet labels and ASCII case folding only. Renames appear as absent and new scopes. Formula targets, cell contents and application behavior are not checked.'].join('\n');
   },
   reviewCsv(input){return ['side,defined_name_position,sheet_position,issue_code',...scopeCompare(input).issues.map(([side,n,sheet,code])=>[side,n,sheet||'',code].join(','))].join('\r\n')+'\r\n';},
   expected:'Current defined names: 4. Baseline: 3.\nFindings: 3.\ncurrent name 4: sheet_index_out_of_bounds.\nbaseline name 2 (sheet position 2): scope_absent_in_current.\ncurrent name 2: scope_absent_in_baseline.\nMatching uses sheet labels and ASCII case folding only. Renames appear as absent and new scopes. Formula targets, cell contents and application behavior are not checked.'},
  {id:'spreadsheet-print-area-block-coverage',title:'Spreadsheet print-area block coverage check',zh:'电子表格打印区域与内容块覆盖核对',
   desc:'Check whether each planned table or chart rectangle on one worksheet fits inside one supplied print area. Flag partial overlap and blocks that miss all areas. No workbook rendering.',
   zhDesc:'检查一张工作表的各个表格或图表矩形是否完整落在一个指定打印区域内，指出部分重叠或完全未覆盖的内容块。不渲染工作簿。',
   evidence:[ms+'set-or-clear-a-print-area-on-a-worksheet-27048af8-a321-416d-ba1b-e99ae2182a7e','https://github.com/Lao-Young/merchandising-planning-skills/discussions/1#discussioncomment-20170551'],
   fields:[f('areas','Proposed print areas — one A1 rectangle per line',printBoundsFixture.areas,'area'),f('blocks','Required blocks — one A1 rectangle per line',printBoundsFixture.blocks,'area')],
   isFictionalRun({areas,blocks}){return [printBoundsFixture.areas,'$A$1:$J$43'].includes(String(areas).trim())&&String(blocks).trim().replace(/\r\n?/g,'\n')===printBoundsFixture.blocks;},
   run({areas,blocks}){
    const printed=printRects(areas,'Print area'),needed=printRects(blocks,'Required block');
    const outcomes=needed.map(b=>{
     const containing=printed.filter(a=>encloses(a,b)).map(a=>a.line);
     if(containing.length)return ['covered','Block line '+b.line+': fits inside print-area line'+(containing.length>1?'s ':' ')+containing.join(', ')+'.'];
     if(printed.some(a=>overlaps(a,b)))return ['partial','Block line '+b.line+': overlaps print areas but does not fit inside any one.'];
     return ['outside','Block line '+b.line+': outside all supplied print areas.'];
    });
    const count=k=>outcomes.filter(([kind])=>kind===k).length;
    return ['Required blocks: '+needed.length+'. Inside one area: '+count('covered')+'. Overlap only: '+count('partial')+'. Outside: '+count('outside')+'.',
     ...outcomes.map(([,line])=>line),'Cell rectangles only; page breaks, scaling, margins, and actual drawing/rendering are not checked.'].join('\n');
   },
   expected:'Required blocks: 2. Inside one area: 1. Overlap only: 0. Outside: 1.\nBlock line 1: fits inside print-area line 1.\nBlock line 2: outside all supplied print areas.\nCell rectangles only; page breaks, scaling, margins, and actual drawing/rendering are not checked.'},
  {id:'xlsx-workbook-date-system-readback',title:'XLSX workbook date system declaration check',zh:'XLSX 工作簿日期系统声明核对',
   desc:'Open an XLSX or workbook.xml locally. Verify its actual 1900 or 1904 declaration before importing dates; distinguish explicit settings from a default caused by missing metadata.',
   zhDesc:'本地打开 XLSX 或 workbook.xml，核对工作簿实际声明的 1900／1904 日期系统，区分显式设置和缺少元数据导致的默认值。',
   evidence:['https://learn.microsoft.com/en-us/dotnet/api/documentformat.openxml.spreadsheet.workbookproperties.date1904',ms+'e7fe7167-48a9-4b96-bb53-5612a800b487','https://github.com/duckdb/duckdb-excel/issues/104','https://github.com/productdevbook/hucre/issues/122'],
   fields:[f('capture','Workbook date-system readback','{"code":"explicit-1904","example":true}','area')],
   quickDemos:{epoch1904:dateSample('explicit-1904'),epoch1900:dateSample('explicit-1900'),
     omittedAttribute:dateSample('no-attribute'),omittedProperties:dateSample('no-properties')},
   fixture:xmlFixture(true),repairedFixture:xmlFixture(false),xlsxFixtures:[xlsxWorkbookFixture(true),xlsxWorkbookFixture(false)],offlineInvalidFile:'workbook-date-file',
   date1900Fixture:xmlDate1900,dateOmittedFixture:xmlDateOmitted,
   readLocal:readWorkbookDate,run:dateDeclaration,
   isFictionalRun({capture}){try{return JSON.parse(capture)?.example===true;}catch{return false;}},
   expected:'Workbook declaration: 1904 date system (explicit date1904 true).\nWorksheet values, formulas and the receiving importer were not checked.'},
  {id:'excel-date-system-serial-readback',title:'Excel date serial migration readback',zh:'Excel 日期序号迁移核对',
   desc:'Interpret one whole spreadsheet date serial in the declared 1900 or 1904 system and show what the same number would display as in the other system. Reports the historical 1900 phantom day explicitly; does not process times or read a workbook.',
   zhDesc:'解读 1900／1904 系统中的整数日期序号，并显示同一数字在另一系统的日期。单列 1900 虚构闰日；不处理小数时间或读取工作簿。',
   evidence:[ms+'e7fe7167-48a9-4b96-bb53-5612a800b487','https://learn.microsoft.com/en-us/office/troubleshoot/excel/wrongly-assumes-1900-is-leap-year'],
   fields:[f('system','Workbook date system: 1900 or 1904','1900'),f('serial','Whole Excel date serial','40729')],
   run({system,serial}){
     const s=String(system??'').trim(),n=Number(whole(serial,'Date serial',2958465n)),msDay=86400000;
     if(s!=='1900'&&s!=='1904')throw Error('Choose workbook date system 1900 or 1904.');
     function resolve(which){
       if(which==='1900'&&n===0)return 'no supported 1900-system calendar date for serial 0';
       if(which==='1900'&&n===60)return '1900-02-29 (Excel compatibility value, not a Gregorian date)';
       if(which==='1904'&&n>2957003)return 'outside the Excel date range';
       const epoch=which==='1904'?Date.UTC(1904,0,1):Date.UTC(1899,11,31);
       return new Date(epoch+(n-(which==='1900'&&n>60?1:0))*msDay).toISOString().slice(0,10);
     }
     const other=s==='1900'?'1904':'1900';
     const original=resolve(s);
     const comparison=s+' system: '+original+'.\nSame serial in '+other+' system: '+resolve(other)+'.';
     if(s==='1900'&&(n===0||n===60)||s==='1904'&&n>2957003)
       return comparison+'\nNo conversion: the source serial has no supported Gregorian date.';
     if(s==='1900'&&n<1462)
       return comparison+'\nNo nonnegative 1904 serial: the source date precedes 1904-01-01.';
     const target=s==='1900'?n-1462:n+1462;
     return comparison+'\nTo keep '+original+' in the '+other+' system, use serial '+target+'.';
   },
   expected:'1900 system: 2011-07-05.\nSame serial in 1904 system: 2015-07-06.\nTo keep 2011-07-05 in the 1904 system, use serial 39267.'},
  {id:'xlsx-import-epoch-shift-review',title:'Excel import date shift check: exactly 1,462 days?',zh:'Excel 导入日期偏移核对：相差 1462 天？',
   desc:'Compare aligned calendar dates before and after a spreadsheet import. Flag the exact 1,462-day Excel epoch signature separately from other shifts. Date pairs stay local.',
   zhDesc:'按行比对 Excel 导入前后的对应日历日期，区分恰好相差 1462 天与其他差异；数据不上传，不自动改日期。',
   evidence:['https://github.com/duckdb/duckdb-excel/issues/104','https://github.com/MyOwnDataCenter/Server/issues/265',ms+'e7fe7167-48a9-4b96-bb53-5612a800b487'],
   fields:[f('pairs','Aligned TSV: expected date, imported date',''+epochPairs,'area')],fixture:epochPairs,repairedFixture:epochPairsControl,
   isFictionalRun({pairs}){const normalized=String(pairs??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').split('\n').filter(x=>x!=='').sort().join('\n');return [epochPairs,epochPairsControl].some(x=>x.trimEnd().split('\n').sort().join('\n')===normalized);},
   run:epochPairsReport,
   reviewCsv({pairs}){return 'input_line,issue_code\r\n'+epochPairsAudit(pairs).findings.map(([line,code])=>line+','+code+'\r\n').join('');},
   expected:'Comparable pairs: 3; unchanged: 1; 1462 days early: 1; 1462 days late: 0; other difference: 1; invalid rows: 0.\nMixed offsets: do not apply one correction to the whole column. Verify row alignment and check the source date systems.\nLine 1: imported date is 1,462 days earlier.\nLine 3: different calendar date without the 1,462-day signature; imported date is 1 day later.\nAn exact shift suggests an epoch mismatch; it does not prove the cause. No workbook, timestamps, durations or keys were checked.'},
  {id:'excel-export-sheet-capacity-split',title:'Excel export worksheet capacity split',zh:'Excel 导出工作表容量分拆',
   desc:'Plan how many worksheets a row-based export needs after reserving header rows on each. Counts the Excel worksheet row and column limits separately. Does not split or open the workbook.',
   zhDesc:'按每张表预留的表头行计算至少需要的工作表数，单独检查列上限。不打开或分拆工作簿。',
   evidence:[limits],
   fields:[f('count','Data records, excluding repeated headers','1048576'),f('headers','Header rows on every worksheet','1'),f('columns','Columns in the export','25')],
   quickDemos:{
     lastColumn:{count:'1048576',headers:'1',columns:'16384'},
     oneOver:{count:'1048576',headers:'1',columns:'16385'}
   },
   isFictionalRun(input){
     return Object.values(this.quickDemos).some(example=>Object.keys(example).every(k=>input[k]===example[k]));
   },
   reviewCsv(input){
     const {n,h,c,capacity,sheets}=worksheetPlan(input);
     const lines=['status,first_sheet,last_sheet,first_source_record,last_source_record,headers_per_sheet,data_rows_per_sheet,columns'];
     if(c>16384n)lines.push(['column_overflow','','','','',h,'',c].join(','));
     else if(!n)lines.push(['empty',1,1,'','',h,0,c].join(','));
     else{
       const add=(first,last,size)=>lines.push(['plan',first,last,(first-1n)*capacity+1n,(last-1n)*capacity+size,h,size,c].join(','));
       if(sheets>10000n)add(1n,sheets-1n,capacity);
       else for(let i=1n;i<sheets;i++)add(i,i,capacity);
       add(sheets,sheets,(n-1n)%capacity+1n);
     }
     return lines.join('\r\n')+'\r\n';
   },
   run(input){
     const {n,c,capacity,sheets}=worksheetPlan(input);
     if(c>16384n)return 'Column overflow: '+(c-16384n)+' beyond 16,384. Splitting only by rows will not fit.';
     return 'Data row capacity per worksheet: '+capacity+'.\nWorksheets needed: '+sheets+'.\nData rows on the last worksheet: '+(n?(n-1n)%capacity+1n:0n)+'.';
   },
   expected:'Data row capacity per worksheet: 1048575.\nWorksheets needed: 2.\nData rows on the last worksheet: 1.'},
  {id:'excel-proposed-sheet-name-review',title:'Excel workbook handoff sheet name review',zh:'Excel 工作表命名交付核对',
   desc:'Review one proposed worksheet name per line for Excel’s documented reserved name, forbidden characters, length, and collisions. A final line break is ignored; blank internal lines are marked. Nothing is renamed automatically.',
   zhDesc:'逐行检查拟用工作表名的保留名、禁用字符、长度和重名。忽略末尾换行，标记中间空行；不自动改名。',
   evidence:[ms+'rename-a-worksheet-3f1f7148-ee83-404d-8ef0-9ff99fbad1f9'],
   fields:[f('names','Proposed tab names, one per line','Orders\norders\n2026/12\nHistory','area')],
   run({names}){
     const a=rows(names),seen=new Map(),out=[];
     if(a.at(-1)==='')a.pop();
     for(let n=0;n<a.length;n++){
       const s=a[n],i=n+1,k=s.toLowerCase();
       if(!s.trim()){out.push('Line '+i+': blank worksheet name.');continue;}
       if(/[\/\\?*:\[\]]/.test(s))out.push('Line '+i+': contains an Excel-forbidden name character.');
       if(s.startsWith("'")||s.endsWith("'"))out.push('Line '+i+': begins or ends with an apostrophe.');
       if(k==='history')out.push('Line '+i+': Excel reserves the name History.');
       if([...s].length>31)out.push('Line '+i+': longer than 31 characters.');
       else if(s.length>31)out.push('Line '+i+': non-BMP characters yield more than 31 UTF-16 units; confirm in the target Excel version.');
       if(seen.has(k))out.push('Line '+i+': case-insensitive collision with line '+seen.get(k)+'.');
       else seen.set(k,i);
     }
     return out.join('\n')||'No issues found in the supplied proposed names.';
   },
   expected:'Line 2: case-insensitive collision with line 1.\nLine 3: contains an Excel-forbidden name character.\nLine 4: Excel reserves the name History.'},
  {id:'excel-mixed-reference-copy-readback',title:'Excel copied mixed cell reference readback',zh:'Excel 混合单元格引用复制核对',
   desc:'Predict the resulting A1 reference when copying its containing formula cell from one position to another on the same sheet. Change unlocked rows and columns only. Paste one reference, not a formula, range or external link.',
   zhDesc:'把含公式的单元格复制到本表另一位置时，检查一个 A1 引用会怎样变化。只改变未锁定的行列，不解析公式、范围或外链。',
   evidence:[ms+'switch-between-relative-absolute-and-mixed-references-dfec08cd-ae65-4f56-839e-5f0d8d0baca9',limits],
   fields:[f('from','Formula cell before copy','D8'),f('to','Formula cell after copy','F13'),f('ref','One reference used by the formula','$B8')],
   quickDemos:gridExamples,
   isFictionalRun:input=>Object.values(gridExamples).some(example=>Object.entries(example).every(([key,v])=>input[key]?.trim().toUpperCase()===v)),
   run({from,to,ref}){
     const a=cell(from,'Original formula cell'),b=cell(to,'Destination formula cell'),r=cell(ref,'Reference',true);
     const dx=b.col-a.col,dy=b.row-a.row;
     function copy(fixCol,fixRow){
       const col=r.col+(fixCol?0:dx),row=r.row+(fixRow?0:dy);
       return col<1||col>16384||row<1||row>1048576?'#REF!':fixCol+letters(col)+fixRow+row;
     }
     const next=copy(r.fixCol,r.fixRow);
     const variants=[['',''],['$',''],['','$'],['$','$']].map(([x,y])=>
       x+letters(r.col)+y+r.row+' → '+copy(x,y));
     return ['Copied reference: '+next+(next==='#REF!'?' (outside the worksheet grid)':'')+'.',
       'Formula cell moved '+dx+' column(s), '+dy+' row(s).',
       'Compare locks (before → after):',...variants].join('\n');
   },
   expected:'Copied reference: $B13.\nFormula cell moved 2 column(s), 5 row(s).\nCompare locks (before → after):\nB8 → D13\n$B8 → $B13\nB$8 → D$8\n$B$8 → $B$8'},
  {id:'excel-identifier-numeric-coercion-review',title:'Excel identifier numeric coercion review',zh:'Excel 商户标识数字化损失核对',
   desc:'Compare original digit-only identifiers with the reopened sheet readback as tab-separated pairs. Flags leading-zero or 15-digit precision risks and exact changes; does not infer lost digits from a damaged export.',
   zhDesc:'用 TSV 比对原始全数字编号和重新打开表格后的读值，标记前导零／十五位精度风险及精确变化；不从损坏结果猜回编号。',
   evidence:[limits,'https://learn.microsoft.com/en-us/office/troubleshoot/excel/last-digits-changed-to-zeros'],
   longIdReadback:{ids:'9007199254740993\t9007199254740993\n9007199254740993\t9007199254740992'},
   fields:[f('ids','TSV: original digit identifier, reopened worksheet value','000248\t248\n4793006479116593\t4793006479116590','area')],
   run({ids}){
     const a=rows(ids),out=[];
     a.forEach((line,i)=>{
       if(!line.trim())return;
       const cells=line.split('\t'),n=i+1;
       if(cells.length!==2||!/^\d{1,100}$/.test(cells[0]))
         throw Error('Line '+n+' needs the original digit-only ID and a readback separated by one tab.');
       const [from,to]=cells,risk=[];
       if(/^0\d/.test(from))risk.push('leading zeros');
       if(from.replace(/^0+/,'').length>15)risk.push('more than 15 non-leading digits');
       if(from!==to||risk.length)out.push('Line '+n+': '+(from===to?'exact readback':'readback changed')+(risk.length?'; numeric import risk: '+risk.join(' and '):'')+'.');
     });
     return out.join('\n')||'All supplied identifiers match exactly, with no flagged numeric-import risk.';
   },
   expected:'Line 1: readback changed; numeric import risk: leading zeros.\nLine 2: readback changed; numeric import risk: more than 15 non-leading digits.'},
  {id:'bigquery-ndjson-physical-record-review',title:'BigQuery NDJSON physical record review',zh:'BigQuery NDJSON 物理记录核对',
   preserveUtf8Bom:true,
   desc:'Check a UTF-8 text excerpt for one JSON object on each nonblank physical line before a BigQuery JSON load. Reports line positions without echoing contents. Does not validate schema, limits, field names or numeric fidelity.',
   zhDesc:'上线 BigQuery JSON 装载前，核对文本样例的每个非空物理行是否各含一个 JSON 对象。仅回报行号，不回显内容或核对字段类型及精度。',
   evidence:['https://cloud.google.com/bigquery/docs/loading-data-cloud-storage-json#limitations'],
   fields:[f('json','One exported record per line','{"order":"X01","count":2}\n[{"order":"X02"}]\n{"order":\n"X03"}','area'),f('expectedCount','Optional count from an independent export manifest','')],
   billingFixtures,chronFixtures,
   quickDemos:{...countDemos,cut:{json:billingFixtures.cut,expectedCount:'3'},control:{json:billingFixtures.control,expectedCount:'3'},
    splitEvent:{json:chronFixtures.splitEvent,expectedCount:''},secondHeader:{json:chronFixtures.secondHeader,expectedCount:''}},
   demoReplacePrompt:'Replace your current NDJSON and expected count with a fictional sample?',
   holdFailedFileInputs:true,
   resetDependentFields:{json:['expectedCount']},
   resetDependentMessage:'The previous expected count was cleared. Enter a count from the manifest for this file.',
   isFictionalRun:({json})=>[...Object.values(billingFixtures),...Object.values(chronFixtures),...Object.values(countDemos).map(x=>x.json)].some(s=>s.trimEnd()===String(json??'').replace(/\r\n?/g,'\n').trimEnd()),
   run(input){
     const {objects,issues,expected,tail}=ndjsonFramingAudit(input);
     return ['Complete object lines: '+objects+'.',
       ...(expected===null?[]:[issues.length||objects!==expected?
        'Completeness check: review required — expected '+expected+' object lines; do not use the parsed count as the complete export.':
        'Completeness check: matches the supplied count; this does not verify record identity or billing.']),
       ...(expected!==null&&!issues.length&&objects!==expected?
         ['Count difference: '+Math.abs(expected-objects)+(objects<expected?' fewer':' more')+' than expected. No malformed line identifies the difference.']:[]),
       ...issues.map(([n,code])=>'Line '+n+': '+(code==='not_object'?'JSON value is not an object.':'not one complete JSON value.')),
       ...(expected!==null&&tail?['The final nonblank record is not valid JSON. Re-export it; a missing final newline alone does not make an object invalid.']:[]),
       ...(!issues.length?['No framing findings. This does not validate header order, schema, defaults or references.']:[])].filter(Boolean).join('\n');
   },
   reviewCsv(input){
     const {objects,issues,expected,tail}=ndjsonFramingAudit(input);
     return ['physical_line,issue_code',...issues.map(([n,code])=>n+','+(code==='invalid_json'&&n===tail?'invalid_json_at_tail':code)),
       ...(expected!==null&&objects!==expected?[',expected_count_mismatch']:[])].join('\r\n')+'\r\n';
   },
   expected:'Complete object lines: 1.\nLine 2: JSON value is not an object.\nLine 3: not one complete JSON value.\nLine 4: not one complete JSON value.'}
];
})();
