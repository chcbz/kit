'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('./exp-commerce.js');
const tools=new Map(globalThis.KitPack.map(t=>[t.id,t]));
const sample=t=>Object.fromEntries(t.fields.map(([id,,value])=>[id,value]));

test('movement readback keeps original row pointers and never guesses blank batch or split postings',()=>{
 const t=tools.get('stock-import-movement-readback'),x=sample(t);
 assert.equal(t.run(x),t.expected);
 const extra=x.ledger+'\nIMP-28\t01\tEAST\tA1\t10\nIMP-27\t\tEAST\tA1\t10\nIMP-27\t99\tEAST\tA1\t10';
 assert.match(t.run({...x,ledger:extra}),/Other-batch rows ignored: 1/);
 assert.match(t.run({...x,ledger:extra}),/Ledger line 8: selected batch, missing source-row reference/);
 assert.match(t.run({...x,ledger:extra}),/Ledger line 9: source row not in plan/);
 assert.match(t.run({...x,ledger:x.ledger.replace('IMP-27\t01','IMP-27\t1')}),/Plan line 2: no keyed movement/);
 assert.match(t.run({...x,ledger:x.ledger.split('\n')[0]}),/Matched one-to-one: 0/);
});
test('movement readback does not net opposite discrepancies or accept repeated plan keys',()=>{
 const t=tools.get('stock-import-movement-readback'),x=sample(t);
 const header=x.ledger.split('\n')[0],ledger=header+'\nIMP-27\t01\tEAST\tA1\t9\nIMP-27\t02\tEAST\tB2\t-1\nIMP-27\t03\tEAST\tC3\t4';
 assert.match(t.run({...x,ledger}),/delta expected 10, found 9\nPlan line 3 \/ ledger line 3: delta expected -2, found -1/);
 assert.throws(()=>t.run({...x,plan:x.plan+'\n01\tWEST\tA1\t1'}),/unique/);
 assert.throws(()=>t.run({...x,ledger:ledger.replace('\t-1','\t0')}),/nonzero/);
});
test('stock handoff exports independent scoped findings and unattributed rows without identifiers',()=>{
 const t=tools.get('stock-import-movement-readback'),x=t.stockBatchExample;
 const header='plan_line,ledger_line,issue\r\n';
 assert.match(t.run(x),/Matched one-to-one: 1[\s\S]*Findings: 1\nPlan line 3 \/ ledger line 3: warehouse differs/);
 assert.equal(t.reviewCsv(x),header+',4,blank_batch_attribution_unknown\r\n3,3,warehouse_differs\r\n');
 const privateData=x.ledger.replace('WEST\tB2\t-2','SECRET\t=PRIVATE\t-999')+'\n\nIMP-27\t\tEAST\tB2\t1\nIMP-27\t99\tEAST\tB2\t1';
 assert.equal(t.reviewCsv({...x,ledger:privateData}),header+
  ',4,blank_batch_attribution_unknown\r\n,6,missing_source_reference\r\n3,3,warehouse_differs\r\n3,3,sku_differs\r\n3,3,delta_differs\r\n,7,source_not_in_plan\r\n');
 assert.match(t.reviewCsv(sample(t)),/4,4,multiple_keyed_movements\r\n4,5,multiple_keyed_movements\r\n$/);
 assert.equal(t.reviewCsv({...x,ledger:x.ledger.split('\n').slice(0,3).join('\n').replace('WEST','EAST')}),header);
 assert.match(t.reviewCsv({...x,ledger:x.ledger.replace('IMP-27\t02','OTHER\t02')}),/3,,missing_movement/);
});
test('shelf days use an inclusive UTC calendar difference across leap day and explicit zero',()=>{
 const t=tools.get('lot-receipt-shelf-days-review'),x=sample(t);
 assert.equal(t.run(x),t.expected);
 const header=x.src.split('\n')[0],src=header+'\nA1\tX\t2028-02-28\t2028-03-01\t2\t5\nA2\tX\t2028-02-29\t2028-02-28\t0\t3\nA3\tX\t2028-02-29\t2028-02-29\t0\t2';
 assert.match(t.run({src}),/Meet the stated minimum: 2\nBelow minimum: 1 \(3 units\)/);
 assert.throws(()=>t.run({src:src.replace('2028-02-29','2027-02-29')}),/valid YYYY-MM-DD/);
});
test('missing shelf-life policy is not a zero-day threshold',()=>{
 const t=tools.get('lot-receipt-shelf-days-review'),header=sample(t).src.split('\n')[0];
 assert.match(t.run({src:header+'\nA1\tL1\t\t\t\t7'}),/Unverified: 1 \(7 units\)\nLine 2: unverified — missing receipt date, expiry date, minimum days/);
 assert.throws(()=>t.run({src:header+'\nA1\tL1\t\t\t0\t0'}),/units: enter a whole number from 1/);
});
test('receipt exceptions retain physical lines and no source identifiers or calendar dates',()=>{
 const t=tools.get('lot-receipt-shelf-days-review'),{src}=sample(t);
 const [header,pass,below,unknown]=src.split('\n');
 const heading='source_line,status,units,days_remaining,minimum_days,shortfall_days,missing_fields\r\n';
 assert.equal(t.reviewCsv({src:[header,pass,'',below,unknown].join('\r\n')}),heading+
  '4,below_minimum,4,29,30,1,\r\n5,unverified,3,,30,,expiry_date\r\n');
 assert.equal(t.reviewCsv({src:header+'\n'+pass}),heading);
 assert.equal(t.reviewCsv({src:header+'\n=2+3\tPRIVATE-LOT\t\t\t\t7'}),heading+
  '2,unverified,7,,,,receipt_date;expiry_date;minimum_days\r\n');
 assert.equal(t.reviewCsv({src:header+'\nA1\tX\t2028-02-29\t2028-02-28\t0\t3'}),heading+
  '2,below_minimum,3,-1,0,1,\r\n');
 assert.throws(()=>t.reviewCsv({src:src.replace('2027-01-09','2027-02-30')}),/valid YYYY-MM-DD/);
});

test('receipt slips count only newly short allocations, not prior exceptions or other scenarios',()=>{
 const t=tools.get('lot-receipt-shelf-days-review'),header=sample(t).src.split('\n')[0];
 const rows=[1,2,3,7,8].map((day,i)=>['secret'+i,'private','2028-02-29','2028-03-0'+day,1,2**i].join('\t'));
 const src=[header,...rows,'short\tprivate\t2028-02-29\t2028-02-29\t1\t32','unknown\tprivate\t\t2028-02-29\t0\t64'].join('\n');
 const text=t.run({src});
 assert.match(text,/\+1d: 1 allocation \(1 unit\)\n\+2d: 2 allocations \(3 units\)\n\+3d: 3 allocations \(7 units\)\n\+7d: 4 allocations \(15 units\)/);
 assert.match(text,/Line 5: 8 units; first short at \+7d/);
 assert.doesNotMatch(text,/Line 6:|secret|private|2028/);
 assert.equal(t.reviewCsv({src}).trim().split('\n').length,3);
 const many=[header,...Array.from({length:81},(_,i)=>i+'\tX\t2026-12-31\t2027-01-01\t1\t999999999')].join('\n');
 assert.match(t.run({src:many}),/81 allocations \(80999999919 units\)[\s\S]+First 80 affected/);
});
