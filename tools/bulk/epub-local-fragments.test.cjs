'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-epub-package.js');
const tool=KitPack.find(t=>t.id==='epub-chapter-local-fragment-review');
const head='xhtml_link_position,issue_code\r\n';
const cap=(total,checked,findings)=>({capture:JSON.stringify({total,checked,findings})});
test('chapter fixture readback keeps only the link positions and fixed issue codes',()=>{
 const input={capture:tool.fields[0][2]};
 assert.equal(tool.run(input),tool.expected);
 assert.equal(tool.reviewCsv(input),head+'2,missing_id\r\n4,duplicate_id\r\n');
 assert.equal(tool.isFictionalRun(input),true);
});
test('exact CSV is complete beyond the on-screen excerpt; no checked links is not a pass claim',()=>{
 const input=cap(81,81,Array.from({length:81},(_,i)=>[i+1,'missing_id']));
 assert.match(tool.run(input),/First 80 shown/);
 assert.doesNotMatch(tool.run(input),/Link 81:/);
 assert.match(tool.reviewCsv(input),/81,missing_id\r\n$/);
 assert.match(tool.run(cap(3,0,[])),/No supported same-file ID jumps found/);
});
test('reject out-of-order positions and unrecognized or formula-like issue strings',()=>{
 for(const input of [cap(2,2,[[2,'missing_id'],[1,'missing_id']]),cap(2,1,[[2,'=x']]),
   cap(1,1,[[2,'missing_id']]),cap(3,0,[[1,'missing_id']]),cap(3,1,[[1,'toString']])])
  assert.throws(()=>tool.reviewCsv(input),/Invalid XHTML anchor readback/);
});
