'use strict';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs');
const path=require('node:path');
const {test}=require('node:test');
const base=path.join(__dirname,'../../public/receipt-gap-review');
const simpleRows=file=>readFileSync(path.join(base,file),'utf8').trim().split(/\r?\n/).slice(1).map(row=>row.split(','));

test('simulated bill filter suppresses both candidates for the worked payment without changing other rows',()=>{
  const bank=simpleRows('example-bank-payments.csv');
  const complete=simpleRows('example-receipt-index.csv');
  const filtered=simpleRows('fictional-unpaid-bill-index.csv');
  const [,date,,amount,currency]=bank.find(r=>r[0]==='18');
  assert.equal(date,'2026-12-04');
  assert.equal(amount,'84.10');
  const possible=r=>r[3]===amount&&r[4]===currency;
  assert.deepEqual(complete.filter(possible).map(r=>r[0]),['7','12']);
  assert.deepEqual(filtered.filter(possible),[]);
  assert.deepEqual(filtered,complete.filter(r=>!possible(r)));
});
