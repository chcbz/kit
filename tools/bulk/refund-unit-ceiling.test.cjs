const test=require('node:test');
const assert=require('node:assert/strict');
require('./commerce.js');
const run=(...rows)=>KitPack.find(x=>x.id==='refund-unit-ceiling').run({csv:['line,ordered,previously_returned,requested',...rows].join('\n')});
test('exact remaining quantity is allowed, but an exhausted line is flagged',()=>{
 assert.equal(run('0001,5,2,3','0002,4,4,1'),
  'Data row 1 · "0001": within quantity limit (requested 3; available 3; remaining if accepted 0)\nData row 2 · "0002": exceeds limit by 1 (requested 1; available 0)');
 assert.match(run('0001,5,2,0'),/nothing requested .*remaining if accepted 3/);
});
test('duplicate pending requests cannot each use the same remaining quantity',()=>{
 assert.throws(()=>run('L1,5,2,2','L1,5,2,2'),/Duplicate order-line ID at data rows 1 and 2/);
 assert.match(run('L1,5,2,4'),/exceeds limit by 1/);
});
test('the posted Spree worked pair loads the right findings but is not measured as use',()=>{
 const t=KitPack.find(x=>x.id==='refund-unit-ceiling'),{csv}=t.quickDemos.spreePending;
 assert.match(t.run({csv}),/Data row 1.*exceeds limit by 1.*\nData row 2.*within quantity limit/);
 assert.match(t.reviewCsv({csv}),/"1","6","2","5","4","1",""/);
 assert.doesNotMatch(t.reviewCsv({csv}),/FAKE/);
 assert.equal(t.isFictionalRun({csv:csv.replaceAll('\n','\r\n').replace('FAKE-L1','"FAKE-L1"')}),true);
 assert.equal(t.isFictionalRun({csv:csv.replace('FAKE-L1','customer-side-line')}),false);
});
test('invalid history and missing figures identify their input record',()=>{
 assert.throws(()=>run('L1,5,2,2','L2,5,6,1'),/Data row 2: prior returns exceed ordered units/);
 assert.throws(()=>run('L1,5,2,2','L2,5,,1'),/Previously returned at data row 2/);
});
test('handoff includes only over-limit quantities, with source row but no order-line ID',()=>{
 const csv=(...rows)=>KitPack.find(x=>x.id==='refund-unit-ceiling').reviewCsv({csv:['line,ordered,previously_returned,requested',...rows].join('\n')});
 const header='\uFEFF"data_row","ordered","previously_returned","requested","available","excess","review_notes"\r\n';
 assert.equal(csv('0001,5,2,3','"=private,line",4,4,1','0003,3,1,0','0004,5,2,5'),
  header+'"2","4","4","1","0","1",""\r\n"4","5","2","5","3","2",""\r\n');
 assert.equal(csv('0001,5,2,3'),header);
 assert.throws(()=>csv('L1,5,2,2','L1,5,2,2'),/Duplicate order-line ID/);
 assert.throws(()=>csv('L1,5,2,4','L2,5,6,1'),/prior returns exceed ordered units/);
});
