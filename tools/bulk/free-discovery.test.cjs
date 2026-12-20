'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const tools=new Map();
for(const file of fs.readdirSync(__dirname).filter(file=>/^free-.*\.js$/.test(file))){
  const {KitPack}=vm.runInNewContext(fs.readFileSync(path.join(__dirname,file),'utf8')+'\nglobalThis',{TextDecoder,TextEncoder,URL});
  for(const tool of KitPack)tools.set(tool.id,tool);
}
const run=(id,inputs={})=>{
  const t=tools.get(id);
  return t.run({...Object.fromEntries(t.fields.map(([key,,value])=>[key,value])), ...inputs});
};
const nativeXmlChecks={
  'xliff20-segment-inline-code-review':'ops/check-xliff-inline-browser.cjs',
  'xliff12-review-state-roundtrip':'ops/check-xliff12-state-browser.cjs'
};
for(const t of tools.values()){
  const native=nativeXmlChecks[t.id];
  test(t.id+' example',native?{skip:'Native DOMParser exercised in '+native}:{},()=>assert.equal(run(t.id),t.expected));
}
test('CSV receipt banner is unverified without per-row evidence',()=>{
  const t=tools.get('csv-import-receipt-key-tieout');
  const input={submitted:'record_key\nprivate-01\nprivate-02',receipt:'record_key\tstatus',saved:'record_key\nprivate-01'};
  const header='submitted_line,receipt_line,saved_line,issue_code\r\n';
  for(const claimed of ['0','2']){
    const snapshot={...input,claimed};
    assert.match(t.run(snapshot),new RegExp('Banner applied: '+claimed+'\\. Not verified: no per-row receipt records'));
    assert.match(t.run(snapshot),/Submitted line 2: NO_RECEIPT \(key present in saved result; action unknown\)\.\nSubmitted line 3: NO_RECEIPT\./);
    assert.doesNotMatch(t.run(snapshot),/Counts (?:agree|differ)|private-/);
    assert.equal(t.reviewCsv(snapshot),header+',,,banner_count_unverified\r\n2,,2,no_receipt\r\n3,,,no_receipt\r\n');
  }
  assert.equal(t.reviewCsv(input),header+'2,,2,no_receipt\r\n3,,,no_receipt\r\n');
  assert.match(t.reviewCsv({...input,claimed:'2',receipt:input.receipt+'\nprivate-01\tcreated'}),/banner_count_mismatch/);
});
test('CSV receipt ignores unrelated batches when checking banner evidence',()=>{
  const t=tools.get('csv-import-receipt-key-tieout');
  const input={submitted:'record_key\n0001\n0002',saved:'record_key\n0001',receipt:'record_key\tstatus\n1\tcreated'};
  for(const claimed of ['0','1']){
    const x={...input,claimed};
    assert.match(t.run(x),/Not verified: none of the receipt keys match/);
    assert.doesNotMatch(t.run(x),/Counts (agree|differ)|0001/);
    assert.match(t.reviewCsv(x),/,,,banner_count_unverified\r\n2,,2,no_receipt\r\n3,,,no_receipt\r\n,2,,outside_submitted_keys/);
  }
  assert.doesNotMatch(t.reviewCsv(input),/banner_count/);
  const partial={...input,receipt:input.receipt+'\n0001\tpending'};
  assert.match(t.run(partial),/Receipt coverage: 1\/2 submitted keys. Unresolved: 2 \(1 missing, 1 pending\)/);
  assert.doesNotMatch(t.run({...input,receipt:input.receipt+'\n0001\tupdated\n0002\trejected'}),/Unresolved/);
});
test('Receipt bounds keep skipped and unrelated rows fixed and never infer actions from presence',()=>{
 const t=tools.get('csv-import-receipt-key-tieout');
 for(const [claimed,pattern] of [['0',/Below the confirmed/],['2',/0 of 2 unresolved/],['3',/1 of 2 unresolved/],['4',/2 of 2 unresolved/],['5',/Above the maximum/]]){
  const s=t.run({...t.quickDemos.matches,claimed});
  assert.match(s,/Possible final applied count: 2 to 4/);
  assert.match(s,pattern);
 }
 for(const x of Object.values(t.quickDemos))assert.ok(t.isFictionalRun(x));
 const noRows={submitted:'record_key\nprivate-1',receipt:'record_key\tstatus',saved:'record_key\nprivate-1'};
 assert.match(t.run(noRows),/Possible final applied count: 0 to 1/);
 assert.doesNotMatch(t.run(noRows),/private-1|Within range|Above the maximum/);
 assert.doesNotMatch(t.run({...noRows,receipt:noRows.receipt+'\nprivate-1\trejected'}),/Possible final applied count/);
});
test('CSV Save receipt example keeps present-but-skipped separate from applied',()=>{
  const t=tools.get('csv-import-receipt-key-tieout');
  const input={claimed:'1'};
  for(const key of ['submitted','receipt','saved'])
    input[key]=fs.readFileSync(path.join(__dirname,'../../public/collections/commerce/csv-preview-save-'+key+'.tsv'),'utf8');
  assert.match(t.run(input),/applied and present: 1; applied but not seen: 0; non-applied receipts: 1; no receipt: 0/);
  assert.match(t.run(input),/SKIPPED \(key present; not proof of an applied action\)/);
  assert.equal(t.reviewCsv(input),'submitted_line,receipt_line,saved_line,issue_code\r\n3,3,2,skipped\r\n');
  assert.equal(t.isFictionalRun(input),true);
  assert.equal(t.isFictionalRun({...input,saved:input.saved.replace('C-02','C-23')}),false);
});
test('supplier activity honors named columns and reports physical lines without amounts',()=>{
  const tool=tools.get('supplier-ap-activity-summary-tieout');
  const rows='\uFEFF\r\n"ap_count",statement_gross_amount,activity,statement_count,ap_gross_amount\r\n1,120,invoice,1,120\r\n1,90,payment,1,120\r\n0,30,credit,1,0\r\n';
  assert.match(tool.run({rows}),/Net activity: agrees.*findings: 3/);
  assert.equal(tool.reviewCsv({rows}),'input_line,activity_type,issue_code\r\n4,payment,total_differs\r\n5,credit,count_differs\r\n5,credit,total_differs\r\n');
  assert.equal(tool.detailCsv({rows}),'input_line,activity_type,check,status\r\n,,signed_net_activity,agrees\r\n'+
    '3,invoice,document_count,agrees\r\n3,invoice,gross_amount,agrees\r\n4,payment,document_count,agrees\r\n'+
    '4,payment,gross_amount,differs\r\n5,credit,document_count,differs\r\n5,credit,gross_amount,differs\r\n');
  assert.equal(tool.detailCsv({rows:tool.csvFixtures.matching}).split('\r\n').filter(line=>line.endsWith(',agrees')).length,7);
  assert.match(tool.detailCsv({rows:rows.replace(',90,',',89.99,')}),/\r\n,,signed_net_activity,differs\r\n/);
  assert.equal(tool.isFictionalRun({rows}),true);
  assert.equal(tool.isFictionalRun({rows:rows.replace(',90,',',89.99,')}),false);
  assert.throws(()=>tool.run({rows:rows.replace('ap_gross_amount','ap_count')}),/exact activity summary column names/);
  assert.throws(()=>tool.run({rows:tool.csvFixtures.offset.split('\n').slice(1).join('\n')}),/CSV requires headers/);
  assert.throws(()=>tool.run({rows:rows.replace(',90,',',,')}),/Line 4 statement gross amount/);
});
test('HLS variant group references are exact by ID and type and keep private values out of findings',()=>{
  const id='hls-variant-rendition-group-check',t=tools.get(id);
  const check=(refs,declarations='')=>run(id,{playlist:'#EXTM3U\r\n'+declarations+'#EXT-X-STREAM-INF:BANDWIDTH=1,'+refs+'\r\nhttps://private.test/f.m3u8'});
  const audio='#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="x,y",NAME="A"\r\n';
  const subs='#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="x,y",NAME="B"\r\n';
  assert.match(check('AUDIO="x,y",SUBTITLES="x,y"',audio+subs),/Findings: 0$/);
  assert.match(check('AUDIO="X,Y"',audio),/no matching GROUP-ID/);
  assert.match(check('SUBTITLES="x,y"',audio),/only under a different TYPE/);
  assert.match(check('CLOSED-CAPTIONS="NONE"'),/no matching GROUP-ID/);
  assert.doesNotMatch(check('AUDIO="secret-ID"'),/secret-ID|private\.test/);
  assert.throws(()=>check('AUDIO=unquoted'),/quoted string/);
  assert.throws(()=>check('AUDIO="",AUDIO="b"'),/Invalid or repeated/);
  assert.throws(()=>check('SUBTITLES="{$name}"'),/variable/);
  assert.throws(()=>run(id,{playlist:'#EXTM3U\n#EXTINF:2.0,\nmedia.ts'}),/not a media playlist/);
  assert.match(run(id,{playlist:'#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=1\nmedia.m3u8'}),/No explicit group references/);
  assert.match(run(id,{playlist:t.correctedExample}),/Findings: 0$/);
  assert.equal(t.isFictionalRun({playlist:'\uFEFF'+t.correctedExample.replace(/\n/g,'\r\n')+'\r\n'}),true);
});
test('HLS rendition CSV includes off-screen findings and never includes group values or URI',()=>{
  const id='hls-variant-rendition-group-check',t=tools.get(id);
  const input={playlist:['#EXTM3U',...Array.from({length:105},()=>[
    '#EXT-X-STREAM-INF:BANDWIDTH=1,AUDIO="=SECRET"','https://private.test/hidden.m3u8']).flat()].join('\n')};
  const preview=run(id,input),csv=t.reviewCsv(input),rows=csv.trimEnd().split('\r\n');
  assert.match(preview,/Findings: 105/);
  assert.doesNotMatch(preview,/Line 210|SECRET|private\.test/);
  assert.equal(rows.length,106);
  assert.equal(rows.at(-1),'210,AUDIO,missing_group');
  assert.doesNotMatch(csv,/SECRET|private\.test/);
  assert.equal(t.reviewCsv({playlist:t.correctedExample}),'playlist_line,rendition_type,issue\r\n');
});
test('XLSX date declaration separates default from explicit settings and does not guess',()=>{
  const date=code=>run('xlsx-workbook-date-system-readback',{capture:JSON.stringify({code})});
  assert.match(date('explicit-1900'),/explicit date1904 false/);
  assert.match(date('no-attribute'),/workbookPr has no date1904/);
  assert.match(date('no-properties'),/workbookPr is absent/);
  assert.throws(()=>date('unknown'),/Open a local XLSX/);
});
test('EPUB cover diagnostics distinguish optional absence, conflict and a shared target',()=>{
  const id='epub-opf-cover-declaration-review';
  const cover=(positions,nonImage,status,target)=>run(id,{capture:JSON.stringify({positions,nonImage,status,target})});
  assert.match(cover([],[],'absent',0),/not declared \(optional\)/);
  assert.match(cover([3],[],'resolved',3),/select the same/);
  assert.match(cover([2,3],[3],'ambiguous',0),/expected at most one.*\nNot declared as image media: manifest item\(s\) 3.*\nLegacy cover metadata: target ID is ambiguous/);
  assert.throws(()=>cover([1],[2],'absent',0),/Invalid OPF cover readback/);
  const capture={positions:[1],nonImage:[],status:'resolved',target:1,members:[[1,'missing']]};
  assert.match(run(id,{capture:JSON.stringify(capture)}),/select the same manifest item.*\nMissing from ZIP/);
  assert.throws(()=>run(id,{capture:JSON.stringify({...capture,members:[[2,'present']]})}),/Invalid EPUB cover member readback/);
});
const runJson=(id,value)=>run(id,{data:JSON.stringify(value)});
test('CSV preset fit distinguishes multiple, single unchecked and blocked presets without echoing identifiers',()=>{
  const id='csv-mapping-preset-fit-review',t=tools.get(id);
  const one={pairs:[['a','private-target']]}, checked={...one,targets:['private-target'],required:'private-target'};
  const input={data:'a,b',presets:JSON.stringify([one,checked,{...checked,targets:[]}])};
  assert.match(run(id,input),/possible candidates: 2.*\nMultiple candidates/);
  assert.doesNotMatch(run(id,input),/private-target/);
  assert.match(run(id,{...input,presets:JSON.stringify([one])}),/One source-based candidate/);
  assert.match(run(id,{...input,presets:JSON.stringify([checked])}),/One candidate under the supplied checks/);
  assert.match(run(id,{...input,data:'a,a'}),/No candidate/);
  assert.match(t.reviewCsv(input),/3,blocked,0,1,0,0,1,0,not_in_destination/);
  assert.match(run(id,input),/Blocking mapping positions: 1\./);
  assert.equal(t.detailCsv(input),'preset_position,mapping_position,csv_column,source_status,target_status,required_pair,required_target_summary\r\n3,1,1,source_unique,target_absent,required,\r\n3,,,,,,not_in_destination\r\n');
  const unmapped={...input,presets:JSON.stringify([{...checked,targets:['private-target','required-id'],required:'required-id'}])};
  assert.match(t.detailCsv(unmapped),/\r\n1,,,,,,not_mapped\r\n$/);
  const many={...input,presets:JSON.stringify([{pairs:Array.from({length:10},(_,i)=>['missing','target'+i])}])};
  assert.match(run(id,many),/1, 2, 3, 4, 5, 6, 7, 8 \(first 8/);
  assert.equal(t.detailCsv(many).trimEnd().split('\r\n').length,11);
  assert.throws(()=>run(id,{...input,presets:JSON.stringify([{pairs:[]}])}),/Preset 1/);
  assert.throws(()=>run(id,{...input,presets:JSON.stringify([one,{...one,targets:null}])}),/Preset 2/);
  assert.doesNotThrow(()=>t.validateJsonFile('presets',JSON.stringify([checked],null,2)));
  assert.throws(()=>t.validateJsonFile('presets','{"pairs":[["a","b"]]}'),/Invalid presets array/);
  assert.throws(()=>t.validateJsonFile('presets','[{"pairs":[["a","b"]],"targets":["b","b"]}]'),/unique names/);
});
test('saved CSV mapping can compare supplied current targets without changing the report columns',()=>{
  const id='csv-saved-mapping-header-review',t=tools.get(id);
  const input={data:'source,spare',mapping:'[["source","Private"],["spare","Private"],["spare","TOPIC"]]',required:'Private'};
  assert.match(run(id,input),/Current destination fields: not checked/);
  assert.match(run(id,{...input,targets:'[]'}),/Required target: absent from the supplied destination/);
  assert.match(run(id,{...input,targets:'["Private","TOPIC"]'}),/Required target: saved mapping is unusable/);
  const changed={...input,targets:'["topic"]'};
  assert.equal(t.reviewCsv(changed),'mapping_position,csv_column,source_status,target_status,required_target\r\n1,1,source_unique,target_absent_and_repeated,required\r\n2,2,source_unique,target_absent_and_repeated,required\r\n3,2,source_unique,target_absent,\r\n,,,,summary_not_in_destination\r\n');
  assert.doesNotMatch(run(id,changed),/Private|TOPIC/);
  assert.throws(()=>run(id,{...input,targets:'["Private","Private"]'}),/unique names/);
  assert.throws(()=>run(id,{...input,targets:'[null]'}),/Invalid current destination fields/);
});
test('saved CSV mapping Bagisto exercise isolates a renamed heading and excludes both sample headers',()=>{
  const t=tools.get('csv-saved-mapping-header-review'),before=t.bagistoDemo;
  const after={...before,data:'"sku","attribute_family_code",type\r\n'};
  assert.match(t.run(before),/usable saved mappings: 2 of 3[\s\S]*Mapping 2: source heading missing; required target/);
  assert.match(t.run(after),/usable saved mappings: 3 of 3[\s\S]*Required target: has a usable mapping/);
  assert.match(t.reviewCsv(before),/2,,source_missing,target_unique,required/);
  assert.doesNotMatch(t.reviewCsv(before),/attribute_family|sku/);
  assert.equal(t.isFictionalRun(before),true);
  assert.equal(t.isFictionalRun(after),true);
  assert.equal(t.isFictionalRun({...after,data:'sku,category,type'}),false);
  assert.throws(()=>t.validateJsonFile('mapping','["not a pair"]'),/saved mapping/);
});
test('saved CSV mapping imports only the first destination record and rejects ambiguous destination names',async()=>{
  const tool=tools.get('csv-saved-mapping-header-review');
  const file=new Blob(['\ufeffsku,"Type, label",TITLE\r\nPRIVATE-ROW,2,3\r\n']);
  assert.equal(await tool.readCsvHeader(file,{},'targets'),'["sku","Type, label","TITLE"]');
  assert.equal(await tool.readCsvHeader(file,{},'data'),'sku,"Type, label",TITLE');
  await assert.rejects(tool.readCsvHeader(new Blob(['sku,sku\n']),{},'targets'),/unique names/);
  await assert.rejects(tool.readCsvHeader(new Blob(['sku,\n']),{},'targets'),/Invalid current destination fields/);
  await assert.rejects(tool.readCsvHeader(new Blob(['"'+ 'x'.repeat(65536)+'"']),{},'targets'),/64 KiB/);
});
test('saved CSV mapping preflight distinguishes absent, ambiguous and repeated-target rules',()=>{
  const id='csv-saved-mapping-header-review',t=tools.get(id);
  const data='\ufeff"private\r\ncode",active,duplicate,duplicate\r\nignored';
  const mapping='[["private\\ncode","Title"],["active","Title"],["duplicate","Ref"],[" absent","X"]]';
  const input={data,mapping,required:'Title'};
  assert.match(run(id,input),/usable saved mappings: 0 of 4/);
  assert.match(run(id,input),/Ambiguous CSV columns 3, 4 affect mapping 3\.\nRepeated target in mappings 1, 2\./);
  const many={data:'secret,unused,secret,unused',mapping:JSON.stringify(Array.from({length:81},(_,i)=>[i===0||i===80?'secret':'missing','field'+i])),required:''};
  assert.match(run(id,many),/Ambiguous CSV columns 1, 3 affect mappings 1, 81\./);
  assert.doesNotMatch(run(id,many),/secret|unused|field80|columns 2, 4/);
  assert.match(run(id,input),/Required target: saved mapping is unusable/);
  assert.equal(t.reviewCsv(input),'mapping_position,csv_column,source_status,target_status,required_target\r\n1,1,source_unique,target_repeated,required\r\n2,2,source_unique,target_repeated,required\r\n3,,source_ambiguous,target_unique,\r\n4,,source_missing,target_unique,\r\n,,,,summary_mapping_unusable\r\n');
  assert.match(run(id,{data,mapping:'[["active","Title"]]',required:'Title'}),/target: has a usable mapping/);
  assert.match(run(id,{data,mapping:'[]',required:'Title'}),/target: not in the saved mapping/);
  assert.match(run(id,{data,mapping:'[]',required:''}),/target: not checked/);
  assert.throws(()=>run(id,{data,mapping:'[["active"," "]]'}),/Invalid saved mapping/);
  assert.ok(t.isFictionalRun({data:t.fields[0][2]+'\r\n',mapping:' '+t.fields[1][2],required:'Other'}));
});
test('SQLite name-based CSV review folds ASCII only and exports no original names',()=>{
  const id='sqlite-csv-destination-column-review',t=tools.get(id);
  const input={data:'\ufeff"SeCrEt","secret ","X\r\nY",É,é,SECRET\r\nignore,this,row',columns:'["secret","X\\nY","É","é"]'};
  assert.match(run(id,input),/CSV column 2: no destination name/);
  assert.match(run(id,input),/CSV column 6: ASCII-case duplicate of CSV column 1 \(destination position 1\)/);
  assert.equal(t.reviewCsv(input),'csv_column,destination_position,first_csv_column,issue\r\n1,1,,ascii_case_destination_name\r\n2,,,no_destination_name\r\n3,2,,exact_destination_name\r\n4,3,,exact_destination_name\r\n5,4,,exact_destination_name\r\n6,1,1,duplicate_source_ascii_case\r\n6,1,,ascii_case_destination_name\r\n');
  assert.throws(()=>run(id,{columns:'["Private","PRIVATE"]'}),/Destination positions 1 and 2/);
  assert.throws(()=>run(id,{data:'"a"b,c'}),/Unexpected text/);
  assert.throws(()=>run(id,{columns:'[]'}),/Invalid destination columns/);
});
test('SQLite destination check preserves whitespace-only identifiers without treating empty CSV fields as mappings',()=>{
  const id='sqlite-csv-destination-column-review',t=tools.get(id);
  const data='" ","  ","", QTY,QTY,"   "," "';
  const names=[' ','','  ','qty'];
  const expected='csv_column,destination_position,first_csv_column,issue\r\n1,1,,exact_destination_name\r\n2,3,,exact_destination_name\r\n3,,,blank_source_header\r\n4,,,no_destination_name\r\n5,4,,ascii_case_destination_name\r\n6,,,no_destination_name\r\n7,1,1,duplicate_source_exact\r\n7,1,,exact_destination_name\r\n';
  for(const columns of [names,names.map((name,cid)=>({cid,name,hidden:0})).reverse()]){
    const input={data,columns:JSON.stringify(columns)};
    assert.equal(t.reviewCsv(input),expected);
    assert.match(run(id,input),/Empty CSV headings are flagged for review even when the supplied destination has an empty name/);
  }
  assert.match(run(id,{data:'" "',columns:'[" "]'}),/exact name match \(destination position 1\)/);
  assert.throws(()=>run(id,{data:'\r\nqty',columns:'[""]'}),/nonblank CSV header/);
});
test('SQLite name-based CSV file picker reads only a bounded UTF-8 header',async()=>{
  const t=tools.get('sqlite-csv-destination-column-review');
  const file=new Blob(['"part\r\nname",quantity\r\n',new Uint8Array(90000).fill(255)]);
  assert.equal(await t.readCsvHeader(file),'"part\r\nname",quantity');
  await assert.rejects(t.readCsvHeader(new Blob(['a'.repeat(65536),'a\n'])),/within 64 KiB/);
});
test('SQLite destination metadata orders ordinary columns, excludes generated/hidden columns and rejects mixed snapshots',()=>{
  const id='sqlite-csv-destination-column-review',t=tools.get(id);
  const data='NAME,Total,Qty,VirtualKey,Absent', rows=[
    {cid:4,name:'qty',hidden:0},{cid:2,name:'virtualkey',hidden:1},
    {cid:0,name:'name',hidden:0},{cid:1,name:'total',hidden:3}];
  const columns=JSON.stringify(rows);
  assert.match(run(id,{data,columns}),/Metadata: 2 hidden or generated columns excluded/);
  assert.equal(t.reviewCsv({data,columns}),'csv_column,destination_position,first_csv_column,issue\r\n1,1,,ascii_case_destination_name\r\n2,,,excluded_destination_name\r\n3,2,,ascii_case_destination_name\r\n4,,,excluded_destination_name\r\n5,,,no_destination_name\r\n');
  for(const bad of [[...rows,{cid:1,name:'extra',hidden:2}],
    [...rows,{cid:9,name:'NAME',hidden:2}]])assert.throws(()=>run(id,{data,columns:JSON.stringify(bad)}),/exactly one table/);
  for(const bad of [[...rows,'other'],[...rows,{cid:9,name:'ext',hidden:'0'}]])
    assert.throws(()=>run(id,{data,columns:JSON.stringify(bad)}),/Invalid table_xinfo rows/);
  assert.throws(()=>run(id,{data,columns:JSON.stringify(rows.filter(r=>r.hidden))}),/no ordinary columns/);
});
test('SQLite destination accepts complete Datasette JSON snapshots and rejects partial or ambiguous responses',()=>{
  const tool=tools.get('sqlite-csv-destination-column-review'),input=tool.datasetteCase;
  assert.match(tool.run(input),/supplied destination columns: 11/);
  assert.match(tool.reviewCsv(input),/2,1,1,duplicate_source_ascii_case\r\n[\s\S]*4,,,no_destination_name/);
  const source=JSON.parse(input.columns);
  const arrayRows={...source,columns:['hidden','name','extra','cid'],rows:source.rows.map(r=>[r.hidden,r.name,'private note',r.cid])};
  assert.equal(tool.reviewCsv({...input,columns:JSON.stringify(arrayRows)}),tool.reviewCsv(input));
  for(const bad of [{...source,truncated:true},{...source,ok:false},{rows:source.rows}])
    assert.throws(()=>tool.validateJsonFile('columns',JSON.stringify(bad)),/successful, non-truncated/);
  assert.throws(()=>tool.validateJsonFile('columns',JSON.stringify({...arrayRows,columns:['hidden','name','name','cid']})),/exactly one/);
  assert.throws(()=>tool.validateJsonFile('columns',JSON.stringify({...arrayRows,rows:[...arrayRows.rows,[0,'other']]})),/row width/);
});
test('pandas merge preview can override either the exact right heading or the right missing rule',()=>{
  const id='pandas-merge-null-key-preview',t=tools.get(id),right=t.rightHeadingExample;
  assert.throws(()=>run(id,{right}),/Right CSV: the specified key heading must occur exactly once/);
  assert.match(run(id,{right,rightKey:'lookup_code'}),/Matched null-key pairs: 4/);
  assert.match(run(id,{right,rightKey:'lookup_code',rightMarkers:'[""]'}),/Matched null-key pairs: 2/);
  assert.match(run(id,{right,rightKey:'lookup_code',rightMarkers:'[]'}),/inner: 0; left: 2; right: 0; outer: 2/);
  assert.match(run(id,{right,rightKey:'lookup_code',markers:'[]',rightMarkers:'default'}),/inner: 0; left: 0; right: 2; outer: 2/);
  assert.throws(()=>run(id,{right,rightKey:' lookup_code'}),/Right CSV/);
  assert.throws(()=>run(id,{rightKey:'lookup_code',rightMarkers:'[2]'}),/Right CSV rule: Invalid missing markers/);
  assert.equal(t.isFictionalRun({left:'key\nReal',right:right.replace(/\n/g,'\r\n')+'\r\n'}),true);
});
test('pandas merge preview counts only the Cartesian null group and respects replacement markers',()=>{
  const id='pandas-merge-null-key-preview',t=tools.get(id);
  assert.match(run(id,{markers:'[""]'}),/Matched null-key pairs: 1.*\n.*inner: 1; left: 1; right: 1; outer: 1/);
  assert.match(run(id,{markers:'[]'}),/inner: 0; left: 0; right: 0; outer: 0/);
  assert.match(run(id,{right:'key,label\n001,match\n002,unmatched'}),/inner: 0; left: 2; right: 0; outer: 2/);
  assert.match(run(id,{left:'key,order'}),/inner: 0; left: 0; right: 2; outer: 2/);
  const left='\ufefflabel,key\r\n"Private\r\nname","NA"\r\n\r\nsecret, NA \r\n';
  const right='key,label\nNULL,secret\n"" ,bad';
  assert.throws(()=>run(id,{left,right}),/Unexpected text after a closing quote/);
  const input={left,right:'key,label\nNULL,Private',key:'key',markers:'default'};
  assert.equal(t.reviewCsv(input),'side,start_line,end_line,issue\r\nleft,2,3,missing_key\r\nright,2,2,missing_key\r\n');
  assert.doesNotMatch(run(id,input),/secret|Private|NULL/);
  assert.throws(()=>run(id,{left:'key,key\na,b'}),/exactly once/);
  assert.throws(()=>run(id,{left:'key,label\nbad'}),/Left CSV physical line 2: record width/);
  assert.throws(()=>run(id,{markers:'["bad\\nrule"]'}),/Invalid missing markers/);
  assert.equal(t.isFictionalRun({left:t.fields[0][2]+'\r\n',right:'key'}),true);
});
test('Stripe payout snapshots redact references and distinguish unchanged, later failure and changed arrival',()=>{
  const id='stripe-payout-status-snapshot-review',t=tools.get(id);
  const before={...JSON.parse(t.fields[0][2]),id:'po_PRIVATE',failure_message:'PRIVATE_REASON'};
  const after={...before,status:'failed'};
  const compare=(a,b)=>run(id,{before:JSON.stringify(a),after:JSON.stringify(b)});
  assert.match(compare(before,after),/paid → failed.*\nExpected arrival timestamp: unchanged/);
  assert.doesNotMatch(compare(before,after),/7725|1770076800|PRIVATE|usd/);
  assert.match(compare(before,before),/paid → paid \(unchanged\).*\n.*\nThese are reported statuses, not a bank deposit confirmation/);
  assert.match(compare({...before,status:'pending'},{...after,status:'in_transit',arrival_date:1770249600}),/pending → in_transit.*\nExpected arrival timestamp: changed/);
  assert.equal(t.isFictionalRun({before:JSON.stringify(before),after:t.fields[1][2]}),true);
  assert.equal(t.isFictionalRun({before:JSON.stringify(before),after:JSON.stringify(after)}),false);
});
test('Stripe payout snapshots reject wrong objects, mismatched identity, unknown status and unsafe values',()=>{
  const id='stripe-payout-status-snapshot-review',t=tools.get(id),before=JSON.parse(t.fields[0][2]);
  const later=value=>run(id,{after:JSON.stringify(value)});
  for(const value of [{object:'event',data:{object:before}},{object:'list',data:[before]},[before],{...before,id:'po_Invalid\n'}])
    assert.throws(()=>later(value),/Payout object itself/);
  for(const patch of [{id:'po_Different'},{livemode:true}])
    assert.throws(()=>later({...before,...patch}),/same payout ID and live\/test mode/);
  for(const patch of [{amount:7726},{currency:'eur'}])
    assert.throws(()=>later({...before,...patch}),/Currency or amount differs/);
  for(const patch of [{amount:0},{amount:Number.MAX_SAFE_INTEGER+1},{arrival_date:'1770249600'},{livemode:null}])
    assert.throws(()=>later({...before,...patch}),/integer amount and integer arrival_date/);
  assert.throws(()=>later({...before,status:'future_status'}),/unrecognized payout status/);
});
test('BagIt payload compares literal paths, preserving trailing spaces and decoding only RFC 8493 escapes once',()=>{
  const id='bagit-payload-manifest-inventory-review';
  const hash='F'.repeat(128),list=(...paths)=>paths.map(path=>hash+' \t'+path).join('\r\n')+'\r\n';
  const compare=(manifest,paths,algorithm='sha512')=>run(id,{manifest,inventory:JSON.stringify(paths),algorithm});
  const names=['data/a ','data/100%0A literal','data/line\r\nbreak','data/narrow\u2028path'];
  assert.match(compare(list('data/a ','data/100%250A literal','data/line%0d%0Abreak','data/narrow\u2028path'),names),/total findings: 0/);
  assert.match(compare(list('data/a'),['data/a ']),/Manifest only: 1; inventory only: 1/);
  const bad=compare(list('data/x','data/x','data/../tag','data/x%20y','data/a/','tag.txt'),['data/x','data/x','../private']);
  assert.match(bad,/duplicate path[\s\S]*invalid or unsupported payload path[\s\S]*unsupported percent escape[\s\S]*invalid digest[\s\S]*Inventory item 2: duplicate/);
  assert.doesNotMatch(bad,/private|data\/(?:x|a\/|\.\.)|tag\.txt/);
  assert.match(compare('',[]),/total findings: 0/);
  assert.match(compare(list('data/x'),['data/x'],'sha256'),/invalid digest/);
  assert.throws(()=>run(id,{inventory:'data/x'}),/JSON array/);
  assert.throws(()=>run(id,{inventory:'[1]'}),/path strings/);
});
test('EPUB spine layout: W3C fixed book example, implicit default and ambiguous overrides',()=>{
  const id='epub-spine-layout-override-review';
  const review=(globalLayout,properties)=>run(id,{globalLayout,properties});
  assert.equal(review('pre-paginated','rendition:layout-reflowable\n-\n-\n-'),
    'Package layout: pre-paginated (declared).\nSupplied items: 4; reflowable: 1; pre-paginated: 3; unresolved: 0.\nItem 1: reflowable (overrides package)\nItem 2: pre-paginated (inherits package)\nItem 3: pre-paginated (inherits package)\nItem 4: pre-paginated (inherits package)');
  assert.match(review('','-\n\npage-spread-left\trendition:layout-pre-paginated\npage-spread-right'),/reflowable \(default\)[\s\S]*Item 2: pre-paginated \(overrides package\)[\s\S]*Item 3: reflowable \(inherits package\)/);
  assert.match(review('reflowable','rendition:layout-reflowable'),/explicit; same as package/);
  assert.match(review('','rendition:layout-pre-paginated rendition:layout-pre-paginated'),/unresolved \(multiple layout overrides\)/);
  assert.match(review('','rendition:layout-fixed'),/unresolved \(unsupported layout token\)/);
  assert.throws(()=>review('reflowable\nreflowable','-'),/duplicate/);
  assert.throws(()=>review('fixed','-'),/must be reflowable or pre-paginated/);
  assert.throws(()=>review('','<itemref idref="private"/>'),/not XML markup/);
  assert.throws(()=>review('','page-spread-left -'),/by itself/);
});
test('PDF output intent withholds ambiguous matches and does not infer profile data',()=>{
  const id='pdf-output-intent-condition-review';
  const row={type:'GTS_PDFX',identifier:'FOGRA39',profile:'embedded',components:4};
  const review=(...intents)=>run(id,{capture:JSON.stringify({intents})});
  assert.match(review(row),/FOGRA39; expected FOGRA39\. Matches[\s\S]*\/N 4; expected 4\. Matches/);
  assert.match(review({...row,identifier:'fogra39'}),/expected FOGRA39\. Differs/);
  assert.match(review(row,row),/More than one PDF\/X intent; comparison withheld/);
  assert.match(review(row,{issue:'invalid_dictionary'}),/Ambiguous catalog/);
  assert.match(review({...row,profile:'external'}),/not checked/);
  assert.match(review({...row,type:'GTS_PDFA1'}),/No identified PDF\/X/);
  assert.match(review({...row,components:null}),/component count is missing/);
});
test('bound interior bleed separates view rotation, parity and exact limits',()=>{
  const id='pdf-bound-interior-bleed-preflight';
  const outer=['0','0','450','666'];
  const trims=[['0','9','441','657'],['9','0','441','657'],['9','9','450','657'],['9','9','441','666']];
  for(const [i,rotation] of [0,90,180,270].entries()){
    const page={rotation,trim:trims[i],bleed:outer,media:outer,crop:outer};
    assert.match(run(id,{capture:JSON.stringify({pages:[page]}),minimum:'0,3.175,3.175,3.175'}),/1 physical pages\. 0 with findings/);
    const capture=JSON.stringify({pages:[page]});
    assert.equal(run(id,{capture,minimum:'0,0.125 in,3.175 mm,.125in',insideMax:'0 in'}),
      run(id,{capture,minimum:'0,3.175,3.175,3.175',insideMax:'0'}));
    assert.match(run(id,{capture,minimum:'0,.125001 in,.125 in,.125 in'}),/9 pt, limit 3\.1750254 mm/);
    assert.match(run(id,{capture:JSON.stringify({pages:[page,page]}),minimum:'0,3.175,3.175,3.175'}),/Page 2 \/ left \(outside,[^\n]*below[\s\S]*Page 2 \/ right \(inside,[^\n]*above/);
  }
  assert.match(run(id,{insideMax:''}),/Page 2 \/ left \(outside/);
  assert.doesNotMatch(run(id,{insideMax:''}),/above the inside maximum/);
  assert.throws(()=>run(id,{minimum:'1,3,3,3',insideMax:'0'}),/maximum cannot be below/);
  assert.throws(()=>run(id,{minimum:'.125 in,3,3,3',insideMax:'3.174999 mm'}),/maximum cannot be below/);
  assert.throws(()=>run(id,{minimum:'0,1/8 in,3,3'}),/decimal/);
  assert.match(run(id,{capture:JSON.stringify({pages:[{rotation:null}]})}),/rotation unavailable; page not checked/);
});
test('podcast duration compares hour, minute and second forms without rounding across tolerance',()=>{
  const id='podcast-episode-duration-readback';
  const compare=(declared,duration,tolerance='1')=>run(id,{declared,observed:JSON.stringify({format:{duration}}),tolerance});
  assert.match(compare('1:02:03','3723.000000','0'),/Exact match[\s\S]*Within/);
  assert.match(compare('62:03','3724.000000'),/longer by 1 s[\s\S]*Within/);
  assert.match(compare('3723','3721.999999'),/shorter by 1.000001 s[\s\S]*Outside/);
  for(const bad of ['0','0:60','1:60:00','1:00:1','1.2','<itunes:duration>3</itunes:duration>']) assert.throws(()=>compare(bad,'1.000000'),/RSS duration/);
  for(const bad of [undefined,'N/A','-3','0','1e3',1]) assert.throws(()=>compare('45',bad),/FFprobe/);
  assert.throws(()=>compare('45','45','-1'),/Allowed difference/);
});
test('podcast duration and enclosure bytes are independent',()=>{
  const check=(rssBytes,size,duration='60')=>run('podcast-episode-duration-readback',{declared:'60',observed:JSON.stringify({format:{duration,size}}),tolerance:'1',rssBytes});
  assert.match(check('100','99'),/Exact match[\s\S]*1 byte smaller/);
  assert.match(check('100','105'),/5 bytes larger/);
  assert.match(check('100','100','62'),/Outside[\s\S]*Byte counts match/);
  assert.doesNotMatch(check(' ',undefined),/Enclosure/);
  for(const bad of [undefined,0,'N/A','0',100,['100'],'1e2'])assert.throws(()=>check('100',bad),/format.size/);
  assert.throws(()=>check('1.1','100'),/RSS enclosure length/);
});
test('podcast duration file validation and example matching share one parser',()=>{
  const t=tools.get('podcast-episode-duration-readback');
  assert.equal(t.normalizeExample('declared','0:12:34'),t.normalizeExample('declared','754'));
  assert.equal(t.normalizeExample('observed','{"format":{"duration":"748.625","filename":"ignored.mp3"}}'),
    t.normalizeExample('observed','{"format":{"duration":"748.625000"}}'));
  assert.throws(()=>t.validateJsonFile('observed','{"format":{"duration":"N/A"}}'),/inconclusive/);
  assert.throws(()=>t.validateJsonFile('observed',JSON.stringify({format:{duration:'10',other:'x'.repeat(64000)}})),/short/);
});
test('Shopify markets opens two-column CSV without losing quoted path commas or physical line numbers',()=>{
  const id='shopify-market-redirect-override-review',tool=tools.get(id);
  const approved='\uFEFF"Redirect from","Redirect to"\r\n"/en-ca/pages/a,b",/en-ca/pages/new\r\n';
  const planned='Redirect from,Redirect to\n\n"/en-ca/pages/a,b",/en-ca/pages/new\n';
  assert.doesNotThrow(()=>tool.validateCsvFile('approved',approved));
  assert.match(run(id,{approved,planned}),/Approved line 2: explicit match on planned line 3/);
  assert.equal(tool.normalizeExample('approved',approved),tool.normalizeExample('approved','/en-ca/pages/a,b\t/en-ca/pages/new'));
  assert.match(run(id,{approved,planned:'Redirect from,Redirect to\n'}),/Missing: 1/);
  for(const malformed of ['from,to\n/a,/b','Redirect to,Redirect from\n/a,/b','Redirect from,Redirect to\n"/a,/b','Redirect from,Redirect to\n/a,/b,/extra','/a\t/b']){
    assert.throws(()=>tool.validateCsvFile('planned',malformed));
  }
});
test('Shopify market overrides identify root-only rows without predicting storefront routing',()=>{
  const id='shopify-market-redirect-override-review';
  assert.match(run(id),/Root only: 1[\s\S]*no explicit override/);
  assert.match(run(id,{planned:''}),/Missing: 3/);
  const approved='\uFEFF/en-ca/pages/p\t/en-ca/pages/next\r\n\r\n/fr-ca/pages/p\t/fr-ca/pages/next';
  const planned='/en-ca/pages/p\t/en-ca/pages/next\n/en-ca/pages/p\t/en-ca/pages/next\n/fr-ca/pages/p\t/fr-ca/pages/other';
  assert.match(run(id,{approved,planned}),/Target differs: 1[\s\S]*Repeated: 1[\s\S]*Approved line 3: explicit target differs/);
  assert.match(run(id,{approved,planned:'/pages/p\t/next\n/en-cax/pages/p\t/next'}),/Root only: 2/);
  assert.throws(()=>run(id,{approved:'/en-cax/pages/p\t/pages/next'}),/below an entered market/);
  assert.throws(()=>run(id,{approved:'/en-ca/pages/p\t/en-ca/pages/p'}),/back to its own/);
  for(const bad of ['https://example.invalid/a','//host/a','/p?x=1','/test/%2e%2E/p','/test#fragment']) {
    assert.throws(()=>run(id,{planned:'/en-ca/p\t'+bad}),/same-store paths/);
  }
});
test('integer NoData avoids coercion of full-width integer and fractional sentinels',()=>{
  const id='gdal-integer-nodata-value-fit';
  assert.match(run(id,{type:'UInt8',value:'2.550e2'}),/Byte \(0 through 255\)[\s\S]*Fits as an integer sample: 255/);
  assert.match(run(id,{type:'Int8',value:'-1.2800e2'}),/Fits as an integer sample: -128/);
  assert.match(run(id,{type:'UInt64',value:'18446744073709551615'}),/18446744073709551615\.[\s\S]*Float64 changes/);
  assert.match(run(id,{type:'UInt64',value:'18446744073709551616'}),/outside the sample range/);
  assert.doesNotMatch(run(id,{type:'Int64',value:'-9223372036854775808'}),/Float64 changes/);
  assert.match(run(id,{type:'Int64',value:'-9223372036854775809'}),/outside the sample range/);
  assert.match(run(id,{type:'Int64',value:'9223372036854775807.000000000001'}),/not a whole number/);
  assert.match(run(id,{value:'1e-10000'}),/not a whole number/);
  assert.match(run(id,{value:'1e+10000'}),/outside the sample range/);
  assert.match(run(id,{value:'NaN'}),/NaN is not an integer/);
  assert.match(run(id,{value:'unset'}),/No NoData value requested/);
  assert.throws(()=>run(id,{type:'__proto__',value:'0'}),/Choose/);
});
test('inverse GDAL lookup floors exact ratios and keeps outer edges outside',()=>{
  const id='gdal-map-point-containing-pixel';
  assert.match(run(id,{xy:'2100,600'}),/200, 0 \(outside raster/);
  assert.match(run(id,{xy:'400,-800'}),/0, 100 \(outside raster/);
  assert.match(run(id,{xy:'99.9,199.98'}),/-0.01, 0[\s\S]*-1, 0 \(outside raster/);
  assert.match(run(id,{transform:'[0,3,0,0,0,7]',xy:'1,2'}),/≈0\.333[\s\S]*0, 0 \(inside raster/);
  assert.match(run(id,{transform:'0,1e23,0,0,0,1',xy:'1,2',size:'1,3'}),/≈0, 2[\s\S]*inside raster/);
  assert.match(run(id,{transform:'0,1e23,0,0,0,1',xy:'-1,2',size:'1,3'}),/Floored column, row: -1, 2 \(outside raster/);
  assert.throws(()=>run(id,{transform:'0,1,2,0,2,4'}),/singular/);
});
test('PayPal capture checks fees including partner deductions without treating omitted fees as zero',()=>{
  const id='paypal-capture-net-fee-readback';
  const t=tools.get(id),[a,b,c]=JSON.parse(t.fields[0][2]);
  assert.match(runJson(id,a),/Balanced: 1\. Different: 0/);
  assert.match(runJson(id,b),/calculated net: -0\.01 USD/);
  assert.match(runJson(id,c),/fee is not supplied/);
  c.seller_receivable_breakdown.paypal_fee=null;
  assert.match(runJson(id,c),/fee is null/);
  c.seller_receivable_breakdown.paypal_fee={currency_code:'USD',value:'0.00'};
  assert.match(runJson(id,c),/Balanced: 1/);
  assert.match(runJson(id,[a,a]),/Balanced: 0\. Different: 0\. Not checked: 2/);
  assert.doesNotMatch(runJson(id,[a,a]),/KITDEMO/);
});
test('PayPal capture excludes mixed currency, FX, refunds, malformed money and non-capture envelopes',()=>{
  const id='paypal-capture-net-fee-readback', t=tools.get(id);
  const a=JSON.parse(t.fields[0][2])[0], b=a.seller_receivable_breakdown;
  b.platform_fees[0].amount.currency_code='EUR';
  assert.match(runJson(id,a),/currencies differ/);
  b.exchange_rate=null;
  assert.match(runJson(id,a),/review FX separately/);
  delete b.exchange_rate;
  delete b.platform_fees;
  b.net_amount.value=23.71;
  assert.match(runJson(id,a),/nonnegative decimal string/);
  b.net_amount.value='23.71';
  a.amount.value='25.01';
  assert.match(runJson(id,a),/capture amount and breakdown gross differ/);
  a.status='PARTIALLY_REFUNDED';
  assert.match(runJson(id,a),/only completed captures/);
  assert.throws(()=>runJson(id,{resource:a,event_type:'PAYMENT.CAPTURE.COMPLETED'}),/not orders, refunds or webhook envelopes/);
  assert.throws(()=>runJson(id,Array(101).fill(a)),/1–100/);
});
test('PayPal handoff CSV keeps exception positions and fixed codes, never user-sourced cell content',()=>{
  const t=tools.get('paypal-capture-net-fee-readback'),rows=JSON.parse(t.fields[0][2]);
  rows[1].id='PRIVATE435'; rows[1].custom_id='=private-formula()';
  rows[2].seller_receivable_breakdown.paypal_fee=null;
  assert.equal(t.reviewCsv({data:JSON.stringify(rows)}),
    'record_index,status,issue_code\r\n2,different,net_mismatch\r\n3,unchecked,paypal_fee_null\r\n4,unchecked,capture_pending\r\n');
  assert.equal(t.reviewCsv({data:JSON.stringify(rows[0])}),'record_index,status,issue_code\r\n');
  assert.equal(t.reviewCsv({data:JSON.stringify([rows[0],rows[0]])}),
    'record_index,status,issue_code\r\n1,unchecked,duplicate_capture\r\n2,unchecked,duplicate_capture\r\n');
});
test('TTML media frame offset and clock treat effective rate and full seconds separately',()=>{
  const id='ttml-media-frame-multiplier-readback';
  const result=run(id,{rate:'30',multiplier:'1000\t1001',times:'30f\n00:00:01:00\n\n29.5f'});
  assert.match(result,/30000\/1001 fps/);
  assert.match(result,/Line 1: 1\.001 s.*\+0\.001 s/);
  assert.match(result,/Line 2: 1\.000 s.*0\.000 s/);
  assert.match(result,/Line 4: 0\.984 s/);
  assert.match(run(id,{rate:'25',multiplier:'2 1',times:'100f'}),/2\.000 s.*-2\.000 s/);
});
test('TTML media frame readback refuses legacy multiplier syntax and unsupported clocks',()=>{
  const id='ttml-media-frame-multiplier-readback';
  for(const multiplier of ['1000:1001','0 1','1 0','  ','1 2 3'])
    assert.throws(()=>run(id,{multiplier}),/two positive integers/);
  for(const times of ['00:00:01:24','00:00:01;12','35t','00:00:01:03.1','00:00:60:01','<p>private</p>'])
    assert.throws(()=>run(id,{times}),/Line 1:/);
  assert.throws(()=>run(id,{base:'smpte'}),/requires ttp:timeBase=media/);
});
test('TTML tick rate can be explicit, derived or one without a declared frame rate',()=>{
  const id='ttml-media-tick-cue-readback';
  assert.match(run(id,{tick:'1000',rate:'25',subframe:'4',pairs:'1000t,2500t'}),
    /1000 ticks\/s \(explicit tickRate\)[\s\S]*1\.000 → 2\.500 s; duration 1\.500 s/);
  assert.match(run(id,{rate:'',multiplier:'',subframe:'',pairs:'2t,3.5t'}),
    /1 ticks\/s \(no tickRate or frameRate declared\)[\s\S]*2\.000 → 3\.500 s; duration 1\.500 s/);
  assert.match(run(id,{rate:'25',multiplier:'',subframe:'',pairs:'25t,50t'}),/25 ticks\/s[\s\S]*1\.000 → 2\.000 s/);
});
test('TTML tick intervals are checked before rounding and other metrics are rejected',()=>{
  const id='ttml-media-tick-cue-readback';
  assert.match(run(id,{tick:'10000',pairs:'0t,1t'}),/0\.000 → 0\.000 s; duration 0\.000 s/);
  assert.throws(()=>run(id,{pairs:'20t,20t'}),/end must be greater/);
  assert.throws(()=>run(id,{pairs:'20t,19t'}),/end must be greater/);
  assert.throws(()=>run(id,{pairs:'20f,23t'}),/two nonnegative TTML tick offsets/);
  assert.throws(()=>run(id,{tick:'0'}),/positive integer/);
  assert.throws(()=>run(id,{base:'smpte'}),/requires ttp:timeBase=media/);
});
test('Merchant variant price parity never treats an unavailable checkout or mismatched currency as a pass',()=>{
  const id='merchant-variant-price-parity-readback';
  assert.match(run(id,{feed:'0.30 USD',page:'0.29 USD',checkout:'0.3 USD'}),/Matched: 1 of 2.*\nLanding page: 0.01 USD below/);
  assert.match(run(id,{checkout:''}),/^Matched: 1 of 2\. Differences: 0\. Not checked: 1\./);
  assert.match(run(id,{page:'25 CAD',checkout:'25 USD'}),/Landing page: currency differs/);
  assert.match(run(id,{page:'25.0 USD',checkout:'25 usd'}),/^Matched: 2 of 2\./);
  for(const v of ['25.001 USD','25.00','-1 USD','25,00 USD'])assert.throws(()=>run(id,{checkout:v}),/Checkout item price/);
});
test('Merchant sale window applies documented defaults and distinguishes exact endpoints from the open interior',()=>{
  const id='merchant-sale-price-window-readback',window='2026-12-05/2026-12-05';
  assert.match(run(id,{window,observed:'2026-12-05T00:00Z'}),/defaults.*UTC[\s\S]*exactly on the start boundary/);
  assert.match(run(id,{window,observed:'2026-12-05T23:59+0000'}),/exactly on the end boundary/);
  assert.match(run(id,{window,observed:'2026-12-06T00:00Z'}),/after the configured window/);
  assert.match(run(id,{window,observed:'2026-12-05T07:30+05:30'}),/inside the configured window/);
  assert.match(run(id,{window:''}),/^No effective date window supplied/);
  assert.match(run(id,{window:'2026-12-05T01:00/2026-12-05T23:59Z',observed:'2026-12-05T01:00Z'}),/exactly on the start boundary/);
  assert.throws(()=>run(id,{window:'2026-12-05T08:00-0500/2026-12-05T12:59Z'}),/after timezone conversion/);
  assert.throws(()=>run(id,{window:'2027-02-29/2027-03-01'}),/not a valid calendar date/);
  assert.throws(()=>run(id,{window:'2026-12-05/2026-12-05/2026-12-06'}),/one start\/end/);
  assert.throws(()=>run(id,{window,observed:'2026-12-05T12:00'}),/numeric offset/);
});
test('Merchant ship day compares the same instant in the supplied market offset and does not turn missing evidence into a match',()=>{
  const id='merchant-availability-ship-day-readback';
  assert.match(run(id,{feed:'2026-12-14T18:30Z',offset:'+05:30',shown:'2026-12-15'}),/supplied day matches/);
  assert.match(run(id,{feed:'2026-12-15T00:00+0000',offset:'-05:00',shown:'2026-12-14'}),/supplied day matches/);
  assert.match(run(id,{status:'preorder',feed:'',shown:''}),/^Missing availability_date for preorder/);
  assert.match(run(id,{shown:'missing'}),/page was checked and did not show/);
  assert.match(run(id,{shown:''}),/agreement not checked/);
  assert.match(run(id,{status:'in_stock'}),/No shipping-day comparison/);
  for(const change of [{feed:'2027-02-29'},{feed:'2026-12-15T12:00'},{offset:'+24:00'},{shown:'2027-02-29'},{shown:'Dec 15'},{feed:'0001-01-01'}]){
    assert.throws(()=>run(id,change));
  }
});
test('Merchant identifier flag distinguishes a feed contradiction from missing evidence',()=>{
  const id='merchant-identifier-exists-readback';
  assert.match(run(id,{flag:'',gtin:'',brand:'',mpn:''}),/^Effective flag: yes \(omitted; default\).\nCheck the required fields/);
  assert.match(run(id,{flag:'no',gtin:'',brand:'',mpn:'',assigned:''}),/empty export fields do not establish/);
  assert.match(run(id,{flag:'no',gtin:'',brand:'Private Brand',mpn:'Private MPN'}),/both brand and MPN/);
  assert.doesNotMatch(run(id,{flag:'no',gtin:'',brand:'Private Brand',mpn:'Private MPN'}),/Private/);
  assert.match(run(id,{flag:'no',gtin:'',brand:'Private Brand',mpn:''}),/a lone brand or MPN/);
  assert.match(run(id,{flag:'no',gtin:'',assigned:'yes'}),/assigned identifier verified at source/);
  assert.match(run(id,{flag:'no',gtin:'',assigned:'no'}),/No tested contradiction/);
  assert.throws(()=>run(id,{flag:'0'}),/exported flag/);
  assert.throws(()=>run(id,{assigned:'maybe'}),/source evidence/);
});
test('WebVTT identifier review ignores non-cue blocks and preserves literal identifiers and line numbers',()=>{
  const id='webvtt-cue-identifier-uniqueness-review';
  const source='\uFEFFWEBVTT\r\n\r\nNOTE studio note\r\nprivate-id\r\n\r\nSTYLE\r\n::cue { color: white }\r\n\r\nprivate-id\r\n00:00.000 --> 00:01.000\r\nsecret text\r\n\r\nPRIVATE-id\r\n00:01.000 --> 00:02.000\r\nOther\r\n\r\n00:02.000 --> 00:03.000\r\nUnnamed\r\n\r\nprivate-id\r\n00:03.000 --> 00:04.000\r\nLast\r\n';
  const result=run(id,{source});
  assert.equal(result,'Cues: 4. With identifiers: 3. Repeated occurrences: 1.\nLine 20 repeats the identifier first used at line 9.');
  assert.doesNotMatch(result,/private-id|secret text/i);
  assert.throws(()=>run(id,{source:'WEBVTT\n00:00.000 --> 00:01.000\nCaption'}),/empty line/);
  assert.match(run(id,{source:'WEBVTT\n\nintro\n00:01.000 --> 00:00.000\nCaption\n\nintro\n00:00.000 --> 00:02.000\nCaption'}),/Line 7 repeats the identifier first used at line 3/);
});
test('WebVTT ID export includes all repeats but no private content; local jumps preserve source offsets',()=>{
 const t=tools.get('webvtt-cue-identifier-uniqueness-review');
 const block='秘密🦊\n00:00.000 --> 00:01.000\nPrivate text';
 for(const sep of ['\n','\r\n','\r']){
  const source=('\uFEFFWEBVTT\n\nNOTE metadata\nignored\n\n'+Array(63).fill(block).join('\n\n')).replaceAll('\n',sep);
  const view=t.runWithLocalPositions({source});
  assert.equal(view.text,t.run({source}));
  assert.equal(view.positions.length,120);
  for(const row of view.positions)assert.equal(source.slice(row.from,row.to),'秘密🦊');
  assert.doesNotMatch(JSON.stringify(view),/秘密|Private text/);
  assert.equal(t.reviewCsv({source}),'repeat_line,first_line\r\n'+Array.from({length:62},(_,i)=>(10+4*i)+',6\r\n').join(''));
 }
 assert.equal(t.reviewCsv({source:'WEBVTT\n\n'+block}),'repeat_line,first_line\r\n');
});
test('numbered WebVTT guide and its control are excluded from real runs without masking changed input',()=>{
  const tool=tools.get('webvtt-cue-identifier-uniqueness-review');
  const guide=fs.readFileSync(path.join(__dirname,'../../public/caption-preflight/webvtt-for-html-video.html'),'utf8');
  const section=guide.split('id="separate-numbered-webvtt-exports"')[1];
  const source=section.match(/<pre><code>([\s\S]*?)<\/code><\/pre>/)[1].replaceAll('&gt;','>');
  const control=source.replace('\n1\n00:01.000','\n2\n00:01.000');
  assert.notEqual(source,control);
  for(const [name,sample] of [['repeated',source],['renumbered',control]]){
    const file=`joined-webvtt-${name}-cue-ids.vtt`;
    assert.ok(section.includes(`href="${file}" download`));
    assert.equal(fs.readFileSync(path.join(__dirname,'../../public/caption-preflight',file),'utf8'),sample+'\n');
  }
  for(const sample of [source,control,'\uFEFF'+source.replaceAll('\n','\r\n')+'\r\n']){
    assert.equal(tool.isFictionalRun({source:sample}),true);
  }
  assert.equal(tool.isFictionalRun({source:control.replace('Part B caption','Different caption')}),false);
  assert.equal(tool.isFictionalRun({source:control.replace('00:02.000','00:02.125')}),false);
  assert.match(tool.run({source}),/Line 7 repeats the identifier first used at line 3/);
  assert.match(tool.run({source:control}),/Repeated occurrences: 0/);
});
test('WebVTT time order accepts ties and overlap, and keeps the preceding maximum rather than only the previous cue',()=>{
  const id='webvtt-cue-time-order-review',tool=tools.get(id);
  const fixture=fs.readFileSync(path.join(__dirname,'../../public/caption-preflight/cue-time-order-example.vtt'),'utf8');
  assert.equal(run(id,{source:fixture}),tool.expected);
  assert.equal(fixture.trimEnd(),tool.fields[0][2]);
  assert.equal(tool.reviewCsv({source:fixture}),
    'timing_line,related_timing_line,issue\r\n6,3,start_before_prior_maximum\r\n10,,zero_duration\r\n');
  const source=['WEBVTT','REGION\nid:lower','NOTE private','00:05.000 --> 00:08.000 region:lower\nprivate','00:05.000 --> 00:06.000\nprivate','00:01.000 --> 00:02.000\nprivate','customer-only\n00:03.000 --> 00:02.000\nprivate'].join('\r\n\r\n');
  assert.equal(run(id,{source}),'Cues: 4. Timing findings: 3.\nLine 14: start time is earlier than the preceding maximum at line 8.\nLine 18: end time must be later than start time.\nLine 18: start time is earlier than the preceding maximum at line 8.');
  assert.throws(()=>run(id,{source:'WEBVTT\n\n00:61.000 --> 00:02.000\nprivate'}),/at line 3/);
  assert.equal(tool.reviewCsv({source}),
    'timing_line,related_timing_line,issue\r\n14,8,start_before_prior_maximum\r\n18,,end_before_start\r\n18,8,start_before_prior_maximum\r\n');
  const collision=fs.readFileSync(path.join(__dirname,'../../public/caption-preflight/cue-zero-duration-example.vtt'),'utf8');
  assert.equal(tool.reviewCsv({source:collision}),'timing_line,related_timing_line,issue\r\n8,,zero_duration\r\n');
  assert.equal(tool.isFictionalRun({source:'\uFEFF'+collision.replace(/\n/g,'\r\n')}),true);
  assert.equal(tool.isFictionalRun({source:collision.replace('short','different id')}),false);
  const many='WEBVTT\n\n'+Array(61).fill('00:00.000 --> 00:00.000\nsecret').join('\n\n');
  assert.match(run(id,{source:many}),/Only the first 60 findings are shown/);
  assert.equal(tool.reviewCsv({source:many}).trimEnd().split('\r\n').length,62);
  assert.doesNotMatch(tool.reviewCsv({source:many}),/secret|00:00/);
});
test('WebVTT raw arrow check distinguishes timing, escaped cue text and raw cue text',()=>{
  const id='webvtt-cue-payload-arrow-review',tool=tools.get(id);
  const fixture=name=>fs.readFileSync(path.join(__dirname,'../../public/caption-preflight',name),'utf8');
  const raw=fixture('webvtt-raw-arrow-example.vtt');
  assert.equal(raw.trimEnd(),tool.fields[0][2]);
  assert.equal(run(id,{source:raw}),tool.expected);
  assert.equal(run(id,{source:fixture('webvtt-literal-arrow-example.vtt')}),'Cue blocks scanned: 2. Payload lines with a raw arrow: 0.');
  assert.equal(tool.reviewCsv({source:raw}),'timing_line,payload_line,issue\r\n3,4,raw_arrow_in_payload\r\n');
  const source='\uFEFF'+['WEBVTT','NOTE\r\nnot a cue -->','STYLE\r\n::cue { color: white }','REGION\r\nid:lower','ID-CUSTOMER\r\n00:00.000 --> 00:01.000\r\nsecret --> -->\r\n00:02.000 --> 00:03.000\r\nend'].join('\r\n\r\n');
  assert.equal(tool.reviewCsv({source}),'timing_line,payload_line,issue\r\n13,14,raw_arrow_in_payload\r\n13,15,possible_missing_cue_separator\r\n');
  assert.match(run(id,{source}),/Line 15 .*missing blank separator/);
  const noGap=fixture('webvtt-missing-cue-separator-example.vtt');
  assert.equal(tool.reviewCsv({source:noGap}),'timing_line,payload_line,issue\r\n3,5,possible_missing_cue_separator\r\n');
  assert.match(run(id,{source:noGap.replace('\n00:00:01.000','\n\n00:00:01.000')}),/blocks scanned: 3\. Payload lines with a raw arrow: 0/);
  assert.doesNotMatch(run(id,{source}),/secret|customer/i);
  assert.throws(()=>run(id,{source:'WEBVTT\n\nNOTE no actual cue'}),/No supported cue/);
});
test('WebVTT export check uses cue multiplicity, exact IDs and timing without exposing private text',()=>{
  const id='webvtt-export-cue-preservation-review',tool=tools.get(id);
  const vtt=(...blocks)=>['WEBVTT',...blocks].join('\n\n')+'\n';
  const named=(name,time='00:01.000')=>name+'\n00:00.000 --> '+time+'\nprivate text';
  const anon='00:00.000 --> 00:01.000\nprivate anonymous';
  const input={before:vtt('NOTE studio note\nnot a cue',named('NOTES-private'),named('STYLE-private'),anon,anon),
    after:vtt(named('NOTES-private','00:02.000'),anon,named('REGION-private'))};
  const csv=tool.reviewCsv(input);
  assert.equal(csv,'original_timing_line,export_timing_line,issue\r\n7,4,unique_id_retimed\r\n11,,original_not_matched\r\n17,,original_not_matched\r\n,11,export_not_matched\r\n');
  assert.match(run(id,input),/Original cues: 4\. Export cues: 3\. Exact ID-and-timing matches: 1/);
  assert.doesNotMatch(csv+run(id,input),/private|00:00\./);
  const duplicate={before:vtt(named('same'),named('same')),after:vtt(named('same'),named('same','00:02.000'))};
  assert.doesNotMatch(tool.reviewCsv(duplicate),/retimed/);
  assert.match(run(id,{before:vtt(named('x')),after:'WEBVTT\n'}),/Export cues: 0/);
  assert.match(run(id,{before:'WEBVTT\n',after:'WEBVTT\n'}),/Nothing to compare/);
  assert.throws(()=>run(id,{after:'WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00.000,MPEGTS:0\n\n'}),/Export.*Normalize/);
});
test('WebVTT export check warns independently of matching cues and the text comparison option',()=>{
  const id='webvtt-export-cue-preservation-review',tool=tools.get(id);
  const fixed=fs.readFileSync(path.join(__dirname,'../../public/caption-preflight/webvtt-literal-arrow-example.vtt'),'utf8');
  const raw=fixed.replace('--&gt;','-->');
  const sameTrack={before:raw,after:raw};
  assert.match(run(id,sameTrack),/matches: 2\. Findings: 0\.\nSeparate playback warning: .*\(original: 1; export: 1\)/);
  assert.match(run(id,{before:fixed,after:raw,payload:'yes'}),/Findings: 1\.\nSeparate playback warning: .*\(original: 0; export: 1\)/);
  assert.doesNotMatch(run(id,{before:raw,after:fixed}),/a &lt;|R&amp;D|Tail/);
  assert.doesNotMatch(run(id,{before:fixed,after:fixed}),/warning/i);
  assert.equal(tool.reviewCsv(sameTrack),'original_timing_line,export_timing_line,issue\r\n');
});
test('WebVTT optional text comparison retains exact matches before pairing changed contents',()=>{
  const id='webvtt-export-cue-preservation-review',tool=tools.get(id);
  const vtt=(...blocks)=>['WEBVTT',...blocks].join('\n\n')+'\n';
  const a='00:00.000 --> 00:01.000\nPrivate <i>one</i>';
  const b='00:00.000 --> 00:01.000\nPrivate two';
  const edited='00:00.000 --> 00:01.000\nPrivate <b>one</b>';
  const idBefore='private-id\n00:01.000 --> 00:02.000\nOriginal phrase';
  const idAfter='private-id\n00:01.000 --> 00:03.000\nEdited phrase';
  const base={before:vtt(a,b,idBefore),after:vtt(b,edited,idAfter)};
  assert.equal(tool.reviewCsv({...base,payload:'no'}),'original_timing_line,export_timing_line,issue\r\n10,10,unique_id_retimed\r\n');
  const enabled={...base,payload:'yes'};
  assert.equal(tool.reviewCsv(enabled),'original_timing_line,export_timing_line,issue\r\n3,6,cue_payload_changed\r\n10,10,unique_id_retimed_payload_changed\r\n');
  assert.doesNotMatch(run(id,enabled)+tool.reviewCsv(enabled),/private|Original phrase|Edited phrase|00:0|<b>/i);
  assert.match(run(id,{before:vtt(a,b).replace(/\n/g,'\r\n'),after:vtt(b,a),payload:'yes'}),/Findings: 0/);
  assert.throws(()=>run(id,{payload:'other'}),/Choose whether/);
});
test('WebVTT settings validate exact percentage boundaries and distinguish invalid values from region overrides',()=>{
  const id='webvtt-cue-layout-setting-review';
  assert.match(run(id,{settings:'position:100.0000%,line-right size:000.5% align:start line:-1,end'}),/Findings: 0/);
  assert.match(run(id,{settings:'region:lower line:101% position:100.0000000000000000001%'}),/Findings: 2\.$|Findings: 2\.\n/);
  assert.doesNotMatch(run(id,{settings:'region:lower line:101%'}),/suppressed/);
  assert.match(run(id,{settings:'region:lower position:55%,line-left'}),/Findings: 0/);
  assert.match(run(id,{settings:'region:lower vertical:rl size:40%'}),/suppressed by valid vertical, size/);
  assert.throws(()=>run(id,{settings:'00:00.000 --> 00:01.000 position:70%'}),/after the end timestamp/);
});
test('Shopify launch readback accepts the actual worksheet and cannot turn a wrong destination into a pass',()=>{
  const id='shopify-redirect-launch-evidence-review';
  const file=fs.readFileSync(path.join(__dirname,'../../public/redirect-desk/launch-verification-worked-example.csv'),'utf8');
  assert.match(run(id,{csv:file}),/consistent URL\/status evidence: 1.*\nRecord 3: observed destination differs/);
  const template=fs.readFileSync(path.join(__dirname,'../../public/redirect-desk/launch-verification-worksheet.csv'),'utf8');
  assert.match(run(id,{csv:template}),/Needs review: 2/);
  const [header,row]=file.trim().split('\n');
  assert.match(run(id,{csv:'\uFEFF'+header+'\r\n'+row.replace('Illustration only: Approved product page loaded.','"quoted, ""note""\r\nwith new line"')}),/evidence: 1/);
  assert.match(run(id,{csv:header+'\n'+row.replace('301 then final 200','304 then final 200')}),/do not show a redirect/);
  assert.match(run(id,{csv:header+'\n'+row.replace(',PASS,',',FAIL,')}),/keep the human decision/);
  assert.throws(()=>run(id,{csv:header+'\n"unclosed'}),/Invalid CSV quoting on record 2/);
});
test('Shopify launch readback checks a shared query separately from passing path variants',()=>{
  const id='shopify-redirect-launch-evidence-review';
  const csv=fs.readFileSync(path.join(__dirname,'../../public/redirect-desk/launch-verification-share-link-example.csv'),'utf8');
  const result=run(id,{csv});
  assert.match(result,/Records: 3\. PASS with consistent URL\/status evidence: 2\. Needs review: 1\./);
  assert.match(result,/Record 4: observed destination differs from approval/);
  assert.doesNotMatch(result,/old-store|units=in/);
});
test('Shopify launch permanent-first policy, full redacted export and shared demo identity',()=>{
  const tool=tools.get('shopify-redirect-launch-evidence-review');
  const file=fs.readFileSync(path.join(__dirname,'../../public/redirect-desk/launch-verification-worked-example.csv'),'utf8');
  assert.equal(tool.normalizeExample('csv',file),tool.normalizeExample('csv',tool.fields[0][2]));
  const [header,row]=file.trim().split('\n');
  const csv=header+'\n'+row.replace('301 then final 200','302 then final 200').replace('old-rug','private-sku');
  assert.match(tool.run({csv}),/evidence: 1.*Needs review: 0/);
  assert.match(tool.run({csv,policy:'permanent'}),/first response is not a permanent redirect.*PASS needs review/);
  assert.match(tool.run({csv:csv.replace('302 then','308 then'),policy:'permanent'}),/evidence: 1/);
  assert.throws(()=>tool.run({csv,policy:'invented'}),/expected first-hop policy/);
  const input={csv:header+'\n'+Array(65).fill(csv.split('\n')[1]).join('\n'),policy:'permanent'};
  assert.match(tool.run(input),/Needs review: 65.*\n[\s\S]*Only the first 60/);
  assert.doesNotMatch(tool.run(input),/Record 66:/);
  const [h,...issues]=tool.reviewCsv(input).trimEnd().split('\r\n');
  assert.equal(h,'worksheet_record,finding,contradicts_pass');
  assert.equal(issues.length,65);
  assert.equal(issues.at(-1),'66,first_hop_not_permanent,yes');
  assert.doesNotMatch(issues.join('\n'),/private-sku|https|2026-/);
});
test('Shopify launch separates a lost approved variant selector from a human variant failure',()=>{
  const tool=tools.get('shopify-redirect-launch-evidence-review');
  const destination='https://new-store.invalid/products/shelf?variant=602';
  const source='https://old-store.invalid/old-shelf';
  const csv=[tool.inputCsvHeader,
    [source,destination,'301 then final 200',destination.split('?')[0],'PASS','',''].join(','),
    [source,destination,'301 then final 200',destination,'FAIL','','Initial selection was 30 cm instead of 60 cm'].join(',')
  ].join('\n');
  assert.equal(tool.reviewCsv({csv}),[
    'worksheet_record,finding,contradicts_pass',
    '2,final_url_mismatch,yes',
    '3,human_decision_open,no',''
  ].join('\r\n'));
  assert.doesNotMatch(tool.reviewCsv({csv}),/variant=602|30 cm/);
});
test('Recorded language can contradict a PASS even with identical URLs and HTTP 301 then 200',()=>{
  const tool=tools.get('shopify-redirect-launch-evidence-review');
  const [header,valid]=tool.fields[0][2].split('\n');
  const rows=[header+',approved_language,observed_language',valid+',de,en',valid+',fr-CA,FR-ca',
    valid+',de,',valid+',,en',valid+',en,English text',valid+',,',valid+',en-US,en'];
  const csv=rows.join('\r\n');
  assert.match(tool.run({csv}),/evidence: 2.*Needs review: 5.*\nRecorded page language was compared on 6 row/);
  const expected=['worksheet_record,finding,contradicts_pass','2,locale_mismatch,yes','4,locale_evidence_incomplete,yes',
    '5,locale_evidence_incomplete,yes','6,locale_evidence_invalid,yes','8,locale_mismatch,yes',''].join('\r\n');
  assert.equal(tool.reviewCsv({csv}),expected);
  const withTrace=rows.map((row,i)=>(i?'old,pair,':'old_path_from_file,approved_target_from_file,')+row).join('\n');
  assert.equal(tool.reviewCsv({csv:withTrace}),expected);
  assert.throws(()=>tool.run({csv:[header+',approved_language',valid+',en'].join('\n')}),/append approved_language and observed_language together/);
  assert.throws(()=>tool.run({csv:[rows[0],valid+',en'].join('\n')}),/Record 2 must have 9 columns/);
  assert.doesNotMatch(expected,/https|fr-CA|English text|en-US/);
});
test('Shopify launch can reject stale or missing retest evidence without sharing timestamps',()=>{
  const tool=tools.get('shopify-redirect-launch-evidence-review');
  const [header,row]=tool.fields[0][2].split('\n');
  const at='2026-01-15T14:30:00Z',testDate='2026-01-15T14:31:00Z';
  const csv=[header,row,row.replace(at,''),row.replace(at,'2026-02-29T14:31:00Z'),row.replace(at,testDate)].join('\n');
  assert.match(tool.run({csv}),/evidence: 4.*Needs review: 0/);
  assert.match(tool.run({csv,cutoff:testDate}),/retest-time evidence: 1.*Needs review: 3/);
  assert.equal(tool.reviewCsv({csv,cutoff:testDate}),['worksheet_record,finding,contradicts_pass',
    '2,checked_before_cutoff,yes','3,checked_time_missing,yes','4,checked_time_invalid,yes',''].join('\r\n'));
  assert.throws(()=>tool.run({csv,cutoff:'2026-02-29T00:00:00Z'}),/valid retest cutoff/);
  assert.throws(()=>tool.run({csv,cutoff:'2026-01-15T14:31:00+00:00'}),/valid retest cutoff/);
});
test('Captured redirect hops distinguish a missing record from a mismatching next URL',()=>{
  const id='http-redirect-captured-hop-linkage-review',a={url:'https://test.example/x/a',status:302,location:'../b?q=1#part'},b={url:'https://test.example/b?q=1',status:404};
  assert.match(runJson(id,[a,b]),/Worksheet status text: 302 then final 404/);
  assert.match(runJson(id,[a]),/next request was not captured/);
  const mismatch=runJson(id,[a,{...b,url:'https://test.example/b?q=2'}]);
  assert.match(mismatch,/next request differs/);
  assert.doesNotMatch(mismatch,/https:\/\//);
  assert.match(runJson(id,[{...a,location:'file:///tmp/test'}]),/does not resolve/);
  assert.match(runJson(id,[{...a,status:304},b]),/non-redirect response/);
});
test('Published redirect return example distinguishes observation from intent',()=>{
  const guide=fs.readFileSync(path.join(__dirname,'../../public/redirect-desk/signoff-invite.html'),'utf8');
  const capture=JSON.parse(guide.match(/<pre id="captured-return-example"[^>]*><code>([\s\S]*?)<\/code>/)[1]);
  const id='http-redirect-captured-hop-linkage-review';
  const full=runJson(id,capture),partial=runJson(id,capture.slice(0,-1));
  assert.match(full,/next request 3 returns to an earlier request URL \(request 1\)/);
  assert.match(partial,/next request was not captured; Location points back to request 1/);
  assert.doesNotMatch(full+partial,/https:\/\//);
});
test('Published ambiguous deposit exercise keeps two candidates under one open exception',()=>{
  const fixture=fs.readFileSync(path.join(__dirname,'../../public/receipt-gap-review/fictional-ambiguous-deposit-handoff.csv'),'utf8');
  const rows=fixture.trimEnd().split(/\r?\n/).slice(1).map(row=>row.split(','));
  assert.equal(rows.length,2);
  assert.deepEqual(rows.map(row=>row.slice(0,8)),[
    ['DEPOSIT-01','24','USD','84.10','open_unconfirmed','A','12 and 13','84.10'],
    ['DEPOSIT-01','24','USD','84.10','open_unconfirmed','B','17 and 18','84.10'],
  ]);
});
test('Feed checks distinguish missing elements, a missing archive target, and a pagination loop',()=>{
  assert.match(runJson('atom-entry-author-fallback',{entry:0,source:0,feed:1}),/feed \(1\)/);
  assert.match(runJson('atom-entry-alternate-link-fallback',{content:0,rels:['self','related']}),/at least one/);
  assert.match(runJson('atom-entry-alternate-link-fallback',{content:0,rels:['http://www.iana.org/assignments/relation/alternate']}),/alternate link found/);
  assert.match(runJson('atom-entry-summary-trigger',{hasSrc:false,inlineBase64:true,summary:0}),/required but absent/);
  assert.match(runJson('rss-item-title-description-coverage',[{title:false,description:true}]),/No findings/);
  assert.throws(()=>runJson('rss-skip-window-utc-readback',{instant:'2026-02-29T01:00:00Z',days:[],hours:[]}),/Invalid UTC/);
  const start='https://example.test/feed',next='https://example.test/archive';
  assert.match(runJson('atom-archive-previous-chain-review',{start,pages:[{url:start,previous:'/archive'}]}),/not in inventory/);
  const atomStart='https://news.example/current/index.atom', atomPast='https://news.example/past/nov.atom';
  const atomPages=[{url:atomStart,previous:'nov.atom'},{url:atomPast,previous:null}];
  const runAtom=pages=>runJson('atom-archive-previous-chain-review',{start:atomStart,pages});
  assert.equal(runAtom(atomPages),'URL not in inventory after 1 supplied page(s): https://news.example/current/nov.atom');
  const based={...atomPages[0],base:'https://news.example/past/'};
  assert.match(runAtom([based,atomPages[1]]),/has 2 supplied page\(s\) and stops/);
  assert.equal(runAtom([based,{...atomPages[1],previous:atomStart+'#entry'}]),'Archive loop after 2 supplied page(s): '+atomStart);
  assert.throws(()=>runAtom([{...based,base:'/past/'},atomPages[1]]),/Invalid URL/);
  assert.match(runJson('json-feed-pagination-next-url-loop',{start,pages:[{url:start,next_url:next},{url:next,next_url:start+'#entry'}]}),/Loop after 2/);
  assert.match(runJson('json-feed-pagination-next-url-loop',{start,pages:[{url:start,feed:{next_url:next,items:[]}}]}),/Missing supplied page/);
  assert.match(runJson('json-feed-pagination-next-url-loop',{start,pages:[{url:start,feed:{next_url:next}},{url:next,feed:{items:[]}}]}),/stops after 2/);
  assert.throws(()=>runJson('json-feed-pagination-next-url-loop',{start,pages:[{url:start,feed:{},next_url:next}]}),/not both/);
  assert.match(runJson('json-feed-item-body-coverage',{items:[{content_text:6,content_html:'<p>hello</p>'}]}),/content_text must be a string/);
});
test('JSON Feed author migration reports scope-local differences and excludes unrelated profile metadata',()=>{
  const id='json-feed-author-migration-field-review',author={name:'Édition',url:'https://publisher.example/desk'};
  assert.match(runJson(id,{author,authors:[{url:author.url,name:author.name,_local:'ignored'}],items:[{id:'one'}]}),/No findings/);
  assert.match(runJson(id,{authors:[author],items:[{author:{name:'Different item author'}}]}),/Item 1: legacy author only/);
  assert.match(runJson(id,{author,authors:[]}),/present but empty/);
  assert.throws(()=>runJson(id,{author:{_local:true}}),/Each author needs/);
});
test('PNG offsets and CRC apply to complete records, including independent zlib checksums',()=>{
  const {crc32}=require('node:zlib'),payload=Buffer.from('tEXtLabel\x00proof','ascii'),start=Buffer.alloc(4),end=Buffer.alloc(4);
  start.writeUInt32BE(payload.length-4);
  // IEEE CRC-32 of the complete type and tEXt payload, via the platform implementation.
  end.writeUInt32BE(crc32(payload));
  const chunk=Buffer.concat([start,payload,end]),hex=chunk.toString('hex');
  assert.match(run('png-single-chunk-crc32-readback',{data:hex}),/Match\.$/);
  chunk[8]^=1;
  assert.match(run('png-single-chunk-crc32-readback',{data:chunk.toString('hex')}),/Mismatch\.$/);
  assert.match(run('png-chunk-byte-span-walk',{data:'89504e470d0a1a0a'+hex}),/tEXt: \[8, 31\)/);
  assert.throws(()=>run('png-chunk-byte-span-walk',{data:'89504e470d0a1a0a'+hex.slice(0,-4)}),/crosses supplied/);
});
test('PNG Adam7 pass pixel counts add up across small edge dimensions',()=>{
  for(let width=1;width<=13;width++)for(let height=1;height<=11;height++){
    const bounds=runJson('png-adam7-pass-coverage-review',{width,height,type:0,bits:8});
    const pixels=Array.from(bounds.matchAll(/: (\d+)x(\d+),/g),m=>Number(m[1])*Number(m[2])).reduce((a,b)=>a+b,0);
    assert.equal(pixels,width*height);
  }
  assert.match(runJson('png-filtered-scanline-byte-reconstruction',{filter:4,bpp:1,row:[10,15,2],previous:[8,24,32]}),/18, 39, 41/);
  assert.match(runJson('png-trns-payload-shape-review',{type:6,bits:8,length:1}),/forbidden/);
  assert.match(runJson('apng-animation-control-frame-count-review',{numFrames:1,frameControlCount:1}),/Match/);
});
test('Web manifest URL processing follows published ID examples and scope-prefix edge cases',()=>{
  const start='https://example.com/my-app/start';
  for(const [id,expected] of [
    ['foo#heading','https://example.com/foo'],['foo?x=y','https://example.com/foo?x=y'],
    ['https://anothersite.com/foo',start],['/café','https://example.com/caf%C3%A9'],
    ['😀','https://example.com/%F0%9F%98%80']
  ])assert.ok(runJson('web-manifest-install-id-migration',{old:{start},new:{start,id}}).split('\n')[1]==='New: '+expected);
  assert.match(runJson('web-manifest-effective-scope-preview',{manifest:'https://example.com/static/app',start:'https://example.com/app/index',scope:'/app/?q=1#id'}),/https:\/\/example.com\/app\/\.$/);
  assert.match(runJson('web-manifest-navigation-prefix-boundary',{scope:'https://example.com/app/',targets:['/apple','/app','/app/one?x=1']}),/apple: out of scope.*\n.*\/app: out of scope.*\n.*one\?x=1: in scope/);
  assert.match(runJson('web-manifest-icon-purpose-token-review',{purpose:'ANY BOGUS'}),/ignored/);
  assert.match(runJson('web-manifest-maskable-artwork-bounds',{width:100,height:200,left:26,top:68,right:74,bottom:132}),/fits/);
});
test('saved Web Manifest preserves icon positions and reports only purpose evidence',()=>{
 const t=tools.get('web-manifest-icon-purpose-token-review');
 const data=JSON.stringify({name:'private app',icons:[{src:'/secret.png'},{purpose:'maskable\tany\nmaskable SECRET'},
  {purpose:'MASKABLE'},{purpose:null},null,{purpose:'any\u00a0maskable'}, {purpose:''}],
  shortcuts:[{icons:[{purpose:'any'}]}]});
 assert.match(t.run({data}),/Top-level icons: 7\nExplicit recognized purposes: 1\nDefault any: 2\nRejected by purpose step: 3\nNot icon objects: 1/);
 assert.equal(t.reviewCsv({data}),'position,purpose_status,processed_purposes\r\n1,default_any,any\r\n2,retained,maskable any\r\n3,no_recognized_purpose,\r\n4,default_any,any\r\n5,not_icon_object,\r\n6,no_recognized_purpose,\r\n7,no_recognized_purpose,\r\n');
 assert.match(t.run({data:'{"icons":[]}'}),/^Top-level icons: 0\n/);
 assert.throws(()=>t.validateJsonFile('data','{"icons":null}'),/JSON array/);
 assert.throws(()=>t.validateJsonFile('data','{"name":"No icons declared"}'),/does not declare a top-level icons array/);
 assert.doesNotThrow(()=>t.validateJsonFile('data','{"icons":[]}'));
 assert.throws(()=>t.validateJsonFile('data',JSON.stringify({icons:Array(501).fill({})})),/up to 500/);
 assert.equal(t.reviewCsv({data:'{"purpose":"monochrome"}'}),'position,purpose_status,processed_purposes\r\n1,retained,monochrome\r\n');
 const many=JSON.stringify({icons:Array(61).fill({purpose:''})});
 assert.match(t.run({data:many}),/Only the first 60 rows are shown/);
 assert.match(t.reviewCsv({data:many}),/\r\n61,no_recognized_purpose,\r\n$/);
});
test('HTTP conditions, cache keys, and byte ranges preserve important distinctions',()=>{
  assert.match(runJson('http-accept-encoding-eligibility-review',{acceptEncoding:'*;q=0, gzip;q=0.123',codings:['gzip','identity']}),/gzip: acceptable \(q=0.123\).*\nidentity: not acceptable/);
  assert.match(runJson('http-vary-request-field-cache-review',{vary:'X-Key',old:{},new:{'x-key':['']}}),/Not an exact/);
  assert.match(runJson('http-entity-tag-precondition-order',{method:'GET',exists:true,tag:'"a,b"',ifNoneMatch:'"z", W/"a,b"'}),/304/);
  assert.match(runJson('http-entity-tag-precondition-order',{method:'PUT',exists:true,tag:'W/"tag"',ifMatch:'"tag"'}),/412/);
  assert.match(runJson('http-byte-range-request-selection-preview',{range:'bytes=99999999999999999-',length:'100000000000000000'}),/Selected 1 byte/);
  assert.match(runJson('http-byte-range-request-selection-preview',{range:'bytes=-99',length:'3'}),/0-2/);
  assert.throws(()=>runJson('http-disposition-utf8-filename-precedence',{filenameStar:"UTF-8''%C0%AF"}),/Invalid UTF-8/);
  assert.match(runJson('http-head-counterpart-length-review',{headLength:null,getContentOctets:'20'}),/omitted/);
});
test('Protobuf tags and field spans accept groups but reject mismatches and integer overflow',()=>{
  const a='protobuf-wire-field-key-readback',b='protobuf-wire-message-field-span-review';
  assert.match(run(a,{data:'FA FF FF FF 0F'}),/Field number: 536870911. Wire type: 2/);
  assert.throws(()=>run(a,{data:'00'}),/invalid field number/);
  assert.match(run(b,{data:'0B 10 01 0C 15 00 01 02 03'}),/Field 1 \(start group\): \[0, 4\)./);
  assert.throws(()=>run(b,{data:'0B 14'}),/mismatched end group/);
  assert.throws(()=>run(b,{data:'08 FF FF FF FF FF FF FF FF FF 02'}),/exceeds uint64/);
});
test('Protobuf packed and oneof checks use provided wire types and occurrence order',()=>{
  const a='protobuf-packed-scalar-payload-readback',b='protobuf-oneof-wire-order-readback';
  assert.match(run(a,{data:'01 02 03 04',kind:'fixed32'}),/67305985/);
  assert.throws(()=>run(a,{data:'80 80 80 80 10',kind:'uint32'}),/exceeds 32 wire bits/);
  assert.match(run(b,{data:'1A 02 08 01 10 03',fields:'1,2'}),/Matching occurrences: 1.*\nLast matched member: field 2/);
});
test('Protobuf Timestamp and Duration preserve exact fractional JSON formatting',()=>{
  const t='protobuf-timestamp-seconds-nanos-readback',d='protobuf-duration-sign-protojson-review';
  assert.match(run(t,{seconds:'-62135596800',nanos:'0'}),/"0001-01-01T00:00:00Z"/);
  assert.match(run(t,{seconds:'253402300799',nanos:'999999999'}),/"9999-12-31T23:59:59.999999999Z"/);
  assert.match(run(d,{seconds:'3',nanos:'1000000'}),/"3.001s"/);
  assert.throws(()=>run(d,{seconds:'-1',nanos:'1'}),/matching signs/);
  assert.match(run('protobuf-field-mask-json-path-preview',{paths:'photo_i_d,v2.display_name'}),/"photoID,v2.displayName"/);
  assert.throws(()=>run('protobuf-field-mask-json-path-preview',{paths:'foo_2'}),/round-trippable/);
});
test('Buf FieldMask controls match the public examples and locate a bad segment',()=>{
  const id='protobuf-field-mask-json-path-preview';
  assert.equal(run(id,{paths:'display_name, billing_address.postal_code'}),'Paths: 2.\nProtoJSON string: "displayName,billingAddress.postalCode"');
  assert.throws(()=>run(id,{paths:'display_name,billing_address.route_2'}),/Path 2, segment 2:.*round-trippable/);
  assert.throws(()=>run(id,{paths:'http__route'}),/Path 1, segment 1:/);
  assert.throws(()=>run(id,{paths:'display_name,'}),/Path 2, segment 1:/);
  assert.match(run(id,{paths:'route_v2'}),/"routeV2"/);
});
test('gRPC message framing rejects truncated payloads, nonstandard flags and incomplete prefixes',()=>{
  const t='grpc-message-length-prefix-boundary-review';
  assert.match(run(t,{data:'00 00 00 00 00'}),/payload \[5, 5\), 0 bytes/);
  assert.throws(()=>run(t,{data:'80 00 00 00 00'}),/invalid standard gRPC compression flag/);
  assert.throws(()=>run(t,{data:'00 00 00 00 05 AA'}),/truncated declared payload/);
  assert.throws(()=>run(t,{data:'00 00 00 00'}),/truncated gRPC prefix/);
});
test('gRPC split binary metadata and timeout calculations enforce independent grammar',()=>{
  const a='grpc-binary-metadata-joined-value-readback',b='grpc-timeout-header-unit-readback';
  assert.match(run(a,{data:'Zg==,Zm8,Zm9v'}),/1 bytes; hex 66.\n2: 2 bytes; hex 66 6F.\n3: 3 bytes; hex 66 6F 6F/);
  assert.throws(()=>run(a,{data:'Zh=='}),/unused Base64 tail bits/);
  assert.throws(()=>run(a,{data:'Zg='}),/padding/);
  assert.match(run(b,{value:'1M'}),/Seconds: 60/);
  assert.match(run(b,{value:'1m'}),/Seconds: 0.001/);
  assert.throws(()=>run(b,{value:'100000000n'}),/8 digits/);
});
test('CBOR exact integer and string boundaries reject extra data and retain BOM code points',()=>{
  const i='cbor-integer-argument-width-readback',s='cbor-definite-string-payload-readback';
  for(const [data,hex] of [['38 17','37'],['39 00 18','38 18'],['18 00','00'],['19 00 FF','18 FF'],['1A 00 00 01 00','19 01 00'],['3B 00 00 00 00 FF FF FF FF','3A FF FF FF FF'],['1B FF FF FF FF FF FF FF FF','1B FF FF FF FF FF FF FF FF']]){
    assert.ok(run(i,{data}).includes('Preferred hex: '+hex+'.'));
    assert.ok(run(i,{data:hex}).endsWith('Bytes saved: 0.'));
  }
  assert.match(run(i,{data:'3B FF FF FF FF FF FF FF FF'}),/Integer: -18446744073709551616/);
  assert.throws(()=>run(i,{data:'01 02'}),/Byte 1: extra bytes/);
  assert.match(run(s,{data:'63 EF BB BF'}),/Preview: "\uFEFF"/);
  assert.throws(()=>run(s,{data:'61 C3'}),/invalid UTF-8/);
});
test('CBOR sequence walk separates missing break, map key-value pairs and wrong chunk types',()=>{
  const s='cbor-sequence-item-boundary-review',k='cbor-indefinite-string-chunk-readback';
  assert.match(run(s,{data:'9F 01 FF BF 01 02 FF'}),/2: \[3, 7\) map/);
  assert.throws(()=>run(s,{data:'BF 01 FF'}),/Byte 2: unexpected break/);
  assert.throws(()=>run(s,{data:'9F 01'}),/missing container break/);
  assert.throws(()=>run(k,{data:'7F 41 61 FF'}),/wrong or indefinite string chunk type/);
  assert.throws(()=>run(k,{data:'7F 61 C3 61 A9 FF'}),/invalid UTF-8/);
});
test('CBOR text chunk errors identify sequence starts, not the first byte of a valid prefix',()=>{
  const id='cbor-indefinite-string-chunk-readback',check=data=>run(id,{data});
  assert.throws(()=>check('7F 61 C3 61 A9 FF'),/Byte 2: invalid UTF-8.*Chunk 1 payload \[2, 3\)/);
  assert.throws(()=>check('7F 60 64 41 C3 A9 E2 FF'),/Byte 6: invalid UTF-8.*Chunk 2 payload \[3, 7\)/);
  assert.throws(()=>check('7F 66 EF BB BF E2 28 A1 FF'),/Byte 5: invalid UTF-8/);
  assert.throws(()=>check('7F 67 F0 9F 98 80 ED A0 80 FF'),/Byte 6: invalid UTF-8/);
  assert.match(check('7F 62 C3 A9 FF'),/1 text string chunk\. Payload total: 2 bytes. Break at 4/);
  assert.match(check('5F 41 C3 41 A9 FF'),/2 byte string chunks/);
  assert.equal(tools.get(id).isFictionalRun({data:'7f62c3a9ff'}),true);
  assert.equal(tools.get(id).isFictionalRun({data:'7f6141ff'}),false);
});
test('CBOR deterministic byte sort differs from length-first and duplicate comparison',()=>{
  const p='cbor-deterministic-map-key-byte-order-review',d='cbor-map-simple-key-duplicate-review';
  assert.match(run(p,{data:'A2 18 64 00 20 00'}),/Non-increasing neighbors: 0/);
  assert.match(run(d,{data:'A3 61 61 00 7F 61 61 FF 00 F9 00 00 00'}),/Duplicate simple keys: 1. Skipped: 1/);
});
test('CBOR float widths retain signed zero, subnormals and exact IEEE boundaries',()=>{
  const p='cbor-float-shortest-lossless-width-review';
  assert.match(run(p,{data:'FB 80 00 00 00 00 00 00 00'}),/Value: -0.*\nObserved: 64 bits. Shortest numeric width: 16/);
  assert.match(run(p,{data:'FA 33 00 00 00'}),/Shortest numeric width: 32/);
  assert.match(run(p,{data:'F9 00 01'}),/Shortest numeric width: 16/);
  assert.match(run(p,{data:'FB 3F F0 00 00 00 00 00 01'}),/Shortest numeric width: 64/);
  assert.match(run(p,{data:'F9 7E 00'}),/NaN payload and sign are not compared/);
});
test('CBOR bignum portability and tag 24 single-item contracts do not conflate simple codes',()=>{
  const a='cbor-bignum-tag-value-readback',b='cbor-tag24-embedded-item-boundary-review',s='cbor-simple-value-marker-readback';
  assert.match(run(a,{data:'C2 42 00 FF'}),/Leading zero byte: yes. Untagged integer fits: yes/);
  assert.throws(()=>run(b,{data:'D8 18 42 01 02'}),/extra bytes/);
  assert.match(run(s,{data:'F8 FF'}),/Simple code: 255/);
  assert.throws(()=>run(s,{data:'F8 1F'}),/invalid two-byte simple value/);
});
test('YAML 1.2 Core separates version-sensitive values and canonical key equality',()=>{
  const t='yaml-core-plain-scalar-type-readback',k='yaml-core-literal-scalar-key-collision';
  for(const [x,kind] of [['off','str'],['FALSE','bool'],['','null'],['12:30','str'],['.inf','float'],['+01','int'],['0o10','int']])assert.match(run(t,{data:JSON.stringify(x)}),new RegExp('Core tag: !!'+kind));
  assert.match(run(k,{keys:'[["plain","0"],["plain","-0"],["string","0"]]'}),/!!int "0": rows 1, 2/);
});
test('Flat YAML checks preserve source lines without loading values or ignoring nested keys',()=>{
 const check=keys=>run('yaml-core-literal-scalar-key-collision',{keys});
 assert.equal(check('port: 80\r\n# second setting\r\nport: 81\r\n0xB: first\r\n11: second\r\n"11": text'),
  'Key rows: 5. Collision groups: 2.\n!!str "port": lines 1, 3.\n!!int "11": lines 4, 5.');
 assert.match(check("a: 'x: y' # note\n\n'a': 2"),/lines 1, 3/);
 assert.match(check('~:\nNULL: # comment'),/!!null "null"/);
 for(const input of ['x:\n  a: value','k: [a,b]','---\nx: 1','a: &anchor value','x: 1\nx: *a','k: |','a:1','a: b:c','a: "unterminated','1.5: a','x: 1\n- item','a: 1\n'.repeat(1001)])
  assert.throws(()=>check(input));
});
test('Markdown frontmatter keeps physical lines, ignores prose and rejects unsupported lists',()=>{
 const check=keys=>run('yaml-core-literal-scalar-key-collision',{keys});
 assert.equal(check('\uFEFF---\r\ntags:\r\n  - draft\r\n# comment\r\n\r\n"tags":\r\n  - review\r\n---\r\ntags: prose\r\n---'),'Key rows: 2. Collision groups: 1.\n!!str "tags": lines 2, 6.');
 assert.equal(check('---\ntags:\n  - draft\n  - review\nstatus: open\n---\ntags: prose'),'Key rows: 2. Collision groups: 0.');
 for(const s of ['  - stray','x: open\n  - draft','x:\n  - name: one','x:\n  - [a,b]','x:\n  key: value','x: [draft, review]'])
  assert.throws(()=>check('---\n'+s+'\n---'));
 assert.throws(()=>check('---\nx: 1'),/Close the frontmatter/);
 assert.throws(()=>check('tags:\n  - draft'));
});
test('YAML literal tail handling preserves leading empty lines and alias scopes reset',()=>{
  const b='yaml-literal-block-tail-chomping-preview',a='yaml-anchor-alias-document-order-review';
  assert.equal(run(b,{body:JSON.stringify('\n\n')}),'Strip (|-): ""\nClip (|): ""\nKeep (|+): "\\n\\n"');
  assert.match(run(b,{body:JSON.stringify('\nleading')}),/Clip \(\|\): "\\nleading"/);
  assert.match(run(a,{events:'["---","*foo","&foo","---","*foo"]'}),/Document 1, alias event 2 has no preceding[\s\S]*Document 2, alias event 5 has no preceding/);
});
test('TOML dotted keys separate quoted dots and detect ancestor conflicts in sequence',()=>{
  const t='toml-dotted-assignment-collision-review';
  assert.equal(run(t,{keys:'[["a.b"],["a","b"],[""],["a","c"]]'}),'Findings: 0.');
  assert.match(run(t,{keys:'[["a"],["a","b","c"]]'}),/ancestor already holds a value/);
});
test('TOML decimal and prefixed integers are exact at signed 64-bit boundaries',()=>{
  const t='toml-integer-token-base-and-range-review';
  assert.equal(run(t,{literal:'-9_223_372_036_854_775_808'}),'Base: 10. Exact decimal: -9223372036854775808.\nWithin signed 64-bit range: yes.');
  assert.match(run(t,{literal:'0x8000_0000_0000_0000'}),/range: no/);
  for(const x of ['01','0_1','1__1','-0xFF','0b_01'])assert.throws(()=>run(t,{literal:x}),/Not a supported TOML/);
});
test('TOML dates and one-line string escapes preserve original kinds, Unicode scalars and quote semantics',()=>{
  const d='toml-date-time-kind-readback',s='toml-single-line-string-escape-readback';
  assert.match(run(d,{literal:'2000-02-29T23:59:59'}),/local date-time/);
  assert.throws(()=>run(d,{literal:'1900-02-29'}),/Invalid Gregorian/);
  assert.throws(()=>run(d,{literal:'2000-01-01T00:00:00+24:00'}),/out of range/);
  assert.match(run(s,{literal:"'C:\\temp'"}),/C:\\\\temp/);
  assert.match(run(s,{literal:'"\\U0001F600"'}),/"😀"/);
  assert.throws(()=>run(s,{literal:'"\\uD800"'}),/scalar value/);
});
test('TOML array child headers cannot attach to the wrong inventory root',()=>{
  const t='toml-array-table-parent-occurrence-review';
  assert.throws(()=>run(t,{headers:'[["array",["other"]]]'}),/selected root/);
  assert.match(run(t,{headers:'[["array",["products"]],["array",["products"]],["table",["products","one"]]]'}),/root occurrence 2/);
});
test('ODF first MIME payload and manifest distinguish actual length, method and exceptions',()=>{
  const t='odf-first-mimetype-zip-member-readback',m='odf-manifest-member-coverage-review';
  const a=tools.get(t).fields[0][2].split(' ');
  assert.match(run(t,{data:a.slice(0,-1).join(' ')}),/more bytes/);
  a[8]='08';assert.match(run(t,{data:a.join(' ')}),/not stored/);
  const members='["content.xml","mimetype","META-INF/manifest.xml","META-INF/check.xml","Pictures/"]';
  assert.match(run(m,{members,entries:'["/","content.xml","Pictures/"]'}),/Findings: 0/);
  assert.match(run(m,{members,entries:'["/","content.xml","mimetype","META-INF/manifest.xml"]'}),/Findings: 2/);
});
test('ODF root type exact equality and encrypted ZIP metadata are checked independently',()=>{
  const r='odf-root-media-type-agreement-review',e='odf-encrypted-entry-size-metadata-review';
  assert.match(run(r,{stored:'null'}),/requires a mimetype member/);
  assert.match(run(r,{stored:'"application\/vnd.oasis.opendocument.text\n"'.replace(/\n/g,'\\n')}),/not a bare ASCII media type/);
  assert.match(run(e,{entry:'{"method":0,"manifestSize":1000,"zipStored":700,"zipOriginal":700,"ciphertext":700}'}),/Findings: 0/);
  assert.match(run(e,{entry:'{"method":0,"manifestSize":null,"zipStored":1,"zipOriginal":1,"ciphertext":1}'}),/manifest:size must give/);
});
test('ODS repeat readbacks preserve one-based offsets and distinguish declarations from covered slots',()=>{
  const r='ods-repeated-row-position-readback',c='ods-column-run-width-tieout';
  assert.match(run(r,{rows:'[1000000000,null,2]',target:'1000000001'}),/physical row 2, occurrence 1/);
  assert.throws(()=>run(r,{rows:'[0]'}),/Invalid row repetition/);
  assert.match(run(c,{columns:'[6]',cells:'[["cell",null],["covered",5]]'}),/Explicit cell slots: 6 \(5 covered\)/);
});
test('ODS merge coverage and matrix export classification differentiate anchors, duplicates and intersection edges',()=>{
  const g='ods-merged-covered-cell-footprint-review',m='ods-matrix-result-export-boundary-review';
  assert.match(run(g,{anchor:'1,1',shape:'1,2',slots:'[[1,1],[1,2],[1,2]]'}),/Missing: 0[\s\S]*Unexpected: "1,1". Duplicates: "1,2"/);
  assert.match(run(m,{selection:'[4,4,4,4]'}),/1 of 6.*Partial/);
  assert.match(run(m,{selection:'[4,5,4,6]'}),/Disjoint/);
});
test('ODS value attribute inventory and custom date base do not coerce display text or invent leap days',()=>{
  const c='ods-cell-typed-value-attribute-review',d='ods-null-date-serial-origin-readback';
  assert.match(run(c,{cell:'{"type":"string","valueAttrs":[],"textDiffers":true}'}),/Missing: "office:string-value"/);
  assert.match(run(c,{cell:'{"type":"void","valueAttrs":[],"textDiffers":false}'}),/Missing: none/);
  assert.match(run(d,{origin:'2000-03-01',serial:'-1'}),/2000-02-29/);
  assert.throws(()=>run(d,{origin:'1900-02-29'}),/Invalid Gregorian/);
});
test('SFNT directory search values and data extents detect distinct failure modes',()=>{
  const s='sfnt-directory-search-field-review',d='sfnt-table-directory-span-review';
  assert.match(run(s,{count:'4095',observed:'32768,11,32752'}),/rangeShift: expected 32752, declared 32752 \(match\)/);
  assert.throws(()=>run(s,{count:'4096'}),/4095/);
  assert.match(run(d,{rows:'[["head",60,64],["head",80,20],["cmap",84,8]]',size:'140'}),/Findings: 3./);
});
test('SFNT checksum wraps modulo 2^32 and excludes head checkSumAdjustment only for head',()=>{
  const t='sfnt-table-checksum-readback';
  assert.match(run(t,{data:'FF FF FF FF 00 00 00 02',expected:'00000001'}),/Matches: yes/);
  const data='00 '.repeat(8)+'12 34 56 78 '+'00 '.repeat(42);
  assert.match(run(t,{data,table:'head',expected:'00000000'}),/Matches: yes/);
  assert.match(run(t,{data,table:'test',expected:'12345678'}),/Matches: yes/);
});
test('OpenType glyph table excerpts preserve short offsets, signed bearings and truncated-length failures',()=>{
  const l='opentype-loca-glyph-byte-span-review',h='opentype-hmtx-tail-metric-readback';
  assert.match(run(l,{lo:'100',hi:'100'}),/no data in glyf/);
  assert.throws(()=>run(l,{lo:'100',hi:'136'}),/greater than glyf/);
  assert.match(run(h,{gid:'0'}),/advance width 500; left side bearing -10/);
  assert.throws(()=>run(h,{long:'3'}),/actual table length/);
});
test('OpenType cmap groups, name encoding and style flags reject invalid assumptions',()=>{
  const c='opentype-cmap-format12-glyph-lookup',n='opentype-name-utf16be-record-readback',s='opentype-style-flag-agreement-review';
  assert.match(run(c,{point:'U+0040'}),/not present/);
  assert.throws(()=>run(c,{groups:'[[65,90,95]]'}),/inside the glyph count/);
  assert.match(run(n,{data:'D8 3D DE 00'}),/"😀"/);
  assert.throws(()=>run(n,{data:'00 41 D8 00'}),/invalid UTF-16BE/);
  assert.match(run(s,{selection:'0040',mac:'0000'}),/Findings: 0/);
});
test('Annotation quote overlaps and context use logical text and scalar positions',()=>{
  const id='annotation-text-quote-context-locator';
  assert.match(run(id,{source:'😀aaaa',exact:'aa',prefix:'',suffix:''}),/ambiguous.\nCode-point ranges: \[1, 3\), \[2, 4\), \[3, 5\)/);
  assert.match(run(id,{source:'phrase! phrase.',exact:'phrase',prefix:'',suffix:'.'}),/unique.*\nCode-point ranges: \[8, 14\)/);
  assert.match(run(id,{source:'Cafe\u0301',exact:'Café',prefix:'',suffix:''}),/not found/);
});
test('Annotation offsets distinguish scalar slices, binary EOF and illegal bounds',()=>{
  const t='annotation-text-position-selection-readback',b='annotation-data-position-byte-readback';
  assert.match(run(t,{source:'😀X',start:'1',end:'2'}),/UTF-16 range: \[2, 3\).*[\s\S]*Text: "X"/);
  assert.match(run(b,{start:'5',end:'5'}),/0 bytes.\nHex: \(empty\)/);
  assert.throws(()=>run(b,{start:'6',end:'6'}),/inside/);
});
test('Annotation TimeState validates calendar rollovers and compares nanoseconds exactly',()=>{
  const id='annotation-time-state-window-review';
  assert.match(run(id,{state:'{"sourceDateStart":"2026-01-01T00:00:00.000000002Z","sourceDateEnd":"2026-01-01T00:00:00.000000001Z"}'}),/start comes after/);
  assert.throws(()=>run(id,{state:'{"sourceDate":"2026-02-29T00:00:00Z"}'}),/Invalid UTC/);
  assert.match(run(id,{state:'{"sourceDate":[],"sourceDateEnd":"2026-01-01T00:00:00Z"}'}),/must not be mixed/);
});
test('RFC 5147 line selection preserves terminators and length uses characters, not octets',()=>{
  const l='text-plain-line-fragment-readback',n='text-plain-fragment-length-integrity-review';
  assert.match(run(l,{fragment:'line=,2',source:'"\ufeffa\r\nb\rc\n"'.replace(/\r/g,'\\r').replace(/\n/g,'\\n')}),/Source lines: 3.*\nText with line endings: "a\\r\\nb\\r"/);
  assert.match(run(l,{fragment:'line=99'}),/Cursor position: 3/);
  assert.throws(()=>run(l,{fragment:'line=99,9'}),/must not precede/);
  assert.match(run(n,{length:'length=3',source:'"\\uFEFF😀\\r\\nX"'}),/Length matches: yes/);
});
test('Media fragments retain half-open times, pixel extents, and percent-decoding order',()=>{
  const t='media-fragment-npt-window-readback',p='media-fragment-pixel-spatial-bounds-review',e='media-fragment-escaped-pair-readback';
  assert.match(run(t,{fragment:'t=,121.5',duration:'130'}),/\[0, 121\.5\)/);
  assert.match(run(t,{fragment:'t=2.000000001,2.000000002',duration:'6'}),/0\.000000001 s/);
  assert.throws(()=>run(t,{fragment:'t=2,'}),/one t=/);
  assert.match(run(p,{fragment:'xywh=1900,1060,21,20'}),/1900,1060,20,20/);
  assert.match(run(p,{fragment:'xywh=1920,0,1,1'}),/outside/);
  assert.equal(run(e,{fragment:'a&b=b=c&z=%F0%80%80%80&x=a+b'}),'Pair 1: "a" = "".\nPair 2: "b" = "b=c".\nPair 3: invalid UTF-8 percent encoding.\nPair 4: "x" = "a+b".');
});
test('RFC 6350 folding keeps the second leading space and counts UTF-8 widths',()=>{
  const id='vcard-folded-line-octet-readback',v='NOTE:'+'あ'.repeat(24);
  const result=run(id,{data:v+'\r\n  a\r\n\tand more\r\n'});
  assert.match(result,/77 octets exceeds 75/);
  assert.ok(result.endsWith('Unfolded lines (JSON): '+JSON.stringify([v+' aand more'])));
  assert.match(run(id,{data:' orphan\nFN:Test\n '}),/Findings: 2/);
});
test('RFC 6350 name components preserve escaped delimiters and empty slots',()=>{
  const id='vcard-structured-name-component-readback';
  assert.equal(run(id,{data:'Public;John;Quinlan;Mr.;Esq.'}),'Family: ["Public"]\nGiven: ["John"]\nAdditional: ["Quinlan"]\nPrefix: ["Mr."]\nSuffix: ["Esq."]');
  assert.match(run(id,{data:'A\\;B;Jane;;;'}),/^Family: \["A;B"\]/);
  assert.throws(()=>run(id,{data:'A;B;;;C\\q'}),/Unsupported/);
});
test('RFC 6350 preference, MEMBER and ALTID keep their independent scopes',()=>{
  assert.match(run('vcard-property-pref-ranking-review',{rows:'[["x","01"],["y",1],["z",null]]'}),/^PREF 1: \["x","y"\]/);
  assert.match(run('vcard-kind-member-rule-review',{count:'0',kind:'GROUP'}),/allowed, not required/);
  assert.match(run('vcard-kind-member-rule-review',{count:'1',kind:''}),/individual.*\nFinding/);
  const a='vcard-altid-logical-cardinality-review';
  assert.match(run(a,{rows:'["1","1"]'}),/Logical instances: 1.*\nWithin/);
  assert.match(run(a,{rows:'[null,null]'}),/Logical instances: 2.*\nOutside/);
});
test('RFC 6350 CLIENTPIDMAP resolves qualified PIDs and preserves integer identity',()=>{
  const id='vcard-pid-source-map-coverage-review';
  assert.match(run(id,{pids:'["3.1","4.2","4.1","5.2"]',maps:'["1","2"]'}),/Findings: 0/);
  assert.match(run(id,{pids:'["5.01","1"]',maps:'["1","01"]'}),/Findings: 1.\nRepeated CLIENTPIDMAP source ID: 1/);
});
test('RFC 7095 group parameter and version checks accept conforming property rows',()=>{
  const g='jcard-property-group-placement-review',v='jcard-version-first-property-review';
  assert.equal(run(g,{rows:'[["tel",{"group":"item1"},"uri","tel:+1-555-0100"]]'}),'Findings: 0.');
  assert.match(run(g,{rows:'[["tel",{"Group":"item1"},"uri","tel:+1-555-0100"]]'}),/must be lowercase/);
  assert.match(run(v,{data:'["vcard",[["version",{},"text","4.0"],["version",{},"text","4.0"]]]'}),/exactly one version property/);
  assert.match(run(v,{data:'["vcard",[["version",{},"text","4.0"],["fn",{},"text","Pat"]]]'}),/Findings: 0/);
});
test('Normalization collisions separate exact duplicates from compatibility mappings',()=>{
  const p='unicode-normalized-key-collision-review',rows='["①","1","1","A","a"]';
  assert.match(run(p,{rows}),/groups: 0/);
  assert.match(run(p,{rows,form:'NFKC'}),/groups: 1.\n"1" \(2 distinct keys\): rows 1, 2, 3/);
  assert.match(run('unicode-normalized-concatenation-seam',{left:'a\u0315',right:'\u0300',form:'NFD'}),/normalize: no/);
  assert.throws(()=>run(p,{rows:'["\\uD800"]'}),/complete Unicode/);
});
test('Grapheme prefix cannot jump over a joined cluster and selection preserves combining marks',()=>{
  assert.match(run('unicode-utf8-byte-budget-grapheme-prefix',{data:'🇨🇦!',limit:'7'}),/Used bytes: 0.*\n.*\nPrefix \(JSON string\): ""/);
  const t='unicode-grapheme-selection-boundary-review';
  assert.match(run(t,{data:'xe\u0301z',start:'2',end:'2'}),/Outward-aligned: \[1, 3\)/);
  assert.match(run(t,{data:'xe\u0301z',start:'4',end:'4'}),/Both ends on a cluster boundary: yes/);
});
test('Scalar offset translation treats each surrogate pair as four bytes and maps the end exactly',()=>{
  const t='unicode-utf16-utf8-offset-translate';
  assert.match(run(t,{unit:'utf16',offset:'3'}),/splits a scalar/);
  assert.equal(run(t,{unit:'utf16',offset:'5'}),'Scalar boundary: UTF-16 5 ↔ UTF-8 8.');
  assert.throws(()=>run(t,{offset:'9'}),/exceeds/);
});
test('UTF-8 issue locator catches C0, overlong E0, F4 bounds, and truncated end',()=>{
  const t='unicode-utf8-invalid-byte-locator';
  for(const [data,n] of [['C0 80',0],['E0 9F BF',1],['F4 90 80 80',1],['F4 8F BF',3]])assert.match(run(t,{data}),new RegExp('at byte '+n+':'));
  assert.match(run(t,{data:'F4 8F BF BF'}),/^Valid UTF-8/);
  assert.match(run('unicode-utf8-signature-decoder-readback',{data:'41 EF BB BF'}),/signature: no.\nDefault decoder: U\+0041 U\+FEFF/);
  assert.match(run('unicode-utf16-unpaired-surrogate-review',{units:'D800 D800 DC00'}),/pairs: 1; unpaired: 1/);
});
test('Bidi isolate audit reports code-unit indices and excludes other paragraphs',()=>{
  const t='unicode-bidi-isolate-balance-review';
  assert.match(run(t,{data:'"😀\\u2066\\u2068a\\u2069\\u2069\\u2069"'}),/pairs: 2.*\nUTF-16 offset 7: U\+2069/);
  assert.throws(()=>run(t,{data:'"a\\u2029b"'}),/single-line/);
  assert.match(run('unicode-whitespace-inventory-review',{data:'"\\ufeff\\u200b\\u180e\\u0085"'}),/scalars: 1.*\nU\+0085/);
});
test('Language filtering requires a hyphen boundary and lookup never expands a tag',()=>{
  assert.match(run('locale-basic-language-range-filter',{range:'de-CH',available:'["DE-ch","de-CH-1996","de"]'}),/2 of 3/);
  const t='locale-lookup-truncation-preview';
  assert.match(run(t,{range:'fr-CA',available:'["fr-FR","FR-fr","en"]'}),/default\).\nSame primary language, not selected \(1\): "fr-FR"/);
  assert.equal(run(t,{range:'fr-CA',available:'["fr-FR","en","fr"]'}),'Tried: fr-ca → fr.\nSelected: "fr" (lookup).');
  assert.throws(()=>run(t,{range:'fr'+'-ab'.repeat(100)}),/255/);
  assert.match(run(t,{range:'zh-Hant-CN-x-private1-private2',available:'["zh-hant-cn-extra","en"]'}),/→ zh-hant-cn-x-private1 → zh-hant-cn → zh-hant → zh\.\nSelected: "en" \(default\)/);
  assert.throws(()=>run(t,{fallback:'fr'}),/must be in the available list/);
});
test('Accept-Language exact q bounds preserve tie groups and allow q=1.',()=>{
  const t='accept-language-quality-weight-review';
  assert.equal(run(t,{header:'en;q=1., es, fr;q=0.000'}),'q=1.000: "en", "es"\nq=0.000 (excluded): "fr"');
  assert.throws(()=>run(t,{header:'fr;q=1.001'}),/three decimal/);
  assert.throws(()=>run(t,{header:'en, EN;q=0'}),/Repeated range/);
});
test('GNU MO reads big-endian revision and separates overlap from out-of-file tables',()=>{
  const head='95 04 12 de 00 01 00 02 00 00 00 02 00 00 00 1c 00 00 00 2b 00 00 00 00 00 00 00 00';
  assert.match(run('gettext-mo-byte-order-revision',{header:head}),/big-endian.*\nRevision: 1.2/);
  const id='gettext-mo-table-bounds-review';
  assert.throws(()=>run(id,{header:head}),/revision 0.0 only/);
  assert.match(run(id,{header:head.replace('00 01 00 02','00 00 00 00'),length:'59'}),/Findings: 1.\nOriginal descriptors overlap/);
});
test('Gettext duplicate message keys and plural slots distinguish absent, empty and duplicate',()=>{
  assert.match(run('gettext-context-message-key-collision',{rows:'[[null,"ID"],["","ID"],[null,"id"]]'}),/Repeated keys: 0/);
  const p='gettext-plural-index-coverage';
  assert.match(run(p,{nplurals:'2',slots:'[[1,"  "]]'}),/Missing: 0.\nEmpty: none/);
  assert.throws(()=>run(p,{slots:'[[0,""],[0,"duplicate"]]'}),/repeats index/);
  assert.match(run('gettext-msgfmt-default-eligibility',{rows:'[["x","",true,true]]'}),/Obsolete \(1\): "x"/);
});
test('Gettext position export shares every repeat but no original key text',()=>{
  const t=tools.get('gettext-context-message-key-collision');
  const data=[[null,'=private'],['','=private'],['private-context','id'],[null,'=private'],['private-context','id'],[null,'=private']];
  const csv=rows=>t.reviewCsv({rows:JSON.stringify(rows)});
  const header='first_inventory_position,repeated_inventory_position,issue\r\n';
  assert.equal(csv(data.slice(0,3)),header);
  assert.equal(csv(data),header+'1,4,repeated_context_message_key\r\n1,6,repeated_context_message_key\r\n3,5,repeated_context_message_key\r\n');
  assert.throws(()=>csv([[null,'']]),/Invalid message keys/);
  assert.throws(()=>csv([]),/non-header message row/);
});
test('OpenAPI bindings and overrides preserve exact parameter identity',()=>{
  const p='openapi-path-parameter-binding-review',o='openapi-operation-parameter-override-review';
  assert.match(run(p,{path:'/pets/{id}',defs:'[{"name":"id","in":"query"},{"name":"ID","in":"path","required":true}]'}),/Missing path declaration: "id".\nPath declaration has no placeholder: "ID"/);
  assert.match(run(o,{op:'[]'}),/Effective parameters: 2. Overrides: none./);
  assert.throws(()=>run(o,{op:'[{"name":"page","in":"query"},{"name":"page","in":"query"}]'}),/Operation repeats/);
});
test('OpenAPI classifies equal shapes rather than looking for generic route overlaps',()=>{
  const id='openapi-equivalent-path-template-review';
  assert.match(run(id,{paths:'/pets/{id}\n/pets/mine\n/pets/{id}.json'}),/equivalent groups: 0/);
  assert.throws(()=>run(id,{paths:'/pets/{id/path}'}),/balanced/);
});
test('OpenAPI form query escapes literals apart from structural punctuation',()=>{
  const id='openapi-form-query-serialization-preview';
  assert.match(run(id,{value:'{"x&y":"a,b","slash":"/"}',explode:'false'}),/tags=x%26y,a%2Cb,slash,%2F/);
  assert.match(run(id,{value:'{"a/b":"="}'}),/a%2Fb=%3D/);
  assert.throws(()=>run(id,{value:'["\\ud800"]'}),/complete Unicode/);
});
test('OpenAPI response selection and response header names follow separate priorities',()=>{
  const s='openapi-response-code-precedence-review',h='openapi-response-header-name-review';
  assert.match(run(s,{status:'200'}),/"2XX"/);
  assert.match(run(s,{status:'401'}),/"default"/);
  assert.match(run(s,{declared:'["1XX"]'}),/no supplied response/);
  assert.match(run(h,{headers:'["CONTENT-TYPE","X-Identifier","x-IDENTIFIER"]'}),/ignored.*\n.*repeats "X-Identifier"/);
});
test('OpenAPI server defaults and media specificity respect their declared scope',()=>{
  const v='openapi-server-variable-substitution-review',m='openapi-content-media-type-match-review';
  assert.match(run(v,{values:'{}'}),/https:\/\/eu.example\/v1/);
  assert.throws(()=>run(v,{values:'{"region":"ap"}'}),/outside its enum/);
  assert.match(run(m,{observed:'Application/XML; q=1'}),/"application\/\*"/);
  assert.throws(()=>run(m,{declared:'["application/json; q=1"]'}),/bare type/);
});
test('OpenAPI security declaration AND groups may coexist with OR branches',()=>{
  const id='openapi-security-requirement-alternatives';
  assert.match(run(id,{names:'["oauth","key"]'}),/Covered alternatives: 1, 3/);
  assert.match(run(id,{names:'["oauth","session"]'}),/Covered alternatives: 2, 3/);
  assert.match(run(id,{req:'[]',names:'[]'}),/No security requirement/);
});
test('JSON Schema required recognizes own null values and never borrows prototype names',()=>{
  const id='json-schema-required-presence-review';
  assert.match(run(id,{data:'{"__proto__":null,"k":0}',required:'["__proto__","constructor"]'}),/Missing: "constructor".*\nPresent with null.*"__proto__"/);
  assert.throws(()=>run(id,{required:'["a","a"]'}),/must not repeat/);
});
test('JSON Schema dependentRequired follows presence and does not fire for absent triggers',()=>{
  const id='json-schema-dependent-required-review';
  assert.match(run(id,{data:'{"n":false,"x":null}',rules:'{"n":["x"],"z":["missing"]}'}),/Triggered rules: 1; triggers with missing dependencies: 0/);
});
test('JSON Schema additional false uses only the supplied same-subschema property set',()=>{
  const id='json-schema-no-additional-property-review';
  assert.match(run(id,{data:'{"":null,"constructor":1}',allowed:'[""]'}),/Additional names: "constructor"/);
  assert.match(run(id,{data:'{}',allowed:'[]'}),/findings: 0/);
});
test('JSON Schema annotation coverage coalesces overlap and flags phantom annotations separately',()=>{
  const id='json-schema-unevaluated-property-coverage';
  assert.match(run(id,{data:'{"a":1,"b":0}',groups:'[["a","other"],["a"]]'}),/covered: 1.*\nUnevaluated instance names: "b".*\n.*"other"/);
});
test('JSON Schema contains uses exact matched indices, zero minimum, and omitted defaults',()=>{
  const id='json-schema-contains-match-count-review';
  assert.match(run(id,{indices:'[]',min:'0',max:''}),/0 through unbounded.*\nMatch count fits/);
  assert.match(run(id,{indices:'[]',min:'',max:''}),/Below minContains/);
  assert.throws(()=>run(id,{indices:'[1,1e0]'}),/distinct/);
  assert.throws(()=>run(id,{indices:'[1e-400]'}),/indices within/);
});
test('JSON Schema prefixItems compares mathematical integer type and does not require missing slots',()=>{
  const id='json-schema-prefixitem-type-review';
  assert.match(run(id,{data:'[100e-2,1e-400]',types:'["integer","integer","null"]'}),/Existing prefix items checked: 2.*\nIndex 1: number is not integer/);
  assert.match(run(id,{data:'[[]]',types:'["array","integer"]'}),/Type findings: 0/);
});
test('JSON Schema string length respects Unicode characters but not grapheme composition',()=>{
  const id='json-schema-string-length-codepoint-review';
  assert.match(run(id,{data:JSON.stringify('e\u0301😀'),max:'3'}),/3; UTF-16 units: 4.*\nCharacter count fits/);
  assert.throws(()=>run(id,{data:'"\\uD800"'}),/complete Unicode/);
});
test('JSON Schema normalization previews keep the original bound result first',()=>{
  const t=tools.get('json-schema-string-length-codepoint-review');
  const {combiningAccent:c,composedAccent:p}=t.quickDemos;
  assert(t.isFictionalRun(c)&&t.isFictionalRun(p));
  assert.match(t.run(c),/2; UTF-16 units: 2\.\nAbove maxLength\.\nIf normalized to NFC: 1 code point\. Character count fits/);
  assert.match(t.run(p),/Character count fits.*\nIf normalized to NFD: 2 code points\. Above maxLength/);
  assert.match(t.run({...c,min:'2',max:''}),/NFC: 1 code point\. Below minLength/);
  assert.equal(t.run({...p,data:'"😀"'}),'Unicode code points: 1; UTF-16 units: 2.\nCharacter count fits the supplied bounds.');
  assert(!t.run({...p,data:'"private-é"'}).includes('private'));
  assert.equal(t.run({...p,min:'2'}).match(/contradictory/g).length,2);
});
test('JSON Schema multipleOf compares negative and scientific exact decimals without float',()=>{
  const id='json-schema-exact-multipleof-preview';
  const tool=tools.get(id),{negativeInstance,negativeStep,notDivisible}=tool.quickDemos;
  for(const demo of Object.values(tool.quickDemos))assert(tool.isFictionalRun(demo));
  assert.match(tool.run(negativeInstance),/passes/);
  assert.match(tool.run(notDivisible),/fails/);
  assert.throws(()=>tool.run(negativeStep),/greater than zero/);
  assert.match(run(id,{value:'-3e-400',step:'1e-400'}),/multipleOf passes/);
  assert.match(run(id,{value:'9007199254740993',step:'2'}),/multipleOf fails/);
  assert.throws(()=>run(id,{step:'-0.1'}),/greater than zero/);
});
test('JSON Schema uniqueItems preserves exact magnitude and distinguishes types and array order',()=>{
  const id='json-schema-uniqueitems-equality-review';
  assert.match(run(id,{data:'[1e400,10e399,1e401,-0,0.00,"0",false,[1,2],[2,1]]'}),/repeated: 2.*\nEqual zero-based indices: 0, 1.*\nEqual zero-based indices: 3, 4/);
  assert.match(run(id,{data:'[{"2":1,"a":2},{"a":2,"2":1},9007199254740992,9007199254740993]'}),/repeated: 1.*\nEqual zero-based indices: 0, 1/);
  assert.throws(()=>run(id,{data:'[{"a":1,"\\u0061":2}]'}),/repeated name "a"/);
  assert.throws(()=>run(id,{data:'[1,]'}),/Invalid JSON/);
});
test('JSON Schema oneOf requires exactly one true branch and rejects coercions',()=>{
  const id='json-schema-oneof-branch-outcome-review';
  assert.match(run(id,{checks:'[false,true]'}),/exactly one/);
  assert.match(run(id,{checks:'[false,false]'}),/no branch/);
  assert.throws(()=>run(id,{checks:'[1,0]'}),/boolean/);
});
test('XML encoding prefix distinguishes UTF-32 signatures from the shared UTF-16 prefix',()=>{
  const id='xml-encoding-prefix-declaration-review';
  assert.match(run(id,{hex:'ff fe 00 00',declared:'UTF-32LE'}),/UTF-32 little-endian BOM.*\nDeclaration utf-32le is consistent/);
  assert.match(run(id,{hex:'3c 3f 78 6d',declared:'ISO-8859-1'}),/not a unique encoding.*\nPrefix alone does not verify/);
  assert.throws(()=>run(id,{hex:'ff'}),/4 to 16 bytes/);
});
test('XML 1.0 Char counts supplementary code points as one and names lone surrogates',()=>{
  const id='xml10-character-codepoint-review';
  assert.match(run(id,{data:JSON.stringify('😀\uD800\t\ufeff')}),/positions checked: 4.*Disallowed.*: 1.*\nCharacter 2: U\+D800/);
  assert.match(run(id,{data:JSON.stringify('\uD7FF\uE000\uFFFD\u{10FFFF}')}),/Disallowed.*: 0/);
});
test('XML 1.0 EOL normalization preserves NEL and leaves reference spelling untouched',()=>{
  const id='xml10-external-line-ending-preview';
  assert.match(run(id,{data:JSON.stringify('A\r\nB\rC\u0085&#xD;')}),/CRLF pairs: 1; standalone CR: 1; original standalone LF: 0/);
  assert.ok(run(id,{data:JSON.stringify('A\r\nB\rC\u0085&#xD;')}).includes(JSON.stringify('A\nB\nC\u0085&#xD;')));
});
test('XML QName validates Unicode names, uses the default only for elements and reserves XML prefix',()=>{
  const id='xml-namespace-expanded-name-readback';
  assert.match(run(id,{kind:'element',name:'商品'}),/\{urn:inventory\}商品/);
  assert.match(run(id,{name:'xml:lang'}),/\{http:\/\/www.w3.org\/XML\/1998\/namespace\}lang/);
  assert.throws(()=>run(id,{name:'missing:id'}),/not bound/);
  assert.throws(()=>run(id,{bind:'{"p":"http://www.w3.org/XML/1998/namespace"}'}),/Invalid XML Namespaces/);
});
test('XML expanded-attribute collisions compare exact URI and local name, excluding xmlns',()=>{
  const id='xml-duplicate-expanded-attribute-review';
  assert.match(run(id,{bind:'{"a":"urn:Metadata","b":"urn:metadata"}'}),/Duplicate occurrences: 0/);
  assert.throws(()=>run(id,{names:'["xmlns:a"]'}),/namespace declarations/);
});
test('XML namespace case hints never merge distinct attributes or hide true duplicates',()=>{
 const id='xml-duplicate-expanded-attribute-review',d=tools.get(id).quickDemos;
 assert.equal(run(id,d.stockSame),'Attribute names: 2. Duplicate occurrences: 1.\nAttributes 1 and 2: {urn:stock}id.');
 assert.equal(run(id,d.stockCase),'Attribute names: 2. Duplicate occurrences: 0.\nAttributes 1 and 2: distinct names; namespace URIs differ only in ASCII case (urn:stock vs urn:Stock).');
 const mixed=run(id,{...d.stockCase,names:'["a:id","b:id","b:id","b:ID","id"]'});
 assert.match(mixed,/Duplicate occurrences: 1\.\nAttributes 2 and 3:/);
 assert.equal(mixed.split('ASCII case').length,2);
 for(const bind of ['{"a":"urn:É","b":"urn:é"}','{"a":"urn:a","b":"urn:%61"}'])
   assert.equal(run(id,{...d.stockCase,bind}),'Attribute names: 2. Duplicate occurrences: 0.');
});
test('XML QName resolves nearest declarations and an explicit default reset from copied scope layers',()=>{
 const id='xml-namespace-expanded-name-readback',t=tools.get(id),x=t.qnameScopeSample;
 assert.match(t.run(x),/\{urn:child\}id/);
 assert.match(t.run({...x,kind:'element',name:'catalog'}),/\{\}catalog/);
 assert.match(t.run({...x,name:'id'}),/\{\}id/);
 assert.match(t.run({...x,bind:'[{"p":"urn:parent"},{}]'}),/\{urn:parent\}id/);
 assert.match(t.run({...x,bind:'[{"p":"urn:parent"},{"p":"urn:child"},{"p":"urn:parent"}]'}),/\{urn:parent\}id/);
 assert.throws(()=>t.validateJsonFile('bind','[{},{"p":""}]'),/Layer 2.*Invalid/);
 assert.throws(()=>t.validateJsonFile('bind','[]'),/1 to 32/);
 assert.throws(()=>t.validateJsonFile('bind',JSON.stringify(Array(33).fill({}))),/1 to 32/);
 assert.equal(t.isFictionalRun({name:'catalog',bind:JSON.stringify(JSON.parse(x.bind))}),true);
 assert.equal(t.isFictionalRun({name:'p:id',bind:'[{"p":"urn:other"}]'}),false);
});
test('supplier QName comparison distinguishes all three kinds and excludes exact fictional replays',()=>{
 const t=tools.get('xml-namespace-expanded-name-readback'),d=t.quickDemos;
 const expected={supplierPlain:'{}sku',supplierMeta:'{urn:supplier-meta}sku',supplierElement:'{urn:inventory}sku'};
 for(const [key,value] of Object.entries(expected)){
   assert.ok(t.run(d[key]).includes(value));
   assert.equal(t.isFictionalRun({...d[key],bind:'\n{ "m": "urn:supplier-meta", "": "urn:inventory" }\n'}),true);
 }
 assert.equal(t.isFictionalRun({...d.supplierMeta,bind:'{"":"urn:inventory","m":"urn:real"}'}),false);
 assert.equal(t.isFictionalRun({...d.supplierMeta,kind:'element'}),false);
});
test('XSD whiteSpace replace is character-wise; collapse preserves NBSP',()=>{
  const id='xsd-whitespace-facet-preview',data=JSON.stringify(' \u00a0\t\r\nA ');
  assert.ok(run(id,{data,mode:'collapse'}).includes(JSON.stringify('\u00a0 A')));
  assert.ok(run(id,{data,mode:'replace'}).includes(JSON.stringify(' \u00a0   A ')));
});
test('XSD collapse distinguishes non-breaking spaces from spaces and literal escape text',()=>{
  const id='xsd-whitespace-facet-preview',mode='collapse';
  assert.match(run(id,{mode,data:'"\\u00a0A\\u00a0"'}),/Input did not change\.\n.*U\+00A0.*"\\u00a0A\\u00a0"$/);
  assert.match(run(id,{mode,data:'" A "'}),/"A"\.\nInput changed\.$/);
  assert.doesNotMatch(run(id,{mode,data:JSON.stringify('\\u00a0')}),/U\+00A0/);
});
test('XSD decimal digit facets measure value not lexical padding or binary float',()=>{
  const id='xsd-decimal-digit-facet-review';
  assert.match(run(id,{value:'0.0000010',total:'6',fraction:'6'}),/Minimum totalDigits: 6; minimum fractionDigits: 6/);
  assert.match(run(id,{value:'-0001200.000',total:'4',fraction:'0'}),/Minimum totalDigits: 4; minimum fractionDigits: 0.*\ntotalDigits: fits/);
  assert.throws(()=>run(id,{value:'1e3'}),/without exponent/);
});
test('XSD occurrence includes default one and unbounded large counts',()=>{
  const id='xsd-particle-occurrence-count-review';
  assert.match(run(id,{min:'',max:'',seen:'0'}),/1 through 1.*\nObserved: 0. Below the minimum by 1/);
  assert.match(run(id,{min:'0',max:'unbounded',seen:'9007199254740993'}),/9007199254740993. Within bounds/);
  assert.throws(()=>run(id,{min:'3',max:'2'}),/exceeds/);
});
test('XSD xsi:nil presence is invalid on non-nillable even with lexical false',()=>{
  const id='xsd-xsi-nil-nillable-review';
  assert.match(run(id,{nillable:'false',nil:'0'}),/is present.*not nillable/);
  assert.match(run(id,{nil:'true',content:'no',fixed:'yes'}),/fixed declaration/);
  assert.match(run(id,{nil:'true',content:'no',fixed:'no'}),/satisfy/);
});
test('XSD schemaLocation retains hints and identifies repeated namespace pairs',()=>{
  const id='xsd-schema-location-pair-readback';
  assert.match(run(id,{hints:'\turn:a\ta.xsd\r\nurn:a\tother.xsd'}),/other.xsd" \(namespace repeats\).*\nLocations are hints/);
  assert.throws(()=>run(id,{hints:'urn:a a.xsd urn:b'}),/complete namespace\/location pairs/);
});
test('Stripe scope checks an exact payout, detects repeats outside the selected rows and redacts all source values',()=>{
  const id='stripe-payout-report-scope-check',t=tools.get(id);
  const report='\ufeffdescription,currency,automatic_payout_id,balance_transaction_id\r\n"private\r\ntext",USD,po_Private,txn_Private\r\n,usd,po_Other,txn_Private\r\n,xxx,,txn_Unassigned\r\n,EU,po_Private,\r\n,usd,po_Private,txn_Stable';
  const input={report,payout:'po_Private',currency:'USD'};
  assert.match(run(id,input),/requested payout: 3; passing scope checks: 1/);
  assert.doesNotMatch(run(id,input),/private|txn_|po_|xxx/i);
  assert.equal(t.reviewCsv(input),'start_line,end_line,issue\r\n2,3,transaction_id_repeated_in_report\r\n5,5,no_automatic_assignment\r\n6,6,missing_or_invalid_transaction_id\r\n6,6,missing_or_invalid_currency\r\n');
  assert.match(run(id,{...input,payout:'po_NotListed'}),/No rows were verified/);
  assert.throws(()=>run(id,{...input,report:'currency,automatic_payout_id\nusd,po_Private'}),/itemized report/);
  assert.throws(()=>run(id,{...input,report:report+'\nshort,row'}),/line 8: record width/);
  assert.throws(()=>run(id,{...input,payout:'po_Private\n'}),/exact automatic payout ID/);
});
test('Stripe scope export distinguishes an absent payout from zero row exceptions',()=>{
  const t=tools.get('stripe-payout-report-scope-check');
  const {payoutAbsent:a,payoutPresent:b}=t.quickDemos;
  assert.deepEqual({...a,payout:b.payout},{...b});
  const head='start_line,end_line,issue\r\n', missing=',,no_rows_for_requested_payout\r\n';
  assert.equal(t.reviewCsv(a),head+missing);
  assert.equal(t.reviewCsv(b),head);
  assert.throws(()=>t.privatePayoutTsv(a),/select a payout with rows/);
  assert.match(t.privatePayoutTsv(b),/row_2\t10.00\t0.50\t9.50/);
  assert.equal(t.reviewCsv({...a,report:a.report.replace('po_ExampleA','')}),head+missing+'2,2,no_automatic_assignment\r\n');
  assert.equal(t.reviewCsv({...b,currency:'EUR'}),head+'2,2,different_settlement_currency\r\n');
  assert(t.isFictionalRun(a)&&t.isFictionalRun(b));
});
test('Stripe private TSV preserves exact signed amounts and the downstream tool reports discrepancies',()=>{
  const t=tools.get('stripe-payout-report-scope-check');
  const exporter=vm.runInNewContext(fs.readFileSync(path.join(__dirname,'exp-commerce.js'),'utf8')+'\nKitPack')
    .find(t=>t.id==='payout-itemized-net-tieout');
  const input={report:t.cleanPayoutSample,payout:'po_KitDemo',currency:'USD'};
  const tsv=t.privatePayoutTsv(input);
  assert.equal(tsv,'row_id\tgross\tfee\treported_net\nrow_2\t100.00\t3.00\t96.00\nrow_4\t-20.00\t-1.25\t-18.75\n');
  assert.doesNotMatch(tsv,/txn_|po_|496/);
  assert.equal(exporter.isFictionalRun({bank:'77.25',src:tsv}),true);
  const tieOut=exporter.run({bank:'77.25',src:tsv}).split('\n');
  assert.deepEqual(tieOut,[
    'Rows checked: 2',
    'Rows with net discrepancies: 1',
    'Recomputed net total: 78.25',
    'Reported net total: 77.25',
    'Bank amount minus reported total: 0.00',
    'Bank result: Amounts agree, but row discrepancies remain.',
    'Scope: one independently identified payout only. This check does not verify payout membership, export completeness, or bank receipt.',
    'Line 2: recomputed 97.00 vs reported 96.00',
  ]);
  const quoted={...input,report:input.report.replace(/^(.*)$/gm,(_m,line)=>line+(line.startsWith('automatic')?',note':',"a\nb"'))};
  assert.match(t.privatePayoutTsv(quoted),/row_6\t-20.00/);
  assert.equal(t.isFictionalRun({...input,payout:'po_Other',report:'\ufeff'+input.report.replace(/\n/g,'\r\n')+'\r\n'}),true);
  assert.doesNotMatch(t.reviewCsv(input),/100|96|20|txn_/);
});
test('mixed-channel Stripe sample ties to one deposit, ignores the other payout and is excluded from tool-run metrics',()=>{
  const t=tools.get('stripe-payout-report-scope-check');
  const downstream=vm.runInNewContext(fs.readFileSync(path.join(__dirname,'exp-commerce.js'),'utf8')+'\nKitPack')
    .find(t=>t.id==='payout-itemized-net-tieout');
  const input={report:t.channelPayoutSample,payout:'po_KitDemo',currency:'USD'};
  assert.match(t.run(input),/requested payout: 3; passing scope checks: 3[\s\S]*Other payout rows excluded: 1/);
  const src=t.privatePayoutTsv(input);
  assert.equal(src,'row_id\tgross\tfee\treported_net\nrow_2\t1000.00\t30.00\t970.00\nrow_3\t-200.00\t0.00\t-200.00\nrow_4\t800.00\t20.00\t780.00\n');
  assert.equal(t.isFictionalRun(input),true);
  assert.equal(downstream.isFictionalRun({bank:'1550.00',src}),true);
  assert.match(downstream.run({bank:'1550.00',src}),/Rows with net discrepancies: 0[\s\S]*Reported net total: 1550.00\nBank amount minus reported total: 0.00/);
});
test('Stripe private TSV refuses ambiguous scope, unsupported currency and unsafe amount projections',()=>{
  const t=tools.get('stripe-payout-report-scope-check');
  const input={report:t.cleanPayoutSample,payout:'po_KitDemo',currency:'usd'};
  const edit=(a,b)=>t.privatePayoutTsv({...input,report:input.report.replace(a,b)});
  assert.throws(()=>t.privatePayoutTsv({...input,payout:'po_Missing'}),/scope findings/);
  assert.throws(()=>edit('po_KitOther',''),/scope findings/);
  assert.throws(()=>edit('txn_KitB','txn_KitA'),/scope findings/);
  assert.throws(()=>edit('txn_KitC,usd','txn_KitC,eur'),/scope findings/);
  assert.throws(()=>t.privatePayoutTsv({...input,currency:'jpy',report:input.report.replace(/usd/g,'jpy')}),/supports USD/);
  assert.throws(()=>edit('gross,fee,net','gross,net,net'),/exactly once/);
  assert.throws(()=>edit('gross,fee,net','gross,fees,net'),/exactly once/);
  for(const value of ['1.001','+3.00','1e3',' 3.00','123456789012.00','"3.00\n"','"1,000.00"','']){
    assert.throws(()=>edit('100.00,3.00,96.00','100.00,'+value+',96.00'),/Physical line 2: fee/);
  }
  assert.throws(()=>t.privatePayoutTsv({...input,report:input.report.split('\n')[0]+'\n'+
    Array.from({length:2001},(_,i)=>'po_KitDemo,txn_'+i+',usd,1,0,1').join('\n')}),/up to 2,000 rows/);
});
test('pandas NA preview is exact and redacts input across quoting, CRLF, and literal blank records',()=>{
  const id='pandas-csv-na-marker-review',t=tools.get(id);
  const data='\ufefffirst;private-header;note\r\n001;"NA";"two\r\nlines"\r\n\r\n002;" NA ";x\r\n003;;x\r\n004;confidential;x\r\n005;na;x\r\n';
  const input={data,delimiter:'semicolon',column:'2',markers:'["","confidential"]'};
  const out=run(id,input);
  assert.match(out,/checked: 5; literal blank records skipped: 1/);
  assert.match(out,/Default marker matches: 2; explicit marker matches: 2.*\n.*disagree: 2/);
  assert.doesNotMatch(out,/private-header|confidential/);
  assert.equal(t.reviewCsv(input),'source_record,start_line,end_line,column,match\r\n2,2,3,2,pandas_default_only\r\n5,6,6,2,both_lists\r\n6,7,7,2,explicit_list_only\r\n');
  assert.match(run(id,{markers:'[]'}),/explicit marker matches: 0/);
  assert.throws(()=>run(id,{data:'a,b\n1'}),/line 2: record width/);
  assert.throws(()=>run(id,{column:'3'}),/outside the header width/);
  assert.throws(()=>run(id,{markers:'[42]'}),/Invalid explicit markers/);
  assert.throws(()=>run(id,{data:'a,b\n1,\0'}),/binary file/);
});
test('CSV record width counts empty trailing cells and ignores delimiters in doubled quotes',()=>{
  const id='csv-logical-record-width-review';
  assert.match(run(id,{delimiter:'semicolon',data:'\ufeffid;note;\r\nA;"a;""b""";\r\n',wanted:'3'}),/Logical records: 2.*Records with different width: 0/);
  assert.throws(()=>run(id,{data:'A,"unfinished'}),/not closed/);
  assert.throws(()=>run(id,{data:'A,"closed"x'}),/Unexpected text/);
});
test('FastCSV diagnostic compares physical and logical positions without counting the tutorial as a run',()=>{
  const tool=tools.get('csv-record-physical-line-locator');
  const original='id,notes\na,"start\n\nend"\n\n,\n"",""\n ,  \nb,done\n';
  const data=original.replace('\n,\n','\n,,extra\n');
  const where='Record 6 has 3 fields, but first record had 2 fields';
  for(const sample of [original,data]){
    assert.equal(tool.isFictionalRun({data:sample.replaceAll('\n','\r\n')}),true);
  }
  assert.equal(tool.isFictionalRun({data:data.replace('extra','real')}),false);
  assert.equal(tool.run({data,where}),tool.run({data,where:'6'}));
  assert.match(tool.run({data,where}),/line=6 → Source record 4: physical line 6. Fields counted: 3.*\nrecord=6 → Source record 6: physical line 8. Fields counted: 2/);
  assert.throws(()=>tool.run({data,where:'client.csv: '+where}));
});
test('CSV locator compares ambiguous numbers without guessing the parser convention',()=>{
  const tool=tools.get('csv-record-physical-line-locator');
  const data='id,note\n1,"private\ncontinued"\n2,next,extra';
  const pair={data,where:'line=3,record=3'};
  for(const where of ['3','Expected 2 fields in line 3, saw 3',
    'Error tokenizing data. C error: Expected 2 fields in line 3, saw 3\n',
    'pandas.errors.ParserError: Expected 2 fields in line 3, saw 3',
    'ParserError: Error tokenizing data. C error: Expected 2 fields in line 3, saw 3',
    tool.quickDemos.pandasError.where,'Expected 2 fields in line 3, saw 3.']){
    const hit=tool.runWithLocalPositions({data,where});
    assert.deepEqual(hit,tool.runWithLocalPositions(pair));
    assert.match(hit.text,/line=3 → Source record 2: physical lines 2–3/);
    assert.match(hit.text,/record=3 → Source record 3: physical line 4/);
    assert.equal(hit.positions[0].citedLine,3);
    assert.equal(tool.reviewCsv({data,where}),tool.reviewCsv(pair));
    assert.doesNotMatch(tool.reviewCsv({data,where}),/private|next|extra/);
  }
  assert.match(tool.run({data,where:'4'}),/record=4 → No matching record/);
  assert.match(tool.run({data,where:'42',firstOriginalLine:'40'}),/original physical lines 41–42/);
  for(const where of ['0','-2','1,2','2.5','row 3','private.csv:3','Traceback\n'+tool.quickDemos.pandasError.where,
    'pandas.errors.ParserError: private.csv: Expected 2 fields in line 3, saw 3','Expected 2 fields in line 3, saw 3 (secret)']){
    assert.throws(()=>tool.run({data,where}));
  }
});
test('CSV physical line lookup treats a CRLF inside quotes as one line terminator',()=>{
  const id='csv-record-physical-line-locator',data='id,notes\r\n6,"a\r\nb\nc"\r\n8,ready';
  assert.equal(run(id,{data,where:'record=2'}),'Source record 2: physical lines 2–4. Fields counted: 2.');
  assert.equal(run(id,{data,where:'line=5'}),'Source record 3: physical line 5. Fields counted: 2.');
});
test('CSV locator names the record start and the line to inspect on a quote fault',()=>{
  const tool=tools.get('csv-record-physical-line-locator');
  const run=data=>tool.runWithLocalPositions({data,where:'line=3'});
  assert.throws(()=>run(tool.syntaxFixture.replaceAll('\n','\r\n')),error=>{
    assert.match(error.message,/Physical line 3: Unexpected text after a closing quote/);
    assert.deepEqual({...error.csvSyntaxPosition},{startLine:2,inspectLine:3,detectedLine:3});return true;
  });
  assert.throws(()=>run('a,b,c\r\n1,"earlier\r\nfield","open\r\nnext\r\n'),error=>{
    assert.match(error.message,/Physical line 5: Quoted field is not closed/);
    assert.deepEqual({...error.csvSyntaxPosition},{startLine:2,inspectLine:3,detectedLine:5});return true;
  });
  assert.throws(()=>run('a,b\r\n1,x"y'),error=>{
    assert.deepEqual({...error.csvSyntaxPosition},{startLine:2,inspectLine:2,detectedLine:2});return true;
  });
});
test('fictional message CSV keeps quoted blank lines within the same record',()=>{
  const tool=tools.get('csv-record-physical-line-locator');
  const {where,delimiter}=tool.quickDemos.messageRecords;
  const data='\ufeff'+tool.messageFixture.replaceAll('\n','\r\n')+'\r\n';
  assert.equal(tool.isFictionalRun({data,where:'line=3'}),true);
  const csv=tool.reviewCsv({data,where,delimiter});
  assert.equal(csv,'lookup_kind,lookup_position,source_record,start_line,end_line,field_count,status\r\ndata,1,2,2,6,3,matched\r\nline,3,2,2,6,3,matched\r\ndata,2,3,7,7,3,matched\r\n');
  assert.doesNotMatch(csv,/Morning|fiction-01|draft/);
});
test('Rust comparison fixtures map both newline encodings to the same editor positions',()=>{
  const tool=tools.get('csv-record-physical-line-locator');
  const {data,where,delimiter}=tool.quickDemos.rustPositions;
  for(const example of [data+'\n',data.replaceAll('\n','\r\n')+'\r\n']){
    assert.equal(tool.isFictionalRun({data:example}),true);
    assert.equal(tool.reviewCsv({data:example,where,delimiter}),
      'lookup_kind,lookup_position,source_record,start_line,end_line,field_count,status\r\ndata,1,2,2,4,2,matched\r\nline,3,2,2,4,2,matched\r\ndata,2,3,5,5,2,matched\r\n');
  }
});
test('VisiData handoff control removes only standalone repeated headers',()=>{
 const tool=tools.get('csv-repeated-header-row-review'),{visidataMixed,visidataFixed}=tool.quickDemos;
 assert.equal(tool.reviewCsv(visidataMixed),'source_record,start_line,end_line,issue_code\r\n3,4,4,repeated_header\r\n5,6,6,reordered_header\r\n');
 assert.match(tool.run(visidataFixed),/Records after the first header: 3\. Header-like records: 0\./);
 assert.match(visidataFixed.data,/"notes\nsku,bin,count",5/);
 for(const demo of [visidataMixed,visidataFixed]){
  assert.equal(tool.isFictionalRun({...demo,data:demo.data.replaceAll('\n','\r\n')+'\r\n'}),true);
  assert.equal(tool.isFictionalRun({...demo,data:demo.data.replace('T-11','T-01')}),false);
 }
});
test('a fictitious April 31 is not evidence for the opposite bank date order',()=>{
  const t=tools.get('csv-bank-date-order-preflight');
  const {statementDateControl,statementDateInvalid}=t.quickDemos;
  for(const example of [statementDateControl,statementDateInvalid]){
    assert.match(t.run(example),/DD\/MM only 0; MM\/DD only 1; meaning changes if swapped 1/);
    assert.ok(t.isFictionalRun({data:example.data.replace(/\n/g,'\r\n')+'\r\n'}));
  }
  assert.match(t.reviewCsv(statementDateInvalid),/4,4,4,error,invalid_calendar_date\r\n$/);
  assert.doesNotMatch(t.reviewCsv(statementDateControl),/invalid_calendar_date/);
});
test('bank date findings preserve the whole invalid multiline record and redact values',()=>{
  const t=tools.get('csv-bank-date-order-preflight');
  const lines=['Date,Description,Amount,Reference','04/19/2026,Fictional control,5.00,DEMO-A',
    '31/04/2026,"Fictional memo','continued",77.31,DEMO-B','04/07/2026,Fictional ambiguous,55.19,DEMO-C'];
  for(const newline of ['\n','\r\n']){
    const input={data:lines.join(newline)+newline,column:'Date',delimiter:'comma',format:'mdy'};
    const summary=t.run(input);
    assert.match(summary,/Data records checked: 3\. Empty physical records skipped: 0\. Errors: 1\. Ambiguity warnings: 1\./);
    assert.match(summary,/Record 3 \(physical lines 3–4, error\): not a valid calendar date/);
    assert.match(summary,/Record 4 \(physical line 5, warning\): valid in both slash orders/);
    assert.match(summary,/DD\/MM only 0; MM\/DD only 1; meaning changes if swapped 1/);
    assert.doesNotMatch(summary,/Fictional|continued|77\.31|55\.19|DEMO-|31\/04\/2026/);
    assert.equal(t.reviewCsv(input),'source_record,start_line,end_line,level,issue\r\n'+
      '3,3,4,error,invalid_calendar_date\r\n4,5,5,warning,ambiguous_day_month\r\n');
  }
});
test('shared product URL review exports only original positions and fixed codes',()=>{
  const t=tools.get('catalog-shared-product-url-variant-review');
  const source='product_url\tvariant_key\nhttps://example.invalid/catalog?ref=PRIVATE\t=PRIVATE\n'+
    'https://example.invalid/other\t001\nhttps://example.invalid/catalog?ref=PRIVATE\t\n'+
    'https://example.invalid/catalog?ref=PRIVATE\t=PRIVATE';
  assert.equal(t.reviewCsv({source}),'url_group_start_line,source_line,finding_code\r\n'+
    '2,2,REPEATED_VARIANT_KEY\r\n2,4,NO_VARIANT_KEY\r\n2,5,REPEATED_VARIANT_KEY\r\n');
  assert.equal(t.reviewCsv({source:source.split('\n').slice(0,3).join('\n')}),'url_group_start_line,source_line,finding_code\r\n');
});
test('CSV exact round-trip reports an LF-to-bare-CR change without splitting the record',()=>{
  const t=tools.get('csv-multiline-field-roundtrip-review');
  const {before,after,lineEndings}=t.quickDemos.exactBareCR;
  const input={before,after,lineEndings,key:'row_key',notes:'notes',delimiter:'comma'};
  assert.equal(after.replace('\rcall ahead','\ncall ahead'),t.exactFixtures['lf-after']);
  assert.match(t.reviewCsv(input),/\r\n2,2,3,2,2,3,break_encoding_changed\r\n$/);
  assert.match(t.run({...input,lineEndings:'equivalent'}),/Findings: 0/);
  assert.ok(t.isFictionalRun({before:'',after}));
});
test('CSV boundary control keeps quoted newlines and trailing fields when imported with CRLF',()=>{
 const tool=tools.get('csv-record-physical-line-locator'),demo=tool.quickDemos.boundaryRows;
 const input={...demo,data:demo.data.replaceAll('\n','\r\n')+'\r\n'};
 const report=tool.reviewCsv(input);
 assert.equal(report,'lookup_kind,lookup_position,source_record,start_line,end_line,field_count,status\r\nline,3,2,2,3,3,matched\r\nrecord,3,3,4,4,3,matched\r\nrecord,4,4,5,5,3,matched\r\nline,6,,,,,out_of_range\r\n');
 assert.equal(tool.isFictionalRun(input),true);
 assert.equal(tool.isFictionalRun({...input,data:input.data.replace('plain','altered')}),false);
});
test('rapidcsv empty-line example distinguishes blank source record, embedded blank line and backslash-n',()=>{
  const tool=tools.get('csv-record-physical-line-locator');
  const data='id,notes\n1,"top\n\nbottom"\n\n2,top\\nbottom';
  assert.equal(tool.isFictionalRun({data}),true);
  assert.equal(tool.isFictionalRun({data:data.replaceAll('\n','\r\n')+'\r\n'}),true);
  assert.equal(tool.isFictionalRun({data:data.replace('bottom','different')}),false);
  assert.match(tool.reviewCsv({data,where:'data=2,nonblank-data=2,line=3'}),
    /\r\ndata,2,3,5,5,1,matched\r\nnonblank-data,2,4,6,6,2,matched\r\nline,3,2,2,4,2,matched\r\n$/);
});
test('CSV line map shares only positions in request order, marking out-of-range lookups',()=>{
  const id='csv-record-physical-line-locator',tool=tools.get(id);
  const data='\ufeffid;notes\r\n6;"secret; ""text""\r\nmore"\r\n\r\n8;ready\r\n';
  const args={data,where:'line=3, record=4\nline=4,line=6,line=3',delimiter:'semicolon'};
  assert.match(run(id,args),/line=3 → Source record 2.*\nrecord=4 → Source record 4: physical line 5/);
  assert.equal(tool.reviewCsv(args),'lookup_kind,lookup_position,source_record,start_line,end_line,field_count,status\r\n'+
    'line,3,2,2,3,2,matched\r\nrecord,4,4,5,5,2,matched\r\nline,4,3,4,4,1,matched\r\nline,6,,,,,out_of_range\r\nline,3,2,2,3,2,matched\r\n');
  assert.match(run(id,{data:'a\tb\r1\t"x\ry"',delimiter:'tab',where:'line=3'}),/lines 2–3/);
  assert.throws(()=>run(id,{data:'a,"x',where:'line=1'}),/not closed/);
  assert.throws(()=>run(id,{where:'line=0'}),/integer from 1/);
  assert.throws(()=>run(id,{where:'line=1,'.repeat(100)+'line=2'}),/at most 100/);
  assert.equal(tool.isFictionalRun({data:tool.fields[0][2].replace(/\n/g,'\r\n')+'\r\n',where:'line=2,record=3'}),true);
});
test('CSV data ordinals skip the header and only optionally skip physically blank records',()=>{
  const id='csv-record-physical-line-locator',tool=tools.get(id);
  const data='\ufeffdate,description,amount\r\n2026-01-03,"secret\r\ncredit",12.50\r\n2026-01-04,Bus,bad\r\n';
  const header='lookup_kind,lookup_position,source_record,start_line,end_line,field_count,status\r\n';
  assert.equal(tool.reviewCsv({data,where:'data=2,record=3,line=4'}),header+'data,2,3,4,4,3,matched\r\nrecord,3,3,4,4,3,matched\r\nline,4,3,4,4,3,matched\r\n');
  const blanks='h\r\n"a\r\n\r\nb"\r\n\r\n""\r\n \r\ntail';
  assert.equal(tool.reviewCsv({data:blanks,where:'data=2,nonblank-data=2,nonblank-data=3,nonblank-data=4,nonblank-data=5'}),header+
    'data,2,3,5,5,1,matched\r\nnonblank-data,2,4,6,6,1,matched\r\nnonblank-data,3,5,7,7,1,matched\r\nnonblank-data,4,6,8,8,1,matched\r\nnonblank-data,5,,,,,out_of_range\r\n');
  assert.throws(()=>run(id,{data:'\nh\ndata',where:'data=1'}),/require the header in source record 1/);
  assert.match(run(id,{data:'\nh\ndata',where:'record=2'}),/physical line 2/);
  assert.doesNotMatch(run(id,{data,where:'data=1'}),/secret|12\.50/);
});
test('CSV line locator keeps original physical spans when an Excel separator declaration is explicitly enabled',()=>{
  const tool=tools.get('csv-record-physical-line-locator');
  const where='record=1,data=1,line=4,line=1,nonblank-data=2';
  for(const newline of ['\r\n','\n','\r']){
    const data=['\ufeffsep=;','id;memo','1;"PRIVATE','continuation"','2;end'].join(newline);
    const input={data,where,delimiter:'excel-semicolon'};
    const result=tool.runWithLocalPositions(input);
    assert.match(result.text,/record=1 → Source record 1: physical line 2/);
    assert.match(result.text,/data=1 → Source record 2: physical lines 3–4/);
    assert.match(result.text,/line=1 → Physical line 1 is the Excel sep= declaration, not a CSV record/);
    assert.equal(result.positions[2].citedLine,4);
    assert.equal(result.positions.length,4);
    assert.match(result.summary,/Source records: 3.*Physical lines: 5/);
    assert.doesNotMatch(result.text,/PRIVATE|continuation/);
    assert.equal(tool.reviewCsv(input),
      'lookup_kind,lookup_position,source_record,start_line,end_line,field_count,status\r\nrecord,1,1,2,2,2,matched\r\ndata,1,2,3,4,2,matched\r\nline,4,2,3,4,2,matched\r\nline,1,,1,1,,excel_separator_directive\r\nnonblank-data,2,3,5,5,2,matched\r\n');
    assert.match(tool.run({...input,where:'line=1,record=2',delimiter:'semicolon'}),/line=1 → Source record 1: physical line 1/);
    assert.throws(()=>tool.run({...input,delimiter:'semicolon'}),/header-relative lookups.*Allow leading Excel sep=/i);
    assert.throws(()=>tool.reviewCsv({...input,where:'nonblank-data=1',delimiter:'semicolon'}),/header-relative lookups/i);
    assert.throws(()=>tool.run({...input,delimiter:'excel-comma'}),/disagrees/);
  }
  for(const [character,mode] of [[',','excel-comma'],['\t','excel-tab']]){
    const data='sep='+character+'\nid'+character+'note\n1'+character+'test';
    assert.match(tool.run({data,where:'data=1',delimiter:mode}),/physical line 3/);
  }
  assert.match(tool.run({data:'id;note\n1;test',where:'data=1',delimiter:'excel-semicolon'}),/physical line 2/);
  assert.match(tool.run({data:'"sep=";\nid;note',where:'record=1',delimiter:'excel-semicolon'}),/physical line 1/);
  assert.match(tool.run({data:'"sep=";\nid;note',where:'data=1',delimiter:'semicolon'}),/physical line 2/);
  assert.throws(()=>tool.run({data:'sep=;\n',where,delimiter:'excel-semicolon'}),/not followed by a header/);
  assert.throws(()=>tool.run({data:'sep=|\nfixture',where,delimiter:'excel-semicolon'}),/disagrees/);
  assert.equal(tool.isFictionalRun(tool.quickDemos.pipeDirective),true);
  assert.match(tool.reviewCsv(tool.quickDemos.pipeDirective),/record,3,3,5,5,2,matched/);
  const psv='id|note\r\n1|"secret|memo\r\ncontinued"\r\n2|end';
  assert.match(tool.reviewCsv({data:psv,delimiter:'pipe',where:'line=3'}),/line,3,2,2,3,2,matched/);
  const excelPipe={data:'\ufeffsep=|\r\n'+psv,delimiter:'excel-pipe',where:'line=1,data=1,line=4'};
  const positions=tool.reviewCsv(excelPipe);
  assert.match(positions,/line,1,,1,1,,excel_separator_directive/);
  assert.match(positions,/data,1,2,3,4,2,matched/);
  assert.match(positions,/line,4,2,3,4,2,matched/);
  assert.doesNotMatch(positions,/secret|memo|continued/);
  assert.throws(()=>tool.run({...excelPipe,delimiter:'pipe'}),/header-relative lookups/);
  assert.throws(()=>tool.run({...excelPipe,where:'line=4',firstOriginalLine:'11'}),/plain separator/);
  assert.throws(()=>tool.run({data:'sep=;\nid;memo\n'+ 'X'.repeat(1000000),where,delimiter:'excel-semicolon'}),/at most 1,000,000 characters/);
  assert.equal(tool.isFictionalRun({data:'\ufeff'+tool.excelSeparatorFixture.replaceAll('\n','\r\n')+'\r\n'}),true);
});
test('CSV line locator syntax errors keep original physical positions after a separator declaration',()=>{
  const tool=tools.get('csv-record-physical-line-locator');
  assert.throws(()=>tool.runWithLocalPositions({data:'sep=;\r\nid;memo\r\n1;"private\r\nlook"x',where:'data=1',delimiter:'excel-semicolon'}),
    error=>/Physical line 4/.test(error.message)&&error.csvSyntaxPosition.startLine===3&&error.csvSyntaxPosition.inspectLine===4);
});
test('CSV line locator does not count an apparent Excel directive as a header in its summary',()=>{
  const tool=tools.get('csv-record-physical-line-locator');
  const data='\ufeffsep=;\r\nid;memo\r\n1;"private\r\ncontinuation"\r\n2;ready';
  const plain=tool.run({data,where:'',delimiter:'semicolon'});
  assert.match(plain,/Source records: 4.*Header-relative count unavailable: the first line looks like an Excel sep=/);
  assert.doesNotMatch(plain,/If record 1 is the header|private|continuation/);
  const line=tool.runWithLocalPositions({data,where:'line=4',delimiter:'semicolon'});
  assert.match(line.text,/Source record 3: physical lines 3–4/);
  assert.equal(line.summary,plain);
  assert.match(tool.run({data,where:'',delimiter:'excel-semicolon'}),/Source records: 3.*2 data records.*Physical lines: 5/);
  assert.match(tool.run({data:'"sep=";note\r\n1;example',where:'',delimiter:'semicolon'}),/If record 1 is the header: 1 data records/);
});
test('CSV line locator selection exposes only positions, excluding unmatched lookups',()=>{
  const tool=tools.get('csv-record-physical-line-locator');
  const input={data:'id,notes\r\n1,"private\r\n\r\ntext"\r\n\r\n2,end',where:'line=3, line=5, record=99, data=3'};
  const result=tool.runWithLocalPositions(input);
  assert.equal(result.text,tool.run(input));
  assert.equal(JSON.stringify(result.positions),JSON.stringify([
    {label:'line=3 → record 2 (lines 2–4)',start:2,end:4,citedLine:3},
    {label:'line=5 → record 3 (line 5)',start:5,end:5},
    {label:'data=3 → record 4 (line 6)',start:6,end:6}
  ]));
  assert.doesNotMatch(JSON.stringify(result),/private|2,end/);
});
test('CSV line locator counts without a lookup and separates quoted empties from physically blank records',()=>{
  const tool=tools.get('csv-record-physical-line-locator');
  const data='id,body\r\n1,"secret\r\n\r\nbody"\r\n\r\n""\r\n';
  const count=tool.runWithLocalPositions({data,where:' '});
  assert.equal(count.text,'Source records: 4; physically blank records: 1. If record 1 is the header: 3 data records (2 excluding physically blank records). Physical lines: 6; records spanning multiple lines: 1.');
  assert.equal(count.countOnly,true);
  assert.equal(count.positions.length,0);
  assert.equal(tool.runWithLocalPositions({data,where:'line=3'}).summary,count.text);
  assert.match(tool.run({data:'\r\nh\r\nvalue',where:''}),/Header-relative count unavailable/);
  for(const data of ['header','header\r\n','header\n','header\r'])
    assert.match(tool.run({data,where:''}),/0 data records.*Physical lines: 1; records spanning multiple lines: 0/);
  assert.throws(()=>tool.run({data:'a,"open',where:''}),/not closed/);
});
test('CSV line locator returns original physical spans while keeping excerpt-local selection',()=>{
  const tool=tools.get('csv-record-physical-line-locator');
  const data='17,plain\r\n18,"skip\r\n\r\nkeep"\r\n21,last\r\n';
  const input={data,where:'line=2404,record=2,line=2400',firstOriginalLine:'2401'};
  const result=tool.runWithLocalPositions(input);
  assert.match(result.text,/line=2404 → Excerpt record 2: original physical lines 2402–2404 \(excerpt lines 2–4\)/);
  assert.match(result.summary,/Original physical lines covered: 2401–2405/);
  assert.deepEqual([...result.positions].map(({start,end,citedLine})=>[start,end,citedLine]),[[2,4,4],[2,4,undefined]]);
  assert.equal(tool.reviewCsv(input),'lookup_kind,lookup_position,excerpt_record,original_start_line,original_end_line,field_count,status\r\nline,2404,2,2402,2404,2,matched\r\nrecord,2,2,2402,2404,2,matched\r\nline,2400,,,,,out_of_range\r\n');
  assert.throws(()=>tool.run({...input,where:'data=1'}),/header or Excel sep=/);
  assert.throws(()=>tool.run({...input,delimiter:'excel-comma'}),/plain separator/);
  assert.throws(()=>tool.run({...input,firstOriginalLine:'9999998'}),/last original line/);
  assert.throws(()=>tool.run({...input,firstOriginalLine:'1'}),/First original line expects/);
  assert.throws(()=>tool.run({...input,data:'1,"no\nend'}),error=>error.csvSyntaxPosition.inspectLine===1&&error.message.startsWith('In the excerpt:'));
  assert.match(tool.run({...input,where:'line=3',firstOriginalLine:''}),/Source record 2: physical lines 2–4/);
});
test('CSV line locator indexes beyond 5,000 records without collecting cell values',()=>{
  const id='csv-record-physical-line-locator',tool=tools.get(id);
  const data='id,notes\r\n'+'1,fictional filler 1234567\r\n'.repeat(6200)+'42,"Private\r\ntext"\r\n\r\n43,end';
  assert.ok(data.length>140000);
  const args={data,where:'data=6201,nonblank-data=6202,line=6203'};
  assert.match(run(id,args),/data=6201 → Source record 6202: physical lines 6202–6203/);
  assert.match(run(id,args),/nonblank-data=6202 → Source record 6204: physical line 6205/);
  assert.match(tool.reviewCsv(args),/line,6203,6202,6202,6203,2,matched/);
  assert.doesNotMatch(tool.reviewCsv(args),/Private|filler/);
  assert.match(run(id,{data:'h\n'+'x\n'.repeat(49999),where:'data=49999'}),/physical line 50000/);
  assert.throws(()=>run(id,{data:'h\n'+'x\n'.repeat(50000),where:'data=1'}),/at most 50,000 records/);
  assert.throws(()=>run(id,{data:'a'.repeat(1000001),where:'line=1'}),/1,000,000 characters/);
  assert.throws(()=>run(id,{data:data+'\r\n9,"open',where:'line=1'}),/not closed/);
});
test('Bank CSV amount format checks exact printed values without disclosing them',()=>{
  const id='csv-signed-amount-format-preflight',tool=tools.get(id);
  const head='source_record,start_line,end_line,issue\r\n';
  assert.equal(tool.reviewCsv({data:tool.fields[0][2],column:'amount'}),head+'3,4,4,invalid_amount_syntax\r\n4,5,5,too_many_fraction_digits\r\n5,6,6,wrong_decimal_separator\r\n');
  const data='\ufeffmemo;paid\r\n"private\r\nnotes";-3,25\r\n\r\nblank;""\r\nwhitespace;" "\r\nseparator;+5.00\r\nscale;9,999\r\nshort\r\nvalid;+5\r\nwrapped;"5\r\n"\r\n';
  const config={data,column:'paid',delimiter:'semicolon',decimal:'comma',scale:'2'};
  assert.equal(tool.reviewCsv(config),head+'4,5,5,missing_amount\r\n5,6,6,invalid_amount_syntax\r\n6,7,7,wrong_decimal_separator\r\n7,8,8,too_many_fraction_digits\r\n8,9,9,row_width\r\n10,11,12,invalid_amount_syntax\r\n');
  assert.match(run(id,config),/Data records checked: 8\. Empty physical records skipped: 1\. Findings: 6/);
  assert.doesNotMatch(run(id,config)+tool.reviewCsv(config),/private|9,999|notes/i);
  assert.throws(()=>run(id,{...config,data:'paid;paid\r\n0;0'}),/exactly once/);
  assert.throws(()=>run(id,{...config,data:'paid\r\n\r\n'}),/at least one data record/);
  assert.throws(()=>run(id,{...config,scale:'10'}),/0 through 9/);
  assert.equal(tool.reviewCsv({data:'paid\r\n900719925474099312345\r\n',column:'paid',scale:'0'}),head);
});
test('Signed amount whole-part capacity is optional, exact, and ignores valid grouping and leading zeros',()=>{
  const tool=tools.get('csv-signed-amount-format-preflight'),head='source_record,start_line,end_line,issue\r\n';
  const config={data:tool.rangeSample,column:'amount'};
  assert.equal(tool.reviewCsv(config),head);
  assert.equal(tool.reviewCsv({...config,whole:'10'}),head+'4,4,4,too_many_whole_digits\r\n5,5,5,too_many_whole_digits\r\n');
  assert.doesNotMatch(tool.run({...config,whole:'10'}),/10000000000|9999999999/);
  assert.ok(tool.isFictionalRun({data:tool.rangeSample.replaceAll('\n','\r\n')+'\r\n'}));
  assert.equal(tool.reviewCsv({...config,whole:'0',data:'amount\n-000.99\n+00\n01.00'}),head+'4,4,4,too_many_whole_digits\r\n');
  assert.equal(tool.reviewCsv({...config,whole:'4',decimal:'fr-grouped',delimiter:'semicolon',data:'amount\n-1\u202f999,99\n10\u202f000,00\n10\u202f000,001'}),head+'3,3,3,too_many_whole_digits\r\n4,4,4,too_many_fraction_digits\r\n');
  for(const val of ['39','-1','1.5','1e1'])assert.throws(()=>tool.run({...config,whole:val}),/Maximum whole digits/);
});
test('Bank CSV split columns distinguish zero placeholders, invalid sides and competing movements',()=>{
  const id='csv-debit-credit-column-preflight',tool=tools.get(id),prefix='source_record,start_line,end_line,side,issue\r\n';
  const args={debit:'paid',credit:'received',delimiter:'semicolon',decimal:'comma',scale:'2'};
  const data='memo;paid;received\r\n"private\r\ntext";000,00;3,01\r\nconflict;1,00;2,00\r\nzero;;0\r\ninvalid;-1;9.25\r\nmissing;1\r\n\r\nprecision;;0,001\r\n';
  assert.equal(tool.reviewCsv({...args,data}),prefix+'3,4,4,row,both_sides_nonzero\r\n4,5,5,row,neither_side_nonzero\r\n5,6,6,debit,invalid_amount_syntax\r\n5,6,6,credit,wrong_decimal_separator\r\n6,7,7,row,row_width\r\n8,9,9,credit,too_many_fraction_digits\r\n');
  assert.match(run(id,{...args,data}),/Data records checked: 6\. Empty physical records skipped: 1\. Findings: 6/);
  assert.doesNotMatch(run(id,{...args,data}),/private|3,01|9\.25/);
  assert.throws(()=>run(id,{...args,data,credit:'paid'}),/two different/);
  assert.throws(()=>run(id,{...args,data:'paid;paid;received\n1;0;0'}),/exactly once/);
  assert.equal(tool.reviewCsv({...args,data:'paid;received\n000000000000000001;0000,00\n;90071992547409931234,00'}),prefix);
});
test('Bank CSV French grouping is opt-in, exact and shared by both amount layouts',()=>{
  const signed=tools.get('csv-signed-amount-format-preflight'),split=tools.get('csv-debit-credit-column-preflight');
  const args={delimiter:'semicolon',decimal:'fr-grouped',scale:'2'};
  const signedCsv=signed.reviewCsv({...args,data:signed.frenchSample,column:'amount'});
  assert.equal(signedCsv,'source_record,start_line,end_line,issue\r\n4,5,5,bad_grouping\r\n5,6,6,wrong_decimal_separator\r\n');
  assert.equal(split.reviewCsv({...args,data:split.frenchSample,debit:'debit',credit:'credit'}),'source_record,start_line,end_line,side,issue\r\n4,5,5,debit,bad_grouping\r\n5,6,6,row,both_sides_nonzero\r\n');
  assert.equal(signed.isFictionalRun({data:signed.frenchSample.replace(/\n/g,'\r\n')+'\r\n'}),true);
  assert.equal(split.isFictionalRun({data:'debit;credit\n1;0'}),false);
  assert.match(signed.reviewCsv({...args,data:signed.frenchSample,column:'amount',decimal:'comma'}),/2,2,3,invalid_amount_syntax/);
  const data=['paid','1 234 567,89','1\u202f234\u202f567,89','1\u00a0234 567,89','12\u202f34,56','1 234,001','1 234,56 ','12e4'].join('\n');
  assert.equal(signed.reviewCsv({...args,data,column:'paid'}),'source_record,start_line,end_line,issue\r\n4,4,4,bad_grouping\r\n5,5,5,bad_grouping\r\n6,6,6,too_many_fraction_digits\r\n7,7,7,bad_grouping\r\n8,8,8,invalid_amount_syntax\r\n');
  assert.match(split.reviewCsv({...args,data:'debit;credit\n-1 234,56;0',debit:'debit',credit:'credit'}),/debit,invalid_amount_syntax/);
});
test('Bank CSV rejection exercise stays excluded from usage after download',()=>{
  const tool=tools.get('csv-bank-date-order-preflight');
  const data=fs.readFileSync(path.join(__dirname,'../../public/collections/commerce/fictional-bank-date-reject.csv'),'utf8');
  assert.equal(tool.isFictionalRun({data}),true);
  assert.equal(tool.isFictionalRun({data:'\ufeff'+data.replace(/\n/g,'\r\n')}),true);
  assert.equal(tool.isFictionalRun({data:data.replace('77.31','78.31')}),false);
});
test('Bank CSV date preflight finds true day and month ambiguity without guessing',()=>{
  const id='csv-bank-date-order-preflight',tool=tools.get(id),head='source_record,start_line,end_line,level,issue\r\n';
  assert.equal(tool.reviewCsv({data:tool.fields[0][2],column:'posted'}),head+'3,4,4,warning,ambiguous_day_month\r\n4,5,5,error,opposite_order_only\r\n5,6,6,error,invalid_calendar_date\r\n6,7,7,error,format_mismatch\r\n');
  const data='\ufeffposted;memo\r\n02/29/2000;"private\r\nnotes"\r\n02/29/1900;ignore\r\n\r\n01/02/2026;ambiguous\r\n01/01/2026;same\r\n2/03/2026;unpadded\r\n;missing\r\n31/01/2026;different\r\n11/23/2026\r\n';
  const input={data,column:'posted',format:'mdy'};
  assert.equal(tool.reviewCsv(input),head+'3,4,4,error,invalid_calendar_date\r\n5,6,6,warning,ambiguous_day_month\r\n7,8,8,error,format_mismatch\r\n8,9,9,error,missing_date\r\n9,10,10,error,opposite_order_only\r\n10,11,11,error,row_width\r\n');
  assert.doesNotMatch(run(id,input),/private|2026|1900/i);
  const iso='posted\n2000-02-29\n1900-02-29\n0000-01-01\n2025-10-23T00:00:00Z\n2026-01-01 ';
  assert.equal(tool.reviewCsv({data:iso,column:'posted',format:'iso'}),head+'3,3,3,error,invalid_calendar_date\r\n4,4,4,error,invalid_calendar_date\r\n5,5,5,error,format_mismatch\r\n6,6,6,error,format_mismatch\r\n');
  assert.throws(()=>run(id,{data:'posted;posted\n01/01/2026;01/01/2026',column:'posted'}),/exactly once/);
  assert.throws(()=>run(id,{data:'posted\n\n',column:'posted'}),/at least one data record/);
});
test('Bank CSV date evidence is file-wide and independent of the selected slash order',()=>{
  const id='csv-bank-date-order-preflight',tool=tools.get(id);
  const data='posted;memo\n19/04/2026;x\n04/19/2026;x\n04/07/2026;x\n04/04/2026;x';
  for(const format of ['dmy','mdy','iso']){
    assert.match(run(id,{data,format}),/DD\/MM only 1; MM\/DD only 1; meaning changes if swapped 1; same either way 1\.\nThe evidence conflicts/);
  }
  for(const [date,order] of [['19/04/2026','DD/MM'],['04/19/2026','MM/DD']]){
    for(const format of ['dmy','mdy']){
      assert.ok(run(id,{data:'posted\n'+date+'\n04/07/2026',format}).includes(order+' has the only order-specific evidence'));
    }
  }
  const noAnchor='posted;memo\n04/07/2026;x\n04/04/2026;x\n04/19/2026\n31/02/2026;x\n';
  assert.match(run(id,{data:noAnchor}),/DD\/MM only 0; MM\/DD only 0; meaning changes if swapped 1; same either way 1\.\nNo order-specific date evidence/);
  assert.equal(tool.reviewCsv({data:noAnchor,column:'posted'}),'source_record,start_line,end_line,level,issue\r\n2,2,2,warning,ambiguous_day_month\r\n4,4,4,error,row_width\r\n5,5,5,error,invalid_calendar_date\r\n');
  assert.doesNotMatch(run(id,{data:'posted\n2026-04-19\n2026-04-07',format:'iso'}),/Slash-date evidence/);
  assert.equal(tool.isFictionalRun({data:tool.monthlySample.replace(/\n/g,'\r\n')+'\r\n'}),true);
  assert.equal(tool.isFictionalRun({data:tool.monthlySample.replace('780.00','781.00')}),false);
  for(const format of ['dmy','mdy']){
    const input={data:tool.monthlySample,column:'posted',format};
    assert.match(run(id,input),/Errors: 0\. Ambiguity warnings: 2\.[\s\S]*No order-specific date evidence/);
    assert.equal(tool.reviewCsv(input),'source_record,start_line,end_line,level,issue\r\n2,2,2,warning,ambiguous_day_month\r\n3,3,3,warning,ambiguous_day_month\r\n');
  }
});
test('Bank CSV ID overlap distinguishes files and keeps only positions',()=>{
  const id='bank-csv-transaction-id-overlap-check',tool=tools.get(id);
  const args={prior:'ref;memo\r\n001;"one\r\ntwo"\r\n\r\n001;again\r\n1;different\r\nKey;upper',
    incoming:'key;memo\n001;private\nkey;lower\n001 \n001 ;trailing\n;empty\n"weird\nkey";split',priorId:'ref',incomingId:'key',delimiter:'semicolon'};
  assert.match(run(id,args),/Distinct IDs in both files: 1; repeated within prior: 1; repeated within incoming: 0/);
  assert.match(run(id,args),/Incoming exclusions: missing ID 1; wrong field count 1; outer whitespace 1; control character 1/);
  assert.equal(tool.reviewCsv(args),'file,source_record,start_line,end_line,group,issue\r\n'+
    'prior,2,2,3,1,cross_file_with_repetition\r\nprior,4,5,5,1,cross_file_with_repetition\r\n'+
    'incoming,2,2,2,1,cross_file_with_repetition\r\nincoming,4,4,4,,row_width\r\nincoming,5,5,5,,id_outer_whitespace\r\nincoming,6,6,6,,missing_id\r\nincoming,7,7,8,,id_control_character\r\n');
  const clean={...args,prior:'ref\n001\nKey',incoming:'key\n1\nkey'};
  assert.match(run(id,clean),/Distinct IDs in both files: 0/);
  assert.throws(()=>run(id,{...args,prior:'ref;ref\n1;2'}),/prior: the exact ID heading/);
  assert.throws(()=>run(id,{...args,incoming:'key\n\n'}),/incoming: supply at least one/);
  assert.throws(()=>run(id,{...args,incoming:'key\n"unfinished\n'}),/incoming: Physical line/);
});
test('Bank CSV ID overlap differentiates uncomparable inputs from a checked zero',()=>{
  const id='bank-csv-transaction-id-overlap-check';
  const args={prior:'ref,memo\n,empty\n   ,spaces',incoming:'transaction_id,memo\nNO-SHARE,first\nNO-SHARE,second'};
  const result=run(id,args);
  assert.match(result,/Distinct IDs in both files: not evaluated; repeated within prior: 0; repeated within incoming: 1/);
  assert.match(result,/Prior exclusions: missing ID 2\.\nCross-file comparison unavailable/);
  assert.doesNotMatch(result,/NO-SHARE/);
  assert.match(run(id,{...args,prior:'ref,memo\nSOME-ID,different'}),/Distinct IDs in both files: 0/);
});
test('Bank CSV ID overlap compares one selected text field only across unique shared rows',()=>{
  const id='bank-csv-transaction-id-overlap-check',t=tools.get(id);
  const args={prior:t.compareSamples.prior,incoming:t.compareSamples.incoming,priorId:'ref',incomingId:'transaction_id',priorField:'amount',incomingField:'posted_amount'};
  assert.match(run(id,args),/Selected field for shared IDs: same text 1; different text 1; blank on at least one side 1; skipped due to repeated ID 1/);
  assert.doesNotMatch(run(id,args),/125\.75|Fictional/);
  assert.equal(t.reviewCsv(args),'file,source_record,start_line,end_line,group,issue\r\n'+
    'prior,2,2,3,1,selected_field_differs\r\nprior,3,4,4,2,cross_file_id\r\nprior,4,5,5,3,selected_field_empty\r\nprior,5,6,6,4,cross_file_with_repetition\r\n'+
    'incoming,2,2,2,1,selected_field_differs\r\nincoming,3,3,3,2,cross_file_id\r\nincoming,4,4,4,3,selected_field_empty\r\nincoming,5,5,5,4,cross_file_with_repetition\r\nincoming,6,6,6,4,cross_file_with_repetition\r\n');
  assert.match(run(id,{...args,prior:'ref,amount\n001,25.10',incoming:'transaction_id,posted_amount\n001,25.1'}),/same text 0; different text 1/);
  assert.match(run(id,{...args,prior:'ref,amount\r\n001,"x\r\ny"',incoming:'transaction_id,posted_amount\n001,"x\ny"'}),/same text 1; different text 0/);
  assert.throws(()=>run(id,{...args,incomingField:''}),/Enter both comparison headings/);
  assert.throws(()=>run(id,{...args,priorField:'ref'}),/must differ from the ID heading/);
  assert.throws(()=>run(id,{...args,prior:'ref,amount,amount\n001,0,0'}),/comparison heading must occur once/);
  assert.equal(t.isFictionalRun({prior:args.prior,incoming:args.incoming.replace(/\n/g,'\r\n')+'\r\n'}),true);
  assert.equal(t.isFictionalRun({...args,incoming:args.incoming.replace('125.75','225.75')}),false);
});
test('Monthly bank CSV shift uses exact cents and reports movement even when aggregates cancel',()=>{
  const id='bank-csv-monthly-date-shift-review', args={data:'posted;amount\n04/05/2026;0,10\n05/04/2026;0,10\n06/06/2026;9999999999999999,99\n06/06/2026;-9999999999999999,98',decimal:'comma'};
  const out=run(id,args);
  assert.match(out,/Rows that change month: 2; months with a different count or net: 0/);
  assert.match(out,/Both grand totals: \+0\.21/);
  assert.match(out,/2026-06: day-first 2 row\(s\), \+0\.01; month-first 2 row\(s\), \+0\.01/);
  assert.equal(tools.get(id).reviewCsv({...args,dateColumn:'posted',amountColumn:'amount'}),'source_record,start_line,end_line,issue\r\n');
});
test('Monthly bank CSV shift withholds both totals for one-sided, malformed or incomplete records',()=>{
  const id='bank-csv-monthly-date-shift-review';
  const args={data:'memo;posted;amount\n"private\ntext";05/04/2026;1.00\nprivate;19/04/2026;123.876\nprivate;04/19/2026;0\nprivate;31/04/2026;0\nprivate;2026-02-01;0\nprivate;;0\nprivate;04/05/2026\n\n',dateColumn:'posted',amountColumn:'amount'};
  const result=run(id,args);
  assert.match(result,/Monthly comparison withheld: 6 record\(s\)/);
  assert.doesNotMatch(result,/2026|123\.876|private|Both grand totals/);
  assert.equal(tools.get(id).reviewCsv(args),'source_record,start_line,end_line,issue\r\n'+
    '3,4,4,dmy_only\r\n3,4,4,invalid_amount\r\n4,5,5,mdy_only\r\n5,6,6,invalid_calendar_date\r\n6,7,7,format_mismatch\r\n7,8,8,missing_date\r\n8,9,9,row_width\r\n');
  assert.throws(()=>run(id,{...args,dateColumn:'amount'}),/different headings/);
  assert.throws(()=>run(id,{...args,data:'posted;amount;amount\n01/02/2026;0;1'}),/exactly once/);
});
test('Bank posted cutoff uses both inclusive endpoints and preserves equal-net movements',()=>{
  const id='bank-csv-posted-date-cutoff-review',t=tools.get(id);
  const base=Object.fromEntries(t.fields.map(([key,,value])=>[key,value]));
  assert.match(run(id),/Net difference \(posted minus transaction\): 0\.00[\s\S]*Transaction date only: 2 row\(s\), 0\.00/);
  assert.equal(t.reviewCsv(base),'source_record,start_line,end_line,issue\r\n3,3,3,transaction_only\r\n4,4,4,transaction_only\r\n');
  const data='purchase_date;posted_date;amount;memo\n2026-11-30;2026-12-01;+0,01;"private\ntext"\n\n2026-12-31;2026-12-31;9999999999999999,99;x\n2026-12-31;2027-01-01;-9999999999999999,98;x';
  const args={...base,data,delimiter:'semicolon',decimal:'comma'};
  assert.match(run(id,args),/In period by transaction date: 2 row\(s\), \+0\.01\.\nIn period by posted date: 2 row\(s\), \+10000000000000000\.00/);
  assert.equal(t.reviewCsv(args),'source_record,start_line,end_line,issue\r\n2,2,3,posted_only\r\n5,6,6,transaction_only\r\n');
  assert.throws(()=>run(id,{startDate:'2026-12-31',endDate:'2026-12-01'}),/valid inclusive start/);
  assert.throws(()=>run(id,{endDate:'2026-02-29'}),/valid inclusive start/);
  assert.match(run(id,{startDate:'2026-12-31',endDate:'2026-12-31'}),/In period by transaction date: 2 row\(s\), 0\.00/);
});
test('Bank posted cutoff suppresses partial period results and date values in errors',()=>{
  const id='bank-csv-posted-date-cutoff-review',t=tools.get(id);
  const args={...Object.fromEntries(t.fields.map(([key,,value])=>[key,value])),
    data:'purchase_date,posted_date,amount\n2026-12-31,2027-01-02,-90\n2026-02-29,2026-12-04T01:00:00Z,3.141\n2026-12-25,2026-12-25'};
  assert.match(run(id,args),/Period comparison withheld: 2 record/);
  assert.doesNotMatch(run(id,args),/2026|Net difference|in period by transaction date only/i);
  assert.equal(t.reviewCsv(args),'source_record,start_line,end_line,issue\r\n3,3,3,invalid_transaction_date\r\n3,3,3,invalid_posted_date\r\n3,3,3,invalid_amount\r\n4,4,4,row_width\r\n');
  assert.throws(()=>run(id,{postedColumn:'purchase_date'}),/different headings/);
});
test('Bank payment multiplicity preserves every occurrence and compares exact numeric text as cents',()=>{
  const id='bank-csv-payment-multiplicity-review',t=tools.get(id);
  const base=Object.fromEntries(t.fields.map(([key,,value])=>[key,value]));
  assert.equal(t.reviewCsv(base),'file,source_record,start_line,end_line,group,before_count,after_count,issue\r\n'+
    'before,2,2,3,1,2,1,lower_after\r\nbefore,3,4,5,1,2,1,lower_after\r\nbefore,4,6,6,2,1,2,higher_after\r\n'+
    'after,2,2,3,1,2,1,lower_after\r\nafter,3,4,4,2,1,2,higher_after\r\nafter,4,5,5,2,1,2,higher_after\r\n');
  const before='posted;amount;memo\r\n2026-12-05;-8,60;"x\r\ny"\r\n\r\n2026-12-05;-8,6;"x\r\ny"';
  const after='posted;amount;memo\n2026-12-05;-8,6;"x\ny"\n2026-12-05;-8,6;"x\ny"';
  const args={...base,before,after,delimiter:'semicolon',decimal:'comma'};
  assert.match(run(id,args),/fewer occurrences after: 0; more after: 0; repeated with equal counts: 1/);
  assert.match(run(id,args),/different amount spellings: 1; of these, unchanged occurrence counts: 1/);
  assert.equal(t.reviewCsv(args),'file,source_record,start_line,end_line,group,before_count,after_count,issue\r\n');
  const different={...args,after:after.replaceAll('"x\ny"','"X\ny"')};
  assert.match(run(id,different),/fewer occurrences after: 1; more after: 1; repeated with equal counts: 0/);
  assert.doesNotMatch(run(id,different),/different amount spellings/);
  assert.match(run(id,{...args,after:'posted;amount;memo'}),/header only; confirm it is genuinely empty/);
  assert.throws(()=>run(id,{...args,after:'posted;amount;memo;memo\n2026-12-05;0;x;x'}),/after: each selected heading/);
});
test('Bank payment multiplicity does not flag the reordered non-ASCII control or count it as live input',()=>{
  const id='bank-csv-payment-multiplicity-review',t=tools.get(id);
  const control=t.quickDemos.unicodeReordered;
  assert.notEqual(control.after,control.before);
  assert.deepEqual(control.after.split('\n').slice(1),control.before.split('\n').slice(1).reverse());
  assert.match(run(id,t.quickDemos.unicode),/fewer occurrences after: 1; more after: 0/);
  assert.match(run(id,control),/fewer occurrences after: 0; more after: 0/);
  assert.equal(t.reviewCsv(control),'file,source_record,start_line,end_line,group,before_count,after_count,issue\r\n');
  assert.ok(t.isFictionalRun({...control,after:control.after+'\n'}));
});
test('Bank payment multiplicity detects spelling distribution shifts, not order changes',()=>{
  const id='bank-csv-payment-multiplicity-review',t=tools.get(id),{before,after}=t.quickDemos.spellingMix;
  const [header,...rows]=before.split('\n');
  const reported=run(id,{before,after});
  assert.match(reported,/fewer occurrences after: 0; more after: 0; repeated with equal counts: 1/);
  assert.match(reported,/different amount spellings: 1; of these, unchanged occurrence counts: 1/);
  assert.doesNotMatch(reported,/-25\.10|Fictional supplies/);
  assert.doesNotMatch(run(id,{before,after:[header,...rows.reverse()].join('\n')}),/different amount spellings/);
  const unequal=[header,...before.split('\n').slice(1),rows[0]].join('\n');
  assert.match(run(id,{before,after:unequal}),/more after: 1/);
  assert.doesNotMatch(run(id,{before,after:unequal}),/different amount spellings/);
  const base=Object.fromEntries(t.fields.map(([key,,value])=>[key,value]));
  assert.equal(t.reviewCsv({...base,before,after}),'file,source_record,start_line,end_line,group,before_count,after_count,issue\r\n');
  assert.ok(t.isFictionalRun({before,after}));
});
test('Bank payment multiplicity finds the two changed groups in the cent-collision exercise',()=>{
  const id='bank-csv-payment-multiplicity-review',t=tools.get(id);
  const asset=name=>fs.readFileSync(path.join(__dirname,'../../public/collections/commerce',name),'utf8');
  const before=asset('bank-csv-cent-collision.csv'),after=asset('bank-csv-cent-collision-readback.csv');
  const args={before,after,dateColumn:'Date',amountColumn:'Amount',memoColumn:'Description'};
  const result=run(id,args);
  assert.match(result,/before 4; after 4\.\nGroups with fewer occurrences after: 1; more after: 1/);
  assert.doesNotMatch(result,/2026-03-12|90071992547409|Ordinary control/);
  assert.equal(t.reviewCsv(args),'file,source_record,start_line,end_line,group,before_count,after_count,issue\r\n'+
    'before,2,2,2,1,1,0,lower_after\r\nbefore,3,3,3,2,1,2,higher_after\r\nafter,2,2,2,2,1,2,higher_after\r\nafter,3,3,3,2,1,2,higher_after\r\n');
  assert.equal(t.isFictionalRun(args),true);
  assert.equal(t.isFictionalRun({...args,after:after.replace('Ordinary control','private')}),false);
});
test('Bank payment multiplicity withholds partial groups and exports only invalid row locations',()=>{
  const id='bank-csv-payment-multiplicity-review',t=tools.get(id);
  const args={...Object.fromEntries(t.fields.map(([key,,value])=>[key,value])),
    after:'posted,amount,memo\n2026-12-05,-25.10,private\n2026-02-29,0,private\n2026-12-05,1.001,private\n2026-12-05,0,\n2026-12-05,0'};
  assert.match(run(id,args),/Group comparison withheld: invalid rows before 0; after 4/);
  assert.doesNotMatch(run(id,args),/Groups with fewer|private|2026/);
  assert.equal(t.reviewCsv(args),'file,source_record,start_line,end_line,group,before_count,after_count,issue\r\n'+
    'after,3,3,3,,,,invalid_date\r\nafter,4,4,4,,,,invalid_amount\r\nafter,5,5,5,,,,missing_memo\r\nafter,6,6,6,,,,invalid_row_width\r\n');
});
test('Bank payment multiplicity uses independently selected after layout, without renumbering',()=>{
  const id='bank-csv-payment-multiplicity-review',t=tools.get(id);
  const base=Object.fromEntries(t.fields.map(([key,,value])=>[key,value]));
  const args={...base,after:t.mappedAfterSample,afterDateColumn:'Booking date',afterAmountColumn:'Net',
    afterMemoColumn:'Description',afterDelimiter:'semicolon',afterDecimal:'comma'};
  assert.equal(run(id,args),run(id,base).replace(/^Shared groups with different amount spellings:.*\n/m,''));
  assert.equal(t.reviewCsv(args),t.reviewCsv(base));
  assert.throws(()=>run(id,{...args,afterDateColumn:''}),/after: each selected heading/);
  assert.throws(()=>run(id,{...args,afterAmountColumn:'Description'}),/after: choose three different headings/);
  assert.match(run(id,{...args,afterDecimal:'same'}),/invalid rows before 0; after 3/);
  assert.equal(t.isFictionalRun({...args,after:args.after.replace(/\n/g,'\r\n')+'\r\n'}),true);
  assert.equal(t.isFictionalRun({...args,after:args.after.replace('25,10','35,10')}),false);
});
test('Bank payment multiplicity reads independently selected debit and credit headings without rewriting rows',()=>{
  const id='bank-csv-payment-multiplicity-review',t=tools.get(id);
  const base=Object.fromEntries(t.fields.map(([key,,value])=>[key,value]));
  const args={...base,after:t.splitAfterSample,afterDateColumn:'Booking date',afterMemoColumn:'Description',
    afterDebitColumn:'Debit',afterCreditColumn:'Credit',afterDelimiter:'semicolon',afterDecimal:'comma'};
  assert.equal(run(id,args),run(id,base).replace(/^Shared groups with different amount spellings:.*\n/m,''));
  assert.equal(t.reviewCsv(args),t.reviewCsv(base));
  assert.equal(t.isFictionalRun(args),true);
  assert.throws(()=>run(id,{...args,afterCreditColumn:''}),/after: select both debit and credit headings/);
  assert.throws(()=>run(id,{...args,afterCreditColumn:'Debit'}),/after: choose four different headings/);
  const after='Description;Debit;Credit;Booking date\na;25,10;1;2026-12-05\nb;-10,00;;2026-12-05\nc;0;0;2026-12-05\nd;;0,001;2026-12-05';
  assert.match(run(id,{...args,after}),/Group comparison withheld: invalid rows before 0; after 4/);
  assert.equal(t.reviewCsv({...args,after}),'file,source_record,start_line,end_line,group,before_count,after_count,issue\r\n'+
    [2,3,4,5].map(n=>'after,'+n+','+n+','+n+',,,,invalid_split_amount\r\n').join(''));
  const deposit={...base,before:'posted,debit,credit,memo\n2026-12-05,,12.50,deposit',beforeDebitColumn:'debit',beforeCreditColumn:'credit',
    after:'posted,amount,memo\n2026-12-05,+12.5,deposit'};
  assert.match(run(id,deposit),/fewer occurrences after: 0; more after: 0/);
});
test('Bank CSV direction assigns a sign once and withholds totals when any row cannot be read',()=>{
  const id='bank-csv-amount-direction-preflight',t=tools.get(id);
  const base=Object.fromEntries(t.fields.map(([key,,value])=>[key,value]));
  assert.match(run(id,base),/Net with direction labels: \+1157\.67\. Raw sum without labels: \+1242\.33\./);
  assert.match(run(id,base),/Raw sum minus direction net: \+84\.66\. Unsigned outflows assigned a minus sign: 1\.\nRecord 2 \(physical lines 2–3\): sign applied by outflow label/);
  assert.deepEqual(JSON.parse(JSON.stringify(t.fixtureExpected())).outflow_source_ranges,[{source_record:2,start_line:2,end_line:3}]);
  assert.match(run(id,{...base,data:'memo;amount;type\nx;0,00;Debit\ny;5,00;Credit'}),/Raw sum minus direction net: 0\.00\. Unsigned outflows assigned a minus sign: 0\./);
  assert.match(run(id,{...base,data:'memo;amount;type\nx;9999999999999999,99;Debit'}),/Raw sum minus direction net: \+19999999999999999\.98\./);
  assert.equal(t.reviewCsv(base),'source_record,start_line,end_line,issue\r\n');
  const dutch={...base,outflow:'Af',inflow:'Bij',data:base.data.replace('Debit','Af').replace('Credit','Bij')};
  assert.equal(run(id,dutch),run(id,base));
  const signed={...base,mode:'signed',data:base.data.replace('42,33','-42,33').replace('1200,00','+1200,00')};
  assert.match(run(id,signed),/Signed net: \+1157\.67\. No signs were reapplied/);
  const mixed={...signed,data:signed.data+'\nPrivate;42,33;Debit\nX;;Credit\nY;1,00;credit\nZ;1,00;\nwide;1,00;Credit;extra'};
  assert.match(run(id,mixed),/Rows checked: 7[\s\S]*Net withheld/);
  assert.doesNotMatch(run(id,mixed),/1157\.67|Private/);
  assert.doesNotMatch(run(id,{...base,data:base.data+'\nunmapped;1,00;Other'}),/84\.66|sign applied by outflow label/);
  assert.equal(t.reviewCsv(mixed),'source_record,start_line,end_line,issue\r\n4,5,5,conflicting_sign\r\n5,6,6,missing_amount\r\n6,7,7,unknown_direction\r\n7,8,8,missing_direction\r\n8,9,9,row_width\r\n');
  assert.match(run(id,{...signed,mode:'magnitude'}),/Finding[s]: 2[\s\S]*must not have a plus or minus sign/);
  assert.throws(()=>run(id,{...base,inflow:'Debit'}),/two different nonblank/);
  assert.throws(()=>run(id,{...base,data:base.data.replace('memo;','amount;')}),/exactly once/);
  assert.equal(t.isFictionalRun({...base,data:'\ufeff'+base.data.replace(/\n/g,'\r\n')+'\r\n'}),true);
});
test('CSVW expected aliases are positional, case-sensitive and distinguish missing columns',()=>{
  const id='csvw-positional-header-title-review';
  assert.match(run(id,{observed:'["ORDER_ID"]',aliases:'[["id","order_id"],"x"]'}),/observed "ORDER_ID".*\nColumn 2: supplied header has no column here/);
  assert.match(run(id,{observed:'["order_id","x"]',aliases:'[["id","order_id"],"x"]'}),/findings: 0/);
});
test('CSVW local header import only copies the first record and exports positions without titles',async()=>{
  const id='csvw-positional-header-title-review',t=tools.get(id);
  const header='\ufeff"SECRET;key";"Line\r\nitem";" Title ";"has ""quotes"""\r\n';
  const source=Buffer.concat([Buffer.from(header),Buffer.alloc(100000,0xff)]);
  let requested;
  const file={size:source.length,slice(start,end){requested=[start,end];return new Blob([source.subarray(start,end)]);}};
  const observed=await t.readCsvHeader(file,{delimiter:'semicolon'});
  assert.deepEqual(requested,[0,65536]);
  assert.deepEqual(JSON.parse(observed),['SECRET;key','Line\nitem',' Title ','has "quotes"']);
  const aliases=JSON.stringify([['id','SECRET;key'],'Line\nitem','Title']);
  assert.match(run(id,{observed,aliases}),/findings: 2/);
  assert.equal(t.reviewCsv({observed,aliases}),'column,issue\r\n3,title_mismatch\r\n4,extra_column\r\n');
  assert.equal(await t.readCsvHeader(new Blob(['0001\titem\nPRIVATE\tSECRET']),{delimiter:'tab'}),'["0001","item"]');
  await assert.rejects(t.readCsvHeader(new Blob(['"unclosed\n'])),/not closed/);
  await assert.rejects(t.readCsvHeader(new Blob([Buffer.from([0xff])])),/not valid UTF-8/);
  await assert.rejects(t.readCsvHeader(new Blob(['\nignore,data'])),/nonblank first record|nonempty CSV/);
  await assert.rejects(t.readCsvHeader(new Blob(['a'.repeat(65537)])),/within 64 KiB/);
});
test('blank record audit distinguishes syntax from whitespace and quoted line breaks',()=>{
  const id='csv-blank-record-count-review',t=tools.get(id);
  const data='\ufeffid;note\r\nx;"x\r\n\r\ny"\r\n\r\n;\r\n"";""\r\n \t; \r\n"";"\n"\r\n';
  const args={data,delimiter:'semicolon',header:'yes'};
  assert.match(run(id,args),/without dropping any: 6.*\n.*blank physical lines: 5.*\n.*all-empty field records: 3.*\n.*space-or-tab-only records: 2/);
  assert.equal(t.reviewCsv(args),'source_record,start_line,end_line,field_count,issue\r\n'+
    '3,5,5,1,blank_physical_line\r\n4,6,6,2,empty_fields\r\n5,7,7,2,empty_fields\r\n6,8,8,2,space_or_tab_only\r\n');
  assert.match(run(id,{data:';\n\u00a0;',delimiter:'semicolon',header:'no'}),/without dropping any: 2.*\n.*blank physical lines: 2.*\n.*all-empty field records: 1/);
  assert.throws(()=>run(id,{data:'x,"unterminated\n'}),/not closed/);
});
test('CSVW nonempty null markers are not replaced by defaults and spaces remain lexical',()=>{
  const id='csvw-string-null-default-preview';
  assert.match(run(id,{value:'"NA"'}),/Semantic value: null.*\nRequired finding/);
  assert.match(run(id,{value:'" NA "'}),/Semantic value: " NA ".*\nNo required/);
});
test('CSVW string lists distinguish empty required lists, null wholes and null components',()=>{
  const id='csvw-string-list-separator-preview',meta='{"separator":"|","null":["","NA"],"required":true}';
  assert.match(run(id,{value:'""',meta}),/Semantic value: \[\].*\n.*\nRequired finding/);
  assert.match(run(id,{value:'"NA"',meta}),/Whole-cell null marker matched/);
  assert.match(run(id,{value:'"one||space "',meta}),/Semantic value: \["one",null,"space "\]/);
});
test('CSVW primary keys preserve order, leading zeros, and embedded separator-like characters',()=>{
  const id='csvw-composite-primary-key-duplicates';
  const rows=JSON.stringify([['west|x','12'],['west','x|12'],['west','001'],['west','1'],['west','001']]);
  assert.match(run(id,{rows}),/duplicate tuple groups: 1.*\nDuplicate row group: 3, 5/);
  assert.throws(()=>run(id,{rows:'[["west",1]]'}),/Invalid primary key/);
});
test('CSVW invoice exercise flags only the repeated line key, not a repeated invoice number',()=>{
  const tool=tools.get('csvw-composite-primary-key-duplicates');
  const output=tool.run(tool.invoiceKeyExample);
  assert.equal(output,'Data rows: 4; duplicate key groups: 1; rows with empty key cells: 0.\nDuplicate key at physical lines: 4, 5.');
  assert.equal(tool.run({width:'2',rows:tool.invoiceKeys}),'Rows: 4; duplicate tuple groups: 1; rows with null components: 0.\nDuplicate row group: 3, 4.');
  assert.doesNotMatch(output,/001|002|9\.00/);
  assert.equal(tool.isFictionalRun({rows:'\uFEFF'+tool.invoiceKeyExample.rows.replace(/\n/g,'\r\n')+'\r\n'}),true);
  assert.equal(tool.isFictionalRun({rows:tool.invoiceKeys}),true);
});
test('CSV primary key review preserves exact text and points to physical records after quoted line breaks',()=>{
  const id='csvw-composite-primary-key-duplicates';
  const check=(rows,columns='invoice\nline',format='semicolon')=>run(id,{format,columns,rows});
  assert.equal(check('line;note;invoice\r\n1;"Private\r\nnote";001\r\n1;other;1\r\n\r\n1;different;001\r\n;hidden;001'),
    'Data rows: 4; duplicate key groups: 1; rows with empty key cells: 1.\nDuplicate key at physical lines: 2–3, 6.\nEmpty key cells at physical lines: 7.');
  assert.match(check('invoice\tline\n001\t1\n001 \t1','invoice\nline','tab'),/duplicate key groups: 0/);
  assert.throws(()=>check('invoice;line;line\n001;1;1'),/exactly once/);
  assert.throws(()=>check('invoice;line\n001;1','Invoice\nline'),/exactly once/);
  assert.throws(()=>check('invoice;line\n001;1','invoice\ninvoice'),/distinct key column/);
  assert.throws(()=>check('invoice;line\n001;1\nprivate'),/Physical line 3: record width/);
  assert.throws(()=>check('invoice;line\n001;"private'),/Physical line 2: Quoted field/);
});
test('CSVW duplicate review exports only positions and issue codes for CSV and JSON',()=>{
  const tool=tools.get('csvw-composite-primary-key-duplicates');
  assert.equal(tool.reviewCsv({...tool.invoiceKeyExample,rows:'invoice_id,line_id,amount\nPRIVATE,3,"x\ny"\nHIDDEN,,12\nPRIVATE,3,83'}),
    'position_unit,start,end,group_first_start,issue\r\nphysical_line,2,3,2,duplicate_key\r\nphysical_line,4,4,,empty_key_cell\r\nphysical_line,5,5,2,duplicate_key\r\n');
  assert.equal(tool.reviewCsv({width:'2',rows:'[["PRIVATE","3"],[null,"3"],["PRIVATE","3"]]'}),
    'position_unit,start,end,group_first_start,issue\r\ntuple_index,1,1,1,duplicate_key\r\ntuple_index,2,2,,null_key_component\r\ntuple_index,3,3,1,duplicate_key\r\n');
  assert.equal(tool.reviewCsv({width:'1',rows:'[["no finding"]]'}),'position_unit,start,end,group_first_start,issue\r\n');
});
test('supplier key-scope download retains company scope and leading zeroes',()=>{
  const tool=tools.get('csvw-composite-primary-key-duplicates');
  const rows=fs.readFileSync(path.join(__dirname,'../../public/collections/commerce/fictional-supplier-key-scope.csv'),'utf8');
  const input={format:'comma',columns:'company_code\nsupplier_id',payload:'master_status',rows};
  assert.match(tool.run(input),/physical lines: 2, 5 — known selected values conflict/);
  assert.match(tool.run({...input,columns:'supplier_id'}),/physical lines: 2, 3, 5 — known selected values conflict/);
  assert.equal(tool.reviewCsv(input),'position_unit,start,end,group_first_start,issue\r\nphysical_line,2,2,2,duplicate_key_values_conflict\r\nphysical_line,5,5,2,duplicate_key_values_conflict\r\n');
});
test('CSVW repeat groups distinguish conflicting, matching and missing selected values without exposing them',()=>{
  const tool=tools.get('csvw-composite-primary-key-duplicates');
  const input={format:'comma',columns:'conversation_id',payload:'vendor_billed\nissue_addressed',rows:tool.conversationBillingCsv};
  assert.match(tool.run(input),/lines: 2, 3 — selected values agree\.\n[^\n]*4, 5 — known selected values conflict\.\n[^\n]*6, 7 — one or more selected values are missing/);
  assert.equal(tool.reviewCsv(input),'position_unit,start,end,group_first_start,issue\r\nphysical_line,2,2,2,duplicate_key_values_match\r\nphysical_line,3,3,2,duplicate_key_values_match\r\nphysical_line,4,4,4,duplicate_key_values_conflict\r\nphysical_line,5,5,4,duplicate_key_values_conflict\r\nphysical_line,6,6,6,duplicate_key_values_missing\r\nphysical_line,7,7,6,duplicate_key_values_missing\r\n');
  assert.doesNotMatch(tool.run(input),/demo-|vendor_billed|issue_addressed/);
  assert.throws(()=>tool.run({...input,payload:'conversation_id'}),/not key columns/);
  assert.throws(()=>tool.run({...input,payload:'vendor_billed\nprivate-field'}),/exactly once/);
  assert.throws(()=>tool.run({...input,format:'json'}),/require CSV or TSV/);
  assert.match(tool.run({...input,rows:'conversation_id,vendor_billed,issue_addressed\nprivate,N,\nprivate,Y,N'}),/known selected values conflict/);
});
test('CSVW foreign coverage never counts duplicate referenced rows as one valid target',()=>{
  const id='csvw-composite-foreign-key-coverage';
  assert.match(run(id,{width:'1',source:'[["1"],["001"],[null]]',target:'[["1"],["1"],["001"],[null]]'}),/exactly one match: 1.*\nMissing reference rows: none.*\nAmbiguous reference rows: 1.*\n.*: 3/);
});
test('OpenMage two-column example finds the missing row and excludes both public fixtures',()=>{
  const id='csvw-composite-foreign-key-coverage',t=tools.get(id);
  const {openMageMissing:missing,openMageControl:control}=t.quickDemos;
  assert.match(run(id,missing),/exactly one match: 3\.\nMissing reference rows: 4\./);
  assert.match(run(id,control),/exactly one match: 4\.\nMissing reference rows: none\./);
  assert.equal(t.isFictionalRun(missing),true);
  assert.equal(t.isFictionalRun(control),true);
  assert.equal(t.isFictionalRun({source:JSON.stringify(JSON.parse(missing.target).reverse(),null,2)+'\r\n',target:missing.source}),true);
  assert.equal(t.isFictionalRun({source:'[["private","base"]]',target:control.target}),false);
  assert.match(run(id,{...control,target:'[["child-blue-m","trade"]]'}),/Missing reference rows: 1, 2, 3\./);
});
test('PDF filename demo preserves exact names, reports both directions and skips demo usage',()=>{
  const id='csvw-composite-foreign-key-coverage', t=tools.get(id);
  const {pdfFilenameForward:forward,pdfFilenameReverse:reverse}=t.quickDemos;
  assert.equal(forward.source,reverse.target);
  assert.equal(forward.target,reverse.source);
  assert.match(run(id,forward),/exactly one match: 1\.\nMissing reference rows: 2, 3\.\nAmbiguous reference rows: 1\./);
  assert.match(run(id,reverse),/exactly one match: 3\.\nMissing reference rows: 3\.\nAmbiguous reference rows: none\./);
  assert.equal(t.isFictionalRun(forward),true);
  assert.equal(t.isFictionalRun({...reverse,source:JSON.stringify(JSON.parse(reverse.source).reverse(),null,2)}),true);
  assert.equal(t.isFictionalRun({...forward,target:'[["policy-0007.pdf"]]'}),false);
});
test('RFC 7111 clamps out-of-range upper bounds without losing other components',()=>{
  const id='csv-fragment-selector-bounds-preview';
  assert.equal(run(id,{selector:'#row=2-9007199254740993;5-3;*;8'}),'Selection 1: rows 2–5.\nSelection 2: ignored (outside or inverse).\nSelection 3: rows 5–5.\nSelection 4: ignored (outside or inverse).');
  assert.match(run(id,{selector:'#col=2-*'}),/columns 2–4/);
  assert.throws(()=>run(id,{selector:'#cell=0,2'}),/start at 1/);
});
test('CSVW bigint integer constraints evaluate both negative and very large exclusive bounds',()=>{
  const id='csvw-exact-integer-value-constraints';
  assert.match(run(id,{value:'-9007199254740994',bounds:'{"minExclusive":"-9007199254740995","maximum":"-9007199254740994"}'}),/fits all/);
  assert.match(run(id,{value:'+0',bounds:'{"minExclusive":"0"}'}),/not greater/);
  assert.throws(()=>run(id,{bounds:'{"maximum":9007199254740993}'}),/integer text/);
});
test('PDF final startxref tie-out does not round large offsets',()=>{
  const id='pdf-startxref-offset-tieout';
  assert.match(run(id,{declared:'9007199254740993',observed:'9007199254740994',marker:'9007199254741000',file:'9007199254741010'}),/Observed minus declared offset: 1/);
  assert.match(run(id,{declared:'16222'}),/not before/);
  assert.throws(()=>run(id,{marker:'16222'}),/inside the file/);
});
test('PDF classic xref frees distinguish object number from offset and preserve the 20-byte framing',()=>{
  const id='pdf-classic-xref-entry-readback',raw=s=>Buffer.from(s,'ascii').toString('hex');
  assert.match(run(id,{dump:raw('0000000007 65535 f \n')}),/Free entry, next free object number: 7.*\nGeneration: 65535/);
  assert.throws(()=>run(id,{dump:raw('0000000007 65535 f\n')}),/exactly 20/);
});
test('PDF xref binary fields are big endian with omitted value defaults',()=>{
  const id='pdf-xref-stream-entry-readback';
  assert.match(run(id,{w:'0 8 0',dump:'00 20 00 00 00 00 00 01'}),/offset 9007199254740993; generation 0/);
  assert.match(run(id,{w:'1 0 0',dump:'ff'}),/Unrecognized type 255/);
  assert.throws(()=>run(id,{w:'1 4 3'}),/exactly 8/);
});
test('PDF xref decoded stream length uses implicit Index or checks ordered non-overlapping pairs',()=>{
  const id='pdf-xref-stream-decoded-length-review';
  assert.match(run(id,{index:'',measured:'300'}),/Covered entries: 50 × 6.*\n.*\nObserved decoded length matches/);
  assert.throws(()=>run(id,{index:'0 5 4 2'}),/overlaps/);
  assert.throws(()=>run(id,{index:'49 2'}),/exceeds \/Size/);
});
test('PDF object-relative offsets use /First and report bad ordering separately',()=>{
  const id='pdf-object-stream-offset-readback';
  assert.match(run(id,{pairs:'25 2\n34 1\n90 93'}),/first pair offset is not zero.*\nObject 34 starts at 37 — offset does not increase.*\nObject 90 starts at 129/);
  assert.throws(()=>run(id,{first:'130'}),/inside the decoded stream/);
});
test('PDF linearized hint range accepts an exclusive end equal to measured EOF',()=>{
  const id='pdf-linearization-dictionary-boundary-review';
  assert.match(run(id,{declared:'51000',main:'51000',hint:'50020 980'}),/Declared file length matches.*\n.*\n\/T position 51000 is not inside.*\nHint 1: \[50020, 51000\) fits/);
  assert.throws(()=>run(id,{hint:'1000 10 4000'}),/two or four/);
});
test('PDF Prev distinguishes missing pointers, repeated offsets and non-decreasing order',()=>{
  const id='pdf-prev-xref-chain-review';
  assert.match(run(id,{links:'15000 8600\n8600 15000'}),/Loop: revisits 15000/);
  assert.match(run(id,{links:'15000 8600'}),/missing link row at 8600/);
  assert.match(run(id,{links:'15000 16000'}),/Non-decreasing \/Prev/);
});
test('PDF rotated physical size handles negative quarter turns and an omitted UserUnit',()=>{
  const id='pdf-rotated-page-userunit-size';
  assert.match(run(id,{rotate:'-90',unit:''}),/Normalized rotation: 270°.*\nDisplay size: 252\.000 × 360\.000 pt/);
  assert.throws(()=>run(id,{rotate:'45'}),/multiple of 90/);
});
test('PDF Catalog version cannot downgrade the version declared in the header',()=>{
  const id='pdf-header-catalog-version-readback';
  assert.match(run(id,{head:'%PDF-2.0',catalog:'/1.7'}),/does not raise/);
  assert.match(run(id,{head:'%PDF-1.3',catalog:'/1.7'}),/do not rely/);
});
test('PDF page tree counts a subtree by its declaration rather than as one item',()=>{
  const id='pdf-page-tree-count-tieout';
  assert.match(run(id,{count:'3',kids:'/Page\n/Pages 4'}),/Computed descendant count.*5.*\nComputed minus parent \/Count: 2/);
  assert.throws(()=>run(id,{kids:'Pages'}),/plus its declared count/);
});
test('OPC relationship sidecar placement distinguishes package root and root-level part',()=>{
  const id='opc-relationships-sidecar-path';
  assert.match(run(id,{source:'/'}),/_rels\/\.rels\.$/);
  assert.match(run(id,{source:'/manifest.xml'}),/_rels\/manifest\.xml\.rels\.$/);
  assert.throws(()=>run(id,{source:'/_rels/.rels'}),/cannot itself/);
});
test('OPC target resolution uses the source directory and refuses external and above-root paths',()=>{
  const id='opc-internal-target-part-readback';
  assert.match(run(id,{source:'/',target:'word/./document.xml',member:'WORD/Document.XML'}),/\/word\/document.xml\..*\nObserved member matches/);
  assert.match(run(id,{target:'/media/item.bin',member:'ppt/media/item.bin'}),/does not match/);
  assert.throws(()=>run(id,{source:'/',target:'../media.png'}),/above the package root/);
  assert.throws(()=>run(id,{target:'https://example.com/icon.xml'}),/invalid segment/);
});
test('OPC content types use override precedence and ASCII-case-equivalent names',()=>{
  const id='opc-content-type-precedence-review';
  assert.equal(run(id,{part:'/WORD/OTHER.XML',map:'Default xmL text/xml'}),'Declared content type: text/xml (Default for .xml).');
  assert.match(run(id,{part:'/unmapped.bin'}),/No declaration found/);
  assert.throws(()=>run(id,{map:'Default xml text/xml\nDefault XML application/xml'}),/Duplicate Default/);
});
test('XLSX shared strings are indexed from zero and an empty table has no valid indices',()=>{
  const id='xlsx-shared-string-index-bounds';
  assert.match(run(id,{entries:'0',rows:'A1 0'}),/no valid indices.*\nChecked 1 cell\(s\); 1 out of bounds/);
  assert.throws(()=>run(id,{rows:'a1 0\nA1 1'}),/Repeat cell A1 only once/);
});
test('XLSX dimension includes the lower-right cell on the largest supported grid',()=>{
  const id='xlsx-sheet-dimension-bounds-review';
  assert.match(run(id,{ref:'XFC1048575:XFD1048576',observed:'XFD1048576,XFC1048575'}),/2 columns × 2 rows.*\n.*\nAll listed cells fit/);
  assert.throws(()=>run(id,{ref:'A1:XFE1'}),/exceeds/);
  assert.throws(()=>run(id,{ref:'A12:Z1'}),/top-left corner/);
});
test('DOCX section base dimensions retain the stored orientation and reject negative margins',()=>{
  const id='docx-section-body-twip-budget';
  assert.match(run(id,{w:'1440',h:'2880',edges:'0,0,0,0'}),/25\.400 × 50\.800 mm/);
  assert.match(run(id,{w:'2880'}),/No positive base body rectangle/);
  assert.throws(()=>run(id,{edges:'0,0,-1,0'}),/Margin 3/);
});
test('DOCX grid uses exact raw twips independently of its rounded mm display',()=>{
  const id='docx-table-grid-width-tieout';
  assert.match(run(id,{widths:'1,1439',budget:'1440'}),/1440 twips \(25\.400 mm\).*\nGrid total matches/);
  assert.match(run(id,{widths:'100,1439',budget:'2000'}),/Grid minus supplied width: -461/);
  assert.match(run(id,{widths:'5782,3855,0',budget:'9638'}),/Grid minus supplied width: -1 twips\.\nZero-width grid columns: 3/);
});
test('PPTX slide aspect matches equivalent terms without rounding',()=>{
  const id='pptx-slide-emu-size-readback';
  assert.match(run(id,{ratio:'1920:1080'}),/Expected ratio matches/);
  assert.match(run(id,{cx:'9144000',ratio:'16:9'}),/Aspect: 4:3.*\n.*\nExpected ratio does not match/);
  assert.match(run(id,{baseline:'9144000,5143500'}),/changed, same aspect ratio.*\nCurrent minus baseline: 3048000 EMU wide; 1714500 EMU high/);
  assert.match(run(id,{baseline:'12192000,6858000'}),/Exact canvas: unchanged/);
  assert.match(run(id,{baseline:'9144000,6858000'}),/changed, different aspect ratio/);
  assert.throws(()=>run(id,{baseline:'unreadable'}),/valid baseline file/);
});
test('DrawingML crop compares raw signs and flags a degenerate span',()=>{
  const id='drawingml-source-crop-span-review';
  assert.match(run(id,{edges:'50000,0,50000,0'}),/0\.000% width × 100\.000% height.*\nAt least one span is zero or inverted/);
  assert.match(run(id,{edges:'-1,0,0,0'}),/100\.001% width.*\nSome offsets extend outward/);
});
test('DNS wire name limits include the label length octets and terminal root',()=>{
  const id='dns-name-wire-octet-budget',labels=['a'.repeat(63),'b'.repeat(63),'c'.repeat(63)];
  assert.match(run(id,{name:'.'}),/length: 1 bytes including the root/);
  assert.match(run(id,{name:[...labels,'d'.repeat(61)].join('.')}),/255 bytes.*\nFits/);
  assert.match(run(id,{name:[...labels,'d'.repeat(62)].join('.')}),/256 bytes.*\nExceeds: name limit/);
  assert.match(run(id,{name:'a'.repeat(64)+'.'}),/Exceeds: label limit/);
});
test('DNS TXT uses UTF-8 octets, counts empty segments, and rejects isolated surrogates',()=>{
  const id='dns-txt-segment-octet-review';
  assert.match(run(id,{segments:JSON.stringify(['é'.repeat(127)+'x','🙂'.repeat(64),''])}),/255, 256, 0 bytes.*\n.*514 bytes.*\nOver 255 bytes at segments: 2/);
  assert.match(run(id,{segments:JSON.stringify(Array(256).fill('x'.repeat(255)))}),/Exceeds the 65,535-byte RDLENGTH/);
  assert.throws(()=>run(id,{segments:'["\\uD800"]'}),/surrogate/);
});
test('DNS negative caching chooses the lower SOA value in either direction and handles zero',()=>{
  const id='dns-soa-negative-cache-ttl-preview';
  assert.match(run(id,{ttl:'30',minimum:'50',remaining:'45'}),/30 seconds.*\nObserved 45 s is 15 s above/);
  assert.equal(run(id,{minimum:'0',remaining:''}),'Authority negative TTL ceiling: 0 seconds (min of 3600 and 0).');
});
test('DNS Null MX is distinct from absence or a root exchange at another preference',()=>{
  const id='dns-null-mx-rrset-review';
  assert.match(run(id,{rows:'none'}),/implicit MX may apply/);
  assert.match(run(id,{rows:'0 .\n00 .'}),/explicit no-mail service/);
  assert.match(run(id,{rows:'10 .'}),/not a valid Null MX/);
});
test('SRV unsigned boundaries and source lines include blank lines',()=>{
  const id='dns-srv-priority-group-readback',check=rows=>run(id,{rows});
  const sample='0 0 49152 edge.example.';
  assert.ok(tools.get(id).isFictionalRun({rows:sample}));
  assert.match(check(sample),/edge\.example\. port 49152, weight 0/);
  for(const n of [0,32767,32768,65535])assert.ok(check(n+' '+n+' '+n+' host.example.').includes('port '+n+', weight '+n));
  for(const [i,name] of ['Priority','Weight','Port'].entries())for(const bad of ['-1','65536']){
    const parts=sample.split(' ');parts[i]=bad;
    assert.throws(()=>check('\r\n'+sample+'\r\n \r\n'+parts.join(' ')),new RegExp('SRV line 4: '+name+' requires .*65535'));
  }
  assert.throws(()=>check(sample+'\n\n0 0 .'),/SRV line 3: expected 4 fields/);
  assert.throws(()=>check('\n_a._tcp.example. 5 IN SRV '+sample+'\n_a._tcp.example. -1 IN SRV '+sample),/SRV line 3: TTL/);
  assert.throws(()=>check(Array(499).fill(sample).join('\n')+'\n0 0 65536 last.example.'),/SRV line 500: Port/);
});
test('SRV full answer rows retain one owner and reject mixed layouts',()=>{
  const id='dns-srv-priority-group-readback',owner='_sip._tcp.example.';
  const a=owner+' 300 IN SRV 0 0 0 .',b=owner.toUpperCase()+' 300 in srv 10 50 5060 sip.example.';
  const check=rows=>run(id,{rows});
  assert.equal(check(b),check('10 50 5060 sip.example.'));
  assert.match(check(a+'\n'+b),/mixed/);
  assert.match(check(a+'\n'+a.replace('300','299')),/explicitly unavailable/);
  assert.equal(tools.get(id).isFictionalRun({rows:a+'\r\n'+b}),true);
  assert.throws(()=>check(a+'\n'+b.replace('_TCP','_UDP')),/Different SRV owners/);
  for(const bad of [b+'\n0 0 0 .','0 0 0 .\n'+b,b.slice(0,-1),b.replace('EXAMPLE.','EXAMPLE'),b.replace('300','-2'),b.replace('300','2147483648'),b.replace(' in ',' ch '),b.replace(' srv ',' mx '),b+' ; comment',Array(501).fill(b).join('\n')])
    assert.throws(()=>check(bad));
});
test('DNS SRV does not pool weights across priorities or resolve a mixed root target',()=>{
  const id='dns-srv-priority-group-readback';
  assert.match(run(id,{rows:'0 0 0 .'}),/explicitly unavailable/);
  assert.match(run(id,{rows:'0 0 0 .\n1 0 1 a.example.'}),/mixed/);
  const [first,backup]=run(id).split('Fallback priority group: ');
  assert.match(first,/First priority group: 10\.[\s\S]*east\.example\.[\s\S]*west\.example\./);
  assert.doesNotMatch(first,/backup\.example/);
  assert.match(backup,/^20\.\nbackup\.example\. port 443, weight 0/);
  const result=run(id,{rows:'100 65535 443 last.example.\n2 0 443 first.example.\n10 7 80 middle.example.\n10 7 80 MIDDLE.EXAMPLE.'});
  assert.deepEqual(result.split('\n').slice(0,-1),[
    'First priority group: 2.','first.example. port 443, weight 0',
    'Fallback priority group: 10.','middle.example. port 80, weight 7',
    'Fallback priority group: 100.','last.example. port 443, weight 65535']);
  assert.doesNotMatch(run(id,{rows:'10 7 80 same.example.'}),/Fallback/);
});
test('IPv6 PTR handles embedded dotted notation, normalizes the supplied owner, and rejects zone IDs',()=>{
  const id='dns-ipv6-ptr-owner-readback';
  assert.match(run(id,{addr:'::ffff:192.0.2.1'}),/0000:0000:0000:0000:0000:ffff:c000:0201.*\nPTR owner: 1.0.2.0.0.0.0.c/);
  const result=run(id),known=result.split('PTR owner: ')[1].toUpperCase();
  assert.match(run(id,{owner:known}),/Provided owner matches/);
  assert.throws(()=>run(id,{addr:'fe80::1%eth0'}),/plain IPv6/);
});
test('DNS CAA 128 is critical and 1 is reserved rather than critical',()=>{
  const id='dns-caa-issuer-critical-flag-review';
  assert.match(run(id,{flags:'128'}),/128\): set.*\nReserved mask: 0/);
  assert.match(run(id,{flags:'1'}),/128\): clear.*\nReserved mask: 1/);
});
test('DNS SVCB numeric and registered-key spellings refer to the same membership IDs',()=>{
  const id='dns-svcb-mandatory-key-membership';
  assert.match(run(id,{present:'key0,key1,key100',required:'alpn,key100'}),/All 2 listed required keys/);
  assert.match(run(id,{present:'mandatory,alpn,key1',required:'key0,key1,key1'}),/Present list repeats a key.*\nMandatory value repeats a key.*\nMandatory must not list itself/);
});
test('DNS SOA serial comparison leaves half the modulus undefined in either direction',()=>{
  const id='dns-soa-serial-rollover-order';
  assert.match(run(id,{prior:'0',next:'2147483648'}),/undefined/);
  assert.match(run(id,{prior:'2147483648',next:'0'}),/undefined/);
  assert.match(run(id,{prior:'52',next:'51'}),/proposed serial is older/);
  assert.match(run(id,{prior:'52',next:'52'}),/serials are equal/);
});
test('ZIP local offset uses the local header lengths and remains precise above 2^53',()=>{
  const id='zip-local-file-data-start-readback';
  assert.match(run(id,{offset:'9007199254740993',name:'0',extra:'5',actual:''}),/First byte after the local header: 9007199254741028\./);
  assert.throws(()=>run(id,{name:'65536'}),/Name length/);
  assert.throws(()=>run(id,{offset:'0xffffffffffffffff'}),/64-bit range/);
});
test('ZIP data descriptor treats a signature-looking CRC as CRC when explicitly unsigned',()=>{
  const id='zip-data-descriptor-size-readback';
  assert.match(run(id,{width:'64',signature:'no',dump:'504b0708 0300000001000000 0900000002000000'}),/CRC-32: 0x08074b50.*\nCompressed: 4294967299 bytes; uncompressed: 8589934601/);
  assert.throws(()=>run(id,{dump:'00000000 2639f4cb 03000000 09000000'}),/signature/);
});
test('ZIP central record span includes the file comment, including an exact fit',()=>{
  const id='zip-central-entry-span-review';
  assert.match(run(id,{end:'812104'}),/0 bytes remain/);
  assert.throws(()=>run(id,{end:'811999'}),/starts after/);
});
test('ZIP ordinary EOCD separates truncated comments, gaps, and ZIP64 markers',()=>{
  const id='zip-eocd-directory-boundary-review';
  assert.match(run(id,{eocd:'345',file:'370'}),/Gap before EOCD: 1.*\n.*\nFile is 1 bytes shorter/);
  assert.match(run(id,{eocd:'343',file:'372'}),/overlaps EOCD by 1.*\n.*\nFile has 3 trailing/);
  assert.throws(()=>run(id,{length:'0xffffffff'}),/requires ZIP64/);
});
test('ZIP64 central extra includes only sentinel fields in spec order; start disk is four bytes',()=>{
  const id='zip64-central-extra-field-readback';
  assert.match(run(id,{usize:'1',offset:'2',disk:'0xffff',csize:'0xffffffff',dump:'0100000000002000 01000100'}),/Compressed size: 9007199254740993 \(ZIP64\).*\n.*\nStart disk: 65537/);
  assert.throws(()=>run(id,{dump:'0000'}),/require exactly 16/);
});
test('ZIP extra block walker advances zero-length fields and detects the incomplete tail header separately',()=>{
  const id='zip-extra-field-length-walk';
  assert.equal(run(id,{dump:''}),'Captured extra area: 0 bytes.\nComplete blocks: 0.');
  assert.match(run(id,{dump:'55 54 00 00 75'}),/0x5455 at offset 0: 0 payload bytes.*\nIncomplete block header at offset 4/);
});
test('ZIP Unicode path bytes require version, CRC and strict UTF-8',()=>{
  const id='zip-unicode-path-name-crc-review';
  assert.match(run(id,{legacy:'30'}),/ignore the alternate name/);
  assert.match(run(id,{dump:'02 26 39 f4 cb 61'}),/Unsupported Unicode Path version 2/);
  assert.match(run(id,{dump:'01 26 39 f4 cb c0 af'}),/not valid UTF-8/);
  assert.match(run(id,{dump:'01 26 39 f4 cb ef bb bf 61'}),/Unexpected UTF-8 BOM/);
});
test('ZIP Unicode zip.js controls isolate the stale NameCRC32 and exclude formatted examples',()=>{
  const id='zip-unicode-path-name-crc-review',tool=tools.get(id);
  const {zipJsCrcValid:valid,zipJsCrcStale:stale}=tool.quickDemos;
  assert.match(run(id,valid),/CRC matches\. Alternate UTF-8 name: "café\.txt"/);
  assert.match(run(id,stale),/CRC differs: ignore the alternate name/);
  const spaced=hex=>hex.toUpperCase().match(/../g).join(' \n');
  assert.ok(tool.isFictionalRun({legacy:spaced(stale.legacy),dump:spaced(stale.dump)}));
  assert.ok(!tool.isFictionalRun({...valid,legacy:'63'}));
});
test('MP4 box header plans EOF, 64-bit sizes and UUID bytes separately',()=>{
  const id='mp4-box-header-size-readback';
  assert.match(run(id,{header:'000000006d646174',remaining:'80'}),/Declared payload: 72 bytes.*\n.*\nSize zero/);
  assert.match(run(id,{remaining:'4294967310'}),/extends 18 bytes/);
  assert.match(run(id,{header:'0000001875756964'+'00'.repeat(16),remaining:'24'}),/Header: 24 bytes.*\nDeclared payload: 0/);
  assert.throws(()=>run(id,{header:'0000000774797065'}),/smaller than its header/);
});
test('MP4 media header duration handles unknown sentinels and 64-bit times without loss',()=>{
  const id='mp4-mdhd-media-duration-review';
  assert.match(run(id,{duration:'0xffffffff'}),/unknown sentinel for version 0/);
  assert.match(run(id,{version:'1',duration:'0xffffffffffffffff'}),/unknown sentinel for version 1/);
  assert.match(run(id,{version:'1',duration:'9007199254740993',scale:'1'}),/9007199254740993\.000000000 s/);
});
test('MP4 tfdt field width is version dependent and optional mismatch is exact',()=>{
  const id='mp4-tfdt-fragment-decode-anchor-review';
  assert.match(run(id,{version:'0',bytes:'00 00 00 01',scale:'3',expected:'0'}),/0\.333333333 s.*\nDecoded minus expected: 1/);
  assert.throws(()=>run(id,{version:'0'}),/Use 4 decode time bytes/);
});
test('MP4 trun length excludes the version/flags word and disallows conflicting flags',()=>{
  const id='mp4-trun-entry-byte-budget';
  assert.match(run(id,{flags:'0x805',samples:'2',measured:'20'}),/Run prefix after full-box flags: 12.*\nPer-sample bytes: 4.*\nRequired bytes: 20.*\nByte count matches/);
  assert.throws(()=>run(id,{flags:'0x404'}),/concurrent/);
});
test('MP4 tkhd preserves the low 16 bits and does not trim an integer width’s zeros',()=>{
  const id='mp4-tkhd-display-dimension-readback';
  assert.match(run(id,{bytes:'07 80 00 00 04 38 00 01'}),/1920 × 1080\.0000152587890625/);
  assert.match(run(id,{bytes:'07 80 00 00 04 38 00 00'}),/match the supplied coded size/);
});
test('MP4 pasp ratio reduces square and non-square cases exactly',()=>{
  const id='mp4-pasp-display-aspect-preview';
  assert.match(run(id,{hspace:'4',vspace:'4'}),/1:1.*\nUnrotated uncropped display ratio: 3:2/);
  assert.throws(()=>run(id,{vspace:'0'}),/Vertical spacing/);
});
test('MP4 stts totals preserve exact counts and times beyond safe JavaScript integers',()=>{
  const id='mp4-stts-decode-duration-tieout';
  assert.match(run(id,{table:'4294967295,4294967295',count:'4294967295',ticks:'18446744065119617025'}),/18446744065119617025 ticks \(difference 0\)/);
  assert.throws(()=>run(id,{table:'0,30'}),/Sample count/);
});
test('USB endpoint readback uses host-relative direction and low attribute bits',()=>{
  const id='usb-endpoint-address-direction-readback';
  assert.match(run(id,{address:'0x01',attributes:'0x15'}),/Endpoint number: 1.*\nAddress direction bit: OUT \(host to device\).*\nTransfer type: isochronous/);
  assert.throws(()=>run(id,{address:'0x91'}),/reserved/);
});
test('USB high-speed packet budget handles multiplier and payload boundaries independently',()=>{
  const id='usb2-high-speed-periodic-packet-budget';
  assert.match(run(id,{word:'0x0c00'}),/Transaction opportunities: 2.*\nNominal payload per serviced microframe: 2048/);
  assert.throws(()=>run(id,{word:'0x1c00'}),/Reserved bits/);
  assert.throws(()=>run(id,{word:'0x0401'}),/1024 bytes/);
});
test('USB high-speed intervals use exponent range and a 125us microframe',()=>{
  const id='usb2-high-speed-periodic-interval-readback';
  assert.match(run(id,{interval:'1'}),/1 microframe.*\nNominal duration: 125/);
  assert.match(run(id,{interval:'16'}),/32768 microframe.*\nNominal duration: 4096000/);
  assert.throws(()=>run(id,{interval:'17'}),/1 through 16/);
});
test('USB configuration current is in two-mA units and always checks the configuration bits',()=>{
  const id='usb2-configuration-power-field-readback';
  assert.match(run(id,{attributes:'0x80',power:'50',measured:'100'}),/100 mA.*\nSelf-powered flag: clear. Remote wakeup flag: clear.*\n.*at or below/);
  assert.throws(()=>run(id,{attributes:'0x88'}),/bits 4–0 clear/);
});
test('USB IAD coverage counts alternate settings as one number and rejects a byte overflow',()=>{
  const id='usb-iad-interface-number-coverage';
  assert.match(run(id,{seen:'2,2,3,4,6,6'}),/Every expected.*\nDistinct supplied interface numbers outside this association: 1/);
  assert.throws(()=>run(id,{first:'254',count:'3'}),/fit a byte/);
});
test('USB configuration walk distinguishes short capture, declared boundary crossing and invalid length',()=>{
  const id='usb-configuration-descriptor-length-walk';
  assert.match(run(id,{dump:'09 02 10 00 01 01 00 80 32 07 05 81'}),/crosses the available end.*\nCapture is short by 4/);
  assert.match(run(id,{dump:'09 02 0b 00 01 01 00 80 32 07 05 81'}),/crosses the declared end.*\nCapture has 1/);
  assert.match(run(id,{dump:'09 02 0b 00 01 01 00 80 32 00 05'}),/invalid descriptor header at byte 9/);
});
test('HID report length does not assume padding or insert an ID for an unnumbered report',()=>{
  const id='hid-report-bit-and-id-length-budget';
  assert.match(run(id,{id:'none',fields:'3,3'}),/9.*\nMinimum payload bytes: 2.*\nWire bytes including chosen ID: 2.*\nNot byte-aligned/);
  assert.throws(()=>run(id,{id:'0'}),/1 through 255/);
});
test('ICC header uses big-endian profile size and validates acsp',()=>{
  const id='icc-profile-header-length-readback';
  assert.match(run(id,{length:'3152'}),/Profile lengths agree/);
  assert.throws(()=>run(id,{signature:'70 73 63 61'}),/not acsp/);
  assert.throws(()=>run(id,{size:'00 00 00 80'}),/128-byte header/);
});
test('ICC directory permits exact aliases but reports table overlap and alignment',()=>{
  const id='icc-tag-table-span-review';
  assert.match(run(id,{tags:'rTRC,156,12\ngTRC,156,12'}),/shared identical spans are permitted/);
  assert.match(run(id,{tags:'desc,145,12\nwtpt,156,24'}),/not four-byte aligned.*\n.*header or tag table.*\n.*partially overlaps/);
});
test('JPEG ICC checks numbering independent of marker order at actual APP2 payload ceiling',()=>{
  const id='jpeg-icc-app2-segment-coverage';
  assert.match(run(id,{markers:'2,2,10\n1,2,65519'}),/Sequence coverage and reported marker lengths agree/);
  assert.match(run(id,{markers:'1,2,65520\n1,3,10'}),/exceeds 65519.*\n.*total differs.*\n.*repeats sequence.*\nMissing sequence/);
});
const jpegTool=tools.get('jpeg-icc-app2-segment-coverage');
const jpegSOI=Buffer.from('ffd8','hex'),jpegSOS=Buffer.from('ffda0008010100003f00','hex');
const jpegAPP2=body=>Buffer.concat([Buffer.from([255,226,(body.length+2)>>8,(body.length+2)&255]),body]);
const jpegICC=(n,total,bytes)=>jpegAPP2(Buffer.concat([Buffer.from('ICC_PROFILE\0'),Buffer.from([n,total]),Buffer.alloc(bytes)]));
test('JPEG ICC reads out-of-order pre-scan headers only and skips unrelated APP2',async()=>{
  const fixture=Buffer.concat([jpegSOI,jpegAPP2(Buffer.alloc(16)),jpegICC(2,2,13),jpegICC(1,2,17),jpegSOS,jpegICC(1,4,10)]);
  const slices=[];
  const capture=await jpegTool.readLocal({size:fixture.length,slice(p,q){slices.push([p,q]);return new Blob([fixture.subarray(p,q)]);}});
  assert.equal(capture,'pre-sos\n2,2,13\n1,2,17');
  assert.ok(slices.every(([,q])=>q<=fixture.indexOf(jpegSOS)+4));
  assert.deepEqual(slices.filter(([p,q])=>q-p>4),[[6,20],[26,40],[57,71]]);
  assert.match(jpegTool.run({capture}),/before the first JPEG scan only.*\n.*30\.\nSequence coverage/);
});
test('JPEG ICC distinguishes an empty checked header, invalid numbering and unreadable input',async()=>{
  assert.match(jpegTool.run({capture:await jpegTool.readLocal(new Blob([jpegSOI,jpegSOS]))}),/No ICC APP2 markers found in the checked header/);
  assert.match(jpegTool.run({capture:'pre-sos\n0,1,5'}),/sequence zero is invalid.*\nMissing sequence number\(s\): 1/);
  await assert.rejects(jpegTool.readLocal(new Blob([jpegSOI,jpegICC(1,1,7)])),/No JPEG start-of-scan/);
  await assert.rejects(jpegTool.readLocal(new Blob([jpegSOI,Buffer.from('ffe2ffff','hex')])),/length is outside the file/);
  await assert.rejects(jpegTool.readLocal(new Blob([jpegSOI,jpegAPP2(Buffer.from('ICC_PROFILE\0')),jpegSOS])),/missing its sequence or total byte/);
  await assert.rejects(jpegTool.readLocal(new Blob([jpegSOI,jpegSOS]),()=>true),/Read canceled/);
});
test('JPEG ICC excludes both published inventories from tool-run analytics',()=>{
  assert.ok(jpegTool.isFictionalRun({markers:'1,3,65519\r\n3,3,1032'}));
  assert.ok(jpegTool.isFictionalRun({capture:'pre-sos\n1,1,456'}));
  assert.ok(!jpegTool.isFictionalRun({capture:'pre-sos\n1,1,457'}));
});
test('PNG color precedence respects decoder support and keeps equivalent low-priority chunks together',()=>{
  const id='png-color-chunk-precedence-preview';
  assert.match(run(id,{supports:'cICP,sRGB'}),/^Preferred understood chunk\(s\): cICP/);
  assert.match(run(id,{supports:'gAMA,cHRM'}),/^Preferred understood chunk\(s\): cHRM, gAMA/);
  assert.match(run(id,{present:'cICP',supports:'iCCP'}),/^No listed color chunk/);
});
test('PNG gamma byte readback observes the PNG unsigned integer ceiling',()=>{
  const id='png-gama-fixed-point-readback';
  assert.match(run(id,{data:'00 01 86 a0'}),/Image gamma: 1\.00000.*\nEncoded value differs by 54545/);
  assert.throws(()=>run(id,{data:'80 00 00 00'}),/at most 2147483647/);
});
test('PNG cHRM identifies which primary implies a negative z',()=>{
  const id='png-chrm-chromaticity-readback';
  assert.match(run(id,{points:'31270,32900\n75000,33000\n30000,60000\n15000,6000'}),/Red: 0\.75000, 0\.33000 \(negative implied z/);
  assert.throws(()=>run(id,{points:'31270,32900'}),/four x,y pairs/);
});
test('XYZ point lookup preserves edge policy and never silently clamps latitude',()=>{
  const id='web-mercator-xyz-point-tile-readback';
  assert.match(run(id,{lon:'180',lat:'0',zoom:'2'}),/^XYZ tile: 2\/3\/2.*\n.*\nLongitude \+180/);
  assert.match(run(id,{lon:'-180',lat:'0',zoom:'2'}),/^XYZ tile: 2\/0\/2/);
  assert.throws(()=>run(id,{lat:'89'}),/Latitude/);
});
test('WMS 1.1.1 keeps longitude first and rejects date-line wrapping',()=>{
  const id='wms-epsg4326-bbox-axis-preview';
  assert.equal(run(id,{version:'1.1.1'}),'SRS=EPSG:4326\nBBOX=-74.1,40.5,-73.7,40.9\nAxis order: longitude, latitude.\nSelected parameters:\nVERSION=1.1.1&SRS=EPSG:4326&BBOX=-74.1,40.5,-73.7,40.9\nSame extent, other version:\nVERSION=1.3.0&CRS=EPSG:4326&BBOX=40.5,-74.1,40.9,-73.7');
  const parts=run(id,{bounds:'100,-30,150,-10',version:'1.3.0'}).split('\n');
  assert.equal(parts[4],'VERSION=1.3.0&CRS=EPSG:4326&BBOX=-30,100,-10,150');
  assert.equal(parts[6],'VERSION=1.1.1&SRS=EPSG:4326&BBOX=100,-30,150,-10');
  assert.throws(()=>run(id,{bounds:'178,-15,-177,-12'}),/non-crossing/);
});
test('GeoPackage binary header reads signed big-endian ids and rejects inconsistent flags',()=>{
  const id='geopackage-binary-header-wkb-offset';
  assert.match(run(id,{bytes:'47 50 00 10 FF FF FF FF'}),/big-endian\. SRS id: -1.*\nGeometry: empty.*\n.*\nExpected WKB offset: 8/);
  assert.match(run(id,{bytes:'47 50 00 09 e6 10 00 00'}),/XYZM \(64 bytes\)/);
  assert.throws(()=>run(id,{bytes:'47 50 00 13 e6 10 00 00'}),/inconsistent/);
});
test('GeoPackage BLOB prefix uses the WKB marker independently of header endian and envelope size',()=>{
 const t=tools.get('geopackage-binary-header-wkb-offset'),d=t.quickDemos;
 for(const [key,input] of Object.entries(d)){
   assert(t.isFictionalRun(input));
   const out=t.run(input);
   assert(out.includes('SRS id: 4326.')&&out.includes('WKB type code: 1.'));
   assert(out.includes('offset: '+(key==='xyPoint'?40:8)+' bytes'));
   assert.equal(out.includes('different from the header'),key==='opposite');
 }
 const check=bytes=>t.run({bytes});
 assert.match(check('47500009000010e6'+'00'.repeat(64)+'01e9030000'),/offset: 72 bytes.[\s\S]*type code: 1001/);
 assert.match(check('47500003e610000000'),/Include at least 41/);
 assert.match(check('47500001e610000002'),/Invalid WKB byte-order/);
 assert.match(check('47500001e6100000010000'),/Incomplete WKB/);
 assert.match(check('47500000000010e600ffffffff'),/4326.[\s\S]*4294967295/);
 assert.doesNotMatch(check('47500021e61000000101000000'),/WKB type/);
 for(const bad of ['47500001e6100000a','47500001e6100000'+'00'.repeat(70),'47500001e61000gg'])assert.throws(()=>check(bad));
});
test('GeoPackage matrix spans use both axes and explicit tolerance',()=>{
  const id='geopackage-tile-matrix-span-tieout';
  assert.match(run(id,{bounds:'-2,-3,1022,1020.488',tolerance:'0.000001'}),/X: .*within tolerance.*\nY: .*within tolerance/);
  assert.throws(()=>run(id,{pixel:'2,0'}),/must be positive/);
});
test('OGC nominal scale uses meters-per-unit rather than assuming meter coordinates',()=>{
  const id='ogc-tile-scale-cell-size-readback';
  assert.match(run(id,{factor:'0.3048',cell:'91.86351706'}),/91.8635170604.*\n.*\nWithin/);
  assert.throws(()=>run(id,{factor:'0'}),/must be positive/);
});
test('OGC tolerance comparison is exact at the decimal boundary',()=>{
  const id='ogc-tile-scale-cell-size-readback';
  assert.match(run(id,{cell:'28.01',tolerance:'0.01'}),/Within the supplied/);
  assert.match(run(id,{cell:'28.01000000000000001',tolerance:'0.01'}),/Outside the supplied/);
  assert.match(run(id,{cell:'27.99',tolerance:'0.01'}),/Within the supplied/);
  assert.match(run(id,{cell:'28.000000000000000001',tolerance:'0'}),/Outside the supplied/);
  assert.match(run(id,{scale:'5e-320',factor:'1e-320',cell:'0.0014',tolerance:'0'}),/Within the supplied/);
});
test('PMTiles v3 spans keep exact offsets, enforce the root window and allow reordered sections',()=>{
  const id='pmtiles-v3-header-span-readback';
  const get=()=>Buffer.from(tools.get(id).fields[0][2],'hex');
  assert.match(run(id,{size:'501'}),/Tile data extends beyond the supplied archive size/);
  assert.match(run(id,{size:''}),/end-of-file was not checked/);
  const shifted=get();shifted.writeBigUInt64LE(16384n-25n,8);
  assert.doesNotMatch(run(id,{header:shifted.toString('hex'),size:'16384'}),/beyond byte 16383|overlaps|beyond the supplied/);
  shifted.writeBigUInt64LE(16384n-24n,8);
  assert.match(run(id,{header:shifted.toString('hex'),size:'16385'}),/beyond byte 16383/);
  const overlap=get();overlap.writeBigUInt64LE(200n,56);
  assert.match(run(id,{header:overlap.toString('hex'),size:'502'}),/JSON metadata overlaps tile data/);
  const large=get();large.writeBigUInt64LE(9007199254740993n,56);
  assert.match(run(id,{header:large.toString('hex'),size:'9007199254741292'}),/9007199254740993, 9007199254741293.*\nTile data extends/);
  const tool=tools.get(id);
  const report=tool.reviewCsv({header:large.toString('hex'),size:'9007199254741292'});
  assert.match(report,/^section,finding,start_byte,end_byte_exclusive,other_section,excess_bytes\r\ntile_data,past_archive_end,9007199254740993,9007199254741293,,1\r\n$/);
  assert.match(tool.reviewCsv({header:get().toString('hex'),size:''}),/\r\n,archive_size_not_checked,,,,\r\n$/);
  assert.match(tool.reviewCsv({header:get().toString('hex'),size:'502'}),/^section[^\r\n]*\r\n$/);
  const wrong=get();wrong[7]=4;
  assert.throws(()=>run(id,{header:wrong.toString('hex')}),/version 3 only/);
});
test('MBTiles declared zoom metadata distinguishes sparse, extra and missing default levels',()=>{
  const id='mbtiles-zoom-coverage-readback',header='zoom_level,tile_count';
  assert.match(run(id,{}),/No stored rows at declared levels: 4.*\nStored levels outside declared bounds: 6\.\nDefault-view zoom 4 has no rows/);
  assert.match(run(id,{rows:header+'\r\n6,1\r\n2,1',min:'',max:'',center:'6'}),/Stored zoom range: 2–6.*\nNo minzoom.*\nNo maxzoom.*\nDefault-view zoom 6 has stored tiles/);
  assert.match(run(id,{rows:header}),/No tile levels in the supplied query output/);
  assert.throws(()=>run(id,{rows:header+'\n2,1\n2,2'}),/Duplicate grouped zoom/);
  assert.throws(()=>run(id,{rows:header+'\n2,0'}),/positive SQLite row count/);
  assert.throws(()=>run(id,{rows:header+'\n2,9223372036854775808'}),/positive SQLite row count/);
  assert.throws(()=>run(id,{rows:'zoom_level,tile_row\n2,1'}),/including zoom_level,tile_count header/);
  assert.throws(()=>run(id,{min:'7'}),/must not exceed/);
});
test('WMTS limits distinguish matrix extent, layer extent and inclusive edges',()=>{
  const id='wmts-tile-matrix-limits-readback';
  assert.match(run(id,{}),/inside the full matrix but outside the layer limits/);
  assert.match(run(id,{request:'2,6'}),/inside the advertised layer limits/);
  assert.match(run(id,{request:'4,6'}),/outside the full matrix/);
  assert.match(run(id,{matrix:'1,1',limits:'0,1,0,1',request:'0,0'}),/Invalid layer limits: MaxTileRow.*MaxTileCol/);
  assert.match(run(id,{matrix:'1,1',limits:'0,0,0,0',request:'0,0'}),/inside the advertised layer limits/);
  assert.throws(()=>run(id,{limits:'2,1,0,0'}),/minimum/);
  assert.throws(()=>run(id,{request:'0.5,1'}),/needs an integer/);
});
test('WMTS OpenLayers walkthrough preserves row/column order and identifies only the fictional inputs',()=>{
  const id='wmts-tile-matrix-limits-readback',tool=tools.get(id);
  const {layerEdge,outsideLayer,outsideMatrix}=tool.quickDemos;
  assert.match(run(id,layerEdge),/inside the advertised layer limits/);
  assert.match(run(id,outsideLayer),/inside the full matrix but outside the layer limits\.\nTileRow 5 exceeds 4\.$/);
  assert.match(run(id,outsideMatrix),/outside the full matrix\.\nTileRow 8 exceeds 7\.$/);
  assert.match(run(id,{...layerEdge,request:'0,6'}),/TileRow 0 is below 2\.\nTileCol 6 exceeds 5\.$/);
  assert.match(run(id,{...layerEdge,request:'8,9'}),/TileRow 8 exceeds 7\.\nTileCol 9 exceeds 7\.$/);
  assert.doesNotMatch(run(id,layerEdge),/is below|exceeds/);
  for(const demo of Object.values(tool.quickDemos))assert.equal(tool.isFictionalRun(demo),true);
  assert.equal(tool.isFictionalRun({...layerEdge,request:'4, 5'}),true);
  assert.equal(tool.isFictionalRun({...layerEdge,request:'004, 05'}),true);
  assert.equal(tool.isFictionalRun({...layerEdge,request:'4,5,0'}),false);
  assert.equal(tool.isFictionalRun({...layerEdge,request:'4.0,5'}),false);
  assert.equal(tool.isFictionalRun(Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]))),true);
  assert.equal(tool.isFictionalRun({...layerEdge,request:'5,4'}),false);
  assert.match(run(id,{...layerEdge,request:'5,4'}),/outside the layer limits/);
});
test('GeoTIFF tag values compare equivalent decimal spellings exactly',()=>{
  const id='geotiff-single-nodata-tag-fit';
  assert.match(run(id,{bands:'-9999\n-9.999e3\n-09999.0'}),/Distinct set values: 1.*\nAll supplied/);
  assert.match(run(id,{bands:'NaN\nnan'}),/All supplied/);
  assert.match(run(id,{bands:'9007199254740992\n9007199254740993'}),/Distinct set values: 2/);
});
test('KML tuple review counts optional altitude and flags a standalone coordinate',()=>{
  const id='kml-linestring-coordinate-tuple-review';
  assert.match(run(id,{tuples:'0,0,0'}),/Valid tuples: 1 of 1.*\nA LineString requires/);
  assert.match(run(id,{tuples:'179,35 -179,36'}),/No checked tuple issue/);
  assert.match(run(id,{tuples:'0,0 2, 3'}),/Tuple 2: expected/);
});
test('wire header limit uses octets, counts continuation and stops at the body',()=>{
  const id='mail-utf8-header-line-length-review';
  assert.match(run(id,{headers:'X: '+'é'.repeat(498)+'\r\n continuation\r\n\r\n'+'x'.repeat(2000)}),
    /Header lines checked: 2\. Longest: 999 UTF-8 octets.*\nLine 1: 999 octets exceeds/);
  assert.match(run(id,{headers:'X: '+'x'.repeat(75)}),/No line crossed/);
});
test('quoted-printable distinguishes soft breaks, unencoded blanks and illegal bytes',()=>{
  const id='mime-quoted-printable-line-review';
  assert.match(run(id,{body:'x='.repeat(1)+'\r\n=20 \r\ncafé'}),/Line 2: trailing unencoded whitespace.*\nLine 3: literal outside/);
  assert.match(run(id,{body:'abc='}),/has no following line ending/);
  assert.match(run(id,{body:'a'.repeat(76)+'\r\n'}),/No checked/);
  assert.match(run(id,{body:'a'.repeat(77)}),/exceeds 76/);
});
test('DKIM body preview distinguishes the two canonical empty bodies',()=>{
  const id='dkim-body-canonicalization-preview';
  assert.equal(run(id,{body:'',mode:'simple'}),'Canonical UTF-8 octets: 2.\nEscaped preview: "\\r\\n"');
  assert.equal(run(id,{body:' \t\n',mode:'relaxed'}),'Canonical UTF-8 octets: 0.\nEscaped preview: ""');
  assert.match(run(id,{body:'\t café \t',mode:'relaxed'}),/Canonical UTF-8 octets: 8/);
});
test('SPF term count includes repeated mechanisms and ignores ip literals and explanations',()=>{
  const id='spf-evaluated-lookup-term-budget';
  assert.equal(run(id,{trace:['ip6','exp',...Array(10).fill('include')].join('\n')}),'Counted DNS terms: 10 of 10.\nRemaining under this term ceiling: 0.');
  assert.throws(()=>run(id,{trace:'include:_spf.example.invalid'}),/term names only/);
});
test('one-click unsubscribe screen neither prints the URL nor claims DKIM verification',()=>{
  const id='mail-one-click-unsubscribe-header-review';
  assert.match(run(id,{signed:'From:List-Unsubscribe:List-Unsubscribe-Post'}),/Verify the actual DKIM signature/);
  assert.match(run(id,{urls:'<http://example.invalid/remove>, <https://example.invalid/remove>'}),/no other HTTP\(S\)/);
  assert.doesNotMatch(run(id,{urls:'<https://example.invalid/private-example>'}),/private-example/);
  assert.throws(()=>run(id,{urls:'<not-a-uri>'}),/URI scheme/);
});
test('SMTP enhanced status warns on class disagreement and rejects a continuation reply',()=>{
  const id='smtp-enhanced-status-class-review';
  assert.match(run(id,{reply:'550 4.4.1 retry later'}),/classes disagree/);
  assert.match(run(id,{reply:'550 5.1.1 no such mailbox'}),/permanent failure/);
  assert.throws(()=>run(id,{reply:'550-5.1.1 continuation'}),/one final/);
});
test('text contrast uses unrounded values and applies each rendered large-text boundary',()=>{
  const id='wcag-text-contrast-size-threshold';
  assert.match(run(id,{size:'24'}),/3:1 \(large text\).*?\nMeets/);
  assert.match(run(id,{size:'18.666666',bold:'yes'}),/4\.5:1 \(non-large/);
  assert.match(run(id,{size:'18.666667',bold:'yes'}),/3:1 \(large/);
  assert.throws(()=>run(id,{back:'#ffffff80'}),/opaque/);
  const css={text:'rgb(119, 119, 119)',back:'rgb(100% 100% 100% / 1)',size:'16px'};
  assert.equal(run(id,css),run(id,{}));
  assert.equal(run(id,{back:'rgba(255,255,255,1.000)'}),run(id,{back:'#fff'}));
  assert.equal(run(id,{text:'rgb(0% 128 0%)'}),run(id,{text:'#008000'}));
  for(const text of ['rgba(119,119,119,0.9)','rgb(119 119 119 / .5)','rgb(100% 100% 100% / 99%)'])
    assert.throws(()=>run(id,{text}),/fully opaque/);
  for(const text of ['rgb(256,255,255)','rgb(50%,0,0)','rgb(1,2,3 / 1)','transparent','color(display-p3 1 1 1)'])
    assert.throws(()=>run(id,{text}),/opaque sRGB/);
  for(const size of ['1em','16 px','100%'])assert.throws(()=>run(id,{size}),/Font size/);
});
test('WCAG CSS point sizes keep exact large-text boundaries without rounding',()=>{
  const id='wcag-text-contrast-size-threshold',check=(size,bold='no')=>run(id,{size,bold});
  assert.equal(check('12pt'),check('16px'));
  assert.equal(check('18PT'),check('24px'));
  assert.equal(check('14pt','yes'),check('24px'));
  for(const [s,b] of [['13.999999pt','yes'],['18.66px','yes'],['14pt','no'],['17.999999pt','no']])
    assert.match(check(s,b),/4\.5:1 \(non-large text\)\.\nBelow/);
  for(const size of ['14 pt','14ptpx','768.001pt','0pt','14pt!','18.0000001pt'])
    assert.throws(()=>check(size),/Font size/);
  assert.ok(tools.get(id).isFictionalRun({text:'#fff',back:'#777',size:'18pt',bold:'no'}));
});

test('gray contrast controls separate the color-pair ratio from the size threshold',()=>{
  const id='wcag-text-contrast-size-threshold',tool=tools.get(id);
  const {whiteSmall,blackSmall,whiteLarge}=tool.quickDemos;
  assert.match(run(id,whiteSmall),/4\.478089:1[\s\S]*4\.5:1[\s\S]*Below/);
  assert.match(run(id,blackSmall),/4\.689500:1[\s\S]*4\.5:1[\s\S]*Meets/);
  assert.match(run(id,whiteLarge),/4\.478089:1[\s\S]*3:1[\s\S]*Meets/);
  assert.ok([whiteSmall,blackSmall,whiteLarge].every(x=>tool.isFictionalRun(x)));
});
test('target spacing distinguishes tangent geometry from rectangular and circular overlap',()=>{
  const id='wcag-rectangular-target-spacing-check';
  assert.match(run(id,{neighbors:'20,0,24,24'}),/no spacing overlap/);
  assert.match(run(id,{neighbors:'20,0,16,16'}),/overlaps the neighboring spacing circle/);
  assert.match(run(id,{neighbors:'19,0,28,30'}),/24 px diameter circle around the target center overlaps the neighboring rectangle/);
  assert.match(run(id,{neighbors:'19,0,16,16'}),/overlaps both the neighboring rectangle and its spacing circle/);
  assert.match(run(id,{neighbors:'21,0,28,30'}),/no spacing overlap/);
  assert.match(run(id,{target:'0,0,24,24'}),/no spacing exception is needed/);
});
test('label in name distinguishes visible prefix, containment and changed order',()=>{
  const id='wcag-visible-label-name-readback';
  assert.match(run(id,{label:'Save  report',name:'SAVE report PDF'}),/begins/);
  assert.match(run(id,{label:'save report',name:'Please save report'}),/includes.*does not begin/);
  assert.match(run(id,{label:'Save report',name:'Report save'}),/does not contain/);
});
test('label in name does not silently accept partial words as normalized matches',()=>{
  const id='wcag-visible-label-name-readback';
  for(const [label,name] of [['Discover It','Discover Italy'],['Save','Autosave'],['PDF','PDF2 export'],['保存','保存报告']])
    assert.match(run(id,{label,name}),/Review word boundaries/);
  assert.match(run(id,{label:'Save',name:'Saved; Save now'}),/includes.*does not begin/);
  assert.match(run(id,{label:'Save',name:'Save: download PDF'}),/begins/);
  assert.match(run(id,{label:'保存报告',name:'保存报告'}),/begins/);
  assert.match(run(id,{label:'First Name:',name:'First Name'}),/dropping punctuation/);
});
test('text spacing catches insufficient applied values and still calls for visual review',()=>{
  const id='wcag-text-spacing-test-value-review';
  assert.match(run(id,{size:'20',line:'30',para:'40',letter:'2.4',word:'3.2'}),/Word spacing: target 3.2 px; measured 3.2 px \(at least target\).*?\nConfirm visually/);
  assert.match(run(id,{word:'-1'}),/below target/);
});
test('reflow uses 256 CSS px height for horizontal text flow',()=>{
  const id='wcag-reflow-overflow-readback';
  assert.match(run(id,{flow:'horizontal',viewport:'256',content:'256'}),/height: 256.*\nMeasurement is at.*\nNo cross-axis/);
  assert.match(run(id,{viewport:'360',content:'340'}),/not at the reference/);
});
test('focus area uses the rounded-rectangle perimeter and rejects an impossible radius',()=>{
  const id='wcag-focus-indicator-area-budget';
  assert.match(run(id,{width:'20',height:'20',radius:'10',area:'126'}),/125.663706.*\n.*\nSupplied area reaches/);
  assert.throws(()=>run(id,{radius:'16'}),/Uniform radius/);
});
test('JSON Pointer resolves escapes in RFC order, empty names and the root without reading prototypes',()=>{
  const id='json-pointer-exact-value-readback',doc=' {"/":{"~1": { "":1e+40 }}} ';
  assert.equal(run(id,{doc,pointer:'/~1/~01/'}),'1e+40');
  assert.equal(run(id,{doc,pointer:''}),doc.trim());
  assert.throws(()=>run(id,{doc:'{}',pointer:'/constructor'}),/existing value/);
  assert.throws(()=>run(id,{doc:'[7]',pointer:'/00'}),/leading zeros/);
  assert.throws(()=>run(id,{pointer:'/bad~2'}),/tilde/);
});
test('pointer file validation accepts scalar roots, keeps raw tokens and excludes the fixture',()=>{
  const id='json-pointer-exact-value-readback',t=tools.get(id),doc=t.fields[0][2]+'\n';
  for(const text of [doc,'null','9007199254740993']) t.validateTextFile(text);
  assert.ok(t.isFictionalRun({doc,pointer:'/orders/0/sku~1code/~0raw'}));
  assert.equal(run(id,{doc,pointer:'/orders/0/id'}),'9007199254740993');
  assert.equal(run(id,{doc,pointer:'/orders/0/sku~1code/~0raw'}),'"demo"');
  for(const text of ['{"x":0,"x":1}','[','"'+ 'a'.repeat(50000)+'"']) assert.throws(()=>t.validateTextFile(text));
});

test('tuple migration reads the legacy and modern tail keywords separately',()=>{
  const id='json-schema-tuple-tail-migration-check';
  const legacy='{"items":[{"type":"integer"}],"additionalItems":false}';
  assert.match(run(id,{legacy,modern:'{"prefixItems":[{"type":"integer"}],"additionalItems":false}'}),/forbidden → unconstrained.*\nTail rule changed/);
  assert.match(run(id,{legacy,modern:'{"prefixItems":[{"type":"integer"}],"items":false}'}),/forbidden → forbidden.*\nNo differences/);
  assert.match(run(id,{legacy:'{"items":[true]}',modern:'{"prefixItems":[true],"items":true}'}),/unconstrained → unconstrained.*\nNo differences/);
});
test('tuple migration compares normalized JSON spellings without claiming validation equivalence',()=>{
  const id='json-schema-tuple-tail-migration-check';
  const legacy='{"items":[{"minimum":0,"type":"integer"}],"additionalItems":{"type":"string"}}';
  assert.match(run(id,{legacy,modern:'{"prefixItems":[{"type":"integer","minimum":0}],"items":{"type":"number"}}'}),/subschema → subschema.*\nTail subschema spelling differs/);
  assert.match(run(id,{legacy,modern:'{"prefixItems":[true,false],"items":false}'}),/Prefix length changed.*\nPrefix schema spelling differs at slots: 1/);
  assert.throws(()=>run(id,{legacy,modern:'{"prefixItems":[true],"items":true,"items":false}'}),/repeats/);
  assert.throws(()=>run(id,{legacy,modern:'{"prefixItems":[true],"items":[] }'}),/object, true or false/);
  assert.throws(()=>run(id,{legacy,modern:'{"$schema":"http://json-schema.org/draft-07/schema#","prefixItems":[true]}'}),/different or unsupported/);
  assert.throws(()=>run(id,{legacy:'{"items":{}}',modern:'{"prefixItems":[true]}'}),/nonempty items array/);
});
test('JSON Pointer distinguishes present null from an omitted field in a saved submission',()=>{
  const id='json-pointer-exact-value-readback',pointer='/pickupCode';
  assert.equal(run(id,{doc:'{"mode":"delivery","pickupCode":null}',pointer}),'null');
  assert.throws(()=>run(id,{doc:'{"mode":"delivery"}',pointer}),/does not refer to an existing value/);
});
test('JSON Pointer comparison reads two exact source slices without collapsing dot keys',()=>{
  const id='json-pointer-exact-value-readback',pointer='/product/code',other='/product.code';
  const a='{"product":{"code":1e0},"product.code":1.0}',b='{"product.code":1.0,"product":{"code":1e0}}';
  const expected='First source slice:\n1e0\n\nSecond source slice:\n1.0\n\nSource text: different.';
  for(const doc of [a,b])assert.equal(run(id,{doc,pointer,other}),expected);
  assert.match(run(id,{doc:a,pointer,other:pointer}),/Source text: identical\./);
  assert.equal(run(id,{doc:a,pointer,other:''}),'1e0');
  assert.throws(()=>run(id,{doc:a,pointer,other:'/absent'}),/existing value/);
});
test('duplicate JSON member checks decoded names, not normalized Unicode or other objects',()=>{
  const id='json-i-json-duplicate-member-review';
  assert.equal(run(id,{doc:'[{"é":1,"e\\u0301":2},{"é":3}]'}),'No repeated object member names after unescaping.');
  assert.match(run(id,{doc:'{"a/b":{"~":1,"\\u007e":2}}'}),/\/a~1b\/~0/);
  assert.throws(()=>run(id,{doc:'{"x":1,}'}),/invalid JSON/);
});
test('merge patch preserves exact numbers and treats __proto__ as an ordinary JSON key',()=>{
  const id='json-merge-patch-null-deletion-preview';
  assert.equal(run(id,{target:'{"gone":1,"n":1e+999}',patch:'{"gone":null,"__proto__":{"ok":true}}'}),
    '{"n":1e+999,"__proto__":{"ok":true}}');
  assert.equal(run(id,{target:'{"x":1}',patch:'null'}),'null');
  assert.equal(run(id,{target:'[1,2]',patch:'{"only":null}'}),'{}');
  assert.throws(()=>run(id,{patch:'{"x":1,"x":2}'}),/repeats a member/);
});
test('array move applies index bounds after removal and supports append',()=>{
  const id='json-patch-array-move-index-preview';
  assert.equal(run(id,{from:'3',to:'1'}),'["A","D","B","C"]');
  assert.equal(run(id,{from:'0',to:'-'}),'["B","C","D","A"]');
  assert.throws(()=>run(id,{to:'4'}),/out of range/);
});
test('JSON text sequence continues after invalid UTF-8 and distinguishes self-delimited strings',()=>{
  const id='json-text-sequence-frame-review';
  assert.equal(run(id,{bytes:'1e ff 1e 1e 22 78 22'}),
    'Record 1: invalid UTF-8.\nRecord 2: valid JSON but missing encoder LF.');
  assert.match(run(id,{bytes:'1e 31 20 1e 6e 75 6c 6c'}),/Record 1: valid JSON but missing encoder LF.\nRecord 2: primitive lacks/);
  assert.match(run(id,{bytes:'1e 31 2e 1e 7b 7d 0a'}),/Record 1: invalid JSON.\nRecord 2: valid JSON with ending LF/);
});
test('Parquet plaintext footer bounds metadata between both magic markers',()=>{
  const id='parquet-plaintext-footer-offset-readback';
  assert.match(run(id,{size:'13',footer:'0100000050415231'}),/offset: 4/);
  assert.throws(()=>run(id,{size:'13',footer:'0200000050415231'}),/Metadata length/);
  assert.throws(()=>run(id,{footer:'0002000050415245'}),/not PAR1/);
});
test('Parquet row group tie-out retains exact counts beyond the JS safe integer',()=>{
  const id='parquet-row-group-count-tieout';
  assert.match(run(id,{claimed:'9007199254740994',groups:'9007199254740993\n1\n0'}),/Sum: 9007199254740994.*\n.*\nCounts agree/);
  assert.throws(()=>run(id,{groups:'0\n-1'}),/Row group 2/);
});
test('Parquet tie-out distinguishes zero groups, one empty group, and missing inputs',()=>{
  const id='parquet-row-group-count-tieout';
  assert.equal(run(id,{claimed:'0',groups:' [] '}),'Row groups: 0.\nSum: 0.\nDeclared: 0.\nCounts agree.');
  assert.equal(run(id,{claimed:'0',groups:'0'}),'Row groups: 1.\nSum: 0.\nDeclared: 0.\nCounts agree.');
  assert.equal(run(id,{claimed:'1',groups:'[]'}),'Row groups: 0.\nSum: 0.\nDeclared: 1.\nGroup sum minus declared: -1.');
  assert.throws(()=>run(id,{claimed:'0',groups:' \n '}),/only if metadata confirms zero row groups/);
  assert.throws(()=>run(id,{claimed:'0',groups:'[0]'}),/Row group 1 must be an integer/);
});
test('Parquet fixed DECIMAL capacity checks sign bit and scale',()=>{
  const id='parquet-fixed-decimal-precision-fit';
  assert.match(run(id,{width:'1',precision:'2',scale:'2'}),/Maximum precision at 1 bytes: 2.*\n.*\nThe declaration fits/);
  assert.match(run(id,{width:'1',precision:'3'}),/Minimum fixed width for precision 3: 2 bytes/);
  assert.throws(()=>run(id,{scale:'20'}),/Scale/);
});
test('Parquet UTC time retains the full fraction on both sides of 1970',()=>{
  const id='parquet-utc-logical-timestamp-readback';
  assert.match(run(id,{value:'1000001',unit:'micros'}),/1970-01-01T00:00:01\.000001Z/);
  assert.throws(()=>run(id,{adjusted:'false'}),/local timestamps are not UTC/);
  assert.throws(()=>run(id,{value:'8640000000000001',unit:'millis'}),/calendar range/);
});
test('Avro fingerprint retains endian order and leading zeros',()=>{
  const id='avro-single-object-fingerprint-readback';
  assert.match(run(id,{header:'c3010100000000000000'}),/0x0000000000000001/);
  assert.throws(()=>run(id,{header:'c3020100000000000000'}),/single-object marker/);
});
test('Avro reader field review handles null defaults and rejects aliases',()=>{
  const id='avro-reader-added-field-default-review';
  assert.equal(run(id,{writer:'id\namount\nnote\nbatch'}),'No reader field is missing from the supplied writer names.');
  assert.throws(()=>run(id,{reader:'{"type":"record","fields":[{"name":"id","type":"string","aliases":["a"]}]}'}),/no aliases/);
});
test('Avro zigzag readback validates continuation and preserves 64-bit magnitude',()=>{
  const id='avro-zigzag-varint-readback';
  assert.match(run(id,{bytes:'ff ff ff ff ff ff ff ff ff 01',kind:'long'}),/-9223372036854775808/);
  assert.throws(()=>run(id,{bytes:'00 01'}),/after the terminator/);
  assert.throws(()=>run(id,{bytes:'ff ff ff ff 10'}),/exceeds the schema/);
});
test('Avro object container marker reports each different position without block data',()=>{
  const id='avro-ocf-block-sync-marker-review';
  assert.match(run(id,{block:'01 11 22 33 44 55 66 77 88 99 aa bb cc dd ee 00'}),/1, 16/);
  assert.match(run(id,{block:'00 11 22 33 44 55 66 77 88 99 aa bb cc dd ee ff'}),/All 16 marker bytes match/);
});
test('SemVer uses prerelease precedence, numeric ordering and ignores build metadata',()=>{
  const id='semver-release-precedence-readback';
  assert.match(run(id,{left:'1.0.0+1',right:'1.0.0+2'}),/^Both versions have equal/);
  assert.match(run(id,{left:'1.0.0-1',right:'1.0.0-a'}),/^First version has lower/);
  assert.match(run(id,{left:'1.0.0',right:'1.0.0-a'}),/^First version has higher/);
  assert.throws(()=>run(id,{right:'1.0.0-01'}),/leading zeros/);
});
test('npm full stable caret checks 0.0.x exact range and major-version upgrade boundary',()=>{
  const id='npm-full-caret-stable-window';
  assert.equal(run(id,{range:'^0.0.4',candidate:'0.0.4+other'}),'Stable window: >= 0.0.4 and < 0.0.5.\nCandidate is inside this stable window.');
  assert.match(run(id,{range:'^1.2.3',candidate:'2.0.0'}),/2\.0\.0\.\nCandidate is outside/);
  assert.throws(()=>run(id,{candidate:'0.4.3-rc.1'}),/Only stable triples/);
});
test('Python compatible releases compare dotted prefixes rather than text prefix',()=>{
  const id='python-compatible-release-prefix-review';
  assert.match(run(id,{clause:'~= 2.1.3',other:'~= 2.10.3'}),/different release branches/);
  assert.match(run(id,{other:'~= 2.2.3'}),/prefixes are the same/);
  assert.throws(()=>run(id,{clause:'~=2'}),/at least two/);
});
test('wheel tag intersection expands independent tag axes and respects target preference',()=>{
  const id='python-wheel-filename-tag-match',wheel='example-2.0-1b-cp311.cp312-abi3.none-linux_x86_64.any.whl';
  assert.match(run(id,{wheel,tags:'cp312-none-linux_x86_64\ncp311-abi3-any'}),/8\.\nFirst matching target tag: cp312-none-linux_x86_64/);
  assert.match(run(id,{wheel,tags:'cp313-none-any'}),/No exact match/);
  assert.throws(()=>run(id,{wheel:'folder/example-2-py3-none-any.whl'}),/one wheel basename/);
});
test('wheel install scheme separates the root from scheme-spread paths',()=>{
  const id='python-wheel-install-scheme-readback';
  assert.match(run(id,{member:'tiny_export-2.0.0.data/purelib/pkg.py',isPure:'false'}),/scheme: purelib.*\n.*pkg\.py/);
  assert.match(run(id,{member:'pkg.so',isPure:'false'}),/scheme: platlib/);
  assert.throws(()=>run(id,{member:'tiny_export-2.0.0.data/unknown/pkg.py'}),/known scheme/);
});
test('COPY CSV distinguishes quoted markers, escape quotes, and rows from embedded newlines',()=>{
  const id='postgres-copy-csv-null-review';
  assert.equal(run(id,{record:'NA,"NA","","text, ""quote""\nnext"\r\n',marker:'NA'}),
    'Column 1: SQL NULL.\nColumn 2: text matching the NULL marker (quoted).\nColumn 3: empty text.\nColumn 4: text.');
  assert.throws(()=>run(id,{record:'a,b\nc,d'}),/one logical record/);
  assert.throws(()=>run(id,{record:'\\.\n'}),/one small record/);
});
test('COPY CSV FORCE controls change qualified NULL matches by position and never echo input',()=>{
  const id='postgres-copy-csv-null-review';
  assert.equal(run(id,{record:'NA,"NA",NA,"NA",private-value',marker:'NA',forceNull:'*',forceNotNull:'1, 2'}),
    'Column 1: text matching the NULL marker (FORCE_NOT_NULL).\nColumn 2: SQL NULL (FORCE_NULL).\nColumn 3: SQL NULL.\nColumn 4: SQL NULL (FORCE_NULL).\nColumn 5: text.');
  assert.equal(run(id,{record:',""',marker:'',forceNull:'*',forceNotNull:'*'}),
    'Column 1: empty text (FORCE_NOT_NULL).\nColumn 2: SQL NULL (FORCE_NULL).');
  assert.throws(()=>run(id,{record:'x,y',forceNull:'1,1'}),/unique and within/);
  assert.throws(()=>run(id,{record:'x,y',forceNotNull:'3'}),/unique and within/);
  assert.throws(()=>run(id,{record:'x,y',forceNull:'*,1'}),/comma-separated positions/);
});
test('COPY DEFAULT relies on marker spelling and quoting, not empty values or a marker inside another value',()=>{
  const id='postgres-copy-csv-default-marker-review';
  assert.equal(run(id,{record:'M,"M",NA,"NA",M_,"private,\nentry"',fallback:'M',marker:'NA',defaults:'yes,no,no,no,no,no'}),
    'Column 1: use column default.\nColumn 2: literal DEFAULT marker (quoted).\nColumn 3: SQL NULL.\nColumn 4: regular input value.\nColumn 5: regular input value.\nColumn 6: regular input value.');
  assert.match(run(id,{record:'M,M\n',fallback:'M',defaults:'no,yes'}),/Column 1: DEFAULT requested but target has no default.\nColumn 2: use column default./);
  assert.throws(()=>run(id,{fallback:'NA',marker:'NA'}),/must differ/);
  assert.throws(()=>run(id,{record:'M,M',defaults:'yes,no,no'}),/one default status per CSV field/);
  assert.throws(()=>run(id,{record:'\ufeffM'}),/without a BOM/);
  assert.throws(()=>run(id,{record:'"M" ',defaults:'yes'}),/whole-field quoting/);
});
test('COPY writer check finds same-width swaps and compares actual identifiers without exposing names',()=>{
  const id='postgres-copy-writer-column-order-review';
  assert.match(run(id),/Orders do not match.*\nWriter position 1: intended column is at COPY position 2/);
  assert.equal(run(id,{writer:'["Odd, \\"Quote\\"","id"]',list:'( "Odd, ""Quote""", ID\n )'}),
    'Writer order matches the explicit COPY list (2 positions).');
  const report=run(id,{writer:'["private_name","id","extra_kept"]',list:'(id, "Private_Name")'});
  assert.match(report,/Width differs: 3 writer fields; 2 COPY columns/);
  assert.match(report,/Writer position 1: intended column is missing/);
  assert.match(report,/Writer position 2: intended column is at COPY position 1/);
  assert.match(report,/COPY positions without intended fields: 2/);
  assert.doesNotMatch(report,/private_name|extra_kept/i);
  for(const list of ['()', '(id,)', '(id,  )','(id, -- inline\n "Line Note")','(a.b, id)','(ID,id)','(id);'])
    assert.throws(()=>run(id,{list}));
  assert.throws(()=>run(id,{writer:JSON.stringify(['界'.repeat(22)]),list:'(id)'}),/63 UTF-8 bytes/);
  assert.throws(()=>run(id,{writer:'["id","id"]',list:'(id)'}),/duplicate/);
});
test('sequence honors is_called and wraps descending cycles at the opposite bound',()=>{
  const id='postgres-sequence-setval-next-preview';
  assert.equal(run(id,{called:'false'}),'First nextval: 500 (is_called is false).');
  assert.equal(run(id,{value:'2',increment:'-4',cycle:'yes'}),'First nextval: 505 (cycle wrap).');
  assert.throws(()=>run(id,{value:'506'}),/in-range/);
});
test('varchar distinguishes combining code points, astral code points and non-ASCII spaces',()=>{
  const id='postgres-varchar-character-fit-review';
  assert.match(run(id,{value:'e\u0301🍵',limit:'2'}),/Characters: 3\. UTF-8 bytes: 7\.\nDirect assignment rejects/);
  assert.match(run(id,{value:'a\u00a0',limit:'1'}),/Direct assignment rejects/);
  assert.throws(()=>run(id,{value:'\uD800'}),/unpaired surrogates/);
});
test('numeric rounding supports negative scale and scale above precision without binary float',()=>{
  const id='postgres-numeric-scale-fit-preview';
  assert.match(run(id,{value:'-98500',precision:'2',scale:'-3'}),/Rounded value: -99000\.\nFits/);
  assert.match(run(id,{value:'0.009995',precision:'3',scale:'5'}),/Rounded value: 0.01000\.\nOverflow/);
  assert.match(run(id,{value:'0.000005',precision:'3',scale:'5'}),/Rounded value: 0.00001\.\nFits/);
});
test('SQLite usable size checks the 480 byte minimum and the special 64 KiB encoding',()=>{
  const id='sqlite-header-page-usable-size-readback';
  assert.match(run(id,{page:'0200',reserve:'20'}),/Usable: 480 bytes\.\nMeets/);
  assert.match(run(id,{page:'0200',reserve:'21'}),/Usable: 479 bytes\.\nBelow/);
  assert.throws(()=>run(id,{page:'0300'}),/power of two/);
});
test('SQLite file page count ignores a zero header count even with matching counters',()=>{
  const id='sqlite-in-header-page-count-review';
  assert.match(run(id,{validfor:'29',length:'491519'}),/119\. Trailing bytes: 4095.*\n.*\nDoes not match/);
  assert.match(run(id,{validfor:'29',pages:'0'}),/count is zero/);
});
test('SQLite WAL distinguishes short headers, exact frames and tail fragments',()=>{
  const id='sqlite-wal-frame-size-readback';
  assert.match(run(id,{length:'31'}),/Not enough bytes/);
  assert.match(run(id,{length:'8272'}),/slots: 2\.\nTrailing bytes: 0/);
});
test('SQLite WAL verifies both checksum byte orders and rejects the wrong file or version',()=>{
  const id='sqlite-wal-header-checksum-readback';
  const [,,sample]=tools.get(id).fields[0];
  assert.match(run(id,{header:'377f0683002de2180000100000000000123456782345678928393d4ff2578c91'}),/Big-endian.*\nComputed: 28393d4f f2578c91.*\nStored: 28393d4f f2578c91.*\nHeader checksum matches/);
  assert.match(run(id,{header:sample.slice(0,-1)+'c'}),/Header checksum differs/);
  assert.throws(()=>run(id,{header:'53514c69'+sample.slice(8)}),/rather than the main database/);
  assert.throws(()=>run(id,{header:sample.slice(0,8)+'002de219'+sample.slice(16)}),/version is not 3007000/);
  assert.throws(()=>run(id,{header:sample.slice(0,-2)}),/exactly 32 bytes/);
});
test('SQLite batch plans preserve fixed slots and fail when a single row cannot fit',()=>{
  const id='sqlite-bind-parameter-batch-plan';
  assert.match(run(id,{rows:'284'}),/Batches: 2\.\nLast batch rows: 142\.\nLast batch parameter slots: 997/);
  assert.match(run(id,{limit:'9'}),/Not even one row fits/);
});
test('cache age accounts for request delay and clamps an apparently future origin date',()=>{
  const id='http-cache-corrected-age-readback';
  const hop={origin:'date: Thu, 01 Jan 1970 00:01:50 GMT',request:'100',response:'102',now:'Thu, 01 Jan 1970 00:01:52 GMT',age:'AGE: 3'};
  assert.match(run(id,hop),/Apparent age: 0 s\.[\s\S]*corrected value: 15 s\.[\s\S]*initial age: 15 s\./);
  assert.match(run(id,{...hop,origin:'90'}),/Apparent age: 12 s\.[\s\S]*initial age: 22 s\./);
  for(const origin of ['Date: 90','Wed, 01 Jan 1970 00:01:50 GMT','1970-01-01','Date: Thu, 01 Jan 1970 00:01:50 GMT\nAge: 3'])
    assert.throws(()=>run(id,{...hop,origin}),/Date requires/);
  assert.throws(()=>run(id,{...hop,age:'Age: -1'}),/Age requires/);
  assert.match(run(id,{origin:'1796371300'}),/Apparent age: 0.*\n.*\n.*\nCurrent age using corrected value: 24 s/);
  assert.throws(()=>run(id,{now:'0'}),/Expected request time/);
});
test('freshness honours explicit zero and the equality boundary',()=>{
  const id='http-shared-cache-freshness-precedence';
  assert.match(run(id,{shared:'0',age:'120'}),/Shared cache: 0 s via s-maxage; stale by age.*\nPrivate cache: 120 s via max-age; stale/);
  assert.match(run(id,{shared:'',all:'',expires:'-10'}),/0 s via Expires; stale/);
  assert.match(run(id,{shared:'',all:'',expires:''}),/Shared cache: no explicit lifetime/);
});
test('single Content-Range handles unknown length, one-byte spans and unusable full lengths',()=>{
  const id='http-single-content-range-byte-count';
  assert.match(run(id,{range:'bytes 0-0/*',observed:'1'}),/Byte counts agree/);
  assert.throws(()=>run(id,{range:'bytes 0-100/100'}),/do not recombine/);
  assert.throws(()=>run(id,{range:'bytes 9-8/*'}),/do not recombine/);
});
test('If-Range needs a strong tag on both sides and compares its opaque value exactly',()=>{
  const id='http-if-range-strong-etag-review';
  assert.match(run(id,{saved:'W/"release-17"'}),/^Invalid/);
  assert.match(run(id,{current:'"release-17"'}),/^Strong comparison matches/);
  assert.match(run(id,{current:'"Release-17"'}),/^Strong comparison fails/);
});
test('Default msgfmt review distinguishes an eligible space from an empty or excluded translation',()=>{
 const id='gettext-msgfmt-default-eligibility',d=tools.get(id).quickDemos;
 assert.match(run(id,d.space),/Eligible \(1\): "checkout"\.[\s\S]*Untranslated \(1\): "cancel"\.[\s\S]*Input rows: 1\./);
 assert.doesNotMatch(run(id,d.empty),/Review:/);
 const rows=JSON.stringify([['a',' ',true,false],['b','\t',false,false],['c',' ',false,true],['d','\u00a0',false,false],['e',' text ',false,false]]);
 assert.match(run(id,{rows}),/whitespace-only eligible translations \(2\). Input rows: 2, 4\./);
});
test('Resume header copies preserve offset boundaries, opaque tags and exact field identity',()=>{
 const r='http-single-content-range-byte-count',t='http-if-range-strong-etag-review';
 for(const demo of Object.values(tools.get(r).quickDemos))
   assert.equal(run(r,demo),'Declared inclusive interval: 3 bytes.\nMeasured: 3 bytes.\nByte counts agree.');
 assert.match(run(r,{range:'cONTent-rAnge:\tbytes 7-9/*',observed:'2'}),/declared = -1/);
 for(const range of ['Content-Range: bytes 7-9/9','Range: bytes 7-9/*','Content-Range : bytes 7-9/10','bytes 7-9/*\nETag: "x"','bytes */9'])assert.throws(()=>run(r,{range}));
 const d=tools.get(t).quickDemos;
 assert.match(run(t,d.bothWeak),/^Invalid/);
 assert.match(run(t,d.bothStrong),/^Strong comparison matches/);
 assert.match(run(t,{saved:'if-range: "a:b,c"',current:'eTAG:\t"a:b,c"'}),/^Strong comparison matches/);
 assert.match(run(t,{saved:'If-Range: "a"',current:'ETag: W/"a"'}),/^Strong comparison fails/);
 for(const saved of ['ETag: "a"','If-Range: "a","b"','If-Range: "a"\r\nETag: "a"','If-Range: w/"x"'])assert.throws(()=>run(t,{saved}));
});
test('Retry-After supports pure delay and rejects an HTTP date with a wrong weekday',()=>{
  const id='http-retry-after-wait-readback';
  assert.match(run(id,{retry:'120',receipt:''}),/120 s/);
  assert.match(run(id,{receipt:'Fri, 04 Dec 2026 08:05:00 GMT'}),/0 s/);
  assert.throws(()=>run(id,{retry:'Thu, 04 Dec 2026 08:02:00 GMT'}),/IMF-fixdate/);
});
test('stripe quantity transform handles exact multiples, rounding down and invalid divisors',()=>{
  const id='stripe-billing-quantity-transform-preview';
  assert.match(run(id,{quantity:'15'}),/^Billable blocks: 3\.\nSource units outside complete blocks: 0/);
  assert.match(run(id,{round:'down'}),/^Billable blocks: 3\./);
  assert.throws(()=>run(id,{size:'0'}),/Divisor/);
});
test('stripe tiers share first flat fee at zero and split charges only beyond a threshold',()=>{
  const id='stripe-volume-graduated-tier-comparison';
  assert.match(run(id,{quantity:'0'}),/^Volume subtotal: 1000.*\nGraduated subtotal: 1000/);
  assert.match(run(id,{quantity:'5'}),/^Volume subtotal: 3500.*\nGraduated subtotal: 3500/);
  assert.match(run(id,{quantity:'6'}),/^Volume subtotal: 4400.*\nGraduated subtotal: 5900/);
  assert.throws(()=>run(id,{tiers:'5,1,0\n5,2,0\ninf,3,0'}),/Tier 2 limit/);
});
test('stripe monthly anchor stays fixed across short months and year changes',()=>{
  const id='stripe-monthly-anchor-day-preview';
  assert.equal(run(id,{start:'2026-12',months:'4'}),'2026-12-31\n2027-01-31\n2027-02-28 (clamped to month end)\n2027-03-31');
  assert.throws(()=>run(id,{start:'9999-12'}),/year 9999/);
});
test('stripe integer charge readback distinguishes display scale, compatibility and unchecked rows',()=>{
  const id='stripe-charge-api-amount-readback';
  const header='currency\tdisplay_amount\tapi_amount\r\n';
  const cases=['jpy\t500.00\t500','ISK\t5.0\t500','UGX\t5.50\t550','HUF\t10.45\t1045','TWD\t800.45\t80045','BHD\t1.00\t1000','USD\t999999999999999.99\t99999999999999999'];
  const report=run(id,{src:'\uFEFF'+header+cases.join('\r\n')});
  assert.match(report,/Rows: 7\. Matched: 5\. Mismatched: 0\. Not checked: 2\./);
  assert.match(report,/Row 4: UGX requires a whole display amount/);
  assert.match(report,/Row 7: currency not covered/);
  assert.throws(()=>run(id,{src:'currency,display_amount\tapi_amount\nUSD,1,100'}),/Use the header/);
  assert.throws(()=>run(id,{src:header+Array(251).fill(cases[0]).join('\n')}),/1–250/);
});
test('stripe findings export uses physical row positions and no input values',()=>{
  const tool=tools.get('stripe-charge-api-amount-readback');
  const src='"currency","display_amount","api_amount"\r\n"JPY","500","50000"\r\n\r\n"ISK","5","5"\r\n"USD","=PRIVATE-CELL","1"\r\n';
  assert.match(tool.run({src}),/Rows: 4\. Matched: 0\. Mismatched: 2\. Not checked: 2\./);
  assert.equal(tool.reviewCsv({src}),'source_row,status,issue\r\n2,mismatch,amount_100x_expected\r\n3,unchecked,invalid_columns_or_currency\r\n4,mismatch,amount_1_100_expected\r\n5,unchecked,invalid_amount\r\n');
  assert.equal(tool.reviewCsv({src:'currency\tdisplay_amount\tapi_amount\nUSD\t10.99\t1099'}),'source_row,status,issue\r\n');
});
test('stripe raw meter keeps ties for sum and count but reports ambiguous latest values',()=>{
  const id='stripe-raw-meter-aggregation-preview';
  assert.equal(run(id,{events:'9,20\n3,4\n9,2'}),'Sum: 26.\nCount: 3.\nLast: ambiguous (latest timestamp has different values).');
  assert.equal(run(id,{events:'3,4\n9,2\n9,2'}),'Sum: 8.\nCount: 3.\nLast: 2.');
  assert.throws(()=>run(id,{events:'9,-2'}),/Event value/);
});
const refundPair=()=>{
  const tool=tools.get('stripe-charge-refund-cumulative-readback');
  const [a,b]=tool.fields.map(([, ,value])=>JSON.parse(value));
  return {tool,a,b,compare:()=>tool.run({before:JSON.stringify(a),after:JSON.stringify(b)})};
};
const stripeInvoicePages=()=>{
  const tool=tools.get('stripe-invoice-line-page-handoff');
  const [[,,before],[,,cursor],[,,after]]=tool.fields;
  const a=JSON.parse(before),b=JSON.parse(after);
  return {a,b,tool,compare:(changes={})=>tool.run({before:JSON.stringify(a),cursor,after:JSON.stringify(b),...changes})};
};
const stripeSubscriptionCaptures=()=>{
  const tool=tools.get('stripe-invoice-subscription-field-readback');
  const [a,b]=tool.fields.map(([, ,value])=>JSON.parse(value));
  const compare=(before=a,after=b)=>tool.run({before:JSON.stringify(before),after:JSON.stringify(after)});
  return {a,b,tool,compare};
};
test('stripe subscription field distinguishes null, expanded references and absent parent',()=>{
  const {a,b,compare}=stripeSubscriptionCaptures();
  b.subscription=null;
  b.parent.subscription_details.subscription={object:'subscription',id:a.subscription,private:'secret'};
  const result=compare();
  assert.match(result,/After: legacy subscription null; parent subscription present \(expanded\)/);
  assert.match(result,/supplied references agree/);
  assert.doesNotMatch(result,/in_Kit|sub_Kit|secret/);
  b.parent=null;
  assert.match(compare(),/parent subscription parent is null[\s\S]*does not establish a non-subscription invoice/);
  b.parent={type:'quote_details',subscription_details:null};
  assert.match(compare(),/different parent type/);
});
test('stripe subscription field supports full snapshots but refuses contradictory provenance',()=>{
  const {a,b,compare}=stripeSubscriptionCaptures();
  const wrap=(invoice,fields={})=>({object:'event',type:'invoice.paid',data:{object:invoice},...fields});
  assert.match(compare(wrap(a,{account:'acct_Same'}),wrap(b,{account:'acct_Same'})),/supplied references agree/);
  assert.throws(()=>compare(wrap(a,{account:'acct_Same'}),wrap(b,{account:'acct_Other'})),/evidence differs/);
  assert.throws(()=>compare(a,wrap(b,{livemode:true})),/disagree about test\/live mode/);
  assert.throws(()=>compare(a,{...b,id:'in_Other'}),/same invoice/);
  assert.throws(()=>compare(a,{object:'event',type:'invoice.paid',related_object:{id:b.id}}),/snapshot event/);
});
test('stripe subscription field does not resolve conflicting references or invalid parent shapes',()=>{
  const {b,compare,tool}=stripeSubscriptionCaptures();
  b.subscription='sub_Conflict';
  assert.match(compare(),/Conflicting subscription references/);
  b.parent={type:'quote_details',subscription_details:{}};
  assert.throws(()=>tool.validateJsonFile('after',JSON.stringify(b)),/type conflicts/);
  b.parent={type:'subscription_details',subscription_details:{subscription:{id:'sub_KitExample'}}};
  assert.throws(compare,/expanded subscription object/);
});
test('stripe invoice lines distinguish one clean forward transition from a complete invoice',()=>{
  const {a,b,compare}=stripeInvoicePages();
  const embedded=JSON.stringify({object:'invoice',id:'in_KitDemo',lines:a});
  b.has_more=true;
  assert.match(compare({before:embedded}),/Cursor matches[\s\S]*more lines remain[\s\S]*does not prove a complete/);
  assert.doesNotMatch(compare({before:embedded}),/in_KitDemo|il_KitDemo/);
  a.has_more=false;
  assert.match(compare(),/^Earlier page says has_more=false/);
});
test('stripe invoice lines detect wrong saved cursor, overlap and empty continuation',()=>{
  const {a,b,compare}=stripeInvoicePages();
  assert.match(compare({cursor:'il_KitDemoA'}),/does not match/);
  b.data=[a.data[0]];
  assert.match(compare(),/Pages overlap: 1/);
  b.data=[];
  assert.match(compare(),/empty despite the earlier/);
});
test('stripe invoice lines reject mismatched scope and malformed lists',()=>{
  const {a,b,tool,compare}=stripeInvoicePages();
  b.data.push(b.data[0]);
  assert.throws(compare,/repeated line ID at position 2/);
  b.data.pop();
  b.data[0].invoice='in_Other';
  assert.throws(compare,/belongs to a different invoice/);
  b.url='/v1/invoices/in_Other/lines';
  assert.throws(compare,/lists identify different invoices/);
  assert.throws(()=>tool.validateJsonFile('before',JSON.stringify({object:'invoice',id:'in_Other',lines:a})),/same Stripe invoice/);
  b.has_more='true';
  assert.throws(compare,/boolean has_more/);
});
test('stripe cumulative refund compares user-selected order, not creation timestamps',()=>{
  const {a,b,compare}=refundPair();
  a.created=200;b.created=100;
  assert.match(compare(),/\+2000 USD[\s\S]*not proof of one refund/);
  b.data.object.amount_refunded=500;
  assert.match(compare(),/decreased in the supplied order/);
  b.data.object.amount_refunded=1000;
  assert.match(compare(),/Different event IDs; cumulative refund amount unchanged/);
});
test('stripe cumulative refund detects same-event conflicts without emitting identifiers',()=>{
  const {a,b,compare}=refundPair();
  b.id=a.id;
  assert.match(compare(),/^Conflicting copies/);
  b.data.object.amount_refunded=1000;
  b.data.object.metadata={secret:'EXAMPLE_PRIVATE'};
  assert.match(compare(),/^Same event ID and compared fields/);
  assert.doesNotMatch(compare(),/evt_|ch_|EXAMPLE_PRIVATE/);
});
test('stripe cumulative refund refuses different charge, currency, mode, account or context',()=>{
  for(const [scope,key,value] of [
    ['charge','id','ch_Other'],['charge','currency','jpy'],['charge','amount',6000],
    ['event','livemode',true],['event','account','acct_Other'],['event','context','ctx_other']
  ]){
    const {b,compare}=refundPair();
    (scope==='event'?b:b.data.object)[key]=value;
    assert.throws(compare,/Compare the same charge/);
  }
});
test('stripe cumulative refund rejects thin events, inconsistent amounts and unsafe input',()=>{
  for(const value of ['1',-1,1.5,Number.MAX_SAFE_INTEGER+1,null,5001]){
    const {b,compare}=refundPair();
    b.data.object.amount_refunded=value;
    assert.throws(compare,/safe nonnegative JSON integers|exceeds the charge amount/);
  }
  const {b,compare,tool}=refundPair();
  b.data.object.livemode=true;
  assert.throws(compare,/disagree about test\/live mode/);
  assert.throws(()=>tool.validateJsonFile('after','{"type":"charge.refunded"}'),/After snapshot:.*data.object/);
});
test('S3 multipart plan handles exact part multiples, small final parts and count ceilings',()=>{
  const id='s3-multipart-uniform-part-plan';
  assert.match(run(id,{total:'10485760'}),/Planned parts: 2\.\nFinal part: 5242880/);
  assert.match(run(id,{total:'5242881'}),/Final part: 1 bytes\.\nWithin/);
  assert.match(run(id,{total:'53687091200001'}),/exceeds the capacity/);
  assert.match(run(id,{total:'4000000',part:'3000000'}),/Nonfinal parts fall below/);
});
test('S3 checksum completion is a positional list, not merely a sorted set',()=>{
  const id='s3-checksummed-part-number-review';
  assert.match(run(id,{parts:'1\n2\n3'}),/All 3/);
  assert.match(run(id,{parts:'2 1'}),/Position 1: expected 1.*\nPosition 2: expected 2/);
  assert.throws(()=>run(id,{parts:'1,0'}),/part number zero/);
});
test('gzip ISIZE interprets little-endian unsigned bytes and wraps only the measured size',()=>{
  const id='gzip-member-isize-readback';
  assert.match(run(id,{trailer:'ff ff ff ff',measured:'8589934591'}),/Trailer ISIZE: 4294967295\.\nMeasured size modulo 2³²: 4294967295\.\nMatches/);
  assert.match(run(id,{trailer:'00 00 00 08'}),/134217728.*\n.*\nMismatch/);
});
test('ustar splits only at slash boundaries and accounts for Unicode bytes',()=>{
  const id='ustar-path-field-split-review';
  assert.match(run(id,{path:'a'.repeat(155)+'/'+ 'é'.repeat(50)}),/prefix 155 bytes and name 100 bytes/);
  assert.match(run(id,{path:'a'.repeat(156)+'/'+ 'é'.repeat(50)}),/No valid/);
  assert.throws(()=>run(id,{path:'folder/../file'}),/relative file path/);
});
test('ZIP legacy readback validates calendar fields and is not a UTC timestamp',()=>{
  const id='zip-dos-modified-time-readback';
  assert.match(run(id,{date:'0x21',time:'0x0001'}),/1980-01-01 00:00:02\.\nTimezone unspecified/);
  assert.throws(()=>run(id,{date:'0x21',time:'0x001f'}),/valid date and time/);
  assert.throws(()=>run(id,{date:'0x0001'}),/valid date and time/);
});
test('Excel date serials preserve the compatibility anomaly without claiming a Gregorian date',()=>{
  const id='excel-date-system-serial-readback';
  assert.match(run(id,{serial:'60'}),/not a Gregorian date/);
  assert.match(run(id,{serial:'0',system:'1904'}),/^1904 system: 1904-01-01/);
  assert.match(run(id,{serial:'2957003',system:'1904'}),/^1904 system: 9999-12-31/);
  assert.throws(()=>run(id,{serial:'59.5'}),/whole number/);
  for(const serial of ['0','60'])assert.match(run(id,{serial}),/No conversion/);
  for(const serial of ['1','59','61','1461'])assert.match(run(id,{serial}),/No nonnegative 1904 serial/);
  assert.match(run(id,{serial:'2957004',system:'1904'}),/No conversion/);
  for(const [first,second,date] of [[1462,0,'1904-01-01'],[1521,59,'1904-02-29'],[40729,39267,'2011-07-05'],[2958465,2957003,'9999-12-31']]){
    assert.ok(run(id,{serial:String(first)}).endsWith('To keep '+date+' in the 1904 system, use serial '+second+'.'));
    assert.ok(run(id,{system:'1904',serial:String(second)}).endsWith('To keep '+date+' in the 1900 system, use serial '+first+'.'));
  }
});
test('Excel row splits reserve recurring headers and are not a workaround for columns',()=>{
  const id='excel-export-sheet-capacity-split';
  assert.match(run(id,{count:'1048575'}),/Worksheets needed: 1/);
  assert.match(run(id,{columns:'16385'}),/Column overflow: 1/);
  assert.throws(()=>run(id,{headers:'1048576'}),/leave room/);
});
test('Excel tab names check internal blanks, quoted boundaries and length',()=>{
  const id='excel-proposed-sheet-name-review';
  assert.match(run(id,{names:"First\n\n'Week\n"+'A'.repeat(32)+'\n'}),/Line 2: blank.*\nLine 3: begins.*\nLine 4: longer/);
});
test('Excel copy retains each independently locked axis and handles grid overflow',()=>{
  const id='excel-mixed-reference-copy-readback';
  assert.match(run(id,{ref:'B$8'}),/^Copied reference: D\$8/);
  assert.match(run(id,{ref:'$XFD$1048576'}),/^Copied reference: \$XFD\$1048576/);
  assert.match(run(id,{from:'B2',to:'A1',ref:'A2'}),/^Copied reference: #REF!/);
});
test('Excel copy compares four lock patterns at the final row and column',()=>{
  const tool=tools.get('excel-mixed-reference-copy-readback');
  const {lastRow,fixedRow}=tool.quickDemos;
  assert.ok(tool.isFictionalRun(lastRow)&&tool.isFictionalRun(fixedRow));
  assert.ok(!tool.isFictionalRun({...fixedRow,to:'B4'}));
  assert.match(tool.run(lastRow),/^Copied reference: #REF! \(outside the worksheet grid\)\./);
  assert.match(tool.run(fixedRow),/^Copied reference: C\$1048576\./);
  assert.deepEqual(tool.run({from:'B2',to:'C3',ref:'XFD1048576'}).split('\n').slice(3),
    ['XFD1048576 → #REF!','$XFD1048576 → #REF!','XFD$1048576 → #REF!','$XFD$1048576 → $XFD$1048576']);
});
test('Excel numeric coercion flags exact changes without reconstructing or echoing the identifiers',()=>{
  const id='excel-identifier-numeric-coercion-review';
  assert.equal(run(id,{ids:'000012\t000012\n01234\t1.234E+3'}),'Line 1: exact readback; numeric import risk: leading zeros.\nLine 2: readback changed; numeric import risk: leading zeros.');
  assert.throws(()=>run(id,{ids:'AB122\tAB122'}),/digit-only/);
});
test('BigQuery NDJSON counts object records, not top-level arrays, nulls or split objects',()=>{
  const id='bigquery-ndjson-physical-record-review';
  assert.equal(run(id,{json:'{"escaped":"\\n"}\r\n\r\nnull\n{}'}),'Complete object lines: 2.\nLine 3: JSON value is not an object.');
  assert.throws(()=>run(id,{json:'\uFEFF{}'}),/byte-order mark/);
});
test('NDJSON independently expected count flags a truncated tail and an absent whole record',()=>{
  const tool=tools.get('bigquery-ndjson-physical-record-review');
  const {cut,control}=tool.billingFixtures;
  assert.match(tool.run({json:cut,expectedCount:'3'}),/Complete object lines: 2\.[\s\S]*review required[\s\S]*Line 3[\s\S]*final nonblank record/);
  assert.equal(tool.reviewCsv({json:cut+'\r\n\n\t',expectedCount:'3'}),'physical_line,issue_code\r\n3,invalid_json_at_tail\r\n,expected_count_mismatch\r\n');
  assert.match(tool.run({json:control,expectedCount:'3'}),/matches the supplied count/);
  assert.equal(tool.reviewCsv({json:control,expectedCount:'4'}),'physical_line,issue_code\r\n,expected_count_mismatch\r\n');
  assert.equal(tool.reviewCsv({json:'{incomplete}\nnull\n{}',expectedCount:'1'}),'physical_line,issue_code\r\n1,invalid_json\r\n2,not_object\r\n');
  assert.match(tool.run({json:'{}\nx',expectedCount:'1'}),/review required/);
  assert.throws(()=>tool.run({json:'{}',expectedCount:'1201'}),/0 to 1200/);
  assert.ok(tool.isFictionalRun({json:control}));
});
test('OpenChronology fixtures separate physical framing from header order',()=>{
  const t=tools.get('bigquery-ndjson-physical-record-review');
  const {splitEvent,secondHeader}=t.quickDemos;
  assert.equal(t.run(splitEvent),'Complete object lines: 1.\nLine 2: not one complete JSON value.\nLine 3: not one complete JSON value.');
  assert.equal(t.run(secondHeader),'Complete object lines: 2.\nNo framing findings. This does not validate header order, schema, defaults or references.');
  assert.equal(t.reviewCsv(secondHeader),'physical_line,issue_code\r\n');
  for(const example of [splitEvent,secondHeader])for(const eol of ['\n','\r\n','\r']){
    const reloaded={...example,json:example.json.replace(/\n/g,eol)+eol};
    assert.equal(t.run(reloaded),t.run(example));
    assert.ok(t.isFictionalRun(reloaded));
  }
});
test('GeoJSON antimeridian bbox includes both ±180 representations but not its complement',()=>{
  const id='geojson-antimeridian-bbox-readback';
  assert.match(run(id,{point:'180,-16'}),/inside or on/);
  assert.deepEqual(run(id,{bbox:'179.999999999,-1.2,-179,2'}).split('\n').slice(-2),
    ['[179.999999999,-1.2,180,2]','[-180,-1.2,-179,2]']);
  assert.match(run(id,{bbox:'180,0,-175,1'}),/\[-180,0,-175,1\]$/);
  assert.match(run(id,{bbox:'175,0,-180,1'}),/\[175,0,180,1\]$/);
  assert.match(run(id,{bbox:'180,0,-180,1'}),/Zero-width/);
  assert.doesNotMatch(run(id,{bbox:'-180,0,180,1'}),/query boxes|Zero-width/);
  assert.match(run(id,{bbox:'177,-20,180,-16',point:'-180,-16'}),/inside or on/);
  assert.match(run(id,{point:'0,-16'}),/outside/);
  assert.match(run(id,{bbox:'[ 177, -20, -178, -16 ]',point:'[179.5,-18]'}),/Longitude span: 5°.*\n.*inside/);
  assert.throws(()=>run(id,{bbox:'[177,-20,-178,-16',point:'[-179,-18]'}),/flat bracketed array/);
  assert.throws(()=>run(id,{bbox:'177,-16,-178,-20'}),/South latitude exceeds/);
});
test('GeoJSON bbox exponent coordinates compare exactly at a one-nanodegree boundary',()=>{
  const tool=tools.get('geojson-antimeridian-bbox-readback');
  const geojson='{"type":"FeatureCollection","features":[],"bbox":[1.77E+2,-1e-7,-178,1e-7]}';
  tool.validateJsonFile('geojson',geojson);
  const result=tool.run({geojson,point:'[1.79e2,1000e-10]'});
  assert.equal(result,tool.run({bbox:'177,-0.0000001,-178,0.0000001',point:'179,0.000000100000'}));
  assert.match(result,/inside or on the boundary/);
  assert.match(tool.run({geojson,point:'179,101e-9'}),/outside the box/);
  assert.match(tool.run({geojson,point:'-0e-999,0'}),/outside the box/);
  for(const token of ['1e-10','1.00000000000000001e-7','1e-999','179.99999999999999999'])
    assert.throws(()=>tool.validateJsonFile('geojson',geojson.replace('1e-7',token)),/9 fractional digits/);
  for(const token of ['1e999','1e9999','1e','+1e2','1.e2','NaN','1'.repeat(65),'180000000001e-9'])
    assert.throws(()=>tool.run({geojson,point:token+',0'}));
});
test('GeoJSON ring closure and winding remain distinct and wrapped rings are not guessed',()=>{
  const id='geojson-polygon-ring-winding-review';
  assert.match(run(id,{kind:'hole'}),/Matches the hole/);
  assert.match(run(id,{coords:'0,0\n0,1\n1,1\n1,0'}),/not explicitly closed/);
  assert.match(run(id,{coords:'179,0\n-179,0\n-179,1\n179,0'}),/does not unwrap/);
});
test('World file affine rotation uses the A,D,B,E,C,F order and integer pixel-center offsets',()=>{
  const id='gdal-world-file-pixel-center-readback';
  assert.match(run(id,{coeff:'10\n2\n3\n-10\n100.25\n200',pixel:'2,3'}),/X: 129\.25\.\nPixel center Y: 174/);
  assert.throws(()=>run(id,{pixel:'-1,0'}),/integer in 0/);
});
test('World file to GDAL reports both rotated origin deltas and accepts expected corner coordinates',()=>{
  const id='gdal-world-file-corner-origin-check', coeff='10\n2\n3\n-10\n100.25\n200';
  assert.match(run(id,{}),/GT\(0\): \+6\.5; GT\(3\): -4[\s\S]*equals the world-file pixel center/);
  assert.match(run(id,{coeff,observed:'93.7500, 10, 3, 204, 2, -10'}),/All six observed coefficients match/);
  assert.match(run(id,{coeff,observed:'[\n 93.7500, 10, 3, 204, 2, -10\n]'}),/All six observed coefficients match/);
  const changed=run(id,{coeff,observed:'100.25, 10, 0, 200, 2, -10'});
  assert.match(changed,/GT\(2\): -3/);
  assert.doesNotMatch(changed,/equals the world-file pixel center/);
});
test('World-file corner conversion keeps a half decimal quantum and rejects ambiguous inputs',()=>{
  const id='gdal-world-file-corner-origin-check';
  assert.match(run(id,{coeff:'0.000000001\n0\n0\n-0.000000001\n0\n0',observed:'-0.0000000005,0.000000001,0,0.0000000005,0,-0.000000001'}),/All six observed coefficients match/);
  assert.equal(run(id,{coeff:'999999999999\n0\n0\n1\n-999999999999\n0',observed:''}),'Expected GDAL GT(0)…GT(5): -1499999999998.5, 999999999999, 0, -0.5, 0, 1.');
  assert.throws(()=>run(id,{coeff:'1\n2\n2\n4\n0\n0'}),/singular/);
  assert.throws(()=>run(id,{observed:'0,1,2'}),/six comma-separated/);
  assert.throws(()=>run(id,{observed:'0,1,2,3,4,5e0'}),/Observed GT\(5\) needs a plain decimal/);
  assert.throws(()=>run(id,{observed:'{"geoTransform":[0,1,2,3,4,5]}'}),/Observed GT\(0\) needs a plain decimal/);
  assert.throws(()=>run(id,{observed:'[0,1,2,3,4,5'}),/Observed GT\(0\) needs a plain decimal/);
});
test('Map delivery world-file downloads isolate the center-as-corner substitution',()=>{
  const fixture=(name)=>fs.readFileSync(path.join(__dirname,'../../public/collections/print',name),'utf8').trim();
  const id='gdal-world-file-corner-origin-check', coeff=fixture('fictional-rotated-grid.tfw');
  const corner=fixture('fictional-rotated-grid-corner.json'), center=fixture('fictional-rotated-grid-center.json');
  assert.deepEqual(JSON.parse(center).flatMap((value,i)=>value===JSON.parse(corner)[i]?[]:[i]),[0,3]);
  assert.match(run(id,{coeff,observed:corner}),/All six observed coefficients match/);
  assert.match(run(id,{coeff,observed:center}),/GT\(0\): \+6\.5; GT\(3\): -4[\s\S]*equals the world-file pixel center/);
});
test('GDAL window handoff checks rotating vectors and scales drift across the entire edge',()=>{
  const id='gdal-srcwin-output-corner-check';
  assert.match(run(id,{}),/GT\(0\)…GT\(5\): 212, 20, 9, 180, 4, -30[\s\S]*Top left: ΔX 0, ΔY 0[\s\S]*Bottom right: ΔX 0, ΔY 0\.1[\s\S]*Exceeds the 0\.05/);
  assert.match(run(id,{tolerance:'1e-1'}),/Within the 0\.1 map-unit tolerance/);
  assert.match(run(id,{observed:'[2.12e2,20,9,180,4,-30]',tolerance:''}),/Largest absolute coordinate difference: 0\. Within the 0 /);
  assert.match(run(id,{sourceSize:'90 34',window:'10 4 80 30',observed:''}),/No observed/);
  assert.throws(()=>run(id,{sourceSize:'89,34'}),/extends outside/);
  assert.throws(()=>run(id,{window:'10.5,4,80,30'}),/integer/);
  assert.throws(()=>run(id,{outputSize:'40,0'}),/integer/);
  assert.throws(()=>run(id,{observed:'[0,1,2,3,2,4]'}),/singular/);
  assert.throws(()=>run(id,{tolerance:'-1e-5'}),/cannot be negative/);
});
test('GDAL window handoff compares exact map corners even when display coefficients are rounded',()=>{
  const id='gdal-srcwin-output-corner-check';
  const simple={source:'[0,1,0,0,0,-1]',sourceSize:'1,1',window:'0,0,1,1',outputSize:'3,1'};
  const result=run(id,{...simple,observed:'[0,0.33333333333333333333,0,0,0,-1]',tolerance:'0'});
  assert.match(result,/≈0\.33333333333333333333/);
  assert.match(result,/Bottom right: ΔX -0\.00000000000000000001, ΔY 0/);
  assert.match(result,/Exceeds the 0 map-unit tolerance/);
  assert.throws(()=>run(id,{...simple,observed:'[0,1e-21,0,0,0,-1]'}),/fractional decimal places/);
});
test('MBTiles row inversion uses a zoom-width grid and permits a true zoom-zero tile',()=>{
  const id='mbtiles-xyz-tms-row-readback';
  assert.match(run(id,{z:'0',x:'0',y:'0',readback:'0'}),/0, 0, 0\.\nObserved row matches/);
  assert.match(run(id,{z:'31',x:'2147483647',y:'0',readback:''}),/31, 2147483647, 2147483647/);
  assert.throws(()=>run(id,{z:'2',x:'4',y:'0'}),/integer in 0–3/);
});
test('TopoJSON expands signed arc deltas in order with exact decimal scale',()=>{
  const id='topojson-quantized-arc-readback';
  assert.equal(run(id,{scale:'0.000000001,2',origin:'0,-1',arc:'2,-4\n-3,4'}),'0.000000002,-9\n-0.000000001,-1');
  assert.throws(()=>run(id,{arc:'1,2.5\n1,2'}),/needs an integer/);
});
test('EPUB primary IDREF is exact and duplicate target IDs are ambiguous',()=>{
  const id='epub-package-identifier-reference-readback';
  assert.match(run(id,{ids:'Pub-id\n\npub-id'}),/matches one.*line 3/);
  assert.match(run(id,{ids:'pub-id\npub-id'}),/ambiguous.*lines 1, 2/);
  assert.throws(()=>run(id,{ref:'two ids'}),/without whitespace/);
});
test('EPUB modified timestamp uses UTC Z and checks calendar validity before reporting',()=>{
  const id='epub-package-modified-time-review';
  assert.match(run(id,{values:'2024-02-29T08:59:59Z'}),/^One timestamp/);
  assert.match(run(id,{values:'2026-02-29T08:59:59Z'}),/expected a real UTC date/);
  assert.match(run(id,{values:'2016-12-31T23:59:60Z'}),/verify the leap-second/);
});
test('EPUB foreign spine fallback needs an EPUB target and still detects later cycles',()=>{
  const id='epub-foreign-spine-fallback-chain';
  assert.match(run(id,{manifest:'pdf-page\tapplication/pdf\tx\nx\timage/svg+xml\t'}),/First XHTML or SVG target: line 2/);
  assert.match(run(id,{manifest:'pdf-page\tapplication/pdf\tx'}),/missing fallback target/);
  assert.match(run(id,{manifest:'pdf-page\tapplication/pdf\tx\nx\timage/svg+xml\tx'}),/Circular fallback.*2 → 2/);
});
test('EPUB fixed viewport dimensions accept positive decimal and paired device keywords',()=>{
  const id='epub-fixed-viewport-dimension-review';
  assert.match(run(id,{meta:'width=1200.5, height=device-height'}),/Both viewport dimensions/);
  assert.match(run(id,{meta:'width=device-height'}),/width must be positive or device-width\.\nMissing height/);
  assert.throws(()=>run(id,{meta:'width=640, width=800'}),/Repeated width/);
});
test('EPUB media overlay duration uses an inclusive one-second recommendation only',()=>{
  const id='epub-overlay-duration-total-tieout';
  assert.match(run(id,{total:'34.25'}),/-1\.000 s\.\nWithin/);
  assert.match(run(id,{total:'34.249999'}),/-1\.000001 s\.\nOutside/);
  assert.throws(()=>run(id,{parts:'14.25\nclock'}),/Line 2/);
});
test('equal overlay totals can mask independent audiobook anchor differences',()=>{
  const id='epub-overlay-duration-total-tieout', fields={total:'53',parts:'8\n8\n18\n19'};
  assert.match(run(id,{...fields,anchors:'3\t3\n9\t36\n\n50.000001\t50'}),/Within the one-second recommendation\.\nAudiobook anchors compared: 3; exact mismatches: 2\.\nAnchor line 2: \+27\.000 s\.\nAnchor line 4: -0\.000001 s\.$/);
  assert.match(run(id,{...fields,anchors:'9\t9'}),/exact mismatches: 0/);
  assert.throws(()=>run(id,{...fields,anchors:'9\t36\tprivate'}),/exactly two tab-separated/);
  assert.throws(()=>run(id,{...fields,anchors:'9\t-1'}),/Observed seconds on anchor line 1/);
  assert.throws(()=>run(id,{...fields,anchors:Array(26).fill('1\t2').join('\n')}),/at most 25/);
});
test('HLS live increment neither wraps nor uses new appended segment counts',()=>{
  const id='hls-live-media-sequence-advance';
  assert.match(run(id,{after:'940'}),/Readback decreases/);
  assert.match(run(id,{before:'10',removed:'0',after:'10'}),/matches/);
  assert.throws(()=>run(id,{before:'18446744073709551615',removed:'1'}),/must not wrap/);
});
test('HLS discontinuity bases can move while a paired segment keeps its sequence',()=>{
  const id='hls-discontinuity-anchor-readback';
  assert.match(run(id,{baseA:'2',tagsA:'3',baseB:'5',tagsB:'0'}),/5\.\nB discontinuity sequence: 5\.\nSequence numbers match/);
  assert.throws(()=>run(id,{baseA:'-1'}),/nonnegative/);
});
test('HLS live window keeps exact 3x threshold and flags already short windows',()=>{
  const id='hls-live-window-removal-budget';
  assert.match(run(id,{target:'3',durations:'0.2\n4.1\n4.9'}),/budget: 1 leading/);
  assert.match(run(id,{target:'3',durations:'0.1\n4.1\n4.899999'}),/budget: 0 leading/);
  assert.match(run(id,{target:'3',durations:'8.999999'}),/already below/);
});
test('HLS aggregate takes the largest simultaneous combination rather than summing alternative audio',()=>{
  const id='hls-variant-bandwidth-aggregate';
  assert.match(run(id,{declared:'140',groups:'100,20\n100,40\n90,41'}),/140 bps \(line 2\)\.\nDeclared minus aggregate: 0/);
  assert.throws(()=>run(id,{groups:'100,0\n0'}),/Invalid sum for line 2/);
});
test('HLS program date-time normalizes offsets and preserves sub-millisecond media delta',()=>{
  const id='hls-program-date-time-anchor-drift';
  assert.match(run(id,{elapsed:'12.040001'}),/elapsed: -0\.000001 s/);
  assert.throws(()=>run(id,{second:'2026-12-04T07:59:59.000Z'}),/earlier/);
  assert.throws(()=>run(id,{first:'2026-02-29T10:00:00Z'}),/invalid date/);
});
test('WebVTT inline timestamps are strictly increasing and exclude both cue boundaries',()=>{
  const id='webvtt-inline-timestamp-window';
  assert.equal(run(id,{inline:'<00:10.001>\n00:12.002\n00:12.002\n00:13.000'}),
    'Line 3: timestamp does not increase.\nLine 4: timestamp is not strictly inside the cue.');
  assert.throws(()=>run(id,{inline:'<00:10.01>'}),/valid WebVTT/);
});
test('Pasted WebVTT cues preserve physical line and column, checking both tags in a line',()=>{
  const id='webvtt-inline-timestamp-window';
  assert.equal(run(id,{start:'unused',end:'unused',inline:'unused',
    block:'Fictional cue\r\n00:05.000 --> 00:08.000 align:start\r\nA <00:04.000>B <00:06.000>C\r\n<00:06.000>D <00:08.000>E\r\n'}),
    'Line 3, column 3: timestamp is not strictly inside the cue.\nLine 4, column 1: timestamp does not increase.\nLine 4, column 14: timestamp is not strictly inside the cue.');
  assert.equal(run(id,{block:'00:05.000 --> 00:08.000\n<b>A</b><v Narrator>B</v> &lt;00:01.000&gt;'}),
    'No inline timestamp tags found in the pasted cue.');
  assert.equal(run(id,{block:'00:05.000 --> 00:08.000\n<00:05.001>Private cue <00:07.999>text'}),
    'All 2 supplied inline timestamps increase within the cue.');
});
test('Pasted WebVTT cue mode rejects out-of-scope blocks and malformed timestamp tags',()=>{
  const id='webvtt-inline-timestamp-window', timing='00:05.000 --> 00:08.000\n';
  assert.throws(()=>run(id,{block:'WEBVTT\n\n'+timing+'text'}),/without a WEBVTT header/);
  assert.throws(()=>run(id,{block:timing+'text\n\n'+timing+'second'}),/additional timing lines/);
  assert.throws(()=>run(id,{block:timing+'text\n'+timing+'second'}),/additional timing lines/);
  assert.throws(()=>run(id,{block:timing+'<00:06.000'}),/complete WebVTT timestamp tag/);
  for(const tag of ['<-1:-1:-1.000>','<00:06.00>','<00:70.000>'])
    assert.throws(()=>run(id,{block:timing+tag}),/Line 2, column 1 needs a valid WebVTT/);
  assert.throws(()=>run(id,{block:timing+'<00:06.000>'.repeat(1001)}),/1,000 inline timestamps/);
});
test('Merchant dimension triplets enforce limits in the entered unit without conversion',()=>{
  const id='merchant-shipping-dimension-triplet';
  assert.match(run(id,{length:'150 in',width:'1 inch',height:'140 in'}),/^All three/);
  assert.match(run(id,{length:'400.000001 cm',width:'1 cm',height:'400 cm'}),/^Length is outside/);
  assert.throws(()=>run(id,{length:'5 mm'}),/number.*and one of/);
});
test('Merchant weight compares oz and lb exactly and checks the metric ceiling',()=>{
  const id='merchant-shipping-weight-readback';
  assert.match(run(id,{feed:'1 lb',scale:'16 oz'}),/matches the packed-scale/);
  assert.match(run(id,{feed:'1000000.1 g',scale:'1000 kg'}),/above the documented unit ceiling.*\nFeed value is heavier/);
  assert.match(run(id,{feed:'453.59237 g',scale:'1 lb'}),/matches the packed-scale/);
});
test('Merchant shipping override uses only complete pairs and distinguishes zero from omission',()=>{
  const id='merchant-handling-time-override-review';
  assert.match(run(id,{top:'',shipping:'0,0'}),/0–0 business days\.\nUses the shipping subattribute pair/);
  assert.match(run(id,{shipping:''}),/1–2 business days\.\nUses the top-level pair/);
  assert.throws(()=>run(id,{shipping:'0,'}),/Shipping subattributes maximum/);
});
test('Merchant multipack attribute counts retailer groups, not pieces inside each',()=>{
  const id='merchant-multipack-group-count-readback';
  assert.match(run(id,{groups:'1',pieces:'10',exported:'10'}),/Manufacturer package as-is: remove/);
  assert.match(run(id,{groups:'2',pieces:'10',exported:''}),/Total individual pieces: 20\.\nExpected multipack: 2.*missing/);
  assert.throws(()=>run(id,{pieces:'0'}),/positive/);
});
test('Merchant expiration handles timezone equivalence, earlier dates and invalid calendar days',()=>{
  const id='merchant-feed-expiry-refresh-readback';
  assert.match(run(id,{expiry:'2026-12-30T20:30-0500'}),/boundary tie/);
  assert.match(run(id,{expiry:'2026-12-29T22:00Z'}),/explicit expiration controls/);
  assert.throws(()=>run(id,{refresh:'2026-02-29T00:00Z'}),/not a valid calendar date/);
});
test('Merchant COGS requires matching currency and preserves negative gross differences',()=>{
  const id='merchant-cogs-currency-tieout';
  assert.match(run(id,{price:'3.80 usd',cogs:'11 USD'}),/Price less COGS: -7\.20 USD/);
  assert.match(run(id,{price:'35 USD',cogs:'70 JPY'}),/No profit estimated/);
  assert.throws(()=>run(id,{cogs:'9.111 USD'}),/at most two decimals/);
});
test('GS1 weight respects the decimal digit and separates net and gross',()=>{
  const id='gs1-kilogram-ai-readback';
  assert.equal(run(id,{weight:'(3105)000001'}),'Net weight: 0.00001 kg.\nDecimal places declared: 5.');
  assert.match(run(id,{weight:'(3300)000008'}),/^Gross weight: 8 kg/);
  assert.throws(()=>run(id,{weight:'(3106)000001'}),/Use AI/);
});
test('GS1 price retains implicit decimals but never infers a numeric currency',()=>{
  const id='gs1-variable-price-ai-readback';
  assert.match(run(id,{price:'(3929)30'}),/0\.000000030\.\nThis AI has no explicit currency field/);
  assert.match(run(id,{price:'(3930)0081',wanted:'008'}),/Numeric currency code: 008 \(matches/);
  assert.throws(()=>run(id,{price:'(3932)978'}),/1–15 digits/);
});
test('GS1 mixed label ordering is harmless, but contents and carton require their distinct checks',()=>{
  const id='gs1-logistic-content-count-pair';
  assert.match(run(id,{fields:'(37)024\n(02)00012345678905\n(00)106141411234567897',observed:'24'}),/Physical count minus label: 0/);
  assert.throws(()=>run(id,{fields:'(37)024\n(02)00012345678904\n(00)106141411234567897'}),/14-digit contents GTIN/);
  assert.throws(()=>run(id,{fields:'(37)024\n(37)24\n(00)106141411234567897'}),/single unique/);
});
test('GS1 ITIP only counts unique valid pieces from one declared item lot',()=>{
  const id='gs1-itip-piece-coverage-review';
  assert.match(run(id,{pieces:'(8006)000123456789050102\n(8006)000123456789050202'}),/^Coverage: 2 of 2 pieces\.$/);
  assert.throws(()=>run(id,{pieces:'(8006)000123456789050201'}),/piece above/);
  assert.throws(()=>run(id,{pieces:'(8006)000123456789050102\n(8006)000123456789050203'}),/different GTIN or total/);
});
test('OpenType embedding flags do not choose a permission from contradictory usage bits',()=>{
  const id='opentype-embedding-flags-readback';
  assert.match(run(id,{flags:'0x0306'}),/multiple usage bits.*\nNo subsetting.*\nBitmap embedding/);
  assert.match(run(id,{flags:'0x8001'}),/Reserved bits set: 0x8001/);
  assert.throws(()=>run(id,{flags:'65536'}),/16-bit/);
});
test('Variable font coordinates accept exact fractional boundaries, reject inverted tuples and repeated tags',()=>{
  const id='variable-font-instance-coordinate-review';
  assert.equal(run(id,{axes:'GRAD\t-1.0000152587890625\t0\t1\t-1.0000152587890625'}),'GRAD: requested value is in range.');
  assert.throws(()=>run(id,{axes:'wdth\t75\t135\t125\t100'}),/min ≤ default ≤ max/);
  assert.throws(()=>run(id,{axes:'wdth\t75\t100\t125\t100\nwdth\t75\t100\t125\t100'}),/repeats the axis tag/);
});
test('WOFF2 fixed header and compressed payload check uses file length without overflowing a 32-bit field',()=>{
  const id='woff2-header-length-readback';
  assert.match(run(id,{length:'4294967295',observed:'4294967295',compressed:'4294967295'}),/length: 0 bytes\.\nThe fixed header plus compressed data alone cannot fit/);
  assert.throws(()=>run(id,{length:'4294967296'}),/Header length/);
});
test('OpenType clipping treats descent as a positive extent and exact edge as inside',()=>{
  const id='opentype-windows-glyph-clip-review';
  assert.equal(run(id,{min:'-200',max:'800'}),'Top: 0 font units inside the clip boundary.\nBottom: 0 font units inside the clip boundary.');
  assert.match(run(id,{max:'801'}),/^Top: extends 1 font units/);
  assert.throws(()=>run(id,{min:'900'}),/cannot exceed/);
});
test('Opus preserves sample differences when milliseconds round to the same second',()=>{
  const position=g=>run('ogg-opus-granule-position-readback',{granule:String(g),skip:'312'});
  for(const [g,exact] of [[48311,'0 s + 47999'],[48312,'1 s + 0'],[48313,'1 s + 1']]){
    const result=position(g);
    assert.ok(result.includes('1.000 s. (nearest millisecond)'));
    assert.ok(result.includes('Exact position: '+exact+' samples at 48 kHz.'));
  }
  assert.ok(position(312).includes('0 s + 0 samples'));
  assert.ok(position(9223372036854775807n).includes('9223372036854775807 − 312 = 9223372036854775495'));
});
test('Opus uses the 48 kHz clock and does not treat a missing granule as zero',()=>{
  const id='ogg-opus-granule-position-readback';
  assert.match(run(id,{granule:'96624',skip:'624'}),/96000\.\nPosition on the 48 kHz clock: 2\.000 s/);
  assert.throws(()=>run(id,{granule:'-1'}),/Granule position/);
  assert.throws(()=>run(id,{granule:'0'}),/before the end of pre-skip/);
});
test('Opus explicit mapping permits repeated indices and silence, not invalid stream counts',()=>{
  const id='ogg-opus-channel-map-index-review';
  assert.match(run(id,{outputs:'2',map:'2,2'}),/Output 1: uses decoded index 2\.\nOutput 2: uses decoded index 2/);
  assert.throws(()=>run(id,{streams:'1',coupled:'2'}),/Coupled streams/);
  assert.throws(()=>run(id,{map:'0,1,255'}),/one mapping byte/);
});
test('FLAC extracts packed sample info and correctly reports unknown total',()=>{
  const id='flac-streaminfo-audio-field-readback';
  assert.equal(run(id,{bytes:'0bb800f000000000',after:''}),'Sample rate: 48000 Hz.\nChannels: 1.\nBits per sample: 16.\nSamples per channel: unknown (zero field).');
  assert.match(run(id,{bytes:'0000000000000000',after:''}),/0; not an audio rate/);
  assert.throws(()=>run(id,{bytes:'0a c4 43 70 00 01 58',after:''}),/exactly eight/);
});
test('FLAC tag-save readback separates changed fields, unknown counts and malformed after input',()=>{
  const id='flac-streaminfo-audio-field-readback',before='0bb802f0000012c0';
  const report=run(id,{bytes:before,after:'0B B8 02 F0 00 00 00 00'});
  assert.match(report,/Sample rate: 48000 Hz → 48000 Hz \(unchanged\)/);
  assert.match(report,/Samples per channel: 4800 → unknown \(not comparable\)/);
  assert.match(report,/no audio or tag identity is verified/);
  assert.match(run(id,{bytes:before,after:'0ac4437000015888'}),/44100 Hz \(changed\)[\s\S]*16 → 24 \(changed\)/);
  assert.match(run(id,{bytes:'0000000000000000',after:'0000000000000000'}),/invalid \(zero\) → invalid \(zero\) \(not comparable\)/);
  assert.throws(()=>run(id,{bytes:before,after:'00'}),/After: paste exactly eight/);
});
test('FLAC SEEKTABLE permits repeated placeholders at the end with exact 64-bit sample numbers',()=>{
  const id='flac-seekpoint-order-review';
  assert.match(run(id,{points:'9007199254740992\n9007199254740993\n0xFFFFFFFFFFFFFFFF\n18446744073709551615\nplaceholder'}),/^No ordering/);
  assert.match(run(id,{points:'\nplaceholder\n\n0'}),/Line 4: real point follows placeholder on line 2/);
  assert.throws(()=>run(id,{points:'18446744073709551616'}),/whole number/);
});
test('FLAC CD cue offsets check each sample remainder without converting offset origin',()=>{
  const id='flac-cdda-cuesheet-sector-alignment';
  assert.match(run(id,{offsets:'0\n588\n88200'}),/^All 3/);
  assert.equal(run(id,{offsets:'\n587\n\n589'}),'Line 2: 587 sample(s) past CD frame 0 at 0; 1 short of 588.\nLine 4: 1 sample(s) past CD frame 1 at 588; 587 short of 1176.');
  assert.match(run(id,{offsets:'18446744073709551615'}),/outside uint64/);
  assert.throws(()=>run(id,{offsets:'18446744073709551616'}));
});
test('Peppol payable handles signed values and refuses implicit precision rounding',()=>{
  const id='peppol-payable-amount-readback';
  assert.match(run(id,{gross:'-10',prepaid:'',rounding:'0.01',found:'-9.99'}),/Expected payable: -9\.99\.\nReadback minus expected: 0\.00 \(matches\)/);
  assert.throws(()=>run(id,{gross:'100000.005'}),/up to two/);
});
test('Peppol document-level amounts stay separate from signed invoice lines',()=>{
  const id='peppol-tax-exclusive-total-readback';
  assert.match(run(id,{lines:'0.10\r\n\r\n-0.25',allow:'',charge:'0.20',found:'0.05'}),/0\.05\.\nReadback minus expected: 0\.00/);
  assert.throws(()=>run(id,{lines:'12\n\n1,5'}),/Line 3/);
});
test('Peppol reports missing reasons without treating a populated code as vetted',()=>{
  const id='peppol-document-adjustment-reason-review';
  assert.equal(run(id,{adjustments:'allowance\t\t\r\n\r\ncharge\tHandling\t\r\ncharge\t\t'}),'Line 1: allowance has no reason or reason code (BR-CO-21).\nLine 4: charge has no reason or reason code (BR-CO-22).');
  assert.match(run(id,{adjustments:'allowance\t\tXXX'}),/Codes were not validated/);
});
test('Peppol standard-rated base coalesces equivalent numeric rates only',()=>{
  const id='peppol-standard-vat-base-readback';
  assert.match(run(id,{target:'20.0000',entries:'line\t20.0\t1\nline\t20.0001\t9\nallowance\t20\t0.15',found:'0.85'}),/Included entries at the selected rate: 2\.\nExpected taxable base: 0\.85/);
  assert.match(run(id,{target:'19'}),/^No supplied entry/);
  assert.throws(()=>run(id,{entries:'line\t0\t25'}),/only positive S-category/);
});
test('PNG unknown pHYs unit yields aspect, never guessed PPI',()=>{
  const id='png-phys-density-readback';
  assert.equal(run(id,{unit:'0',x:'4',y:'3'}),'Unknown unit: no absolute PPI.\nPixel width to height: 3:4.');
  assert.match(run(id,{x:'5000',y:'10000'}),/127\.000 PPI\.\nY density: 254\.000 PPI/);
  assert.throws(()=>run(id,{unit:'2'}),/Unit needs a whole number/);
});
test('TIFF prefix respects byte order and does not let a truncated IFD count pass',()=>{
  const id='tiff-first-ifd-header-readback';
  assert.match(run(id,{hex:'4D4D002A00000008',size:'9'}),/^Classic TIFF; big-endian\.\nFirst IFD offset: 8\.\nThe IFD entry-count field would extend beyond EOF/);
  assert.match(run(id,{hex:'49 49 2a 00 00 00 00 00',size:'8'}),/declares no first IFD/);
  assert.match(run(id,{hex:'4d4d002b000800000000000100000010',size:'4294967320'}),/4294967312\.\nThe IFD entry-count field fits/);
  assert.throws(()=>run(id,{hex:'4d4d002b000800010000000100000010'}),/reserved word 0/);
});
test('OME-TIFF default layout uses fastest axis first and checks each coordinate',()=>{
  const id='ome-tiff-contiguous-plane-index';
  assert.match(run(id,{order:'XYCTZ',indices:'1,0,0'}),/^Zero-based IFD index: 6/);
  assert.match(run(id,{order:'XYZTC',indices:'1,0,0'}),/^Zero-based IFD index: 1/);
  assert.throws(()=>run(id,{indices:'2,0,0'}),/Z coordinate/);
  assert.throws(()=>run(id,{order:'XYCCZ'}),/exactly once/);
});
test('iCalendar all-day end is exclusive across leap day; omitted end means one day',()=>{
  const id='ical-all-day-dtend-readback';
  assert.match(run(id,{start:'20240228',end:'20240301'}),/2024-02-29\.\nCalendar days: 2/);
  assert.match(run(id,{start:'00991231',end:''}),/0099-12-31\.\nCalendar days: 1/);
  assert.throws(()=>run(id,{start:'20261104'}),/after DTSTART/);
  assert.throws(()=>run(id,{start:'20260229'}),/not a valid calendar date/);
});
test('iCalendar counts multibyte bytes and continuation prefixes but not CRLF',()=>{
  const id='ical-physical-line-octet-review';
  const lines='x'.repeat(75)+'\r\n '+'x'.repeat(75)+'\r\n'+'⭐'.repeat(25)+'\n'+'💛'.repeat(19);
  assert.equal(run(id,{lines}),'Line 2: 76 UTF-8 octets (1 over recommendation).\nLine 4: 76 UTF-8 octets (1 over recommendation).');
});
test('iCalendar UNTIL matches DTSTART form; count is exclusive with UNTIL',()=>{
  const id='ical-rrule-until-kind-review';
  assert.match(run(id,{kind:'DATE',rule:'FREQ=DAILY;UNTIL=20261203'}),/expected DATE form/);
  assert.match(run(id,{kind:'TZID',rule:'FREQ=DAILY;UNTIL=20261203T123000Z'}),/expected UTC form/);
  assert.match(run(id,{kind:'FLOATING',rule:'FREQ=DAILY;UNTIL=20261203T123000Z'}),/without a zone/);
  assert.match(run(id,{kind:'FLOATING',rule:'FREQ=DAILY;COUNT=0'}),/from 1/);
  assert.match(run(id,{rule:'FREQ=DAILY;COUNT=2;UNTIL=20261203T123000Z'}),/cannot appear together/);
});
test('Inclusive UNTIL demos distinguish floating, all-day, UTC and TZID forms',()=>{
 const t=tools.get('ical-rrule-until-kind-review');
 for(const [key,expected] of Object.entries({allDay:'DATE',floating:'FLOATING',utc:'UTC',zoned:'UTC'})){
   const demo=t.quickDemos[key];
   assert.ok(t.isFictionalRun(demo));
   assert.ok(t.run(demo).includes('expected '+expected+' form'));
 }
 const bad={...t.quickDemos.zoned,rule:t.quickDemos.floating.rule};
 assert.equal(t.isFictionalRun(bad),false);
 assert.match(t.run(bad),/For TZID DTSTART/);
});
test('iCalendar determines DTSTART type from a copied line without accepting contradictory parameters',()=>{
  const id='ical-rrule-until-kind-review',check=(startLine,until='20271103')=>run(id,{startLine,kind:'FLOATING',rule:'FREQ=WEEKLY;UNTIL='+until});
  assert.match(check('DTSTART;VALUE=DATE:20271027'),/expected DATE/);
  assert.match(check('DTSTART;TZID="Test:Zone":20271027T090000'),/For TZID DTSTART/);
  assert.match(check('DTSTART;TZID=Europe/Berlin:20271027T090000','20271103T080000Z'),/expected UTC/);
  assert.match(check('DTSTART:20271027T090000Z','20271103T090000Z'),/expected UTC/);
  assert.match(check('DTSTART:20271027T090000','20271103T090000'),/expected FLOATING/);
  assert.throws(()=>check('DTSTART:20271027'),/DTSTART needs/);
  assert.throws(()=>check('DTSTART;TZID=Europe/Berlin:20271027T090000Z'),/must not also have TZID/);
  assert.throws(()=>check('DTSTART;VALUE=DATE;TZID=X:20271027'),/must not have TZID/);
  assert.throws(()=>check('DTSTART;TZID=A;TZID=B:20271027T090000'),/Do not repeat/);
  assert.throws(()=>check('DTSTART:20271027T090000\nRRULE:FREQ=WEEKLY'),/one unfolded DTSTART/);
});
test('iTIP uses DTSTAMP only with equal sequences; equal keys cannot establish revision order',()=>{
  const id='itip-event-revision-order';
  assert.match(run(id,{seqB:'5'}),/Version B.*by newer DTSTAMP/);
  assert.match(run(id,{seqB:'5',stampB:'20261201T150000Z'}),/tie; there is no later/);
  assert.throws(()=>run(id,{stampB:'20261202T150000'}),/UTC/);
});
test('unit price converts in both metric families and rounds half up exactly',()=>{
  const id='merchant-metric-unit-price';
  assert.equal(run(id,{price:'0.01',quantity:'2 mg',reference:'1 mg'}),'Preview: 0.01 per 1 mg (same currency as input).');
  assert.equal(run(id,{price:'15.60',quantity:'1.3 kg',reference:'100 g'}),'Preview: 1.20 per 100 g (same currency as input).');
  assert.throws(()=>run(id,{quantity:'10 g',reference:'5 ml'}),/both be weight/);
  assert.throws(()=>run(id,{quantity:'0 g',reference:'5 g'}),/greater than zero/);
  assert.throws(()=>run(id,{price:'12.345'}),/2 decimal places/);
});
test('Stripe manual payout preserves fractional TWD and does not suggest zero payout',()=>{
  const id='stripe-manual-payout-remainder';
  assert.equal(run(id,{currency:'twd',balance:'800.45'}),'Manual payout amount field: 80000\nFractional remainder: TWD 0.45');
  assert.match(run(id,{balance:'0.99'}),/^No positive whole-unit payout/);
  assert.throws(()=>run(id,{currency:'USD'}),/only supports/);
});
test('USPS postcard limits use true boundaries and do not silently apply the cut-sheet exception',()=>{
  const id='usps-postcard-dimension-screen';
  assert.match(run(id,{length:'6',height:'4.25',thickness:'0.007'}),/^Supplied dimensions meet/);
  assert.match(run(id,{length:'7',height:'5',thickness:'0.008999'}),/^Thickness/);
  assert.match(run(id,{length:'9',height:'6',thickness:'0.016'}),/^Supplied dimensions meet/);
  assert.match(run(id,{length:'5.5',height:'4.25',thickness:'0.008'}),/confirm the exception/);
  assert.match(run(id,{length:'9',height:'3.5',thickness:'0.009'}),/^Aspect ratio/);
});
test('EPUB container lookup preserves exact names and rejects ambiguous lists',()=>{
  const id='epub-rootfile-path-readback';
  const declared='full_path\tmedia_type\nEPUB/Part A.opf\tapplication/oebps-package+xml';
  assert.match(run(id,{declared,observed:'EPUB/Part A.opf\n'}),/^All supplied/);
  assert.match(run(id,{declared,observed:'EPUB/Part B.opf'}),/not in/);
  assert.throws(()=>run(id,{declared,observed:'EPUB/Part A.opf\nEPUB/Part A.opf'}),/Duplicate exact/);
  assert.throws(()=>run(id,{declared,observed:'../Part A.opf'}),/relative file path/);
});
test('EPUB page-list before and after examples keep four anchors and classify only source positions',()=>{
  const tool=tools.get('epub-nav-page-list-declaration-review');
  const {readestMixed,readestReviewed,readestWrapped}=tool.quickDemos;
  assert.equal(tool.run(readestMixed),tool.expected);
  assert.match(tool.run(readestReviewed),/ordered lists 1; XHTML anchors 4/);
  assert.doesNotMatch(tool.run(readestReviewed),/Review:|Page-list link/);
  assert.equal(tool.reviewCsv(readestMixed),'page_list_link_position,issue_code\r\n,list_shape\r\n2,repeated_href\r\n3,blank_href\r\n');
  assert.equal(tool.reviewCsv(readestReviewed),'page_list_link_position,issue_code\r\n');
  assert.match(tool.run(readestWrapped),/ordered lists 1; XHTML anchors 4[\s\S]*expected a direct XHTML ordered list/);
  assert.equal(tool.reviewCsv(readestWrapped),'page_list_link_position,issue_code\r\n,nav_child_model\r\n');
  assert.equal(tool.isFictionalRun(readestWrapped),true);
  assert.equal(tool.isFictionalRun(readestMixed),true);
  assert.equal(tool.isFictionalRun(readestReviewed),true);
});
test('EPUB rootfile reproduction changes only the declared letter case and excludes pasted samples',()=>{
  const id='epub-rootfile-path-readback',t=tools.get(id);
  const {rootfileMismatch:bad,rootfileExact:exact}=t.quickDemos;
  assert.equal(bad.observed,exact.observed);
  assert.equal(bad.declared.replace('book.opf','Book.opf'),exact.declared);
  assert.equal(run(id,bad),'Rootfile line 2: only a case-insensitive path matched.');
  assert.match(run(id,exact),/^All supplied rootfile entries matched exact paths/);
  for(const input of [bad,exact]){
    const pasted=s=>'\uFEFF'+s.replace(/\n/g,'\r\n')+'\r\n';
    assert.equal(t.isFictionalRun({declared:pasted(input.declared),observed:pasted(input.observed)}),true);
  }
  assert.equal(t.isFictionalRun({...exact,observed:exact.observed+'\nOEBPS/other.xhtml'}),false);
});
test('HLS names are grouped by both TYPE and GROUP-ID; quoted commas stay intact',()=>{
  const id='hls-rendition-default-audit',playlist='#EXTM3U\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="one",NAME="A,B",DEFAULT=YES,AUTOSELECT=YES';
  const tail='\n#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="one",NAME="A,B",DEFAULT=YES';
  assert.match(run(id,{playlist:playlist+tail}),/^No duplicate/);
  assert.match(run(id,{playlist:playlist+'\n#EXT-X-MEDIA:TYPE=AUDIO,GROUP-ID="one",NAME="A,B"'}),/NAME duplicates line 2/);
  assert.throws(()=>run(id,{playlist:playlist+',DEFAULT=NO'}),/repeated/);
  assert.throws(()=>run(id,{playlist:'#EXTM3U\n#EXTINF:6,\nseg.aac'}),/No EXT-X-MEDIA/);
});
test('HLS cue intervals use local duration before 33-bit wrap, including negative start offsets',()=>{
 const t=tools.get('hls-webvtt-timestamp-map-readback'),d=t.quickDemos;
 for(const x of Object.values(d))assert(t.isFictionalRun(x));
 assert.match(t.run(d.beforeWrap),/start: 45000 ticks. End: 157500 ticks.[\s\S]*start to end: 0/);
 for(const x of [d.acrossWrap,d.beforeLocal]){
  const out=t.run({...x,cue:x.cue+' align:start'});
  assert.match(out,/start: 8589889592 ticks. End: 67500 ticks.[\s\S]*1250 ms \(112500 ticks[\s\S]*start to end: 1/);
 }
 assert.match(t.run({...d.acrossWrap,cue:'00:00.000 --> 00:00.500'}),/End: 0 ticks/);
 assert.match(t.run({...d.beforeWrap,cue:'00:00.000 --> 54:00:00.000'}),/start to end: 2/);
 for(const cue of ['00:01.000 --> 00:01.000','00:01.000 --> 00:00.001','00:00.000-->00:01.000','00:00.000 --> 00:01.000 --> 00:02.000','00:00.000 --> 00:01.000\ntext'])
  assert.throws(()=>t.run({...d.acrossWrap,cue}));
});
test('HLS timestamp conversion checks both sides of the 33-bit wrap and rejects invalid timestamps',()=>{
  const id='hls-webvtt-timestamp-map-readback';
  assert.match(run(id,{map:'X-TIMESTAMP-MAP=MPEGTS:8589934591,LOCAL:00:00.000',cue:'00:00.001'}),/^Mapped MPEGTS \(90 kHz, 33-bit\): 89\n/);
  assert.match(run(id,{map:'X-TIMESTAMP-MAP=LOCAL:00:00.001,MPEGTS:5',cue:'00:00.000'}),/8589934507/);
  assert.throws(()=>run(id,{cue:'00:60.000'}),/timestamp/);
  for(const [base,local,cue,ticks,wraps] of [
    [0,'00:00.000','00:00.000',0n,0n],
    [8589934502,'00:01.000','00:01.001',90n,1n],
    [0,'00:01.000','00:00.999',-90n,-1n],
    [0,'00:00.000','54:00:00.000',17496000000n,2n],
    [0,'54:00:00.000','00:00.000',-17496000000n,-3n],
  ]){
    const out=run(id,{map:'X-TIMESTAMP-MAP=LOCAL:'+local+',MPEGTS:'+base,cue});
    assert.ok(out.startsWith('Mapped MPEGTS (90 kHz, 33-bit): '+(BigInt(base)+ticks-wraps*8589934592n)+'\n'));
    assert.ok(out.includes('('+ticks+' ticks)'));
    assert.ok(out.includes(wraps===0n?'No 33-bit boundary':'Relative wraps: '+(wraps>0n?'+':'')+wraps+' ('));
  }
  assert.throws(()=>run(id,{map:'X-TIMESTAMP-MAP=MPEGTS:8589934592,LOCAL:00:00.000'}),/integer/);
});
test('plain WAV PCM compares a complete frame structure and guards header overflow',()=>{
  const id='wav-pcm-header-consistency';
  assert.match(run(id,{align:'6',byteRate:'288000',dataBytes:'288000'}),/values agree/);
  assert.throws(()=>run(id,{bits:'20'}),/8, 16, 24 or 32/);
  assert.throws(()=>run(id,{channels:'65535'}),/cannot fit/);
});
test('SSCC preserves leading zeros; duplicate and malformed labels retain physical line numbers',()=>{
  const id='gs1-sscc-label-review';
  assert.match(run(id,{labels:'000123456789012343'}),/^No format/);
  assert.equal(run(id,{labels:'\uFEFF(00)000123456789012343\r\n\r\n000123456789012343\r\n00012345678901234'}),'Line 3: repeats the valid SSCC on line 1.\nLine 4: expected 18 digits, optionally after (00).');
});
test('sitemap uses independent inclusive bounds',()=>{
  const id='sitemap-uncompressed-limit-review';
  assert.equal(run(id,{urls:'50000',bytes:'52428800'}),'URL entries: 0 remaining (limit 50000).\nUncompressed bytes: 0 remaining (limit 52428800).');
  assert.match(run(id,{urls:'50001',bytes:'52428801'}),/^URL entries: over limit by 1.*\nUncompressed bytes: over limit by 1/);
  assert.throws(()=>run(id,{urls:'0'}),/nonempty/);
});
test('IIIF exact ratio candidates are maximal under all stated caps',()=>{
  const id='iiif-image-output-limit-check';
  for(const [w,h,mw,mh,ma] of [[1400,1250,1500,0,1500000],[800,1600,900,0,0],
    [800,1600,900,1200,0],[999999999,999999999,0,0,999999996000000004n],
    [1600,900,0,0,1439999],[1501,1000,0,0,1500000],[2,2,1,1,1]]){
    const result=run(id,{width:String(w),height:String(h),maxWidth:String(mw||''),maxHeight:String(mh||''),maxArea:String(ma||'')});
    const fits=(x,y)=>(!mw||x<=mw)&&(!(mh||mw)||y<=(mh||mw))&&(!ma||BigInt(x)*BigInt(y)<=BigInt(ma));
    let a=w,b=h;while(b)[a,b]=[b,a%b];
    const m=/fit under these caps: (\d+) × (\d+) px/.exec(result);
    if(!m){assert.match(result,/No positive whole-pixel/);assert.ok(!fits(w/a,h/a));continue;}
    const x=Number(m[1]),y=Number(m[2]);
    assert.equal(BigInt(x)*BigInt(h),BigInt(y)*BigInt(w));
    assert.ok(x>0&&y>0&&fits(x,y)&&!fits(x+w/a,y+h/a));
  }
});
test('IIIF respects an inferred height and independent maxArea',()=>{
  const id='iiif-image-output-limit-check';
  assert.equal(run(id,{width:'1',height:'1501'}),'Height (inferred maxHeight): 1501 exceeds 1500.\nNo positive whole-pixel size fits at the exact requested ratio.');
  assert.match(run(id,{width:'1',height:'1501',maxHeight:'1501'}),/^Within/);
  assert.match(run(id,{width:'1',height:'1501',maxWidth:'',maxArea:'1501'}),/^Within/);
  assert.throws(()=>run(id,{maxWidth:'',maxHeight:'1'}),/requires maxWidth/);
});
test('IIIF output accepts saved v3 caps without using source dimensions or mixing limits',()=>{
  const id='iiif-image-output-limit-check';
  const fromInfo=(info,extra={})=>run(id,{width:'1000',height:'1501',maxWidth:'',maxHeight:'',maxArea:'',info,...extra});
  const make=limits=>JSON.stringify({id:'https://private.invalid/image',type:'ImageService3',width:9000,height:9000,...limits});
  assert.equal(fromInfo(make({maxWidth:1500,maxArea:1500000})),
    'Height (inferred maxHeight): 1501 exceeds 1500.\nArea: 1501000 exceeds 1500000.\nNo positive whole-pixel size fits at the exact requested ratio.');
  assert.match(fromInfo(make({maxWidth:1500,maxHeight:1600,maxArea:1501000})),/^Within/);
  assert.throws(()=>fromInfo(make({})),/at least one declared limit/);
  assert.throws(()=>fromInfo(make({maxWidth:1500}),{maxArea:'2000'}),/not both/);
  assert.throws(()=>fromInfo(make({maxArea:9007199254740992})),/safe JSON integer/);
  assert.throws(()=>fromInfo(make({maxWidth:'1500'})),/safe JSON integer/);
  assert.throws(()=>fromInfo(make({maxHeight:2000})),/requires maxWidth/);
  assert.throws(()=>fromInfo(make({type:'ImageService2',maxWidth:1500})),/Expected type ImageService3/);
  assert.throws(()=>fromInfo('https://private.invalid/info.json'),/Use valid JSON from one IIIF Image API 3 info\.json/);
});
test('IIIF full image is opt-in, requires metadata dimensions and never echoes the service ID',()=>{
  const id='iiif-image-output-limit-check';
  const make=values=>JSON.stringify({id:'https://private.invalid/private',type:'ImageService3',width:3000,height:2000,maxArea:1500000,...values});
  const check=info=>run(id,{sizing:'native',width:'',height:'',maxWidth:'',maxArea:'',info});
  assert.equal(check(make()),'Full image from info.json: 3000 × 2000 px.\nArea: 6000000 exceeds 1500000.\nLargest exact-ratio fit under these caps: 1500 × 1000 px. Service support not verified.');
  assert.match(check(make({width:1500,height:1000})),/Within the supplied/);
  assert.throws(()=>check(''),/requires a saved/);
  for(const width of [0,null,'2000',1.2,1000000000])assert.throws(()=>check(make({width})),/width|Width/);
  assert.throws(()=>check(make({height:undefined})),/height/);
  assert.throws(()=>check(make({type:'ImageService2'})),/ImageService3/);
  const tool=tools.get(id);
  assert.equal(tool.isFictionalRun({info:make()}),false);
  assert.equal(tool.isFictionalRun({info:tool.jsonFileExamples.info}),true);
});
test('IIIF area-only JSON and manual caps agree at and above the limit',()=>{
  const id='iiif-image-output-limit-check';
  for(const [width,expected] of [
    ['1500','Within the supplied declared limits. Actual service support was not verified.'],
    ['1501','Area: 1501000 exceeds 1500000.\nNo positive whole-pixel size fits at the exact requested ratio.']
  ]){
    const request={width,height:'1000',maxWidth:'',maxHeight:'',maxArea:''};
    assert.equal(run(id,{...request,maxArea:'1500000'}),expected);
    assert.equal(run(id,{...request,info:'{"type":"ImageService3","width":3000,"height":2000,"maxArea":1500000}'}),expected);
  }
});
test('IIIF tile grid handles rectangular tiles and odd edge pixels',()=>{
  const id='iiif-edge-tile-region-readback';
  assert.equal(run(id,{width:'2501',height:'2001',th:'250',row:'4'}),'Source region x,y,w,h: 2048,2000,453,1\nTile output at the scale factor: 227 × 1 px.');
  assert.throws(()=>run(id,{column:'3'}),/outside the grid/);
});
test('IIIF saved info selects one declared group and never mixes manual dimensions',()=>{
  const id='iiif-edge-tile-region-readback',info=tools.get(id).iiifTileSample;
  const result=run(id,{info,tw:'bad',width:'1',height:'1',th:'1'});
  assert.match(result,/2048,1024,452,576\nTile output at the scale factor: 226 × 288 px\.\nSelected tile group \(1-based\): 2/);
  assert.doesNotMatch(result,/example\.invalid/);
  assert.match(run(id,{info,scale:'1'}),/512,256,256,256[\s\S]*1 \(256 × 256/);
  assert.throws(()=>run(id,{info,scale:'8'}),/not declared/);
  assert.throws(()=>run(id,{info:info.replace('[\n        1','[\n        2')}),/more than once/);
  assert.throws(()=>run(id,{info:info.replace('"ImageService3"','"ImageService2"')}),/expected type ImageService3/i);
  assert.throws(()=>run(id,{info:'{broken'}),/valid JSON/);
  assert.throws(()=>run(id,{info:info.replace('"width": 512','"width": "512"')}),/positive JSON integer/);
  assert.match(run(id,{info:info.replace('"width": 512','"width": 512, "height": 300'),row:'2'}),/2048,1200,452,400[\s\S]*226 × 200/);
});
test('RSS enclosure compares whole-file bytes and base content type',()=>{
  const id='podcast-enclosure-file-readback';
  assert.match(run(id,{fileSize:'4182200',serverType:'Audio/MPEG; example=value'}),/agree/);
  assert.match(run(id,{fileSize:'4182199',serverType:'audio/mpeg'}),/1 bytes smaller/);
  assert.throws(()=>run(id,{feedSize:'NaN'}),/positive integer/);
});
test('podcast range distinguishes full and partial lengths, status, and captured body',()=>{
  const id='podcast-enclosure-range-handoff';
  const range='HTTP/2 206\r\nContent-Range: bytes 0-1/4182200\r\nContent-Length: 2\r\n';
  assert.match(run(id,{range}),/^The two captures agree/);
  const curl=range+'\r\nKIT_BODY_BYTES=2 KIT_CURL_EXIT=0\n';
  assert.match(run(id,{range:curl,received:''}),/^The two captures agree/);
  assert.throws(()=>run(id,{range:curl,received:'1'}),/disagrees with the curl output/);
  assert.throws(()=>run(id,{range:curl.replace('EXIT=0','EXIT=63'),received:''}),/did not finish successfully/);
  assert.match(run(id,{range:'HTTP/2 200\nContent-Length: 4182200\n\nKIT_BODY_BYTES=0 KIT_CURL_EXIT=63',received:''}),/200: bytes=0-1 was not served/);
  assert.match(run(id,{range:'HTTP/2 200\nContent-Length: 4182200'}),/200: bytes=0-1 was not served/);
  assert.match(run(id,{range:'HTTP/2 416\nContent-Range: bytes *\/4182200'}),/416 instead of 206/);
  assert.match(run(id,{range,received:'1'}),/measured body size[\s\S]*expected byte count: 2/);
  assert.match(run(id,{range:range.replace('/4182200','/*')}),/did not disclose the complete length/);
  assert.match(run(id,{range:range.replace('0-1','1-2')}),/expected byte positions/);
  assert.match(run(id,{range,head:'HTTP/1.1 200 OK\nContent-Encoding: gzip'}),/content encoding[\s\S]*omitted Content-Length/);
  assert.match(run(id,{feed:'1',head:'HTTP/3 200\nContent-Length: 1',range:'HTTP/3 206\nContent-Range: bytes 0-0/1',received:'1'}),/^The two captures agree/);
  assert.throws(()=>run(id,{range:range+'\nHTTP/2 200'}),/one response only/);
  assert.throws(()=>run(id,{range:range+'Content-Length: 2'}),/duplicate content-length/);
});
test('podcast RSS duplicate readback compares exact text and emits item positions only',()=>{
  const id='podcast-rss-duplicate-enclosure-urls';
  const a='https://example.org/a.mp3?signature=EXAMPLE-SECRET';
  const actual=run(id,{src:[a,a.replace('signature','other'),'-','!',a,'invalid'].join('\r\n')});
  assert.match(actual,/groups: 1\.\nSame URL: items 1, 5\./);
  assert.match(actual,/Item 3: missing enclosure URL/);
  assert.match(actual,/Item 4: multiple enclosures/);
  assert.match(actual,/Item 6: expected a public/);
  assert.doesNotMatch(actual,/EXAMPLE-SECRET/);
  assert.match(run(id,{src:a+'\n'+a+' '}),/groups: 0/);
});
test('enclosure query review keeps signatures private and exact CSV groups unchanged',()=>{
  const tool=tools.get('podcast-rss-duplicate-enclosure-urls');
  const a='https://example.org/audio.mp3',b=a+'?token=PRIVATE',c=a+'?token=OTHER';
  const src=[b,c,b,a,a+'#x',c+'#x','-',a.replace('org','ORG')+'?k'].join('\n');
  const report=tool.run({src});
  assert.match(report,/Same URL: items 1, 3\.\nItem 7: missing enclosure URL\.\nQuery variants: items 1, 2, 3, 4\./);
  assert.doesNotMatch(report,/example|PRIVATE|OTHER|token/);
  assert.equal(tool.reviewCsv({src}),'item,finding,first_item_in_group\r\n1,repeated_url,1\r\n3,repeated_url,1\r\n7,missing_url,\r\n');
  assert.doesNotMatch(tool.run({src:[b,b,c+'#x',a.toUpperCase(),a+'/'].join('\n')}),/Query variants/);
});
test('pilot CSV capacity counts records after one header, not quoted line breaks',()=>{
  const id='receipt-pilot-csv-capacity-check';
  const bank='date,note\n'+'2026-12-05,"private,value\nnew line"\n'.repeat(100);
  assert.match(run(id,{bank}),/Bank CSV: 100 data records; within/);
  assert.match(run(id,{bank:bank+'2026-12-05,one\n'}),/Bank CSV: 101 data records; 1 over/);
  const report=run(id,{bank,index:'\ufeff'+bank.replaceAll('\n','\r\n')});
  assert.match(report,/same table/);
  assert.doesNotMatch(report,/private|2026-12-05/);
  assert.match(run(id,{bank:'one,two\n\n,\n  , \n'}),/Bank CSV: 0 data records; no data/);
  assert.throws(()=>run(id,{bank:'one,two\n1,"abc'}),/unterminated/);
  assert.throws(()=>run(id,{bank:'one,two\n1,"abc\nxyz"\n3'}),/CSV line 4: Bank CSV/);
  assert.throws(()=>run(id,{bank:'one;two\n1;2'}),/comma-delimited header/);
});
test('pilot handoff releases only two counts, never same, empty, excessive or fictional files',()=>{
 const t=tools.get('receipt-pilot-csv-capacity-check');
 const bank='date,note\n'+'01,"Private\nclient"\n'.repeat(100);
 const index='ref,amount\nPrivate,1\nOther,2';
 assert.deepEqual(JSON.parse(JSON.stringify(t.pilotHandoff({bank,index}))),{bank:100,index:2});
 assert.equal(t.pilotHandoff({bank,index:bank}),null);
 assert.equal(t.pilotHandoff({bank,index:'ref,amount\n'}),null);
 assert.equal(t.pilotHandoff({bank:bank+'02,more\n',index}),null);
 for(const [, ,example] of t.fields)assert.equal(t.pilotHandoff({bank,index:example.replaceAll('\n','\r\n')}),null);
});
test('podcast enclosure projection retains issue classes and never exports supplied attributes',()=>{
  const id='podcast-rss-enclosure-attribute-check',tool=tools.get(id);
  assert.equal(tool.projectEnclosure('https://host.invalid/audio?token=PRIVATE','000012','audio/mpeg'),'1,ok,ok,ok');
  assert.equal(tool.projectEnclosure('/relative','0','audio/*'),'1,invalid,invalid,invalid');
  assert.equal(tool.projectEnclosure('https://u:p@host.invalid/audio',null,''),'1,invalid,missing,invalid');
  const src='enclosure_count,url,length,type\n0,-,-,-\n1,invalid,ok,missing\nmany,-,-,-';
  assert.equal(tool.reviewCsv({src}),'item,finding\r\n1,enclosure_missing\r\n2,url_invalid\r\n2,type_missing\r\n3,enclosure_multiple\r\n');
  assert.throws(()=>run(id,{src:src.replace('invalid,ok,missing','ok,PRIVATE,missing')}),/item 2/);
  assert.throws(()=>run(id,{src:'enclosure_count,url,length,type\n'+'1,ok,ok,ok\n'.repeat(1501)}),/1–1,500/);
});
test('podcast first redirect resolves relative Location, distinguishes evidence and never echoes feed URLs',()=>{
  const id='podcast-feed-move-301-check',old='https://host.example/path/old.rss',expected='https://host.example/path/new.rss?key=PRIVATE';
  const report=(status,location,tag=expected)=>run(id,{old,expected,head:'HTTP/2 '+status+(location?'\nLocation: '+location:''),tag});
  assert.match(report(301,'new.rss?key=PRIVATE'),/Location: matches the intended new feed\.\nNew feed tag: matches/);
  assert.doesNotMatch(report(301,'new.rss?key=PRIVATE'),/PRIVATE|host\.example/);
  assert.match(report(308,'old.rss','!multiple'),/expected HTTP 301\.[\s\S]*points back to the old feed[\s\S]*repeated/);
  assert.match(report(301,'new.rss?key=Different',''),/does not match the intended new feed[\s\S]*missing or not supplied/);
  assert.match(report(301,'https:///host.example/path/new.rss','/path/new.rss'),/invalid or unsupported[\s\S]*not an absolute/);
  assert.throws(()=>report(301,'new.rss\nLOCATION: elsewhere.rss'),/duplicate location/);
  assert.throws(()=>report(301,'new.rss\n\nHTTP/2 200'),/one response only/);
});
test('podcast episode mapping checks GUID identity after reorder and flags duplicated GUIDs',()=>{
  const id='podcast-feed-guid-continuity',header='episode_key\tguid\r\n';
  assert.match(run(id,{before:header+'a\tOne\r\nb\tTwo',after:header+'b\tTwo\r\na\tOne'}),/^Unchanged matched GUIDs: 2\.$/);
  assert.match(run(id,{after:header+'e01\ttag:old-01\r\ne02\ttag:old-01'}),/After line 3: GUID repeats line 2/);
  assert.throws(()=>run(id,{after:header+'e01\tOne\r\ne01\tTwo'}),/episode key repeats/);
});
test('serial RSS report preserves source positions and refuses ambiguous pairs',()=>{
  const id='podcast-feed-guid-continuity', snapshot=(...rows)=>'kit-serial-guid-v1\n'+rows.map(x=>JSON.stringify(x)).join('\n');
  const before=snapshot(['1:1','private-one'],['skip','trailer'],['1:2','private-two'],['1:3','race'],['1:3',null],[null,'unnumbered'],['1:4','existing']);
  const after=snapshot(['1:2','changed'],['1:1','private-one'],['1:3','fresh'],['1:4','other'],['skip','other'],['type','unreadable']);
  const result=run(id,{before,after});
  assert.match(result,/RSS items: 7 before \/ 6 after; bonus\/trailer skipped: 1 before \/ 1 after/);
  assert.match(result,/Unchanged matched GUIDs: 1\. Changed matched GUIDs: 1\.\nBefore item 3 \/ after item 1: GUID changed/);
  assert.match(result,/Before item 5: season and episode number repeat/);
  assert.match(result,/Before item 6: needs one explicit positive season/);
  assert.match(result,/After item 5: GUID is reused/);
  assert.match(result,/After item 6: item type is unclear/);
  assert.match(result,/After item 3: counterpart cannot be matched safely/);
  assert.match(result,/Before item 7: counterpart cannot be matched safely/);
  assert.doesNotMatch(result,/private-one|private-two|unreadable|unnumbered/);
  assert.throws(()=>run(id,{before}),/Use two serial RSS/);
  assert.throws(()=>run(id,{before,after:snapshot(['1:01','a'])}),/projection is invalid/);
});
test('serial RSS fictional downloads match example classification and reject a mixed pair',()=>{
  const id='podcast-feed-guid-continuity', tool=tools.get(id), marker='kit-serial-guid-v1\n';
  const before=marker+'["1:1","tag:old-01"]\n["1:2","tag:old-02"]\n["1:3","tag:old-03"]';
  const after=marker+'["1:2","tag:new-02"]\n["1:1","tag:old-01"]\n["1:4","tag:new-04"]';
  assert.equal(tool.normalizeExample('before',before),tool.fields[0][2]);
  assert.equal(tool.normalizeExample('after',after),tool.fields[1][2]);
  assert.match(run(id,{before,after}),/Before item 2 \/ after item 1: GUID changed/);
  assert.throws(()=>run(id,{before,after:after.replace('tag:new-02','another')}),/both fictional RSS files/);
});
test('OpenEXR windows count shared edges and disjoint areas with inclusive coordinates',()=>{
  const id='openexr-display-data-window-check';
  assert.match(run(id,{display:'0,0,9,9',data:'9,0,18,9'}),/outside data window: 90\.\nData pixels outside display window: 90\./);
  assert.match(run(id,{display:'-1,-1,-1,-1',data:'0,0,0,0'}),/outside data window: 1\.\nData pixels outside display window: 1\./);
  assert.throws(()=>run(id,{data:'2,1,1,2'}),/must be ordered/);
});

test('Payout offsets distinguish a partial cancellation from a bank difference',()=>{
  const t=vm.runInNewContext(fs.readFileSync(path.join(__dirname,'exp-commerce.js'),'utf8')+'\nKitPack')
    .find(t=>t.id==='payout-itemized-net-tieout');
  const src='row_id\tgross\tfee\treported_net\nA\t1\t0\t0.99\nB\t-2\t-0.03\t-1.95\nC\t10\t1\t8.97';
  assert.match(t.run({src,bank:'8.01'}),/Bank amount minus reported total: 0\.00[\s\S]*\+0\.04 and -0\.02; net 0\.02\./);
  assert.match(t.run({src:src.replace('8.97','9.00')}),/Bank comparison: not run[\s\S]*\+0\.01 and -0\.02; net -0\.01\./);
  assert.doesNotMatch(t.run({src:src.replace('-1.95','-1.97')}),/Offsetting/);
  assert.equal(t.reviewCsv({src}),'source_line,issue\r\n2,calculated_net_above_reported\r\n3,calculated_net_below_reported\r\n4,calculated_net_above_reported\r\n');
});

test('Trailing-slash query review requires a verified same-origin hop; no values in output',()=>{
  const id='http-redirect-captured-hop-linkage-review';
  const check=(source,location,next=location)=>runJson(id,[{url:'https://shop.invalid'+source,status:308,location},
    {url:new URL(next,'https://shop.invalid').href,status:200}]);
  const out=check('/search?secret=demo&tag=a&tag=b','/search/');
  assert.match(out,/link in order[\s\S]*Hop 1: trailing-slash redirect dropped the query/);
  assert.doesNotMatch(out,/secret|demo|tag|shop\.invalid/);
  assert.match(check('/search/?tag=b&tag=a','/search?tag=a&tag=b'),/changed the query/);
  assert.match(check('/x?q=a+b','/x/?q=a%20b'),/changed the query/);
  for(const args of [['/a?q=1','/a/?q=1#new'],['/a?q=1','/b/'],['/a?q=1','https://away.invalid/a/'],
   ['/a?q=1','/a/','/a/?q=1'],['/a','/a/?new=1'],['/a#q=1','/a/']])
    assert.doesNotMatch(check(...args),/Query review/);
  assert.doesNotMatch(runJson(id,[{url:'https://shop.invalid/a?q=1',status:301,location:'/a/'}]),/Query review/);
  const guide=fs.readFileSync(path.join(__dirname,'../../public/collections/commerce/soft-404-after-migration.html'),'utf8');
  const captures=[...guide.matchAll(/<pre [^>]*id="slash-(?:drop|keep)"><code>([^<]+)<\/code>/g)].map(m=>m[1].replaceAll('&amp;','&'));
  assert.equal(captures.length,2);
  for(const data of captures)assert.equal(tools.get(id).isFictionalRun({data}),true);
  assert.match(tools.get(id).run({data:captures[0]}),/dropped the query/);
  assert.doesNotMatch(tools.get(id).run({data:captures[1]}),/Query review/);
});
test('CSV width reports complete bad record spans without values or filenames',()=>{
 const tool=tools.get('csv-logical-record-width-review');
 const data=fs.readFileSync(path.join(__dirname,'../../public/collections/commerce/fictional-field-counts.csv'),'utf8');
 const header='source_record,start_line,end_line,expected_fields,actual_fields,issue\r\n';
 for(const newline of ['\n','\r','\r\n']){
  const input={data:'\ufeff'+data.replaceAll('\n',newline),delimiter:'comma'};
  assert.equal(tool.isFictionalRun(input),true);
  assert.match(tool.run(input),/Record 3 \(physical lines 3–4\): 4 fields/);
  assert.equal(tool.reviewCsv(input),header+'3,3,4,3,4,too_many_fields\r\n4,5,5,3,2,too_few_fields\r\n');
 }
 assert.equal(tool.reviewCsv({data:'private\tvalue\n1\t2',delimiter:'tab'}),header);
 assert.equal(tool.reviewCsv({data:'a;b\n1;2;3',delimiter:'semicolon',wanted:'3'}),header+'1,1,1,3,2,too_few_fields\r\n');
 assert.throws(()=>tool.reviewCsv({data:'a,b\n1,"unfinished',delimiter:'comma'}),/not closed/);
 assert.throws(()=>tool.validateCsvFile('data','x'.repeat(140001)),/140,000/);
});

test('one-field CSV comparison checks all records without choosing or exporting a different dialect',()=>{
 const tool=tools.get('csv-logical-record-width-review');
 const data='id;name;note\nA;box;\nB;bag\nC;basket;ok';
 const input={data,delimiter:'comma'};
 for(const sep of ['\n','\r\n','\r']){
  const raw='\ufeff'+data.replaceAll('\n',sep)+sep;
  assert.ok(tool.isFictionalRun({data:raw}));
  const result=tool.run({...input,data:raw});
  assert.match(result,/Semicolon instead: 3 fields in record 1\.[\s\S]*First difference: record 3 \(line 3\): 2 fields/);
  assert.doesNotMatch(result,/basket|bag|note/);
 }
 assert.equal(tool.reviewCsv(input).trim().split('\n').length,1);
 assert.match(tool.reviewCsv({...input,delimiter:'semicolon'}),/3,3,3,3,2,too_few_fields/);
 assert.match(tool.run({...input,data:data.replaceAll(';','\t'),wanted:'3'}),/Tab instead: 3 fields/);
 assert.match(tool.run({...input,data:'a;b\tc\n1;2\t3'}),/Semicolon instead:[\s\S]*Tab instead:/);
 assert.match(tool.run({data:'a,b\n1,2',delimiter:'tab'}),/Comma instead: 2 fields.*\n  All 2/);
 for(const text of ['"a;b"\n"x;y"','only\nname;value','a;b','a,b\n1;2','"a;b"\n"more\nwords"'])
  assert.doesNotMatch(tool.run({data:text,delimiter:'comma'}),/instead:/);
});

test('SQLite order warning needs a complete one-to-one name mapping and reads beyond the report preview',()=>{
 const id='sqlite-csv-destination-column-review',t=tools.get(id),demo=t.quickDemos.sqliteOrder;
 assert.match(run(id,demo),/Order warning: all names match, but 2 positions differ. CSV column 1 maps by name to destination 2/);
 assert.ok(t.isFictionalRun(demo));
 assert.ok(!t.isFictionalRun({...demo,data:'sku,retail_price'}));
 assert.doesNotMatch(run(id,demo)+t.reviewCsv(demo),/retail_price|sku/);
 for(const data of ['sku,retail_price','sku,SKU','missing,sku',',sku','retail_price'])
   assert.doesNotMatch(run(id,{...demo,data}),/Order warning/);
 const names=Array.from({length:84},(_,i)=>'item'+i),columns=JSON.stringify(names);
 [names[80],names[83]]=[names[83],names[80]];
 assert.match(run(id,{data:names.join(','),columns}),/CSV column 81 maps by name to destination 84/);
 const meta=[{cid:2,name:'Sku',hidden:0},{cid:1,name:'total',hidden:3},{cid:0,name:'price',hidden:0}];
 assert.match(run(id,{data:'SKU,price',columns:JSON.stringify(meta)}),/Order warning/);
});

test('enclosure findings CSV groups interleaved copies without exporting private values',()=>{
  const tool=tools.get('podcast-rss-duplicate-enclosure-urls');
  const a='https://example.org/a?secret=1',b=a+'2',header='item,finding,first_item_in_group\r\n';
  assert.equal(tool.reviewCsv({src:[a,b,'-',a,'!',b,'=secret',a].join('\n')}),header+
    '1,repeated_url,1\r\n2,repeated_url,2\r\n3,missing_url,\r\n4,repeated_url,1\r\n5,multiple_enclosures,\r\n6,repeated_url,2\r\n7,invalid_url,\r\n8,repeated_url,1\r\n');
  assert.equal(tool.reviewCsv({src:a+'\n'+b}),header);
  assert.throws(()=>tool.reviewCsv({src:(a+'\n').repeat(1501)}),/1,500/);
});

test('CSVW string markers retain ordinary and nonbreaking whitespace',()=>{
 const t=tools.get('csvw-string-list-separator-preview'),d=t.quickDemos;
 assert.match(t.run(d.spaceNA),/1 null item.*\nItem 2 starts with U\+0020/);
 assert.match(t.run(d.nbspNA),/Item 2 starts with U\+00A0/);
 assert.match(t.run(d.exactNA),/\[null,null\]/);
 assert.match(t.run({...d.spaceNA,value:'"NA|NA "'}),/ends with U\+0020/);
 for(const x of Object.values(d))assert.ok(t.isFictionalRun(x));
});
test('BigQuery clean framing with a whole missing record has no offending line',()=>{
 const t=tools.get('bigquery-ndjson-physical-record-review'),{shortBatch,fullBatch,cut}=t.quickDemos;
 assert.match(t.run(shortBatch),/1 fewer than expected/);
 assert.match(t.run({...fullBatch,expectedCount:'1'}),/2 more than expected/);
 assert.doesNotMatch(t.run(cut),/Count difference/);
 assert.equal(t.reviewCsv(shortBatch),'physical_line,issue_code\r\n,expected_count_mismatch\r\n');
 assert.equal(t.reviewCsv(fullBatch),'physical_line,issue_code\r\n');
 for(const x of [shortBatch,fullBatch])assert.ok(t.isFictionalRun(x));
});

test('Bank CSV evidence export keeps multiline positions for both orders and no source values',()=>{
 const t=tools.get('csv-bank-date-order-preflight'),{lateAnchor,mixedAnchors}=t.quickDemos;
 assert(t.isFictionalRun(lateAnchor));assert(t.isFictionalRun(mixedAnchors));
 assert.match(t.run(mixedAnchors),/DD\/MM only: lines 3–4; MM\/DD only: line 5/);
 const data=mixedAnchors.data+'\n\n04/04/2026;Secret\n31/04/2026;x\n04/19/2026\n;x\n2026-01-02;x';
 for(const format of ['dmy','mdy','iso']){
  const input={...mixedAnchors,data,format};
  assert.equal(t.detailCsv(input),'source_record,start_line,end_line,slash_date_evidence\r\n2,2,2,ambiguous_day_month\r\n3,3,4,day_first_only\r\n4,5,5,month_first_only\r\n6,7,7,same_either_way\r\n7,8,8,invalid_calendar_date\r\n8,9,9,row_width\r\n9,10,10,missing_date\r\n10,11,11,not_slash_format\r\n');
  assert.doesNotMatch(t.run(input)+t.detailCsv(input)+t.reviewCsv(input),/Secret|2026|Third/);
 }
});

test('PostgreSQL 17.5 setval controls separate cycle reset, limit error and uncalled value',()=>{
 const t=tools.get('postgres-sequence-setval-next-preview'),d=t.quickDemos;
 assert.equal(t.run(d.wrap),'First nextval: 2 (cycle wrap).');
 assert.match(t.run(d.stop),/would fail/);
 assert.equal(t.run(d.uncalled),'First nextval: 9 (is_called is false).');
 for(const x of Object.values(d))assert(t.isFictionalRun(x));
});
test('WAL pinpoints every stored checksum byte without assigning blame to the payload',()=>{
 const t=tools.get('sqlite-wal-header-checksum-readback'),{walGood,walBad}=t.quickDemos;
 assert(t.isFictionalRun(walBad));assert(t.isFictionalRun(walGood));
 assert.match(t.run(walBad),/offset 31 .*computed 0x91, stored 0x90/);
 for(let i=24;i<32;i++){
  const b=Buffer.from(walGood.header,'hex');b[i]^=0x10;
  assert.ok(t.run({header:b.toString('hex').toUpperCase()}).includes('offset '+i+' (zero-based)'));
 }
});

test('DrawingML crop accepts a single literal tag, not arbitrary XML',()=>{
 const t=tools.get('drawingml-source-crop-span-review'),check=edges=>t.run({edges});
 for(const [key,d] of Object.entries(t.quickDemos)){
  assert(t.isFictionalRun(d));
  assert.equal(t.run(d),check(key==='sliver'?'60000,0,39999,0':'60000,0,40000,0'));
 }
 assert.equal(check('<a:srcRect/>'),check('0,0,0,0'));
 assert.equal(check("<a:srcRect\n b='1' t = '100000' l='-2' />"),check('-2,100000,0,1'));
 for(const edges of ['<a:srcRect l="1" l="2"/>','<a:srcRect l="1%"/>','<a:srcRect l="2"r="1"/>','<a:srcRect x="1"/>','<a:srcRect t="2147483648"/>','<a:srcRect/><a:srcRect/>','<!DOCTYPE a><a:srcRect/>','<b:srcRect/>'])assert.throws(()=>check(edges));
});

test('COPY DEFAULT troubleshooting example isolates the missing fourth default',()=>{
  const id='postgres-copy-csv-default-marker-review';
  const record='__DEFAULT__,"__DEFAULT__",,__DEFAULT__';
  const first='Column 1: use column default.\nColumn 2: literal DEFAULT marker (quoted).\nColumn 3: SQL NULL.\nColumn 4: ';
  assert.equal(run(id),first+'DEFAULT requested but target has no default.');
  assert.equal(run(id,{record:record.replace(/__DEFAULT__$/,'ordinary')}),first+'regular input value.');
  assert.equal(run(id,{record:record.replace(/__DEFAULT__$/,'"__DEFAULT__"')}),first+'literal DEFAULT marker (quoted).');
});

test('podcast GUID changes of ownership use positions only and ignore ambiguous identities',()=>{
 const id='podcast-feed-guid-continuity',header='episode_key\tguid\n';
 const before=header+'one\tsecret-X\n\ntwo\tsecret-Y';
 const swap=run(id,{before,after:header+'one\tsecret-Y\ntwo\tsecret-X'});
 assert.match(swap,/Before line 2 \/ after line 3: same GUID, different episode key/);
 assert.match(swap,/Before line 4 \/ after line 2: same GUID/);
 assert.doesNotMatch(swap,/secret-/);
 for(const pair of [[before,header+'one\tsecret-X\nnew\tsecret-X'],[header+'x\tsecret-X\ny\tsecret-X',before]])
  assert.doesNotMatch(run(id,{before:pair[0],after:pair[1]}),/same GUID/);
 const rss=(...rows)=>'kit-serial-guid-v1\n'+rows.map(x=>JSON.stringify(x)).join('\n');
 const old=rss(['skip','bonus'],['1:1','private']);
 const moved=run(id,{before:old,after:rss(['2:3','private'])});
 assert.match(moved,/Before item 2 \/ after item 1: same GUID/);
 assert.doesNotMatch(moved,/private/);
 for(const after of [rss(['1:1','private']),rss(['2:3','private'],['skip','private']),rss(['2:3','private'],['2:3','other'])])
  assert.doesNotMatch(run(id,{before:old,after}),/same GUID/);
});

test('COPY CSV spreadsheet round trip compares classes, not values, under identical policies',()=>{
  const id='postgres-copy-csv-null-review';
  const pair={record:'secret,,"",note',saved:'"secret","","","note"'};
  const result=run(id,pair);
  assert.match(result,/After save: 1 .*\nColumn 2: SQL NULL -> empty string/);
  assert.doesNotMatch(result,/secret|note/);
  assert.match(run(id,{...pair,forceNull:'2,3'}),/After save: 0 /);
  assert.match(run(id,{...pair,forceNull:'*',forceNotNull:'*'}),/Column 2: empty string -> SQL NULL/);
  assert.match(run(id,{marker:'NA',record:'"NA",a',saved:'NA,b'}),/Column 1: nonempty text -> SQL NULL/);
  assert.match(run(id,{record:'"a,b",x',saved:'"a,b", '}),/After save: 0 /);
  assert.throws(()=>run(id,{...pair,saved:'x,y'}),/Different column counts/);
  assert.throws(()=>run(id,{...pair,saved:'"oops'}),/Unclosed/);
});

test('compare decoded IIIF tile dimensions after clipping and rounding both axes',()=>{
  const id='iiif-edge-tile-region-readback',pair={observedWidth:'226',observedHeight:'288'};
  const sample=JSON.parse(tools.get(id).iiifTileSample);
  assert.match(run(id,{...pair,info:JSON.stringify(sample)}),/Dimensions match\. Content and alignment not checked/);
  sample.width=2501;
  assert.match(run(id,{...pair,info:JSON.stringify(sample)}),/width -1 px, height 0 px/);
  assert.match(run(id,{...pair,width:'2497',height:'1601'}),/width \+1 px, height -1 px/);
  for(const v of [{observedWidth:'1'},{observedHeight:'1'}])assert.throws(()=>run(id,v),/both observed/);
  for(const value of ['0','-1','2.5','1e3','1000000000'])assert.throws(()=>run(id,{...pair,observedWidth:value}),/Observed width/);
});

test('PWA launch comparison uses the fetched manifest as base and the owner as origin',()=>{
 const check=extra=>run('web-manifest-start-url-resolution',{data:JSON.stringify({
  document:'https://p.example/install',manifest:'https://p.example/v1/manifest.json',start_url:'home',...extra})});
 assert.match(check({next_manifest:'https://p.example/v2/m'}),/v1\/home[\s\S]*v2\/home[\s\S]*URL changed/);
 assert.match(check({next_manifest:'https://p.example:8443/m'}),/install \(document fallback\)[\s\S]*Different origin/);
 assert.match(check({next_manifest:'https://cdn.example/m',next_start_url:'https://p.example:443/v1/home'}),/URL unchanged/);
 for(const v of [null,'',false])assert.match(check({next_start_url:v}),/document fallback[\s\S]*Missing/);
 assert.match(check({next_start_url:'https://['}),/Invalid or unsupported/);
 assert.throws(()=>check({next_manifest:'bad'}),/HTTP/);
 assert.doesNotMatch(check({next_start_url:'https://a:secret@p.example/private'}),/secret|private/);
 assert.doesNotMatch(check({}),/Proposed/);
});
