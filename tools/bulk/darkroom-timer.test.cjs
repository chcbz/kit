'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
require('./print.js');
const tool=globalThis.KitPack.find(t=>t.id==='darkroom-test-strip-timer');
const run=(resolution,base=4,step=0.5)=>tool.run({base,step,strips:3,resolution});
test('mask increments sum to each rounded cumulative exposure at both timer resolutions',()=>{
  assert.equal(run(0.1),'Band 1: 4.0 s total / +4.0 s\nBand 2: 5.7 s total / +1.7 s\nBand 3: 8.0 s total / +2.3 s');
  assert.equal(run(1),'Band 1: 4 s total / +4 s\nBand 2: 6 s total / +2 s\nBand 3: 8 s total / +2 s');
  // Rounding the theoretical band-2 increment on its own gives +1 s; 5 - 3 needs +2 s.
  assert.equal(run(1,3.3),'Band 1: 3 s total / +3 s\nBand 2: 5 s total / +2 s\nBand 3: 7 s total / +2 s');
  assert.equal(tool.run(Object.fromEntries(tool.fields.map(([k,,v])=>[k,v]))),tool.expected);
});
test('a coarse timer that merges two adjacent bands cannot create a misleading plan',()=>{
  assert.throws(()=>run(1,1),/Bands 1 and 2 round to the same timer setting/);
  assert.throws(()=>run(0.5),/Choose a timer resolution/);
});
