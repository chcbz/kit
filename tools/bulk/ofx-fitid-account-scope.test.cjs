'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-bank-statement-xml.js');
const tool=KitPack.find(t=>t.id==='ofx-fitid-account-scope-check');
const capture=tool.fields[0][2],header='statement,transaction,related_statement,related_transaction,issue\r\n';
test('distinct codes and a handoff containing positions only',()=>{
  assert.equal(tool.run({capture}),tool.expected);
  assert.equal(tool.reviewCsv({capture}),header+'1,2,1,1,repeat_in_account\r\n2,1,1,1,shared_across_accounts\r\n2,2,,,missing_fitid\r\n');
  assert.doesNotMatch(tool.run({capture}),/FIXTURE-SHARED|DEMO-A|123456789|-12\.34/);
});
test('refuses malformed captured data, excessive entry counts and invented issue codes',()=>{
  for(const changes of [{entries:2001},{accounts:0},{hits:[[1,1,'','','unknown_code']]},{hits:[[0,1,'','','missing_fitid']]}])
    assert.throws(()=>tool.reviewCsv({capture:JSON.stringify({...JSON.parse(capture),...changes})}),/summary is not valid/);
});
test('public three-row and two-row controls preserve cross-account reuse',()=>{
  const {ofxThreadRepeat,ofxThreadControl}=tool.quickDemos;
  assert.deepEqual(Object.values(tool.threadFixtures).map(xml=>[...xml.matchAll(/<STMTTRN>/g)].length),[3,2]);
  assert.equal(tool.reviewCsv(ofxThreadRepeat),header+'1,2,1,1,repeat_in_account\r\n2,1,1,1,shared_across_accounts\r\n');
  assert.equal(tool.reviewCsv(ofxThreadControl),header+'2,1,1,1,shared_across_accounts\r\n');
  assert.equal(tool.isFictionalRun(ofxThreadRepeat),true);
  assert.equal(tool.isFictionalRun(ofxThreadControl),true);
});
