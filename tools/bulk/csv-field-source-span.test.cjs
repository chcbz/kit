'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-csv-delivery-handoff.js');
const tool=globalThis.KitPack.find(t=>t.id==='csv-field-source-span-locator');
const old=globalThis.KitPack.find(t=>t.id==='csv-record-physical-line-locator');
const input=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
test('overwide semicolon fixture, quoted field spanning lines, and redacted export',()=>{
  assert.equal(tool.run(input),tool.expected);
  assert.match(tool.run({...input,where:'line=8',column:'4'}),/line 8, column 15 → line 9, column 6/);
  assert.equal(tool.reviewCsv(input),'source_record,field,start_line,start_column,end_line,end_column_exclusive,status\r\n6,5,9,7,9,12,located\r\n');
  assert.match(tool.run({...input,data:tool.repairedFixture,where:'record=6'}),/Field 5 is absent/);
});
test('BOM, CRLF, lone CR, doubled quote, UTF-16 column and empty trailing field',()=>{
  const data='\uFEFF😀;"a""b\r\nc";\r1;x;';
  const check=(where,column)=>tool.run({...input,data,where,column});
  assert.match(check('line=2','2'),/line 1, column 4 → line 2, column 3/);
  assert.match(check('line=2','3'),/line 2, column 4 → line 2, column 4 \(empty field\)/);
  assert.match(check('record=2','2'),/line 3, column 3 → line 3, column 4/);
  assert.match(check('line=4','2'),/No source record matches/);
  assert.throws(()=>tool.run({...input,data:'a;"unterminated'}),/not closed/);
});
test('tab counts as one column, quoted empty is present, both trials excluded from real-use measurement',()=>{
  assert.match(tool.run({...input,data:'\t""\t',where:'record=1',column:'2',delimiter:'tab'}),/line 1, column 2 → line 1, column 4/);
  for(const s of [tool.fixture,tool.repairedFixture]){
    const data='\ufeff'+s.replaceAll('\n','\r\n')+'\r\n';
    assert.ok(tool.isFictionalRun({data}));assert.ok(old.isFictionalRun({data}));
  }
});
