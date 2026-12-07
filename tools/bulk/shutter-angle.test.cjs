'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
require('./media.js');
const tool=globalThis.KitPack.find(t=>t.id==='shutter-angle-exposure');
const run=(fps,angle)=>tool.run({fps,angle});
test('long exposures use seconds instead of a reciprocal denominator rounded to zero',()=>{
  assert.equal(run('0.001','180'),'500 s exposure');
  assert.equal(run('0.1','180'),'5 s exposure');
  assert.equal(run('0.5','180'),'1 s exposure');
  assert.equal(run('0.5','90'),'500.000 ms exposure (1/2.00 s)');
});
test('typical and very short exposures retain a nonzero duration',()=>{
  assert.equal(run('24','180'),tool.expected);
  assert.equal(run('23.976','180'),'20.854 ms exposure (1/47.95 s)');
  assert.equal(run('100000','0.001'),'0.000027777778 µs exposure (1/36000000000.00 s)');
  assert.throws(()=>run('0','180'),/Number out of range/);
  assert.throws(()=>run('24','361'),/Number out of range/);
});
