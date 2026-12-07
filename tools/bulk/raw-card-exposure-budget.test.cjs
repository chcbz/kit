const test=require('node:test');
const assert=require('node:assert/strict');
require('./print.js');
const run=(free,reserve=10)=>KitPack.find(tool=>tool.id==='raw-card-exposure-budget').run({free,reserve,raw:26,jpeg:4});
test('a full card and 100 percent reserve both give zero exposures',()=>{
 for(const result of [run(0),run(1,100)])assert.equal(result,'After reserve: 0 MB\nPer exposure: 30 MB\nEstimated whole exposures: 0');
 assert.throws(()=>run(''),/free:/);
 assert.throws(()=>run(-1),/free:/);
});
test('does not round up a fit just below an integer exposure count',()=>{
 assert.match(run('0.1'),/Estimated whole exposures: 3$/);
 assert.equal(run('0.099999999999'),'After reserve: 90 MB\nPer exposure: 30 MB\nEstimated whole exposures: 2');
});
