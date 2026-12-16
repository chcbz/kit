'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const ctx={};
vm.runInNewContext(fs.readFileSync(require.resolve('./free-invoice-readback.js'),'utf8'),ctx);
const t=ctx.KitPack.find(t=>t.id==='peppol-payable-amount-readback');
test('payment record is independent of BR-CO-16 arithmetic',()=>{
 const {omittedPaid, includedPaid, partialPaid}=t.quickDemos;
 for(const data of Object.values(t.quickDemos)){
   assert(t.isFictionalRun(data));
   assert.match(t.run(data),/Readback minus expected: 0\.00 \(matches\)/);
 }
 assert.match(t.run(omittedPaid),/independent amount: 0\.00\.\nReadback minus expected: \+120\.00\./);
 assert.match(t.run(includedPaid),/independent amount: 0\.00\.\nReadback minus expected: 0\.00 \(matches\)/);
 assert.match(t.run(partialPaid),/independent amount: 89\.98\.\nReadback minus expected: \+5\.00\./);
 assert.doesNotMatch(t.run({...partialPaid,recorded:' '}),/independent/);
 assert.match(t.run({...partialPaid,recorded:'0'}),/independent amount: 119\.98/);
 assert.throws(()=>t.run({...partialPaid,recorded:'0.005'}),/Independent/);
 assert.match(t.run({...partialPaid,gross:'99999999999999.99',recorded:'0.01'}),/99999999999999\.96/);
});
