const test=require('node:test');
const assert=require('node:assert/strict');
require('./commerce.js');
const tool=KitPack.find(t=>t.id==='warehouse-transfer-check');
const input=(...rows)=>({asof:'2026-06-08',csv:['transfer,sku,departed,allowed_days,sent,received',...rows].join('\n')});
test('CSV only includes overdue partial receipts in priority order',()=>{
 const v=input('T1,001,2026-06-02,3,10,4','T2,002,2026-06-06,2,8,3','T3,003,2026-06-01,3,5,5','T4,004,2026-06-01,3,10,4');
 assert.deepEqual(tool.run(v).split('\n').map(x=>x.match(/^Data row \d/)[0]),['Data row 4','Data row 1']);
 const [header,...rows]=tool.reviewCsv(v).trimEnd().split('\r\n');
 assert.match(header,/"days_overdue","units_not_received","follow_up_notes"/);
 assert.deepEqual(rows,[
  '"4","T4","004","2026-06-01","2026-06-08","3","10","4","4","6",""',
  '"1","T1","001","2026-06-02","2026-06-08","3","10","4","3","6",""'
 ]);
});
test('TXT and CSV reject ambiguous cumulative snapshots and report bad quantities',()=>{
 for(const run of [tool.run,tool.reviewCsv]){
  assert.throws(()=>run(input('T1,001,2026-06-02,2,10,2','T1,001,2026-06-02,2,10,4')),/data rows 1 and 2/);
  assert.throws(()=>run(input('T1,001,2026-06-02,2,10,11')),/Data row 1: Received exceeds sent/);
 }
});
test('review identifiers preserve zeros and neutralize spreadsheet formulas',()=>{
 assert.match(tool.reviewCsv(input('=2+2,001,2026-06-02,2,10,4')), /"'=2\+2","001"/);
});
