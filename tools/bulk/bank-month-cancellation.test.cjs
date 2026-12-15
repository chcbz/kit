const {test}=require('node:test'),a=require('node:assert/strict');
require('./free-csv-delivery-handoff.js');
const t=KitPack.find(x=>x.id==='bank-csv-monthly-date-shift-review');
const {equalSwap,centSwap}=t.quickDemos;
test('equal payments move despite identical monthly totals',()=>{
 a.match(t.run(equalSwap),/different rows: 2 month.*\n2026-04: 1 out, 1 in. Outgoing physical lines: 3\.\n2026-05: 1 out, 1 in. Outgoing physical lines: 2\./);
 a.equal(t.reviewCsv(equalSwap),'source_record,start_line,end_line,issue\r\n');
 for(const x of [equalSwap,centSwap])a.ok(t.isFictionalRun(x));
});
test('one cent matters; no false warning for unchanged rows',()=>{
 a.match(t.run(centSwap),/different count or net: 2/);
 for(const x of [centSwap,{...equalSwap,data:'posted;amount\n04/04/2026;0'}])a.doesNotMatch(t.run(x),/Outgoing/);
});
test('physical spans, mixed affected months, withheld results',()=>{
 const data='posted;amount;note\n04/05/2026;10;"private\nmemo"\n05/06/2026;10;x';
 const out=t.run({...equalSwap,data});
 a.match(out,/different rows: 1 month.*\n2026-05: 1 out, 1 in. Outgoing physical lines: 2–3/);
 a.doesNotMatch(out,/private/);
 a.doesNotMatch(t.run({...equalSwap,data:data+'\n19/04/2026;35;x'}),/Outgoing|2026/);
});
