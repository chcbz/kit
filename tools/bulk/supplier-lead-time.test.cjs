const test=require('node:test');
const assert=require('node:assert/strict');
require('./commerce.js');
const tool=KitPack.find(x=>x.id==='supplier-lead-time');
const input=rows=>({csv:['supplier,ordered,received',...rows].join('\n')});
const run=(...rows)=>tool.run(input(rows));
test('keeps historical range and sample size alongside the median',()=>{
 assert.equal(run('Oak,2026-01-01,2026-01-11','Oak,2026-01-01,2026-01-03','Oak,2026-01-01,2026-01-08','Elm,2026-01-05,2026-01-05'),
  '"Oak": median 7 days · observed 2–10 days across 3 completed POs\n"Elm": median 0 days · 1 completed PO; no range with one observation');
 assert.match(run('Oak,2026-01-01,2026-01-03','Oak,2026-01-01,2026-01-02'),/median 1\.5 days/);
});
test('exports a byte-exact review with original row numbers and blank single-order range',()=>{
 assert.equal(tool.reviewCsv(input(['Oak,2026-01-01,2026-01-02','Elm,2026-01-05,2026-01-05',
  'Oak,2026-01-01,2026-01-03','=2+2,2026-01-01,2026-01-02','＋2,2026-01-01,2026-01-02'])),
  '\uFEFF"supplier","completed_orders","median_calendar_days","observed_min_days","observed_max_days","source_data_rows","review_notes","received_from","received_through"\r\n'+
  '"Oak","2","1.5","1","2","1; 3","","",""\r\n"Elm","1","0","","","2","","",""\r\n'+
  '"\'=2+2","1","1","","","4","","",""\r\n"\'＋2","1","1","","","5","","",""\r\n');
});
test('final-receipt window includes endpoints and retains source records and bounds',()=>{
 const sample=input(['Oak,2026-01-01,2026-01-02','Oak,2025-12-31,2026-01-03',
  'Elm,2026-01-06,2026-01-06','Oak,2026-01-01,2026-01-05']);
 const period={...sample,receivedFrom:'2026-01-03',receivedThrough:'2026-01-05'};
 assert.equal(tool.run(period),'Final receipts 2026-01-03 through 2026-01-05: included 2 of 4 completed orders.\n'+
  '"Oak": median 3.5 days · observed 3–4 days across 2 completed POs');
 assert.match(tool.reviewCsv(period),/"Oak","2","3\.5","3","4","2; 4","","2026-01-03","2026-01-05"\r\n$/);
 assert.match(tool.run({...sample,receivedFrom:'2026-01-06'}),/included 1 of 4/);
 assert.match(tool.run({...sample,receivedThrough:'2026-01-02'}),/included 1 of 4/);
 for(const method of ['run','reviewCsv']){
  assert.throws(()=>tool[method]({...period,receivedFrom:'2026-02-30'}),/First receipt date: Invalid calendar date/);
  assert.throws(()=>tool[method]({...period,receivedFrom:'2026-01-06'}),/must not be after/);
  assert.throws(()=>tool[method]({...sample,receivedFrom:'2026-01-10'}),/No completed orders/);
  assert.throws(()=>tool[method]({...period,csv:period.csv+'\nOak,2026-01-20,2026-01-19'}),/Data row 5: Receipt precedes order/);
 }
});
test('rejects missing, impossible and out-of-order receipt dates at the source row',()=>{
 const good='Oak,2026-01-01,2026-01-02';
 for(const [row,error] of [['Elm,2026-01-05,',/Data row 2: Use YYYY-MM-DD/],
  ['Elm,2026-02-30,2026-03-02',/Data row 2: Invalid calendar date/],
  ['Elm,2026-01-05,2026-01-04',/Data row 2: Receipt precedes order/]])
  for(const method of ['run','reviewCsv']) assert.throws(()=>tool[method](input([good,row])),error);
});
