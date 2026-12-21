(() => {
'use strict';
const pg='https://www.postgresql.org/docs/current/', sq='https://www.sqlite.org/fileformat.html';
const f=(key,label,value,type='text')=>[key,label,value,type];
const cycleCase=(cycle,called)=>({value:'9',called,increment:'4',min:'2',max:'10',cycle});
const restoredSequence={value:'42',called:'false',increment:'1',min:'1',max:'100',cycle:'no',edge:'42'};
const cycleCases={
 delayedWrap:{...cycleCase('yes','true'),edge:'6'},
 skipEdge:{...cycleCase('yes','true'),edge:'7'},
 restoredSequence,advanced:{...restoredSequence,called:'true'},gap:{...restoredSequence,called:'true',value:'40'},wrap:cycleCase('yes','true'),stop:cycleCase('no','true'),uncalled:cycleCase('yes','false')};
const bigWal='377f0683002de2180000100000000000123456782345678928393d4ff2578c91';
const walTrials={walBad:{header:bigWal.slice(0,-1)+'0'},walGood:{header:bigWal}};
const fireflyRef='https://github.com/JacobYZ/actual-to-firefly/blob/2cc0c90d98204f753ce8c5387d7edb6e7010f7e0/src/actual_to_firefly/migrator.py#L758-L795';
const fireflySummary=['accounts','categories','budget_categories','budget_limits_non_zero','transactions_active_rows','starting_balance_rows','transfer_rows','split_parent_rows','split_child_rows','dual_role_payees_detected'];
const fireflyGroups=['regular','transfer','self_transfer','split'];
const fireflySkipped=['rules','schedules','zero_budget_limits'];
const fireflyFixture=(complete)=>JSON.stringify({currency:'USD',dry_run:true,
  actual_summary:{accounts:3,categories:3,budget_categories:1,budget_limits_non_zero:1,transactions_active_rows:complete?16:15,
    starting_balance_rows:2,transfer_rows:5,split_parent_rows:1,split_child_rows:2,dual_role_payees_detected:1},
  planned_transactions:{total:complete?11:10,regular:complete?7:6,transfer:1,self_transfer:2,split:1},
  skipped:{rules:1,schedules:1,zero_budget_limits:1}},null,2);
const walWarning='SQLite header indicates WAL mode without a companion -wal file;';
const warningFixture=warnings=>JSON.stringify({...JSON.parse(fireflyFixture(true)),warnings},null,2);
const warningDemo={baseline:warningFixture([]),current:warningFixture([walWarning+' fictional dry run'])};
function summarizeWarnings(d){
 if(!Object.hasOwn(d,'warnings'))return 'not provided';
 if(!Array.isArray(d.warnings)||!d.warnings.every(w=>typeof w==='string'))return 'invalid warning list';
 if(!d.warnings.length)return 'none listed';
 let wal=0,orphan=0;
 for(const text of d.warnings){
  if(text.startsWith(walWarning))wal++;
  else if(text.startsWith('Orphan transfer row '))orphan++;
 }
 return 'WAL companion missing: '+wal+'; orphan transfer: '+orphan+'; other: '+(d.warnings.length-wal-orphan);
}
function fireflyExample(raw){
  try{return [fireflyFixture(true),fireflyFixture(false),...Object.values(warningDemo)].some(example=>JSON.stringify(JSON.parse(raw))===JSON.stringify(JSON.parse(example)));}
  catch{return false;}
}
function fireflyDryRun(raw,side){
  const text=String(raw??'').replace(/^\ufeff/,'');
  if(text.length>120000)throw Error(side+': use a report of up to 120,000 characters.');
  let d;try{d=JSON.parse(text);}catch{throw Error(side+': open the saved dry-run report JSON, not terminal output.');}
  const obj=x=>x!==null&&typeof x==='object'&&!Array.isArray(x);
  if(!obj(d)||d.dry_run!==true||typeof d.currency!=='string'||!(/^[A-Z]{3}$/).test(d.currency))
    throw Error(side+': expected a dry-run report with a three-letter currency; executed reports are not supported.');
  function counts(source,keys,optional=[]){
    if(!obj(source))throw Error(side+': a report counter group is missing or invalid.');
    return keys.map(k=>{
      if(optional.includes(k)&&!Object.hasOwn(source,k))return 0n;
      const v=Object.hasOwn(source,k)?source[k]:null;
      if(!Number.isSafeInteger(v)||v<0)throw Error(side+': missing or invalid '+k+' count.');
      return BigInt(v);
    });
  }
  const source=counts(d.actual_summary,fireflySummary),plan=counts(d.planned_transactions,['total',...fireflyGroups],fireflyGroups);
  if(Object.keys(d.planned_transactions).some(k=>k!=='total'&&!fireflyGroups.includes(k))||plan[0]!==plan.slice(1).reduce((a,b)=>a+b,0n))
    throw Error(side+': group totals disagree or an unsupported planned transaction kind is present.');
  return {currency:d.currency,warnings:summarizeWarnings(d),counts:[...source,...plan,...counts(d.skipped,fireflySkipped)]};
}
const fireflyCodes=[...fireflySummary.map(k=>'actual_'+k),...['total',...fireflyGroups].map(k=>'planned_'+k),...fireflySkipped.map(k=>'skipped_'+k)];
function fireflyCompare({baseline,current}){
  const a=fireflyDryRun(baseline,'Baseline'),b=fireflyDryRun(current,'Candidate');
  if(a.currency!==b.currency)throw Error('Currencies differ. Use dry runs made with the same settings and scope.');
  const changes=fireflyCodes.flatMap((key,i)=>a.counts[i]===b.counts[i]?[]:[[key,a.counts[i],b.counts[i]]]);
  return {changes,a:a.warnings,b:b.warnings};
}
const fireflyBoundary='Count comparison only. Equal counts do not establish identical transactions, balances, source scope, or a safe migration.';
function fireflyReport(input){
  const {changes,a,b}=fireflyCompare(input);
  const warnings=['Reference warnings: '+a+'.','Candidate warnings: '+b+'.'];
  return [changes.length+' changed of '+fireflyCodes.length+' report counters.',...warnings,
    ...changes.map(([k,a,b])=>k+': '+a+' → '+b+' ('+(b>a?'+':'')+(b-a)+').'),fireflyBoundary].join('\n');
}
function integer(raw,label,lo=0n,hi=999999999999999999n){
  const s=String(raw??'').trim();
  if(!/^-?\d{1,20}$/.test(s)||BigInt(s)<lo||BigInt(s)>hi)
    throw Error(label+' requires an integer from '+lo+' through '+hi+'.');
  return BigInt(s);
}
const i64=(s,l)=>integer(s,l,-9223372036854775808n,9223372036854775807n);
const u32=(s,l)=>integer(s,l,0n,4294967295n);
function pageSize(raw){
  const n=integer(raw,'Page size',512n,65536n);
  if((n&(n-1n))!==0n)throw Error('Page size must be a power of two.');
  return n;
}
const copyMarker='\\.';
const markerExample='"fictional first\n'+copyMarker+'\nfictional last"\n'+copyMarker+'\nremaining';
function copyEndMarker({data}){
  const input=String(data??'');
  if(!input.length||input.length>120000||input.startsWith('\ufeff')||input.includes('\0')||/\r(?!\n)/.test(input)||
     (input.includes('\r\n')&&/(^|[^\r])\n/.test(input)))
    throw Error('Paste up to 120,000 characters of BOM-free CSV using consistent LF or CRLF line endings.');
  const lines=input.split(/\r?\n/);
  let state='start',inline=0,legacy=0,inlineQuoted=false;
  for(let i=0;i<lines.length;i++){
    const line=lines[i],terminated=i<lines.length-1;
    if(line===copyMarker&&terminated){
      if(!inline){inline=i+1;inlineQuoted=state==='quoted';}
      if(state!=='quoted'){legacy=i+1;break;}
    }
    for(let j=0;j<line.length;j++){
      const c=line[j];
      if(state==='quoted'){
        if(c==='"'){if(line[j+1]==='"')j++;else state='closed';}
      }else if(c===',')state='start';
      else if(c==='"'&&state==='start')state='quoted';
      else if(c==='"'||state==='closed')throw Error('Line '+(i+1)+': expected standard whole-field CSV quoting and comma separators.');
      else state='plain';
    }
    if(state!=='quoted')state='start';
  }
  if(state==='quoted')throw Error('Supply a complete CSV data excerpt: a quoted field remains open.');
  return [
    inline?'psql 18 and 19 inline or redirected COPY FROM STDIN: first marker at physical line '+inline+(inlineQuoted?' (inside a quoted CSV field).':'.'):
      'psql 18 and 19 inline or redirected COPY FROM STDIN: no complete marker line in this excerpt.',
    legacy?'PostgreSQL 17 server reading a separate CSV file: first marker at physical line '+legacy+'.':
      'PostgreSQL 17 server reading a separate CSV file: no complete marker record in this excerpt.',
    'PostgreSQL 18 and 19: a marker is not an end-of-data signal for a separate server CSV file or a named client CSV file in matching psql.',
    ...(!legacy&&lines.at(-1)===copyMarker?['Final line has no line ending in this excerpt; keep the original line ending when testing a marker.']:[]),
  ].join('\n');
}
const slashDefault={record:'\\D,"\\D",\\\\D,,\\N',fallback:'\\D',marker:'\\N',defaults:'yes,no,no,no,no'};
const quoteAll={record:'__DEFAULT__,"__DEFAULT__",',saved:'"__DEFAULT__","__DEFAULT__",""',fallback:'__DEFAULT__',marker:'',defaults:'yes,no,no'};
const slashBlocked={...slashDefault,record:'\\D,\\D,\\\\D,,\\N'};
function copyCsvRecord(record){
  const s=String(record??'');
  if(!s.length||s.length>20000||s.startsWith('\ufeff')||s.includes('\0')||s.replace(/\r?\n$/,'')===copyMarker)
    throw Error('Use one small record without a BOM or a standalone backslash-period.');
  const cols=[];
  let state='start',quoted=false,value='';
  function end(){cols.push({quoted,value});quoted=false;value='';state='start';}
  for(let i=0;i<s.length;i++){
    const c=s[i];
    if(state==='quoted'){
      if(c==='"'){if(s[i+1]==='"'){value+='"';i++;}else state='closed';}
      else value+=c;
    }else if(c===',')end();
    else if(c==='\r'||c==='\n'){
      if(!/^\r?\n$/.test(s.slice(i)))throw Error('Supply one logical record; newlines inside quotes are allowed.');
      break;
    }else if(c==='"'&&state==='start'){quoted=true;state='quoted';}
    else if(c==='"'||state==='closed')throw Error('Use canonical whole-field quoting.');
    else{value+=c;state='plain';}
  }
  if(state==='quoted')throw Error('Unclosed quoted field.');
  end();
  return cols;
}
function copyNullMarker(marker){
  const s=String(marker??'');
  if(s.length>100||/[,"\r\n\x00]/.test(s))throw Error('Use an unquoted NULL marker without delimiters or line breaks.');
  return s;
}
function forcePositions(value,width,option){
  const s=String(value??'').trim();
  if(!s||s==='*')return i=>s==='*';
  if(s.length>1800||!/^[1-9]\d{0,4}(?: *, *[1-9]\d{0,4})*$/.test(s))
    throw Error(option+': use blank, * (all positions), or comma-separated positions in COPY order.');
  const list=s.split(',').map(Number),found=new Set(list);
  if(found.size!==list.length||list.some(n=>n>width))
    throw Error(option+': positions must be unique and within this record.');
  return i=>found.has(i+1);
}
function checkedCopyOrder(names,label){
  if(!Array.isArray(names)||!names.length||names.length>200||
     names.some(s=>typeof s!=='string'||!s.length||/[\0\uD800-\uDFFF]/u.test(s)||new TextEncoder().encode(s).length>63))
    throw Error(label+' needs 1–200 identifiers, each nonempty and at most 63 UTF-8 bytes.');
  if(new Set(names).size!==names.length)throw Error(label+' contains duplicate identifiers.');
  return names;
}
function parseCopyOrder(list){
  const s=String(list??'').trim();
  if(s.length>20000||s[0]!=='('||s.at(-1)!==')')throw Error('Paste only the explicit parenthesized COPY list.');
  const body=s.slice(1,-1), names=[];
  const item=/[ \t\r\n]*(?:"((?:[^"]|"")*)"|([a-zA-Z_][a-zA-Z0-9_$]*))[ \t\r\n]*(,|$)/y;
  while(item.lastIndex<body.length){
    const m=item.exec(body);
    if(!m||m[3]&&item.lastIndex===body.length)
      throw Error('Use comma-separated identifiers only; quote special characters and double embedded quotes.');
    names.push(m[1]===undefined?m[2].toLowerCase():m[1].replace(/""/g,'"'));
  }
  return checkedCopyOrder(names,'COPY list');
}
function copyOrderReview({writer,list}){
  const text=String(writer??'');
  if(text.length>20000)throw Error('Use up to 20,000 characters of writer-order JSON.');
  let intended;
  try{intended=JSON.parse(text);}catch{throw Error('Use a JSON array of exact column names in CSV writer order.');}
  checkedCopyOrder(intended,'Writer order');
  const actual=parseCopyOrder(list);
  const positions=new Map(actual.map((name,i)=>[name,i]));
  const original=new Set(intended);
  const expected=actual.flatMap((name,i)=>original.has(name)?[]:[i+1]);
  const lines=[];
  for(let i=0;i<intended.length;i++){
    const j=positions.get(intended[i]);
    if(j===undefined)lines.push('Writer position '+(i+1)+': intended column is missing from the COPY list.');
    else if(j!==i)lines.push('Writer position '+(i+1)+': intended column is at COPY position '+(j+1)+'.');
  }
  if(expected.length)lines.push('COPY positions without intended fields: '+expected.join(', ')+'.');
  if(actual.length!==intended.length)lines.unshift('Width differs: '+intended.length+' writer fields; '+actual.length+' COPY columns.');
  return lines.length?['Orders do not match.',...lines].join('\n'):'Writer order matches the explicit COPY list ('+actual.length+' positions).';
}
const duckOrdinalExample='column_name\ncolumn08\ncolumn09\ncolumn9\ncolumn10\ncolumn010\ncolumn11';
const duckOrdinalControl='column_name\ncolumn008\ncolumn009\ncolumn010\ncolumn011';
const duckOrdinalScope='Numeric-name candidates only. Check source field positions before coalescing; this does not confirm equivalent fields, inspect records, or run DuckDB.';
const normalizeDuckOrdinalExample=(_key,raw)=>String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').replace(/\n$/,'').replace(/^"(column(?:_name|\d+))"$/gm,'$1');
function duckOrdinalReadback(raw){
  const input=String(raw??'').replace(/^\uFEFF/,'');
  if(input.length>40000)throw Error('Use a schema-only export of up to 40,000 characters.');
  const lines=input.replace(/\r\n/g,'\n').replace(/\n$/,'').split('\n');
  if(!/^(?:column_name|"column_name")$/.test(lines[0]))
    throw Error('Use a one-column comma CSV with a column_name header, not a DuckDB table display or raw data file.');
  if(lines.length>1001)throw Error('Use an export of up to 1,000 names.');
  const groups=new Map(),seen=new Set();
  for(let i=1;i<lines.length;i++){
    const m=/^(?:column([0-9]{1,24})|"column([0-9]{1,24})")$/.exec(lines[i]);
    if(!m)throw Error('Line '+(i+1)+': expected one column followed by 1–24 ASCII digits. Filter the export to generated-style names only.');
    const suffix=m[1]||m[2],line=i+1;
    if(seen.has(suffix))throw Error('Line '+line+': identical name repeated. Export one table or view, not a combined list.');
    seen.add(suffix);
    const normalized=suffix.replace(/^0+(?=\d)/,'');
    if(!groups.has(normalized))groups.set(normalized,[]);
    groups.get(normalized).push({suffix,line});
  }
  return {count:seen.size,groups:[...groups].filter(([,rows])=>rows.length>1)};
}
const duckBomLimit=8192,duckBomSample=[239,187,191,34,97,44,34,44,98,10,49,44,50,10,51,44,52,10];
const duckBomBoundary='Only the first physical line, within the first 8 KiB, was screened. This does not run DuckDB, validate the CSV, or confirm row counts.';
const duckBomVerdicts={
 'bom-trailing-comma':'Matches the reported prefix: UTF-8 BOM, quoted first field ending in a comma, then a comma delimiter.',
 'no-bom':'No UTF-8 BOM at byte zero; the reported prefix does not match.',
 'bom-not-quoted':'UTF-8 BOM present, but the next byte is not a double quote; the reported prefix does not match.',
 'bom-other-quoted':'UTF-8 BOM and quoted first field present, but the reported comma-at-close and comma delimiter pattern does not match.',
 'bom-incomplete':'Inconclusive: the quoted first field could not be classified on the first physical line. A multiline field is not covered.'
};
function duckBomScreen(bytes,partial){
  if(!bytes.length)throw Error('Choose a nonempty UTF-8 comma CSV.');
  const match=(...prefix)=>prefix.every((b,i)=>bytes[i]===b);
  if(match(255,254)||match(254,255)||match(0,0,254,255))throw Error('This byte order mark is not UTF-8.');
  const breakAt=bytes.findIndex(b=>b===10||b===13),first=breakAt<0?bytes:bytes.subarray(0,breakAt);
  if(first.includes(0))throw Error('NUL byte found in the first physical line; choose a UTF-8 CSV.');
  try{new TextDecoder('utf-8',{fatal:true}).decode(first,{stream:partial&&breakAt<0});}
  catch{throw Error('The inspected prefix is not valid UTF-8.');}
  if(!match(239,187,191))return 'no-bom';
  if(bytes[3]!==34)return 'bom-not-quoted';
  for(let i=4;i<first.length;i++){
    if(first[i]!==34)continue;
    if(first[i+1]===34){i++;continue;}
    if(first[i+1]===44)return first[i-1]===44?'bom-trailing-comma':'bom-other-quoted';
    return i+1===first.length&&(!partial||breakAt>=0)?'bom-other-quoted':'bom-incomplete';
  }
  return 'bom-incomplete';
}
function duckBomRender({prefix}){
  const label=String(prefix??'').replace(/:fictional$/,'');
  if(!Object.hasOwn(duckBomVerdicts,label))throw Error('Open a local CSV or load a fictional example.');
  return duckBomVerdicts[label]+'\n'+duckBomBoundary+(label==='bom-trailing-comma'?
    '\nIn the reporter’s DuckDB 2.0.1 Python tests, one ignore_errors/skip configuration returned no rows. Compare preserved input and expected row counts in your installed version before accepting the import.':'');
}
globalThis.KitPack=[
  {id:'duckdb-csv-bom-quoted-prefix-review',title:'DuckDB CSV BOM and quoted first-field check',zh:'DuckDB CSV 字节顺序标记与首个引号字段核对',
   desc:'Check local CSV bytes for a UTF-8 BOM before a quoted, comma-ending first field. Screens for one reported DuckDB import failure shape without reading beyond 8 KiB, running SQL, or modifying the file.',
   zhDesc:'本地核对 CSV 是否以 UTF-8 BOM 开头，且首个引号字段内容以逗号结尾。仅筛查一种 DuckDB 导入故障的已报告形态，最多读取 8 KiB，不执行 SQL 或改写文件。',
   evidence:['https://github.com/duckdb/duckdb/issues/29246','https://duckdb.org/docs/2.0/data/csv/overview.html','https://www.rfc-editor.org/rfc/rfc4180.html#section-2'],
   fields:[f('prefix','Local CSV prefix classification','bom-trailing-comma:fictional','area')],
   quickDemos:{duckBomNoBom:{prefix:'no-bom:fictional'}},duckBomSample,
   offlineInvalid:{key:'prefix',value:'unavailable'},holdFailedFileInputs:true,discardPriorOnFile:true,
   async readCsvHeader(file){
     const bytes=new Uint8Array(await file.slice(0,duckBomLimit).arrayBuffer()),partial=file.size>bytes.length;
     const code=duckBomScreen(bytes,partial);
     const demo=code==='bom-trailing-comma'?duckBomSample:code==='no-bom'?duckBomSample.slice(3):null;
     return code+(!partial&&demo&&bytes.length===demo.length&&bytes.every((b,i)=>b===demo[i])?':fictional':'');
   },
   isFictionalRun:({prefix})=>['bom-trailing-comma:fictional','no-bom:fictional'].includes(prefix),
   run:duckBomRender,expected:duckBomRender({prefix:'bom-trailing-comma:fictional'})},
  {id:'duckdb-csv-generated-column-alias-review',title:'DuckDB headerless CSV generated column alias review',zh:'DuckDB 无表头 CSV 自动列名补零冲突核对',
   desc:'After a headerless CSV union in DuckDB, review a one-column schema export for names like column09 and column9 that share a decimal suffix. No data rows or database connection are needed.',
   zhDesc:'DuckDB 合并无表头 CSV 后，用单列模式导出核对 column09 与 column9 等十进制尾号相同的列名。不读取数据行，也不连接数据库。',
   evidence:['https://github.com/duckdb/duckdb/issues/19724','https://github.com/duckdb/duckdb/issues/19724#issuecomment-3540586524',
    'https://duckdb.org/docs/1.4/data/multiple_files/combining_schemas.html','https://duckdb.org/docs/1.4/sql/meta/information_schema.html'],
   fields:[f('schema','One-column schema CSV (column_name); filter to column followed by digits',duckOrdinalExample,'area')],
   quickDemos:{duckOrdinalControl:{schema:duckOrdinalControl}},
   offlineInvalid:{key:'schema',value:'column_name\ncolumn09,customer'},holdFailedFileInputs:true,discardPriorOnFile:true,
   validateCsvFile(_key,raw){duckOrdinalReadback(raw);},
   normalizeExample:normalizeDuckOrdinalExample,
   isFictionalRun({schema}){return [duckOrdinalExample,duckOrdinalControl,
     "column_name\ncolumn0\ncolumn1\ncolumn2\ncolumn3\ncolumn4\ncolumn5\ncolumn6\ncolumn7\ncolumn8\ncolumn9\ncolumn00\ncolumn01\ncolumn02\ncolumn03\ncolumn04\ncolumn05\ncolumn06\ncolumn07\ncolumn08\ncolumn09\ncolumn10",
     "column_name\ncolumn00\ncolumn01\ncolumn02\ncolumn03\ncolumn04\ncolumn05\ncolumn06\ncolumn07\ncolumn08\ncolumn09\ncolumn10"].includes(normalizeDuckOrdinalExample('schema',schema));},
   run({schema}){
     const {count,groups}=duckOrdinalReadback(schema);
     const detail=groups.slice(0,30).map(([ordinal,rows])=>'Suffix '+ordinal+': '+rows.slice(0,8).map(({suffix,line})=>'column'+suffix+' (CSV line '+line+')').join('; ')+
       (rows.length>8?'; '+(rows.length-8)+' more aliases.':'.'));
     return ['Generated-style names checked: '+count+'; numeric suffix groups to review: '+groups.length+'.',
       ...detail,...(groups.length>30?['Preview shows 30 groups; use the CSV report for all locations.']:[]),duckOrdinalScope].join('\n');
   },
   reviewCsv({schema}){
     const {groups}=duckOrdinalReadback(schema);
     return ['alias_group,csv_line,aliases_in_group',...groups.flatMap(([,rows],i)=>rows.map(({line})=>[i+1,line,rows.length].join(',')))].join('\r\n')+'\r\n';
   },
   expected:['Generated-style names checked: 6; numeric suffix groups to review: 2.',
    'Suffix 9: column09 (CSV line 3); column9 (CSV line 4).','Suffix 10: column10 (CSV line 5); column010 (CSV line 6).',duckOrdinalScope].join('\n')},
  {id:'postgres-copy-csv-end-marker-review',title:'PostgreSQL COPY CSV end marker check',zh:'PostgreSQL COPY CSV 提前结束标记核对',
   desc:'Find standalone backslash-period lines in CSV. Compare PostgreSQL 17–19 server files, psql named files and STDIN. Check physical line numbers without uploading data.',
   zhDesc:'查找 CSV 中单独成行的反斜杠加句点。对比 PostgreSQL 17–19 服务端文件、psql 指定文件与标准输入的行为，本地核对物理行号。',
   evidence:['https://www.postgresql.org/docs/17/sql-copy.html#SQL-COPY-CSV-FORMAT','https://www.postgresql.org/docs/18/sql-copy.html#SQL-COPY-CSV-FORMAT',
     'https://github.com/postgres/postgres/blob/REL_18_STABLE/src/bin/psql/copy.c','https://github.com/PediatricOpenTargets/OpenPedCan-api/issues/38'],
   fields:[f('data','Complete CSV data excerpt (no SQL wrapper or header; keep line breaks)',markerExample,'area')],
   offlineInvalid:{key:'data',value:'"not closed'},run:copyEndMarker,
   expected:'psql 18 and 19 inline or redirected COPY FROM STDIN: first marker at physical line 2 (inside a quoted CSV field).\nPostgreSQL 17 server reading a separate CSV file: first marker at physical line 4.\nPostgreSQL 18 and 19: a marker is not an end-of-data signal for a separate server CSV file or a named client CSV file in matching psql.'},
  {id:'postgres-copy-csv-null-review',title:'PostgreSQL COPY CSV NULL field review',zh:'PostgreSQL COPY CSV 空值列核对',
   desc:'Preview how PostgreSQL 18 COPY CSV reads one row with a NULL marker, FORCE_NULL and FORCE_NOT_NULL. Reports column positions, never the source values. No headers, DEFAULT options, type checks or imports.',
   zhDesc:'预检 PostgreSQL 18 COPY CSV 中 NULL 标记及 FORCE_NULL / FORCE_NOT_NULL 对一条记录的影响。只报告列位置，不回显源值；不处理表头、DEFAULT、字段类型或实际导入。',
   evidence:['https://www.postgresql.org/docs/18/sql-copy.html#SQL-COPY-CSV-FORMAT','https://github.com/cockroachdb/cockroach/issues/85575'],
   fields:[f('record','One CSV record (comma delimiter)','invoice-12,,"","paid, online"','area'),f('marker','NULL marker (blank is the CSV default)',''),
     f('forceNull','FORCE_NULL positions in COPY order (optional, e.g. 2,4 or *)',''),
     f('forceNotNull','FORCE_NOT_NULL positions in COPY order (optional, e.g. 2,4 or *)',''),
     f('saved','Optional: same record after spreadsheet save (same column order)','', 'area')],
   quickDemos:Object.fromEntries([['copyPlain',''],['copyBoth','2,3'],['copySecond','2']].map(([name,forceNull])=>
     [name,{record:'XY,,"",note',saved:'"XY","","","note"',marker:'',forceNull,forceNotNull:''}])),
   isFictionalRun:({record})=>['XY,,"",note','invoice-12,,"","paid, online"','NA,"NA",ordinary'].includes(String(record??'').replace(/\r?\n$/,'')),
   offlineInvalid:{key:'record',value:'"not closed'},
   run({record,marker,forceNull,forceNotNull,saved}){
     const nullValue=copyNullMarker(marker);
     const values=copyCsvRecord(record);
     const alwaysNull=forcePositions(forceNull,values.length,'FORCE_NULL');
     const preserve=forcePositions(forceNotNull,values.length,'FORCE_NOT_NULL');
     const classify=({value,quoted},i)=>{
       const kind=value!==nullValue?(value===''?'empty text':'text'):
         quoted?(alwaysNull(i)?'SQL NULL (FORCE_NULL)':'text matching the NULL marker (quoted)'):
         preserve(i)?(value===''?'empty text (FORCE_NOT_NULL)':'text matching the NULL marker (FORCE_NOT_NULL)'):'SQL NULL';
       return {kind,category:kind.startsWith('SQL NULL')?'SQL NULL':value===''?'empty string':'nonempty text'};
     };
     const before=values.map(classify);
     const detail=before.map(({kind},i)=>'Column '+(i+1)+': '+kind+'.').join('\n');
     if(!saved)return detail;
     const after=copyCsvRecord(saved);
     if(after.length!==values.length)throw Error('Different column counts. Compare the same record in the same column order.');
     const summary=(label,row)=>{
       const count=kind=>row.filter(x=>x.category===kind).length;
       return label+': '+count('SQL NULL')+' SQL NULL, '+count('empty string')+' empty string(s), '+count('nonempty text')+' nonempty text.';
     };
     const changes=[],savedFields=after.map(classify);
     savedFields.forEach((field,i)=>{
       const from=before[i].category,to=field.category;
       if(from!==to)changes.push('Column '+(i+1)+': '+from+' -> '+to+'.');
     });
     return ['After save: '+changes.length+' field classification change(s).',
       ...changes,summary('Original',before),summary('Saved',savedFields),'Same COPY options for both rows. Nonempty text values are not compared.',
       '', 'Original record:',detail].join('\n');
   },expected:'Column 1: text.\nColumn 2: SQL NULL.\nColumn 3: text matching the NULL marker (quoted).\nColumn 4: text.'},
  {id:'postgres-copy-csv-default-marker-review',title:'PostgreSQL COPY CSV DEFAULT marker preflight',zh:'PostgreSQL COPY CSV DEFAULT 标记预检',
   desc:'Check which fields request a destination default, which are SQL NULL, and which keep the marker as literal text. Flag default requests on columns without a default. One standard CSV record; no database connection, type checking or FORCE options.',
   zhDesc:'按列区分请求目标默认值、SQL NULL 和保留标记字面文本，并找出没有默认值的目标列。一条标准 CSV 记录；不连接数据库、不校验类型、不处理 FORCE 选项。',
   evidence:['https://www.postgresql.org/docs/18/sql-copy.html','https://github.com/postgres/postgres/blob/REL_18_STABLE/src/backend/commands/copyfromparse.c',
    'https://github.com/postgres/postgres/blob/REL_18_STABLE/src/test/regress/sql/copy2.sql'],
   fields:[f('record','One complete CSV data record (no header, comma and standard double quotes)','__DEFAULT__,"__DEFAULT__",,__DEFAULT__','area'),
     f('fallback','Configured DEFAULT marker (for example, \\D; enter the value, not SQL)','__DEFAULT__'),
     f('marker','Configured NULL marker (blank is the CSV default)',''),
     f('defaults','Do COPY target columns have defaults? (yes or no for each, in COPY order)','yes,no,no,no'),
     f('saved','Optional: same record after export (same COPY column order)','','area')],
   offlineInvalid:{key:'defaults',value:'yes,no'},
   quickDemos:{slashDefault,slashBlocked,quoteAll},
   isFictionalRun:input=>[slashDefault,slashBlocked,quoteAll].some(demo=>Object.keys(demo).every(k=>demo[k]===input[k])),
   run({record,fallback,marker,defaults,saved}){
     const nullValue=copyNullMarker(marker);
     if(typeof fallback!=='string'||fallback.length<1||fallback.length>100||/[^\x21-\x7e]|[,"]/.test(fallback))
       throw Error('Use 1–100 visible ASCII characters for DEFAULT, excluding spaces, commas and double quotes.');
     if(fallback===nullValue)throw Error('DEFAULT and NULL markers must differ.');
     const cols=copyCsvRecord(record);
     const target=String(defaults??'').trim();
     if(target.length>2000||!/^ *(?:yes|no)(?: *, *(?:yes|no))* *$/.test(target))
       throw Error('Enter comma-separated yes or no values for the COPY target columns.');
     const hasDefault=target.split(',').map(s=>s.trim()==='yes');
     if(cols.length!==hasDefault.length||cols.length>300)
       throw Error('Enter one default status per CSV field, up to 300 columns.');
     const classify=({value,quoted},i)=>value===fallback?(quoted?'literal DEFAULT marker (quoted)':hasDefault[i]?'use column default':'DEFAULT requested but target has no default'):
         !quoted&&value===nullValue?'SQL NULL':'regular input value';
     const original=cols.map(classify);
     const detail=row=>row.map((kind,i)=>'Column '+(i+1)+': '+kind+'.').join('\n');
     if(!saved)return detail(original);
     const after=copyCsvRecord(saved);
     if(after.length!==cols.length)throw Error('Different column counts. Use the same COPY column order for both records.');
     const revised=after.map(classify),changes=[];
     revised.forEach((kind,i)=>{
       if(kind!==original[i])changes.push('Column '+(i+1)+': '+original[i]+' -> '+kind+'.');
     });
     return ['After export: '+changes.length+' marker classification change(s).',...changes,
       'Same COPY options. Regular input values are not compared. No type checks.',
       '', 'Original record:',detail(original),'', 'Exported record:',detail(revised)].join('\n');
   },expected:'Column 1: use column default.\nColumn 2: literal DEFAULT marker (quoted).\nColumn 3: SQL NULL.\nColumn 4: DEFAULT requested but target has no default.'},
  {id:'postgres-copy-writer-column-order-review',title:'PostgreSQL COPY writer-to-target order check',zh:'PostgreSQL COPY 写出与目标列顺序核对',
   desc:'Compare the intended target names in CSV writer order with an explicit COPY column list. Find silent field swaps in headerless imports. Positions only; no rows, table lookup, SQL execution or implicit-column inference.',
   zhDesc:'把 CSV 实际写出位置所对应的目标列，与 COPY 显式列清单按位置比对，找出无表头导入的静默错列。只输出位置；不读取行、不查询表、不执行 SQL、不推断隐式列。',
   evidence:['https://www.postgresql.org/docs/18/sql-copy.html','https://www.postgresql.org/docs/18/sql-syntax-lexical.html#SQL-SYNTAX-IDENTIFIERS',
     'https://github.com/dbeaver/dbeaver/issues/42769'],
   fields:[f('writer','Exact intended target names in CSV writer order (JSON array)','["Line Note","id"]','area'),
     f('list','Explicit COPY column list (parentheses only; no command)','(id, "Line Note")','area')],
   offlineInvalid:{key:'list',value:'COPY sample FROM STDIN'},run:copyOrderReview,
   expected:'Orders do not match.\nWriter position 1: intended column is at COPY position 2.\nWriter position 2: intended column is at COPY position 1.'},
  {id:'postgres-sequence-setval-next-preview',title:'PostgreSQL sequence setval next value preview',zh:'PostgreSQL 序列 setval 下一值预览',
   desc:'Preview one nextval after setval using the is_called flag, increment, minimum, maximum and CYCLE setting. Assumes no cached values or concurrent sessions. Does not change a sequence or generate SQL.',
   zhDesc:'用 is_called、增量、上下限和 CYCLE 计算 setval 后第一次 nextval。不考虑缓存值或并发，不改序列或生成 SQL。',
   evidence:[pg+'functions-sequence.html',pg+'sql-createsequence.html'],
   fields:[f('value','setval value','500'),f('called','is_called (true or false)','true'),f('increment','INCREMENT BY','10'),
     f('min','MINVALUE','1'),f('max','MAXVALUE','505'),f('cycle','CYCLE (yes or no)','no'),
     f('edge','Existing ID boundary (optional): MAX(id) for positive steps, MIN(id) for negative steps','')],
   quickDemos:cycleCases,
   isFictionalRun(input){return Object.values(cycleCases).some(x=>(input.edge??'')===(x.edge??'')&&Object.keys(x).every(k=>input[k]===x[k]));},
   run({value,called,increment,min,max,cycle,edge}){
     const v=i64(value,'Set value'),step=i64(increment,'Increment'),lo=i64(min,'Minimum'),hi=i64(max,'Maximum');
     if(lo>=hi||v<lo||v>hi||step===0n)throw Error('Expected valid bounds, an in-range set value and a nonzero increment.');
     if(!['true','false'].includes(called)||!['yes','no'].includes(cycle))throw Error('Enter true or false for is_called and yes or no for CYCLE.');
     const boundary=String(edge??'').trim()?i64(edge,'Existing ID boundary'):null;
     const preview=used=>{
       const n=used?v+step:v;
       const wrap=n<lo||n>hi;
       if(wrap&&cycle==='no')return 'would fail: the sequence bound is reached and CYCLE is off.';
       const candidate=wrap?(step>0n?lo:hi):n;
       const state=!used?' (is_called is false)':wrap?' (cycle wrap)':'';
       let note='';
       if(boundary!==null){
         const name=step>0n?'MAX(id)':'MIN(id)';
         if(candidate===boundary)note=' Matches '+name+': this ID already exists.';
         else if(step>0n?candidate>boundary:candidate<boundary)
           note=' Beyond '+name+': this ID is absent from the supplied snapshot.';
         else note=' '+name+' alone cannot tell whether this ID exists. Check this ID directly.';
       }
       return String(candidate)+state+'.'+note;
     };
     // Position in the initial progression, then in the repeating one after CYCLE.
     // PostgreSQL restarts at the opposite bound, not at the overshoot modulo range.
     const callAtBoundary=()=>{
       if(boundary<lo||boundary>hi)return null;
       const start=called==='true'?1n:0n;
       const delta=boundary-v;
       if(delta%step===0n&&delta/step>=start)return 1n+delta/step-start;
       if(cycle==='no')return null;
       const limit=step>0n?hi:lo,restart=step>0n?lo:hi;
       if((boundary-restart)%step!==0n)return null;
       const initialCount=(limit-v)/step+1n-start;
       return initialCount+1n+(boundary-restart)/step;
     };
     const first=preview(called==='true');
     const result='First nextval'+(first.startsWith('would fail')?' ':': ')+first;
     if(boundary===null)return result;
     const hit=callAtBoundary(),label=step>0n?'MAX(id)':'MIN(id)';
     const horizon=hit===null?'No call reaches '+label+' = '+boundary+' with these settings.':
       'Call '+hit+' first reaches '+label+' = '+boundary+'.';
     return result+'\nAlternative with is_called = '+(called==='true'?'false':'true')+': '+preview(called!=='true')+
       '\nSelected settings: '+horizon+
       '\nOnly the supplied snapshot boundary is tested. Other IDs can collide. Assumes no cached values, concurrent calls or resets.';
   },expected:'First nextval would fail: the sequence bound is reached and CYCLE is off.'},
  {id:'postgres-varchar-character-fit-review',title:'PostgreSQL varchar character fit review',zh:'PostgreSQL varchar 字符数适配核对',
   desc:'Compare one UTF-8 string with varchar(n) for a direct assignment and an explicit cast. Counts Unicode code points, not bytes or user-perceived graphemes. Does not check other constraints or assign data.',
   zhDesc:'对一条 UTF-8 字符串分别预览直接写入和显式转换到 varchar(n)。按 Unicode 码点数而非字节数或视觉字符数核对；不检查其他约束或写数据。',
   evidence:[pg+'datatype-character.html'],
   fields:[f('value','Value (spaces are significant)','東京 🍵  '),f('limit','varchar character limit','4')],
   offlineInvalid:{key:'limit',value:'0'},
   run({value,limit}){
     const s=String(value??''),n=Number(integer(limit,'Character limit',1n,10485760n));
     if(s.length>40000||/[\x00\uD800-\uDFFF]/u.test(s))throw Error('Use up to 40,000 UTF-16 units without NUL or unpaired surrogates.');
     const chars=[...s],extra=chars.slice(n),bytes=chars.reduce((total,c)=>{
       const point=c.codePointAt(0);
       return total+(point<128?1:point<2048?2:point<65536?3:4);
     },0);
     return 'Characters: '+chars.length+'. UTF-8 bytes: '+bytes+'.\n'+
       (!extra.length?'Fits without truncation.':extra.every(c=>c===' ')?
         'Direct assignment and explicit cast both truncate only excess spaces.':
         'Direct assignment rejects the over-length value. An explicit cast truncates to '+n+' characters.');
   },expected:'Characters: 6. UTF-8 bytes: 13.\nDirect assignment and explicit cast both truncate only excess spaces.'},
  {id:'postgres-numeric-scale-fit-preview',title:'PostgreSQL numeric precision and scale fit preview',zh:'PostgreSQL numeric 精度与小数位核对',
   desc:'Round one ordinary decimal as PostgreSQL 15+ numeric(p,s) would, then check whether the rounded value fits. Handles negative scale and ties away from zero. No scientific notation, special values or database calls.',
   zhDesc:'按 PostgreSQL 15+ numeric(p,s) 对普通十进制先舍入，再核对能否存入。支持负 scale 和正负中点远离零。不处理科学记数、特殊值或数据库调用。',
   evidence:[pg+'datatype-numeric.html'],
   fields:[f('value','Exact decimal text','999.995'),f('precision','Precision (1–1000)','5'),f('scale','Scale (−1000 to 1000)','2')],
   run({value,precision,scale}){
     const p=integer(precision,'Precision',1n,1000n),k=integer(scale,'Scale',-1000n,1000n),s=String(value??'').trim();
     const m=/^([+-]?)(\d+)(?:\.(\d+))?$/.exec(s);
     if(!m||s.length>1000)throw Error('Use ordinary decimal digits, up to 1,000 characters.');
     const frac=m[3]||'',raw=BigInt(m[2]+frac),shift=k-BigInt(frac.length);
     let rounded;
     if(shift>=0n)rounded=raw*10n**shift;
     else {
       const div=10n**(-shift);
       rounded=raw/div+(raw%div*2n>=div?1n:0n);
     }
     const t=String(rounded),n=Number(k);
     const out=n===0?t:n<0?(rounded?t+'0'.repeat(-n):'0'):
       t.padStart(n+1,'0').slice(0,-n)+'.'+t.padStart(n+1,'0').slice(-n);
     return 'Rounded value: '+(m[1]==='-'&&rounded?'-':'')+out+'.\n'+
       (rounded<10n**p?'Fits the declared precision after rounding.':'Overflow after rounding for numeric('+p+','+k+').');
   },expected:'Rounded value: 1000.00.\nOverflow after rounding for numeric(5,2).'},
  {id:'sqlite-header-page-usable-size-readback',title:'SQLite header usable page size readback',zh:'SQLite 文件头页可用字节核对',
   desc:'Decode the two-byte SQLite page size field at offset 16 and the reserved byte at offset 20. Recognizes the 0001 encoding for 65,536 bytes and checks the 480-byte usable minimum. Does not open or verify the file.',
   zhDesc:'解读 SQLite 文件头偏移 16 的双字节页大小和偏移 20 的保留字节。识别 0001 表示 65,536 字节，核对可用区不得少于 480 字节。不打开或验证文件。',
   evidence:[sq+'#page_size',sq+'#reserved_bytes_per_page'],
   fields:[f('page','Offset 16 field (two hex bytes)','00 01'),f('reserve','Offset 20 field (one hex byte)','20')],
   run({page,reserve}){
     const h=String(page).trim().replace(/[ \t]/g,''),r=String(reserve).trim();
     if(!/^[\da-f]{4}$/i.test(h)||!/^[\da-f]{2}$/i.test(r))throw Error('Enter exactly two page-size bytes and one reserve byte in hex.');
     const raw=parseInt(h,16),p=pageSize(raw===1?65536:raw),res=BigInt('0x'+r),usable=p-res;
     return 'Physical page: '+p+' bytes.\nReserved: '+res+' bytes.\nUsable: '+usable+' bytes.\n'+(usable<480n?'Below the 480-byte usable minimum.':'Meets the usable-size minimum.');
   },expected:'Physical page: 65536 bytes.\nReserved: 32 bytes.\nUsable: 65504 bytes.\nMeets the usable-size minimum.'},
  {id:'sqlite-in-header-page-count-review',title:'SQLite in-header database page count review',zh:'SQLite 文件头数据库页数可信度核对',
   desc:'Determine whether the main database header declares a usable page count. Compare it to a file length supplied from the same snapshot. Does not verify a database, inspect WAL, or recover pages.',
   zhDesc:'判断主数据库头中的页数是否符合使用条件，并与同一快照实测文件长度比对。不验证整个数据库、检查 WAL 或恢复页面。',
   evidence:[sq+'#in_header_database_size'],
   fields:[f('pages','Header page count at offset 28','120'),f('counter','Change counter at offset 24','29'),
     f('validfor','Version-valid-for at offset 92','28'),f('page','Page size in bytes','4096'),f('length','Measured main file bytes','491520')],
   run({pages,counter,validfor,page,length}){
     const count=u32(pages,'Header count'),c=u32(counter,'Change counter'),v=u32(validfor,'Version-valid-for'),
       size=pageSize(page),bytes=integer(length,'File length');
     const out='Whole file pages by length: '+bytes/size+'. Trailing bytes: '+bytes%size+'.\n';
     if(!count||c!==v)return out+'Header count is not valid for readback: '+(!count?'count is zero.':'header counters differ.');
     return out+'Header count meets the validity conditions: '+count+' pages.\n'+
       (count*size===bytes?'Agrees with measured file length.':'Does not match measured file length; verify the snapshot.');
   },expected:'Whole file pages by length: 120. Trailing bytes: 0.\nHeader count is not valid for readback: header counters differ.'},
  {id:'actual-firefly-dry-run-report-compare',title:'Actual-to-Firefly dry-run report comparison',zh:'Actual 到 Firefly 迁移预演报告对照',
   desc:'Compare two saved actual-to-firefly dry-run JSON reports locally. Find changed source rows, planned transaction groups and skipped counters, even when both preflights succeeded.',
   zhDesc:'在本地对照两份 actual-to-firefly 预演 JSON，区分源交易行、计划分组与跳过计数，两次均成功也能发现差异。',
   evidence:[fireflyRef,'https://github.com/JacobYZ/actual-to-firefly/blob/2dfbdc13d94ff8292eb7876bff89ecbce2973df4/src/actual_to_firefly/migrator.py#L129-L143','https://github.com/firefly-iii/firefly-iii/discussions/13368#discussioncomment-20175985','https://www.sqlite.org/wal.html','https://www.sqlite.org/backup.html'],
   fields:[f('baseline','Reference dry-run report JSON',fireflyFixture(true),'area'),f('current','Candidate dry-run report JSON',fireflyFixture(false),'area')],
   quickDemos:{warningOnly:warningDemo},
   fireflyDryRunFixtures:[fireflyFixture(true),fireflyFixture(false)],discardPriorOnFile:true,preserveImportedExamplePeers:true,preserveEditedExamplePeers:true,holdFailedFileInputs:true,
   validateJsonFile(key,text){fireflyDryRun(text,key==='baseline'?'Baseline':'Candidate');},
   clearExamplePeersWhen(_key,raw){return Boolean(raw.trim())&&!fireflyExample(raw);},
   isFictionalField(_key,raw){return fireflyExample(raw);},
   examplePeerNotice:'The other fictional report was cleared. Open both reports for your own comparison.',
   offlineInvalid:{key:'current',value:'{"dry_run":false}'},
   normalizeExample(_k,raw){try{return JSON.stringify(JSON.parse(raw));}catch{return String(raw).trim();}},
   isFictionalRun({baseline,current}){return [baseline,current].every(fireflyExample);},
   run:fireflyReport,reviewCsv(input){return 'counter_code,direction\r\n'+fireflyCompare(input).changes.map(([k,a,b])=>k+','+(b>a?'increased':'decreased')+'\r\n').join('');},
   expected:'3 changed of 18 report counters.\nReference warnings: not provided.\nCandidate warnings: not provided.\nactual_transactions_active_rows: 16 → 15 (-1).\nplanned_total: 11 → 10 (-1).\nplanned_regular: 7 → 6 (-1).\n'+fireflyBoundary},
  {id:'sqlite-wal-frame-size-readback',title:'SQLite WAL physical frame size readback',zh:'SQLite WAL 物理帧长度核对',
   desc:'From a measured WAL length and decoded WAL page size, calculate whole physical frame slots and trailing bytes after the 32-byte header. Does not read checksums, salts, commit markers, or claim frames are valid.',
   zhDesc:'按实测 WAL 文件长度和已解码的页大小，算出 32 字节文件头后的完整物理帧槽及尾部余数。不核对校验和、salt、提交标识或帧有效性。',
   evidence:[sq+'#wal_file_format'],
   fields:[f('length','WAL byte length','8277'),f('page','WAL header page size in bytes','4096')],
   run({length,page}){
     const n=integer(length,'WAL byte length'),p=pageSize(page);
     if(n<32n)return 'Not enough bytes for a 32-byte WAL header.';
     const sz=p+24n,body=n-32n;
     return 'Bytes per frame: '+sz+'.\nWhole physical frame slots: '+body/sz+'.\nTrailing bytes: '+body%sz+'.';
   },expected:'Bytes per frame: 4120.\nWhole physical frame slots: 2.\nTrailing bytes: 5.'},
  {id:'sqlite-wal-header-checksum-readback',title:'SQLite WAL header checksum readback',zh:'SQLite WAL 文件头校验和核对',
   desc:'Open a saved local WAL or paste its first 32 bytes. Decode its page size and compare the stored header checksum with the checksum of the first 24 bytes. Does not validate frames, match the database, or authorize recovery.',
   zhDesc:'打开本地已保存的 WAL，或粘贴前 32 字节。读取页大小，核对前 24 字节的校验和与头中存值。不验证后续帧、不比对主数据库，也不执行恢复。',
   evidence:[sq+'#wal_file_format',sq+'#checksum_algorithm','https://github.com/gaestu/SwiftBeaver/issues/87'],
   fields:[f('header','First 32 WAL header bytes in hex','377f0682002de218000010000000000012345678234567894d3d37258e8c53ed','area')],
   normalizeExample(key,value){return String(value).replace(/\s+/g,'').toLowerCase();},
   quickDemos:walTrials,
   isFictionalRun({header}){return Object.values(walTrials).some(x=>x.header===this.normalizeExample('header',header));},
   run({header}){
     const raw=String(header??'');
     if(raw.length>288)throw Error('Paste only the first 32 byte values.');
     const hex=raw.replace(/[ \t\r\n]/g,'');
     if(!/^[0-9a-f]{64}$/i.test(hex))throw Error('Enter exactly 32 bytes of hex, without offsets or an ASCII column.');
     const bytes=Uint8Array.from(hex.match(/../g),x=>parseInt(x,16)),b=new DataView(bytes.buffer);
     const magic=b.getUint32(0);
     if(magic!==0x377f0682&&magic!==0x377f0683)throw Error('Unexpected WAL magic; open a SQLite -wal file rather than the main database.');
     if(b.getUint32(4)!==3007000)throw Error('WAL format version is not 3007000; this checker does not assume unknown header formats.');
     const page=pageSize(b.getUint32(8)),le=magic===0x377f0682;
     let x=0,y=0;
     for(let i=0;i<24;i+=8){
       x=(x+y+b.getUint32(i,le))>>>0;
       y=(y+x+b.getUint32(i+4,le))>>>0;
     }
     const stored=[b.getUint32(24),b.getUint32(28)],bits=n=>n.toString(16).padStart(8,'0');
     const match=stored[0]===x&&stored[1]===y;
     const expected=bits(x)+bits(y),actual=hex.slice(48).toLowerCase();
     const first=match?-1:Math.floor([...expected].findIndex((digit,i)=>digit!==actual[i])/2);
     return ['WAL page size: '+page+' bytes.',(le?'Little':'Big')+'-endian checksum input words.',
       'Computed: '+bits(x)+' '+bits(y)+'.','Stored: '+stored.map(bits).join(' ')+'.',
       match?'Header checksum matches. Frame checksums and database identity were not checked.':
         'Header checksum differs. Verify the source bytes and snapshot before interpreting frames.'+'\nFirst differing checksum byte at offset '+(24+first)+' (zero-based): computed 0x'+expected.slice(first*2,first*2+2)+', stored 0x'+actual.slice(first*2,first*2+2)+'.'].join('\n');
   },expected:'WAL page size: 4096 bytes.\nLittle-endian checksum input words.\nComputed: 4d3d3725 8e8c53ed.\nStored: 4d3d3725 8e8c53ed.\nHeader checksum matches. Frame checksums and database identity were not checked.'},
  {id:'sqlite-bind-parameter-batch-plan',title:'SQLite bind parameter batch plan',zh:'SQLite 绑定参数批次规划',
   desc:'Plan batches for a multi-row statement with contiguous distinct bind slots, a verified connection limit and fixed non-row slots. Does not parse SQL, cover sparse numbered placeholders or determine runtime limits.',
   zhDesc:'按已核实的连接参数上限、每行连续独立占位和固定开销规划批次。不解析 SQL、处理稀疏编号或检测运行时上限。',
   evidence:['https://www.sqlite.org/limits.html#max_variable_number'],
   fields:[f('limit','Actual variable-number limit','999'),f('fixed','Fixed slots per statement','3'),
     f('row','Distinct slots per row','7'),f('rows','Rows to process','5000')],
   run({limit,fixed,row,rows}){
     const ceiling=integer(limit,'Limit',1n),slots=integer(fixed,'Fixed slots'),per=integer(row,'Slots per row',1n),n=integer(rows,'Row count',1n);
     if(slots+per>ceiling)return 'Not even one row fits under the supplied variable-number limit.';
     const each=(ceiling-slots)/per,batches=(n+each-1n)/each,last=(n-1n)%each+1n;
     return 'Maximum rows per batch: '+each+'.\nBatches: '+batches+'.\nLast batch rows: '+last+'.\nLast batch parameter slots: '+(slots+last*per)+'.';
   },expected:'Maximum rows per batch: 142.\nBatches: 36.\nLast batch rows: 30.\nLast batch parameter slots: 213.'}
];
})();
