'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),{gzipSync}=require('node:zlib');
const {id,csvHeaderRuntime}=require('../../ops/csv-header-runtime.cjs');
require('./free-csv-delivery-handoff.js');
const fullTool=KitPack.find(x=>x.id===id);
const {copyMatchId,copyMatchRuntime}=require('../../ops/csv-header-runtime.cjs');
const source=fs.readFileSync(path.join(__dirname,'free-csv-delivery-handoff.js'),'utf8');
const matchScript=copyMatchRuntime(source);
const [match]=vm.runInNewContext(matchScript+';KitPack',{TextDecoder});
test('COPY header projection retains only its own checker',()=>{
 assert.equal(JSON.stringify(match),JSON.stringify(KitPack.find(x=>x.id===copyMatchId)));
 assert.ok(gzipSync(matchScript).length<5000);
});
const isolated=csvHeaderRuntime(source);
// Run the detailed header suite against the same artifact the browser receives.
const localGlobal={};
vm.runInThisContext('(globalThis)=>{'+isolated+'\n}')(localGlobal);
const [tool]=localGlobal.KitPack;
test('the standalone delivery excludes unrelated tools and preserves the full header definition',()=>{
 assert.deepEqual(localGlobal.KitPack.map(t=>t.id),[id]);
 assert.equal(JSON.stringify(tool),JSON.stringify(fullTool));
 assert.equal(tool.run(tool.quickDemos.importer),fullTool.run(fullTool.quickDemos.importer));
 assert.ok(gzipSync(isolated).length<gzipSync(source).length/8);
});
test('one-column parses suggest alternative separators without treating them as settings or findings',async()=>{
 const input={data:'hidden;hidden\r\n1;2',delimiter:'comma',observed:'alias\talias'};
 const header='column,first_column,issue\r\n';
 const output=tool.run(input);
 assert.match(output,/Columns: 1; findings: 0/);
 assert.match(output,/Source separator check: .*Semicolon \(2 columns\)/);
 assert.match(output,/Importer separator check: .*Tab \(2 columns\)/);
 assert.doesNotMatch(output,/hidden|alias/);
 assert.equal(tool.reviewCsv(input),header+'1,,observed_label_changed\r\n');
 assert.match(tool.run({...input,delimiter:'semicolon',observedDelimiter:'tab'}),/Columns: 2; findings: 1/);
 assert.doesNotMatch(tool.run({...input,delimiter:'semicolon',observedDelimiter:'tab'}),/separator check/);
 assert.match(tool.run({data:'one;two\tthree\tfour',delimiter:'comma'}),/Semicolon \(2 columns\) or Tab \(3 columns\)/);
 for(const data of ['"Hidden; still one"','id\n1;2','"Hidden, keep it\ninside; a multiline field"','only_one']){
   assert.doesNotMatch(tool.run({data,delimiter:'comma'}),/separator check/);
 }
 assert.doesNotMatch(tool.run({data:'sep=,\nValue;Title',delimiter:'excel-comma'}),/separator check/);
 assert.equal(await tool.readCsvHeader(new Blob([input.data]),input),'hidden;hidden');
});
test('strict quote errors suggest alternate separators without accepting the header',async()=>{
 const data='"Private";"Private"',line=/^Physical line 1: Unexpected text after a closing quote\./;
 function hinted(error){
   assert.match(error.message,line);
   assert.match(error.message,/Semicolon \(2 columns\)/);
   assert.doesNotMatch(error.message,/Private/);
   return true;
 }
 const args={data,delimiter:'comma'};
 assert.throws(()=>tool.run(args),hinted);
 assert.throws(()=>tool.reviewCsv(args),hinted);
 await assert.rejects(tool.readCsvHeader(new Blob([data+'\n1;2']),args),hinted);
 const importer={...args,data:'Id,Name',observed:data,observedDelimiter:'tab'};
 assert.throws(()=>tool.run(importer),hinted);
 await assert.rejects(tool.readCsvHeader(new Blob([data]),importer,'observed'),hinted);
 assert.match(tool.run({...args,delimiter:'semicolon'}),/Columns: 2; findings: 1/);
 assert.match(tool.run({...importer,observedDelimiter:'semicolon'}),/Observed importer header: 2 columns/);
 const quotedTab='"Private"\t"Private"';
 assert.throws(()=>tool.run({...args,data:quotedTab}),/Tab \(2 columns\)/);
 for(const [invalid,mode,expected] of [
   ['"Private";"unfinished','comma',line],
   ['"Private";"Private"\u0000','comma',line],
   ['sep=,\n'+data,'excel-comma',/^Physical line 2: Unexpected text after a closing quote\./]
 ]){
   assert.throws(()=>tool.run({data:invalid,delimiter:mode}),error=>{
     assert.match(error.message,expected);
     assert.doesNotMatch(error.message,/Other separators|Private/);
     return true;
   });
 }
});
test('explicit empty header cells are findings on both sides, even when labels agree',async()=>{
 const csv='column,first_column,issue\r\n';
 const args={data:'secret,,qty',observed:'secret,,qty',delimiter:'comma'};
 const report=tool.runWithLocalPositions(args);
 assert.match(report.text,/0 changed or unmatched positions[\s\S]*Importer column 2: blank header/);
 assert.doesNotMatch(report.text,/secret|qty/);
 assert.equal(tool.reviewCsv(args),csv+'2,,blank_header\r\n2,,observed_blank_header\r\n');
 assert.deepEqual(report.positions.map(({label,from,to})=>[label,from,to]),[['Source column 2',7,7],['Importer column 2',7,7]]);
 for(const [data,delimiter,count] of [[',,','comma',3],['\t\t','tab',3],['sep=\t\n\t\t','excel-tab',3],['""','comma',1]]){
   const input={data,delimiter,observed:data};
   assert.match(tool.run(input),new RegExp('Columns: '+count+'; findings: '+count));
   assert.match(tool.run(input),new RegExp('Observed importer header has '+count+' blank'));
   assert.equal(await tool.readCsvHeader(new Blob([data+'\nDO_NOT_READ']),input),data);
 }
 assert.throws(()=>tool.run({data:'\nitem,price',delimiter:'comma'}),/not a blank line/);
 assert.doesNotMatch(tool.run({data:'sku',observed:'\n ',delimiter:'comma'}),/Observed importer header/);
});
test('leading blank records are not silently skipped; quoted commas do not split semicolon headers',async()=>{
 const input={delimiter:'semicolon',data:'"Town, region";total'};
 assert.match(tool.run(input),/Columns: 2; findings: 0/);
 assert.match(tool.run({...input,data:'"Town, region\nname";total'}),/Columns: 2; findings: 0/);
 for(const eol of ['\n','\r','\r\n']){
  const data='\ufeff'+eol+input.data+eol+'Private;15';
  for(const [field,side] of [['data','Source'],['observed','Importer']]){
   const expected=new RegExp(side+' header: physical line 1 is empty.*No lines were skipped');
   assert.throws(()=>tool.run({...input,[field]:data}),expected);
   for(const encoding of ['utf8','utf16le'])
    await assert.rejects(tool.readCsvHeader(new Blob([Buffer.from(data,encoding)]),input,field),expected);
  }
 }
 await assert.rejects(tool.readCsvHeader(new Blob([]),input),/Supply the actual first header/);
});
test('leading Excel separator declaration needs explicit agreement and preserves physical selections',async()=>{
 const input={data:'\ufeffsep=;\r\n"Private\r\nLabel";"Private\nLabel"\r\n1;2',delimiter:'excel-semicolon',observed:'Alias;Alias'};
 const result=tool.runWithLocalPositions(input);
 assert.match(result.text,/header starts on physical line 2/);
 assert.match(result.text,/Column 2: exact duplicate of column 1/);
 assert.doesNotMatch(result.text,/Private|Label|Alias/);
 assert.deepEqual(result.positions.map(({field,line,from,to})=>[field,line,input[field].replace(/\r\n?/g,'\n').slice(from,to)]),[
  ['data',2,'"Private\nLabel"'],['data',3,'"Private\nLabel"'],['observed',1,'Alias'],['observed',1,'Alias']]);
 assert.match(tool.reviewCsv(input),/^column,first_column,issue\r\n2,1,duplicate_exact_header\r\n/);
 assert.throws(()=>tool.run({...input,delimiter:'semicolon'}),/first line looks like an Excel/);
 assert.throws(()=>tool.run({...input,delimiter:'excel-comma'}),/disagrees/);
 assert.throws(()=>tool.run({...input,data:'sep=;'}),/not followed/);
 assert.throws(()=>tool.run({...input,data:'sep=;\nname;"unfinished'}),/Physical line 2:/);
 assert.throws(()=>tool.run({...input,data:'sep=|\na|b'}),/disagrees/);
 assert.match(tool.run({data:'"sep=";other',delimiter:'semicolon'}),/findings: 0/);
 assert.match(tool.run({data:'SEP=\t\ra\ta',delimiter:'excel-tab'}),/Column 2: exact duplicate of column 1/);
 assert.match(tool.run({...input,observed:'sep=;\nAlias;Alias'}),/Importer: skipped/);
 const file=new Blob([input.data.slice(0,-3),'x'.repeat(65536)]);
 assert.equal(await tool.readCsvHeader(file,input),'sep=;\n"Private\r\nLabel";"Private\nLabel"');
 await assert.rejects(tool.readCsvHeader(file,{delimiter:'semicolon'}),/first line looks like an Excel/);
 await assert.rejects(tool.readCsvHeader(new Blob(['sep=;\n'+'a'.repeat(65536)]),input),/64 KiB/);
 assert.equal(tool.isFictionalRun({data:'sep=;\r\nItem;Item',delimiter:'excel-semicolon'}),true);
 assert.equal(tool.isFictionalRun({data:'sep=;\r\nItem;Other',delimiter:'excel-semicolon'}),false);
});
test('opt-in underscore comparison finds collisions before heading generation',async()=>{
 const args=tool.quickDemos.wordRun,header='column,first_column,issue\r\n';
 assert.equal(tool.reviewCsv({...args,matching:'exact'}),header);
 assert.equal(tool.reviewCsv(args),header+'2,1,duplicate_normalized_header\r\n5,4,duplicate_normalized_header\r\n');
 const data=await tool.readCsvHeader(new Blob([args.data+'\r\n1,2,3,4,5\r\n']),args);
 assert.equal(tool.isFictionalRun({...args,data}),true);
 assert.equal(tool.isFictionalRun({...args,data:data.replace('Aux+','Different!')}),false);
 const custom={...args,data:'Étage Ⅳ,Étage_Ⅳ,Étage-Ⅳ,étage_Ⅳ,+,__,--,,Étage Ⅳ'};
 assert.equal(tool.reviewCsv(custom),header+
   '2,1,duplicate_normalized_header\r\n5,,empty_normalized_header\r\n6,,empty_normalized_header\r\n8,,blank_header\r\n9,1,duplicate_exact_header\r\n');
 assert.doesNotMatch(tool.run(custom)+tool.reviewCsv(custom),/Étage|étage/);
});
test('actual importer header readback detects positional changes despite equal width',()=>{
 const args=tool.quickDemos.importer;
 assert.match(tool.run(args),/Columns: 5; findings: 2[\s\S]+Observed importer header: 5 columns; source: 5[\s\S]+2 changed or unmatched positions/);
 assert.equal(tool.reviewCsv(args),'column,first_column,issue\r\n4,3,duplicate_exact_header\r\n5,,blank_header\r\n4,,observed_label_changed\r\n5,,observed_label_changed\r\n');
 assert.doesNotMatch(tool.run(args)+tool.reviewCsv(args),/Unnamed: 4|price\.1/);
 assert.equal(tool.run({...args,observed:''}),tool.expected);
});
test('importer readback identifies literal duplicates created by naive suffixing',()=>{
 const data='Amount,Amount,Amount_2,Amount_3',observed='Amount,Amount_2,Amount_2,Amount_3';
 const input={data,observed,delimiter:'comma',matching:'trim-ascii'};
 const {text,positions}=tool.runWithLocalPositions(input);
 assert.match(text,/Observed importer header has 1 repeated nonblank position/);
 assert.match(text,/Importer column 3: exact duplicate of importer column 2/);
 assert.doesNotMatch(text,/Amount/);
 assert.equal(tool.reviewCsv(input),'column,first_column,issue\r\n2,1,duplicate_exact_header\r\n2,,observed_label_changed\r\n3,2,observed_duplicate_exact_header\r\n');
 assert.deepEqual(positions.filter(p=>p.field==='observed').map(p=>p.label),['Importer column 2','Importer column 3']);
 assert.doesNotMatch(tool.run({...input,observed:'Amount,Amount_4,Amount_2,Amount_3'}),/repeated nonblank/);
 assert.doesNotMatch(tool.run({...input,observed:'Amount,amount_2,Amount_2,Amount_3'}),/repeated nonblank/);
 assert.match(tool.run({...input,observed:data}),/0 changed or unmatched positions[\s\S]*Importer column 2: exact duplicate of importer column 1/);
 assert.equal(tool.isFictionalRun(input),true);
 assert.equal(tool.isFictionalRun({...input,observed:'Amount,Amount_9,Amount_2,Amount_3'}),false);
});
test('local field selections keep quotes, normalized line offsets and empty insertions',()=>{
 const data='\ufeff"💠;\r\nName";"💠;\rName";\r\nTRAILER',observed='"💠;\nName";alias;;EXTRA';
 const fields={data,observed};
 const result=tool.runWithLocalPositions({...fields,delimiter:'semicolon'});
 assert.deepEqual(result.positions.map(({field,label,line,from,to})=>
  [label,line,fields[field].replace(/\r\n?/g,'\n').slice(from,to)]),[
  ['Source column 1',1,'"💠;\nName"'],['Source column 2',2,'"💠;\nName"'],
  ['Source column 3',3,''],['Importer column 2',2,'alias'],['Importer column 3',2,''],['Importer column 4',2,'EXTRA']
 ]);
 assert.doesNotMatch(result.text,/Name|alias|EXTRA|TRAILER/);
 const missing=tool.runWithLocalPositions({data:'a,b,c',observed:'a,b',delimiter:'comma'});
 assert.deepEqual(missing.positions.map(p=>p.label),['Source column 3']);
});
test('explicit importer separator applies to parsing, loading, and quoted position selection',async()=>{
 const data='item,"Product, title",price',observed='sep=;\nitem;"Product, title";"Private; label"';
 const args={data,observed,delimiter:'comma',observedDelimiter:'excel-semicolon'};
 assert.throws(()=>tool.run({...args,observedDelimiter:'source'}),/first line looks like an Excel/);
 const report=tool.runWithLocalPositions(args);
 assert.match(report.text,/Importer: skipped the leading Excel separator directive[\s\S]*1 changed or unmatched/);
 assert.doesNotMatch(report.text,/Private|Product/);
 assert.equal(tool.reviewCsv(args),'column,first_column,issue\r\n3,,observed_label_changed\r\n');
 const loc=report.positions.find(p=>p.field==='observed');
 assert.equal(loc.line,2);
 assert.equal(observed.slice(loc.from,loc.to),'"Private; label"');
 assert.equal(await tool.readCsvHeader(new Blob([observed+'\nEXCLUDED']),args,'observed'),observed);
 assert.equal(await tool.readCsvHeader(new Blob([data+'\nEXCLUDED']),args,'data'),data);
 assert.match(tool.run({data,observed:'item\tlabel\tprice',delimiter:'comma'}),/Only one importer column parsed/);
});
test('header readback keeps its literal comparison and does not infer shifted mapping',()=>{
 const args={data:'id;PRIVATE;"déjà"',delimiter:'semicolon',matching:'trim-ascii',observed:'id;private;"déjà";extra'};
 assert.match(tool.run(args),/Widths differ[\s\S]+Column 2: label differs[\s\S]+Column 4: no source column/);
 assert.match(tool.reviewCsv({...args,observed:'id;PRIVATE'}),/3,,observed_position_missing/);
 assert.match(tool.run({...args,observed:'id;PRIVATE;déjà\n1;must;not leak'}),/0 changed or unmatched positions/);
 assert.doesNotMatch(tool.run(args)+tool.reviewCsv(args),/PRIVATE|private|déjà/);
});
test('reports a reordered header only when the entire exact label set is unique and unchanged',()=>{
 const data='id,"Private, α",quantity',opts={data,delimiter:'comma'},observed='id\tquantity\tPrivate, α';
 const args={...opts,observed,observedDelimiter:'tab'};
 assert.match(tool.run(args),/Same unique literal labels in a different order\. Header positions only \(source → importer\): 3 → 2, 2 → 3\./);
 assert.doesNotMatch(tool.run(args),/Private|quantity/);
 assert.equal(tool.reviewCsv(args),'column,first_column,issue\r\n2,,observed_label_changed\r\n3,,observed_label_changed\r\n');
 for(const [data,observed] of [['id,old,value','id,value,new'],['id,item,item','item,id,item'],
   ['id,,item','id,item,'],['id,item,name','id,item,name,extra'],['id,Item,name','id,name,item']]){
   assert.doesNotMatch(tool.run({data,observed,delimiter:'comma',matching:'ascii'}),/Same unique literal labels/);
 }
 assert.doesNotMatch(tool.run({...opts,observed:data}),/Same unique literal labels/);
});
test('generated labels detect a collision in either direction without exposing text',async()=>{
 const opts={delimiter:'comma',matching:'trim-generated-column'};
 const base='column,first_column,issue\r\n';
 const collision='Id,," Column 2 "';
 assert.equal(tool.reviewCsv({data:collision,delimiter:'comma'}),base+'2,,blank_header\r\n');
 assert.equal(tool.reviewCsv({...opts,data:collision}),base+'2,,blank_header\r\n3,2,duplicate_generated_header\r\n');
 assert.equal(tool.reviewCsv({...opts,data:'Id,Column 3,\u00a0'}),base+'3,,blank_header\r\n3,2,duplicate_generated_header\r\n');
 assert.equal(tool.reviewCsv({...opts,data:'Id,,column 2'}),base+'2,,blank_header\r\n');
 assert.equal(tool.reviewCsv({...opts,data:'Id,,Column 3'}),base+'2,,blank_header\r\n');
 assert.equal(tool.reviewCsv({...opts,data:'Id, Private ,Private'}),base+'3,2,duplicate_normalized_header\r\n');
 assert.doesNotMatch(tool.run({...opts,data:'Private,,Column 2'}),/Private|Column 2,|Column 2"/);
 const file='Id,,Column 2\n1,first,second';
 assert.equal(await tool.readCsvHeader(new Blob([file]),opts),'Id,,Column 2');
 assert.equal(tool.isFictionalRun({...opts,data:file}),true);
 assert.equal(tool.isFictionalRun({...opts,data:'Id,,New Label'}),false);
});
test('report TSV fixture distinguishes exact keys from one ASCII-normalized collision',async()=>{
 const data=await tool.readCsvHeader(new Blob([tool.reportTsvExample+'\r\n']),{delimiter:'tab'});
 assert.equal(data,tool.reportTsvHeader);
 for(const [matching,n] of [['exact',0],['ascii',0],['trim',0],['trim-ascii',1]]){
  assert.match(tool.run({data,delimiter:'tab',matching}),new RegExp('Columns: 4; findings: '+n));
  assert.equal(tool.isFictionalRun({data,delimiter:'tab',matching}),true);
 }
 assert.equal(tool.reviewCsv({data,delimiter:'tab',matching:'trim-ascii'}),'column,first_column,issue\r\n3,2,duplicate_normalized_header\r\n');
 assert.equal(tool.isFictionalRun({data:data.replace('new-field','private'),delimiter:'tab'}),false);
});
test('reports first and later duplicate positions, blank columns and no private text',()=>{
 const data='\ufeff"Private;\r\nName";"Private;\nName";Price;price; Price;"";"  ";Price\r\nSecret body';
 const args={data,delimiter:'semicolon'};
 assert.doesNotMatch(tool.run(args),/Private|Secret|Price/i);
 assert.equal(tool.reviewCsv(args),'column,first_column,issue\r\n2,1,duplicate_exact_header\r\n6,,blank_header\r\n7,,blank_header\r\n8,3,duplicate_exact_header\r\n');
});
test('header normalization is opt-in, ASCII-only, positional and never rewrites the source',async()=>{
 const data='SKU," sku ",sku,Amount," Amount",É,é," sku ","a  b","a b","\u00a0sku"';
 const input={data,delimiter:'comma'};
 assert.equal(tool.reviewCsv(input),'column,first_column,issue\r\n8,2,duplicate_exact_header\r\n');
 assert.equal(tool.reviewCsv({...input,matching:'ascii'}),
  'column,first_column,issue\r\n3,1,duplicate_normalized_header\r\n8,2,duplicate_exact_header\r\n');
 assert.equal(tool.reviewCsv({...input,matching:'trim'}),
  'column,first_column,issue\r\n3,2,duplicate_normalized_header\r\n5,4,duplicate_normalized_header\r\n8,2,duplicate_exact_header\r\n');
 assert.equal(tool.reviewCsv({...input,matching:'trim-ascii'}),
  'column,first_column,issue\r\n2,1,duplicate_normalized_header\r\n3,1,duplicate_normalized_header\r\n5,4,duplicate_normalized_header\r\n8,2,duplicate_exact_header\r\n');
 assert.equal(await tool.readCsvHeader(new Blob([data+'\r\nprivate,row']),{...input,matching:'trim-ascii'}),data);
 assert.doesNotMatch(tool.run({...input,matching:'trim-ascii'}),/SKU|Amount|É|é/);
 assert.throws(()=>tool.run({...input,matching:'unknown'}),/explicit header comparison/);
});
test('bounded local reader isolates the logical header, including embedded linefeeds and escaped quotes',async()=>{
 const head='"a\n""b";"a\n""b";';
 const file=new Blob(['\ufeff'+head+'\r\n',new Uint8Array([0xff,0]),'private'.repeat(200000)]);
 const data=await tool.readCsvHeader(file,{delimiter:'semicolon'});
 assert.equal(data,head);
 assert.match(tool.run({data,delimiter:'semicolon'}),/Column 2: exact duplicate of column 1/);
});
test('never assumes a truncated first record is complete, or treats an empty first line as a header',async()=>{
 await assert.rejects(tool.readCsvHeader(new Blob(['a'.repeat(65536)+',b']),{delimiter:'comma'}),/64 KiB/);
 await assert.rejects(tool.readCsvHeader(new Blob(['\nname,name']),{delimiter:'comma'}),/actual first header record/);
 await assert.rejects(tool.readCsvHeader(new Blob([new Uint8Array([0xff,10])]),{delimiter:'comma'}),/not valid UTF-8/);
 assert.throws(()=>tool.run({data:'name,"unfinished',delimiter:'comma'}),/not closed/);
 assert.match(tool.run({data:'name;name',delimiter:'comma'}),/verify the selected separator/);
});
test('BOM-marked UTF-16 keeps quoted logical header and leaves malformed body bytes outside the check',async()=>{
 const header='"名\r\n📄"\t"名\r\n📄"\t';
 for(const big of [false,true]){
  const encode=t=>{const b=Buffer.from(t,'utf16le');return big?b.swap16():b;};
  const bytes=encode('\ufeff'+header+'\r\n');
  const input=await tool.readCsvHeader(new Blob([bytes,Buffer.from([0xff])]),{delimiter:'tab'});
  assert.equal(input,header);
  assert.match(tool.run({data:input,delimiter:'tab'}),/Column 2: exact duplicate of column 1/);
  assert.equal(await tool.readCsvHeader(new Blob([encode('\ufeffsep=\t\r\n'+header)]),{delimiter:'excel-tab'}),'sep=\t\n'+header);
  await assert.rejects(tool.readCsvHeader(new Blob([encode('\ufeff'+'a'.repeat(32768))]),{delimiter:'tab'}),/within 64 KiB/);
  await assert.rejects(tool.readCsvHeader(new Blob([encode('\ufeffA'),Buffer.from([0x7f])]),{delimiter:'tab'}),/not valid UTF-16/);
 }
 await assert.rejects(tool.readCsvHeader(new Blob([Buffer.from('name\tname','utf16le')]),{delimiter:'tab'}),/contains NUL/);
 await assert.rejects(tool.readCsvHeader(new Blob([Buffer.from([0xff,0xfe,0,0,0x61,0,0,0])]),{delimiter:'tab'}),/UTF-32/);
});
test('PostgreSQL regression orders: actual explicit COPY list, not table declaration order',()=>{
 const expected='["c","a","b"]';
 assert.match(match.run({data:'c,a,b\nonly,the,header',expected}),/names and order match/);
 assert.equal(match.reviewCsv({data:'a,b,c',expected}),
  'column,observed_expected_name_at,issue\r\n1,3,expected_name_at_other_position\r\n2,1,expected_name_at_other_position\r\n3,2,expected_name_at_other_position\r\n');
 assert.match(match.run({data:'a,b',expected:'["a","b","c"]'}),/Column 3: header position is missing/);
 assert.match(match.run({data:'a,b,c,d',expected:'["a","b","c"]'}),/Column 4: extra observed column/);
});
test('duplicate candidates never imply a move and private names do not appear in the report',()=>{
 const input={data:'PrivateA,"PrivateB",PrivateB',expected:'["PrivateB","PrivateA","PrivateC"]'};
 assert.match(match.run(input),/source position is ambiguous/);
 assert.doesNotMatch(match.run(input)+match.reviewCsv(input),/Private/);
 assert.throws(()=>match.run({...input,expected:'["x","x"]'}),/unique resolved/);
 assert.match(match.run({data:'"A, quoted",,""',expected:'["A, quoted","b","c"]'}),/Column 2: blank header field/);
 assert.match(match.run({data:'"A""B",c',expected:'["A\\"B","c"]'}),/names and order match/);
});
test('PostgreSQL file mode rejects ambiguous BOM and preserves case-sensitive comparison',async()=>{
 await assert.rejects(match.readCsvHeader(new Blob(['\ufeffa,b\r\n1,2'])),/without a BOM/);
 assert.equal(await match.readCsvHeader(new Blob(['a,b\r\n',new Uint8Array([0xff])])),'a,b');
 assert.match(match.run({data:'Id,amount',expected:'["id","amount"]'}),/Column 1: expected name is absent/);
 assert.throws(()=>match.run({data:'"A\nB",other',expected:'["a","b"]'}),/no embedded record breaks/);
});
test('PostgreSQL uses the explicitly selected CSV delimiter and keeps quoted delimiters inside names',async()=>{
 const data='"Private;Title";Amount;Sku',expected='["Private;Title","Sku","Amount"]';
 assert.equal(await match.readCsvHeader(new Blob([data+'\r\n',new Uint8Array([255])]),{delimiter:'semicolon'}),data);
 assert.match(match.run({data,expected,delimiter:'semicolon'}),/Column 2: expected name is at another position \(observed at column 3\)/);
 assert.throws(()=>match.run({data,expected,delimiter:'comma'}),/Unexpected text/);
 assert.match(match.run({data:'"Private\tTitle"\tSku',expected:'["Private\\tTitle","Sku"]',delimiter:'tab'}),/names and order match/);
 assert.throws(()=>match.run({data,expected,delimiter:'pipe'}),/Choose comma/);
});

test('browser and Python header guards reject invalid UTF-8 only inside the logical header', async()=>{
  const bad=Uint8Array.of(0xff),opts={delimiter:'comma'};
  assert.equal(await tool.readCsvHeader(new Blob(['sku,price\r\nitem,',bad]),opts),'sku,price');
  await assert.rejects(tool.readCsvHeader(new Blob(['sku,"line\n',bad,'"\n1,2']),opts),/not valid UTF-8/);
  const run=require('node:child_process').spawnSync(process.env.KIT_PYTHON||'python3.11',
    [path.resolve(__dirname,'../../ops/check-required-csv-headers.py')],{encoding:'utf8',timeout:30000});
  assert.ifError(run.error);
  assert.equal(run.status,0,run.stderr);
  assert.match(run.stdout,/PASS invalid continuation/);
});

test('pipe-delimited PSV uses explicit modes, matches quoted cells and preserves header positions',async()=>{
 const data='Private|"A|B"|"A|B"';
 const input={data,delimiter:'pipe',observed:'Private,"A|B","A|B"',observedDelimiter:'comma'};
 const report=tool.runWithLocalPositions(input);
 assert.match(report.text,/Columns: 3; findings: 1/);
 assert.match(report.text,/0 changed or unmatched positions/);
 assert.doesNotMatch(report.text+tool.reviewCsv(input),/Private|A\|B/);
 assert.equal(await tool.readCsvHeader(new Blob([data+'\r\n1|2|3']),input),data);
 const third=report.positions.find(p=>p.label==='Source column 3');
 assert.equal(data.slice(third.from,third.to),'"A|B"');
 assert.match(tool.run({data:'A|B|B',delimiter:'comma'}),/Pipe \(3 columns\)/);
 assert.doesNotMatch(tool.run({data:'"A|B"',delimiter:'comma'}),/separator check/);
 const directive='sep=|\n'+data;
 assert.throws(()=>tool.run({data:directive,delimiter:'pipe'}),/first line looks like an Excel/);
 assert.equal(await tool.readCsvHeader(new Blob([directive+'\nX|Y|Z']),{delimiter:'excel-pipe'}),directive);
 assert.match(tool.run({data:directive,delimiter:'excel-pipe'}),/header starts on physical line 2/);
 assert.equal(tool.isFictionalRun({data:'sku|price|price',delimiter:'pipe'}),true);
});
