'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-gs1-logistics.js');
const t=globalThis.KitPack.find(t=>t.id==='gs1-variable-price-ai-readback');
const sample={price:'(3932)978001235',wanted:'978',net:'(3103)000650'};
test('unchanged price-only result and 650 g comparison',()=>{
 assert.equal(t.run({price:sample.price,wanted:'840'}),t.expected);
 assert.match(t.run(sample),/0\.650 kg\.\nImplied price per kg: 19\.0000 /);
 assert(t.isFictionalRun(sample));assert(!t.isFictionalRun({...sample,net:'(3103)000651'}));
});
test('unconfirmed currency does not yield a ratio',()=>{
 assert.match(t.run({...sample,wanted:'840'}),/not calculated/);
 const input={...sample,price:'(3922)001235'};
 assert.match(t.run(input),/not calculated/);
 assert.match(t.run({...input,wanted:''}),/no currency was inferred[\s\S]*19\.0000/);
});
test('do not divide by zero, gross weight or invalid net field',()=>{
 for(const net of ['(3303)000650','(3103)000000','(3103)001','(3106)000650'])
  assert.throws(()=>t.run({...sample,net}));
});
test('one rounding step, tiny positive prices and large integers',()=>{
 const run=(price,net)=>t.run({price,net});
 assert.match(run('(3920)1','(3100)000032'),/0\.0313 /);
 assert.match(run('(3929)1','(3100)999999'),/less than 0\.0001/);
 assert.match(run('(3920)999999999999999','(3105)000001'),/99999999999999900000\.0000 /);
 assert.match(run('(3922)0','(3103)000650'),/0\.0000 /);
});
test('weight article controls only',()=>{
 const tool=globalThis.KitPack.find(t=>t.id==='gs1-kilogram-ai-readback');
 for(const weight of ['(3103)000650','(3102) 000650'])assert(tool.isFictionalRun({weight}));
 assert(!tool.isFictionalRun({weight:'(3103)000651'}));
});
