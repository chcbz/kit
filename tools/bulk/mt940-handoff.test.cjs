'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-mt940-handoff.js');
const [tool]=KitPack,{fixture,repairedFixture}=tool;
const capture=text=>tool.readLocal(new Blob([text]));
const codes=async text=>JSON.parse(await capture(text)).hits.map(row=>row[2]);
test('only position-based findings are shared, even for very large balances',async()=>{
  const input=await capture(fixture);
  assert.equal(tool.run({capture:input}),tool.expected);
  assert.equal(tool.reviewCsv({capture:input}),'page,next_page,issue\r\n1,2,balance_amount_differs\r\n');
  assert.doesNotMatch(input,/FICTIONAL|EUR/);
  assert.deepEqual(await codes(repairedFixture.replace('80,00','999999999999,01').replace('60M:C261130EUR80,00','60M:C261130EUR999999999999,02')),['balance_amount_differs']);
});
test('signed, currency and numeric-width cases do not confuse equality',async()=>{
  assert.deepEqual(await codes(repairedFixture.replace('60M:C261130EUR80,00','60M:C261130EUR0080,0')),[]);
  assert.deepEqual(await codes(repairedFixture.replace('60M:C261130EUR80,00','60M:D261130EUR80,00')),['balance_amount_differs']);
  assert.deepEqual(await codes(repairedFixture.replace('60M:C261130EUR80,00','60M:C261130USD80,00')),['balance_currency_differs']);
  assert.deepEqual(await codes(repairedFixture.replace('62M:C261130EUR80,00','62M:C261130EUR0,00').replace('60M:C261130EUR80,00','60M:D261130EUR0,0')),[]);
});
test('requires same statement and account; never compares balances across missing or out-of-order pages',async()=>{
  assert.deepEqual(await codes(fixture.replace('00025/00002','00025/00003')),['page_sequence_gap']);
  assert.deepEqual(await codes(fixture.replace('00025/00002','00025')),['page_sequence_unavailable']);
  assert.deepEqual(await codes(fixture.replace('00025/00002','00026/00002')),['missing_next_page','missing_previous_page']);
  assert.deepEqual(await codes(fixture.replace(':20:FICTIONAL-2\n:25:FICTIONAL-ACCOUNT',':20:FICTIONAL-2\n:25:OTHER-ACCOUNT')),['missing_next_page','missing_previous_page']);
  assert.deepEqual(await codes(fixture.split(':20:FICTIONAL-2')[0]),['missing_next_page']);
  assert.deepEqual(await codes(fixture.replace(':62M:',':62F:').replace(':60M:',':60F:')),[]);
});
test('both downloadable fixtures stay synthetic with BOM/CRLF; malformed files are rejected',async()=>{
  assert.equal(tool.isFictionalRun({capture:await capture('\uFEFF'+repairedFixture.replace(/\n/g,'\r\n')+'\r\n')}),true);
  assert.deepEqual(await codes(repairedFixture.replace('\n-\n','\n')),[]);
  await assert.rejects(capture('{1:FAKE}'+fixture),/plain MT940/);
  await assert.rejects(capture(fixture.replace(':62M:',':62F:X\n:62M:')),/invalid.*balance/);
  await assert.rejects(capture(fixture.replace('00025/00001','25-00001')),/invalid.*28C/);
  await assert.rejects(tool.readLocal(new Blob([Uint8Array.of(0xff)])),/UTF-8/);
});
