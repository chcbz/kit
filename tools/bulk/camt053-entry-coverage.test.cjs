'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-bank-statement-xml.js');
const tool=KitPack[0],input=Object.fromEntries(tool.fields.map(([key,,v])=>[key,v]));
const header='statement_position,issue\r\n';
test('first-statement-only snapshot requires the second count, even without a balance error',()=>{
  assert.equal(tool.run(input),tool.expected);
  assert.equal(tool.reviewCsv(input),header+'2,missing_preview_count\r\n');
  assert.equal(tool.reviewCsv({...input,preview:'2\n1'}),header);
});
test('placeholders, zero, mismatch directions, and extra positions have distinct outcomes',()=>{
  const capture='{"counts":[2,0,1]}';
  assert.equal(tool.reviewCsv({capture,preview:'0\r\n0\r\n-\r\n3'}),header+'1,fewer_imported_entries\r\n3,missing_preview_count\r\n4,extra_preview_position\r\n');
  assert.equal(tool.reviewCsv({capture,preview:'3\n1\n1'}),header+'1,more_imported_entries\r\n2,more_imported_entries\r\n');
  assert.throws(()=>tool.run({capture,preview:'2\n\n1'}),/placeholder/);
  assert.throws(()=>tool.run({capture,preview:'\n1'}),/placeholder/);
  assert.throws(()=>tool.run({capture,preview:'2\n1\n\n'}),/placeholder/);
  assert.equal(tool.reviewCsv({capture,preview:'2\n0\n1\r\n'}),header);
});
test('inventory only is not a comparison; rejects invalid captures and bounds locally',()=>{
  assert.match(tool.run({...input,preview:''}),/Inventory only/);
  assert.throws(()=>tool.reviewCsv({...input,preview:''}),/Enter import-preview/);
  assert.throws(()=>tool.run({...input,capture:'{"counts":[2,-1]}'}),/Open one local/);
  assert.throws(()=>tool.run({...input,preview:'1.5'}),/Enter up to 500/);
  assert.throws(()=>tool.run({...input,preview:'100001'}),/Enter up to 500/);
});
