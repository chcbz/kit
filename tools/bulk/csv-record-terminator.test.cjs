'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./free-csv-delivery-handoff.js');
const tool=globalThis.KitPack.find(t=>t.id==='csv-record-terminator-review');
test('only the header ending changes; quoted LF and optional EOF stay unchanged',()=>{
  assert.equal(tool.run(tool.rawCsvExample),tool.expected);
  assert.match(tool.run({data:tool.consistentSeparators}),/Mismatched record endings: 0\./);
  assert.match(tool.run({data:tool.consistentSeparators}),/quoted fields.*LF 1/);
  assert.equal(tool.reviewCsv(tool.rawCsvExample),'record,physical_end_line,observed,expected\r\n1,1,LF,CRLF\r\n');
});
test('BOM, doubled quotes, bare CR and quoted CRLF retain physical positions',()=>{
  const data='\ufeffid;note\r1;"private ""note""\r\nline"\n2;signed\r';
  const input={data,delimiter:'semicolon',expectedEnding:'CR'};
  assert.match(tool.run(input),/Record 2 ends on physical line 3: LF; expected CR\./);
  assert.match(tool.run(input),/quoted fields.*CRLF 1/);
  assert.equal(tool.reviewCsv(input),'record,physical_end_line,observed,expected\r\n2,3,LF,CR\r\n');
});
test('malformed double quotes and binary data never produce a partial report',()=>{
  assert.throws(()=>tool.reviewCsv({data:'a,b\n1,"open\r\n'}),/not closed/);
  assert.throws(()=>tool.run({data:'a,b\0'}),/UTF-8/);
});
