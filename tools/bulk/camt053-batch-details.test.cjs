'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-bank-statement-xml.js');
const tool=KitPack.find(t=>t.id==='camt053-batch-detail-count-check');
const capture=tool.fields[0][2];
test('fictional batch finding exports positions and a fixed code',()=>{
  assert.equal(tool.run({capture}),tool.expected);
  assert.equal(tool.reviewCsv({capture}),'statement,entry,detail_group,issue\r\n1,1,1,fewer_details\r\n');
  assert.doesNotMatch(tool.run({capture}),/FICTIONAL|40\.00/);
  assert.equal(tool.isFictionalRun({capture}),true);
});
test('reject invalid summary and unrecognized result codes before creating CSV',()=>{
  for(const patch of [{unchecked:20000},{hits:[[0,1,1,'fewer_details']]},{hits:[[1,1,1,'=SUM(A1)']]}]){
    assert.throws(()=>tool.reviewCsv({capture:JSON.stringify({...JSON.parse(capture),...patch})}),/summary is invalid/);
  }
});
