const test=require('node:test');
const assert=require('node:assert/strict');
require('./print.js');
const tool=KitPack.find(x=>x.id==='paper-gsm-sample');
const run=(tol,mass=7.75,label=150)=>tool.run({w:100,h:100,n:5,mass,label,tol});
test('tolerance judgment does not use rounded display',()=>{
 assert.match(run(3.33),/Measured: 155 g\/m²\nDifference from label: 3\.33%\nResult: outside tolerance\n.*above the limit/);
 assert.match(run(3.34),/Result: within tolerance$/);
 assert.match(run(3.33,7.25),/Difference from label: -3\.33%\nResult: outside tolerance/);
});
test('an exact limit remains accepted and zero tolerance rejects tiny differences',()=>{
 assert.match(run(4,7.8),/Difference from label: 4%\nResult: within tolerance$/);
 assert.match(run(0,7.500000000001),/Result: outside tolerance\n.*above the limit/);
 assert.match(run(0,7.5),/Difference from label: 0%\nResult: within tolerance$/);
});
test('subtracts an untared tray once and keeps the tolerance decision exact',()=>{
 const input={w:100,h:100,n:5,mass:'12.75',tare:'5',label:150,tol:3.33};
 assert.equal(tool.run(input),run(3.33)+'\nNet sample mass after tare: 7.75 g.');
 assert.match(tool.run({...input,tol:3.34}),/Result: within tolerance/);
 assert.equal(tool.run({...input,mass:'7.75',tare:''}),run(3.33));
 assert.match(tool.run({...input,mass:'12.800000000001',tol:4}),/outside tolerance[\s\S]*7\.800000000001 g/);
 for(const tare of ['12.75','12.750000000001'])assert.throws(()=>tool.run({...input,tare}),/tare must be smaller/);
 assert.throws(()=>tool.run({...input,tare:'-0.01'}),/tare/);
});
test('receiving report records traceable inputs and keeps tolerance-only changes in the same sample',()=>{
 const data={w:100,h:100,n:5,mass:'12.750',tare:'5.0',label:150,tol:'3.330'};
 const report=tool.reviewText(data);
 assert.match(report,/Cut piece size: 100 × 100 mm\nSample pieces: 5\nScale reading: 12\.75 g\nTray deducted: 5 g\nNet sample mass: 7\.75 g\nLabelled GSM: 150 g\/m²\nAllowed absolute difference: 3\.33%/);
 assert.match(report,/outside tolerance[\s\S]*Lot or delivery reference:[\s\S]*Does not certify or accept/);
 assert.equal(tool.sampleKey(data),tool.sampleKey({...data,mass:'7.75',tare:'',tol:3.34}));
 assert.notEqual(tool.sampleKey(data),tool.sampleKey({...data,mass:'12.76'}));
});
