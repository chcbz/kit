'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
require('./commerce.js');
const t=KitPack.find(x=>x.id==='order-receipt-evidence-due-date-review');
const sample=Object.fromEntries(t.fields.map(([k,,v])=>[k,v]));
const orders='order,line,ordered,shipped,due',receipts='order,line,receipt,received,received_on';
test('dispatch closure does not imply receipt; due date is inclusive',()=>{
  assert.equal(t.run(sample),t.expected);
  assert.match(t.run(t.receiptEvidenceControl),/on-time in-full receipt evidence: 4; no receipt evidence: 0\.\nFindings: 0/);
  assert.match(t.run({...sample,receipts}),/on-time in-full receipt evidence: 0; no receipt evidence: 4/);
  assert.equal(t.reviewCsv(sample),'order_csv_line,receipt_csv_line,issue_code\r\n2,,full_only_after_due\r\n3,,received_short\r\n4,,receipt_evidence_missing\r\n');
  assert.ok(t.isFictionalRun({...sample,receipts:t.receiptEvidenceControl.receipts.replace(/\n/g,'\r\n')+'\r\n'}));
});
test('compares exact IDs and segregates excess, ship conflicts and unmatched receipt rows',()=>{
  const a=orders+'\n\nPRIVATE,01,5,4,2027-01-08\nPRIVATE,02,3,3,2027-01-08';
  const b=receipts+'\nPRIVATE,01,xx,5,2027-01-08\nPRIVATE,02,xx,4,2027-01-08\nPRIVATE,2,xx,1,2027-01-08';
  assert.equal(t.reviewCsv({orders:a,receipts:b}),
    'order_csv_line,receipt_csv_line,issue_code\r\n3,,received_exceeds_shipped\r\n4,,received_excess\r\n4,,received_exceeds_shipped\r\n,4,receipt_without_order_line\r\n');
  assert.doesNotMatch(t.run({orders:a,receipts:b})+t.reviewCsv({orders:a,receipts:b}),/PRIVATE|2027|xx/);
});
test('rejects repeated receipt facts or malformed dates atomically',()=>{
  const row='PRIVATE,01,R,3,2027-01-08';
  assert.throws(()=>t.validateCsvFile('receipts',receipts+'\n'+row+'\n'+row),/duplicates receipts line 2/);
  assert.throws(()=>t.validateCsvFile('receipts',receipts+'\n'+row.replace('2027-01-08','2027-02-29')),/calendar date/);
  assert.throws(()=>t.validateCsvFile('receipts',receipts+'\n'+row.replace(',3,',',0,')),/must be a whole number/);
});
test('shows bounded, physical matched positions in receipt order, without inventing an event for missing evidence',()=>{
  const a=orders+'\nPRIVATE,01,9,9,2027-01-08\nPRIVATE,02,1,1,2027-01-08';
  const b=receipts+'\n'+Array.from({length:7},(_,i)=>'PRIVATE,01,X'+i+',1,2027-01-08').join('\n\n')+'\nPRIVATE,01,Y,1,2027-01-09';
  const result=t.run({orders:a,receipts:b});
  assert.match(result,/Order line 2: recorded accepted quantity is short\.\n  Matched receipt CSV lines — by due date: 2, 4, 6, 8, 10 \(\+2 more\); after due date: 15\.\nOrder line 3: no matching receipt evidence\.\nLine-level/);
  assert.doesNotMatch(result,/PRIVATE|2027|X0/);
});
