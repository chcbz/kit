'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./exp-print.js');
const t=globalThis.KitPack.find(x=>x.id==='pdf-page-size-outliers');
const {trimEdge,trimStrict}=t.quickDemos;
const header='page,width_delta_mm,height_delta_mm,outside_tolerance\r\n';
test('exact limit on two axes is inclusive, no sum or rounding',()=>{
 assert.equal(t.reviewCsv(trimEdge),header);
 assert.equal(t.reviewCsv(trimStrict),header+'1,0.05,0.05,both\r\n');
 assert.equal(t.isFictionalRun({...trimEdge,pages:'\ufeff'+trimEdge.pages+'\r\n'}),true);
});
test('signed displayed deltas after rotation, reject repeated pages',()=>{
 const x={...trimEdge,pages:trimEdge.pages+'\n2\t297.05\t209.949\t-90\n3\t297.051\t210\t270'};
 assert.equal(t.reviewCsv(x),header+'2,-0.051,0.05,width\r\n3,0,0.051,height\r\n');
 assert.equal(t.isFictionalRun(x),false);
 assert.throws(()=>t.validateTsvFile('pages',x.pages+'\n02\t210\t297\t0'),/unique positive/);
});
