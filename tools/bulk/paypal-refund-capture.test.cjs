'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
const {KitPack}=vm.runInNewContext(fs.readFileSync(path.join(__dirname,'free-paypal-capture.js'),'utf8')+'\nglobalThis');
const tool=KitPack.find(t=>t.id==='paypal-refund-capture-total-check');
const sample=()=>Object.fromEntries(tool.fields.map(([key,,text])=>[key,JSON.parse(text)]));
const run=parts=>tool.run(Object.fromEntries(Object.entries(parts).map(([k,v])=>[k,JSON.stringify(v)])));
test('PayPal refund scopes cumulative totals to capture and ignores order of snapshots',()=>{
  const data=sample();
  for(const [key,val] of Object.entries(data))assert.doesNotThrow(()=>tool.validateJsonFile(key,JSON.stringify(val)));
  assert.equal(run(data),tool.expected);
  data.refunds.reverse();
  assert.equal(run(data),tool.expected);
  data.refunds.shift();
  assert.match(run(data),/Match: 1\. Below: 1/);
});
test('PayPal refund refuses ambiguity, absent values, mixed currency and bad links',()=>{
  const data=sample(),r=data.refunds[2];
  r.seller_payable_breakdown.total_refunded_amount.currency_code='EUR';
  assert.match(run(data),/not checked; refund 3 uses a different currency/);
  delete r.seller_payable_breakdown;
  assert.match(run(data),/refund 3 lacks valid refund and cumulative amounts/);
  r.links[0].href='https://example.com/v2/payments/captures/KitCAP1';
  assert.match(run(data),/Refund 3: not linked/);
  data.refunds.push(r);
  assert.throws(()=>run(data),/refund ID is repeated/);
});
test('PayPal incomplete inputs cannot imply complete refund or zero',()=>{
  const data=sample();
  data.refunds[1].status='PENDING';
  assert.match(run(data),/Capture 2: not checked; no usable completed refund snapshot/);
  data.refunds[0].links[0].href=data.refunds[0].links[0].href.replace('.sandbox','');
  assert.throws(()=>run(data),/only one PayPal environment/);
});
