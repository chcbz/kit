const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./media.js');
const run=globalThis.KitPack.find(t=>t.id==='sample-loop-points').run;

test('half-sample ties go up and neighbouring decimals stay on the correct side',()=>{
 const sample=s=>run({rate:'8001',s,e:'1000'});
 assert.equal(sample('499.999999999'),'Start 4000; inclusive end 8000; length 4001 samples');
 assert.equal(sample('500'),'Start 4001; inclusive end 8000; length 4000 samples');
 assert.equal(sample('500.000000001'),'Start 4001; inclusive end 8000; length 4000 samples');
 assert.equal(run({rate:'8001',s:'0',e:'500'}),'Start 0; inclusive end 4000; length 4001 samples');
});

test('collapsed loops, unsupported times and fractional sample rates are rejected',()=>{
 assert.throws(()=>run({rate:'1',s:'0',e:'499.999999999'}),/at least one sample/);
 assert.throws(()=>run({rate:'8001.5',s:'0',e:'500'}),/Whole number required/);
 assert.throws(()=>run({rate:'8001',s:'0',e:'86400000.000000001'}),/0 to 86400000/);
 assert.throws(()=>run({rate:'8001',s:'0.0000000001',e:'500'}),/up to nine decimal places/);
});

test('one-sample loop and exact large endpoint retain the inclusive convention',()=>{
 assert.equal(run({rate:'1',s:'0',e:'500'}),'Start 0; inclusive end 0; length 1 samples');
 assert.equal(run({rate:'768000',s:'86399999.999',e:'86400000'}),'Start 66355199999; inclusive end 66355199999; length 1 samples');
});
