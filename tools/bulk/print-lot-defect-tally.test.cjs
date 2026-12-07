'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./print.js');
const tool=KitPack.find(t=>t.id==='print-lot-defect-tally');
const run=(maxBad,limit='',sample='3',bad='1')=>tool.run({sample,bad,limit,maxBad});
test('use an agreed count directly even when its percentage is recurring',()=>{
 assert.equal(run('1'),'Observed: 1 / 3 ≈ 33.333333%\nAgreed count limit for this sample: 1\nSample result: within limit');
 assert.match(run('0'),/Sample result: over limit/);
 assert.match(run('1.00'),/Sample result: within limit/);
 assert.match(run('','33.333333333333'),/Sample result: over limit/);
});
test('refuse two limit types, no limit, and invalid counts',()=>{
 for(const pair of [['1','5'],['',''],['0','0']])assert.throws(()=>run(...pair),/exactly one agreed limit/);
 assert.throws(()=>run('4'),/must not exceed sample size/);
 assert.throws(()=>run('0.5'),/whole count/);
});
