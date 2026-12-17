'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-epub-package.js');
const tool=KitPack.find(t=>t.id==='epub-overlay-duration-total-tieout');
test('overlay sum retains seven fractional digits from the EPUBTest Media Overlays 1.0.0 package',()=>{
 const parts='69.8423130\n315.2119953\n807.4688662';
 const report=tool.run({total:'1192.5231745',parts});
 assert.match(report,/1192[.]5231745 s[.]\nPackage minus sum: 0[.]000 s/);
});
test('inclusive second threshold works in both directions to one nanosecond',()=>{
 for(const [total,within] of [['0.999999999',false],['1',true],['1.000000001',true],['3',true],['3.000000001',false]]){
  const output=tool.run({total,parts:'2',anchors:'1.000000001\t1'});
  assert.equal(output.includes('Within the one-second'),within);
  assert.match(output,/Anchor line 1: -0[.]000000001 s/);
 }
 assert.throws(()=>tool.run({total:'1.0000000001',parts:'2'}),/nine fractional/);
 assert.match(tool.run({total:'9999999999.999999999',parts:'9999999999.999999998'}),/\+0[.]000000001 s/);
 assert.equal(tool.run({total:'36.5',parts:'14.25\n21.00'}),tool.expected);
});
