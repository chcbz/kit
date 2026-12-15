'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-dxf-line-reference.js');
const t=globalThis.KitPack[0],x=t.quickDemos.atLimit;
const check=(input,ok)=>{
 assert.match(t.run(input),ok?/Within entered tolerance/:/Outside entered tolerance/);
 assert.equal(t.reviewCsv(input),'check,result\r\nreference_line_length,'+(ok?'within':'outside')+'_tolerance\r\n');
};
test('both inclusive bounds, zero, and tolerance exceeding target',()=>{
 check(x,true);
 assert.match(t.run(x),/Absolute difference: 0\.05 millimeters/);
 check({...x,approved:'13.05'},true);
 check({...x,approved:'13',tolerance:'0'},true);
 check({...x,approved:'1',tolerance:'20'},true);
 check(t.quickDemos.overLimit,false);
 check({...x,tolerance:'4.99999999999999999e-2'},false);
 assert.match(t.run({...x,tolerance:'4.99999999999999999e-2'}),/rounded/);
});
test('subtract before rounding large coordinates; accept signed scientific notation',async()=>{
 const source=t.fixture.sample.replace('10\r\n0','10\r\n+1e20').replace('11\r\n3','11\r\n100000000000000000003');
 const capture=await t.readLocal(new Blob([source]),()=>false);
 check({...x,capture},true);
 assert.match(t.run({...x,capture}),/WCS 3D length: 13 millimeters/);
});
test('a rounded display value must not hide an out-of-band diagonal',async()=>{
 const source=t.fixture.sample.replace('31\r\n12','31\r\n12.00000000000000001');
 const capture=await t.readLocal(new Blob([source]),()=>false);
 check({...x,capture},false);
 assert.throws(()=>t.run({...x,tolerance:'1e-9999999'}),/nonnegative/);
});
