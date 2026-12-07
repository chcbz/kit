const test=require('node:test');
const assert=require('node:assert/strict');
require('./print.js');
const run=(last,labels=2)=>KitPack.find(x=>x.id==='label-pitch-drift').run({labels,pitch:32,first:0,last});

test('does not hide a measured correction smaller than a thousandth of a mm',()=>{
 assert.equal(run(0.0004),'First-label shift: 0 mm\nPitch correction: -0.0004 mm per interval\nTest pitch: 31.9996 mm');
 assert.match(run(-0.0004),/Pitch correction: 0\.0004 mm per interval\nTest pitch: 32\.0004 mm$/);
});

test('distinguishes rounded unchanged pitch from an exact zero correction',()=>{
 assert.match(run(0.0004,10000),/Pitch correction: -4e-8 mm per interval\nTest pitch: 32 mm\nTest pitch appears unchanged/);
 assert.equal(run(0),'First-label shift: 0 mm\nPitch correction: 0 mm per interval\nTest pitch: 32 mm');
 assert.throws(()=>run(32),/non-positive/);
});
