'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const {gzipSync}=require('node:zlib');
const {sqliteId,sqliteRuntime}=require('../../ops/csv-header-runtime.cjs');
const source=fs.readFileSync(path.join(__dirname,'free-csv-delivery-handoff.js'),'utf8');
function pack(js){
  const scope={TextDecoder};
  vm.runInNewContext(js,scope);
  return scope.KitPack;
}
const full=pack(source).find(t=>t.id===sqliteId);
const code=sqliteRuntime(source),tools=pack(code),[tool]=tools;
test('SQLite ships alone with matching examples, reports and validation',()=>{
  assert.equal(tools.length,1);
  assert.equal(JSON.stringify(tool),JSON.stringify(full));
  assert.ok(gzipSync(code).length<6000);
  for(const input of [full.datasetteCase, full.quickDemos.sqliteOrder,
    Object.fromEntries(full.fields.map(([k,,v])=>[k,v])),
    {data:'a,A,"\n",é,É',columns:'["A","é","É"]'},
    {data:'b,a',columns:'[{"cid":1,"name":"b","hidden":2},{"cid":0,"name":"a","hidden":0}]'}]){
    assert.equal(tool.run(input),full.run(input));
    assert.equal(tool.reviewCsv(input),full.reviewCsv(input));
    assert.equal(tool.isFictionalRun(input),full.isFictionalRun(input));
    for(const [k,v] of Object.entries(input))assert.equal(tool.isFictionalField(k,v),full.isFictionalField(k,v));
  }
  for(const value of ['[','["a","A"]','{"ok":true,"truncated":true,"rows":[]}']){
    assert.throws(()=>tool.validateJsonFile('columns',value),err=>err.name==='Error'&&!!err.message);
  }
});
test('SQLite reads only the first logical record and rejects a truncated one',async()=>{
  const header='"id\ncode",sku';
  assert.equal(await tool.readCsvHeader(new Blob([header+'\r\n1,2'])),header);
  await assert.rejects(tool.readCsvHeader(new Blob(['x'.repeat(65537)])),/64 KiB/);
});
test('SQLite reports the inverse permutation, not source-to-target positions',()=>{
  const columns='["one","two","three"]';
  const result=tool.run({data:'THREE,one,two',columns});
  assert.match(result,/CSV positions in supplied destination order: 2, 3, 1\./);
  assert.doesNotMatch(result,/THREE|one|two/);
  for(const data of ['one,two,three','one,ONE,three','one,,three','one,two,other','three,one,two,one']){
    assert.doesNotMatch(tool.run({data,columns}),/CSV positions in supplied destination order/);
  }
  assert.match(tool.run({data:'two',columns}),/Unmatched destination positions \(2\): 1, 3\./);
});
test('SQLite destination gaps count ordinary columns only, including beyond the preview',()=>{
  const columns=JSON.stringify(Array.from({length:84},(_,cid)=>({cid,name:'x'+cid,hidden:cid===1?2:0})).reverse());
  const data=Array.from({length:82},(_,i)=>'x'+(i===0?0:i+1)).join(',');
  assert.match(tool.run({data,columns}),/Unmatched destination positions \(1\): 83\./);
});
