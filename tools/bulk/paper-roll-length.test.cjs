'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
require('./print.js');
const tool=globalThis.KitPack.find(t=>t.id==='paper-roll-length');
const run=(outer,leader,required='')=>tool.run({outer,core:80,caliper:0.2,leader,required});
test('paper roll distinguishes a positive sliver from a bare core and used-up leader',()=>{
 assert.equal(run(80.01,0),'Estimated total web: <0.05 m\nEstimated usable: <0.05 m');
 assert.equal(run(80,0),'Estimated total web: 0.0 m\nEstimated usable: 0.0 m');
 assert.equal(run(80.01,0.007),'Estimated total web: <0.05 m\nEstimated usable: 0.0 m');
 assert.throws(()=>run(79.99,0),/smaller than the core/);
});
test('roll comparison uses usable length and preserves a sub-display shortfall',()=>{
 assert.match(run(160,2,74),/Run comparison: short by 0\.6 m$/);
 assert.match(run(160,2,'73.4'),/Run comparison: short by <0\.05 m$/);
 assert.match(run(160,2,73),/Run comparison: surplus 0\.4 m$/);
 assert.doesNotMatch(run(160,2),/Run comparison/);
});
