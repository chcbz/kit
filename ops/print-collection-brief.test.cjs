'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict'),test=require('node:test');
const api=require('../public/print-size-check/collection-brief.js');
const sample=fs.readFileSync('public/print-size-check/collection-dimensions-template.csv','utf8');
const head=sample.split(/\r?\n/)[0];
test('regional semicolon exports keep decimal print sizes and quoted labels local',()=>{
 const regional=head.split(',').map(h=>'"'+h+'"').join(';');
 const result=api.summarize('\uFEFF'+regional+'\r\n"Client; ""hidden""\r\ncopy";2400;3000;20,32;25,4;cm\r\nB;2400;3000;8;10.001;in');
 assert.deepEqual(result.preview,[{line:2,sameShape:true,fillAt300:true},{line:4,sameShape:false,fillAt300:false}]);
 assert.equal(api.format(result.data),'2 artworks. Source width: 2400 px; source height: 3000 px. Requested print units: inches and centimetres.');
 assert.doesNotMatch(JSON.stringify(result.data),/hidden|20[.,]32|25[.,]4/);
 assert.throws(()=>api.summarize(regional+'\nA;2,400;3000;20,32;25,4;cm'),/whole pixel dimensions/);
 assert.throws(()=>api.summarize(regional+'\nA;2400;3000;20,3.2;25,4;cm'),/requested print sizes/);
 assert.throws(()=>api.summarize(head+'\nA,2400,3000,"20,32",25.4,cm'),/requested print sizes/);
});
test('sample omits blank row and returns only the aggregate fields',()=>{
 const {data:d,exampleRows}=api.summarize(sample);
 assert.equal(exampleRows,3);
 assert.deepEqual(d,{count:3,minW:3000,maxW:5400,minH:3000,maxH:4500,in:true,cm:true});
 assert.equal(api.format(d),'3 artworks. Source width: 3000–5400 px; source height: 3000–4500 px. Requested print units: inches and centimetres.');
});
test('quoted labels and pixel limits are handled locally',()=>{
 const {data:d,exampleRows}=api.summarize('\uFEFF'+head+'\r\n"Client, ""Secret""\r\nother-name",1,1000000,,,');
 assert.equal(exampleRows,0);
 assert.equal(api.format(d),'1 artwork. Source width: 1 px; source height: 1000000 px. Requested print units not yet specified.');
 for(const input of [head+'\nfoo,0,10,,,',head+'\nfoo,10.5,12,,,',head+'\nfoo,10,1e4,,,',head+'\nfoo,10,12,8,,cm'])
   assert.throws(()=>api.summarize(input),/Line 2/);
});
test('free preview and paid handoff have separate limits',()=>{
 const sheet=n=>[head,...Array.from({length:n},(_,i)=>'A'+i+',3000,4500,8,12,in')].join('\n');
 assert.equal(api.summarize(sheet(10)).data.count,10);
 for(const count of [11,50]){
  const result=api.summarize(sheet(count));
  assert.equal(result.count,count);
  assert.equal(result.preview.length,count);
  assert.deepEqual(result.preview.at(-1),{line:count+1,sameShape:true,fillAt300:true});
  assert.equal(result.data,null);
 }
 assert.throws(()=>api.summarize(sheet(51)),{code:'COLLECTION_LIMIT'});
 assert.throws(()=>api.format({...api.summarize(sheet(1)).data,count:11}),/Invalid/);
});
test('incomplete worksheet and forged aggregate are rejected',()=>{
 assert.throws(()=>api.summarize(head),/at least one/);
 assert.throws(()=>api.summarize(head+'\nfoo,10,12,,,\nfoo,20,24,,,'),/unique artwork label/);
 assert.throws(()=>api.summarize(head+'\n"no'),/unclosed quote/);
 assert.throws(()=>api.format({...api.summarize(head+'\nfoo,10,12,,,').data,maxW:50}),/Invalid/);
});
test('requested-size preview separates exact aspect and fill PPI and exposes positions only',()=>{
 const {preview,data}=api.summarize([
  head,'"Private, artwork",2400,3000,8.000,10,in',
  'different,2400,3000,8,10.001,in',
  'cm edge,2400,3000,20.32,25.4,cm',
  'shape only,2392,2990,8,10,in',
  'no requested size,2400,3000,,,',
 ].join('\r\n'));
 assert.deepEqual(preview,[
  {line:2,sameShape:true,fillAt300:true},
  {line:3,sameShape:false,fillAt300:false},
  {line:4,sameShape:true,fillAt300:true},
  {line:5,sameShape:true,fillAt300:false},
 ]);
 assert.doesNotMatch(JSON.stringify(data),/20\.32|sameShape|fillAt300|Private/);
});
test('report uses physical starting lines and fixed flags even with missing sizes and multiline labels',()=>{
 const parsed=api.summarize(head+'\n"=private\nlabel",2400,3000,8,10,in\n\nB,200,200,,,\nC,2999,3000,10,10,in');
 assert.equal(api.reportCsv(parsed),'csv_start_line,aspect_ratio,fill_300_ppi\r\n2,exact,meets\r\n5,no_size,not_checked\r\n6,crop_or_borders,below\r\n');
 assert.throws(()=>api.reportCsv({...parsed,lines:['=private']}),/Invalid CSV line/);
});
test('spreadsheet clipboard preserves decimal commas, row offsets and private names',()=>{
 const tsv=head.replaceAll(',','\t');
 const parsed=api.summarize(tsv+'\r\n"Private, A\nB"\t2400\t3000\t20,32\t25,4\tcm\r\nOther\t3000\t4000\t\t\t');
 assert.deepEqual(parsed.lines,[2,4]);
 assert.deepEqual(parsed.preview,[{line:2,sameShape:true,fillAt300:true}]);
 assert.doesNotMatch(JSON.stringify(parsed)+api.reportCsv(parsed),/Private|Other/);
 assert.throws(()=>api.summarize(tsv+'\nA\t2400\t3000\t10\tin'),/Line 2/);
});
test('local pixel deficits round up per axis without changing CSV or inquiry fields',()=>{
 const raw=[head,'inch,2399,3200,8,10,in','cm,2400,3000,20.32,25.401,cm','same,800,1000,8,10,in','pass,2400,3000,8,10,in'].join('\n');
 const detailed=api.summarize(raw,true),base=api.summarize(raw);
 assert.deepEqual(detailed.preview.map(x=>x.shortfall),[
  {minW:2400,minH:3000,missingW:1,missingH:0},
  {minW:2400,minH:3001,missingW:0,missingH:1},
  {minW:2400,minH:3000,missingW:1600,missingH:2000},undefined]);
 assert.equal(api.reportCsv(detailed),api.reportCsv(base));
 assert.deepEqual(detailed.data,base.data);
});
