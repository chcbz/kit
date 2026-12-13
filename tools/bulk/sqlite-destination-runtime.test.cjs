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
