'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
require('./commerce.js');
const shipment=globalThis.KitPack.find(x=>x.id==='order-shipment-balance');
const cases=globalThis.KitPack.find(x=>x.id==='supplier-case-order');
require('./print.js');
const sheet=globalThis.KitPack.find(x=>x.id==='rectangular-sheet-imposition');
const run=(...rows)=>shipment.run({csv:['order,line,ordered,shipped',...rows].join('\n')});
test('duplicate order-line snapshots fail rather than overstate or merge balances',()=>{
 assert.throws(()=>run('DEMO,01,5,2','DEMO,02,5,0','DEMO,01,5,4'),/Duplicate order line at data rows 1 and 3/);
 assert.equal(run('DEMO,01,5,4','DEMO,02,5,2','DEMO2,01,3,5'),'DEMO/01: open 1\nDEMO/02: open 3\nDEMO2/01: over-shipped 2');
 assert.equal(run('A/B,C,1,1','A,B/C,2,1'),'Order "A/B", line "C": complete\nOrder "A", line "B/C": open 1');
 assert.throws(()=>run('A,01,1,0','A,"B\nC",2,1'),/Line at data row 2 must be on one line/);
});
test('supplier case rounding reports row errors for multi-line SKU and accepts quoted commas',()=>{
 const calc=(...rows)=>cases.run({csv:['sku,needed,case_pack',...rows].join('\n')});
 assert.throws(()=>calc('OK,25,12','"MUG\nXL",1,1'),/SKU at data row 2 must be on one line/);
 assert.throws(()=>calc('"MUG\u2028XL",1,1'),/SKU at data row 1/);
 assert.equal(calc('"0001,XL",25,12','PEN,1,1'),'0001,XL: 3 cases; 11 extra units\nPEN: 1 case; 0 extra units');
});
test('cut-sheet exact fit includes the last item and does not round up a shortfall',()=>{
 const x={sheetW:214.5,sheetH:102.1,itemW:70.1,itemH:100.1,gap:1.1,margin:1};
 assert.equal(sheet.run(x),'Upright: 3 × 1 = 3\nRotated: 2 × 1 = 2\nBest uniform yield: 3 per sheet');
 assert.match(sheet.run({...x,sheetW:'214.49'}),/^Upright: 2 × 1 = 2/);
 const micro={sheetW:'0.3',sheetH:'0.1',itemW:'1e-1',itemH:'.1000000',gap:0,margin:0};
 assert.match(sheet.run(micro),/^Upright: 3 × 1 = 3/);
 assert.throws(()=>sheet.run({...micro,itemW:'0.1000001'}),/up to six decimal places/);
 assert.throws(()=>sheet.run({...micro,margin:'0.05'}),/no printable area/);
});
test('large valid layout yields are exact integers, not rounded numbers',()=>{
 assert.match(sheet.run({sheetW:10000000,sheetH:10000000,itemW:0.000001,itemH:0.000001,gap:0,margin:0}),
  /Best uniform yield: 100000000000000000000000000 per sheet/);
});
test('cut-sheet reports independent axis capacity even when the complete yield is zero',()=>{
 const x=Object.fromEntries(sheet.fields.map(([key,,value])=>[key,value]));
 assert.equal(sheet.run({...x,itemW:500,itemH:400}),
  'Upright: 0 × 0 = 0\nRotated: 1 × 0 = 0\nBest uniform yield: 0 per sheet');
});
test('order counts use ceilings, not rounded sheet yields, for each orientation',()=>{
 const x=Object.fromEntries(sheet.fields.map(([key,,value])=>[key,value]));
 const plan=pieces=>sheet.plan({...x,pieces});
 assert.equal(plan('100').preferred.label,'Rotated');
 assert.match(plan('100').text,/Upright: 7 sheets; last sheet uses 4 of 16; unused positions: 12\./);
 assert.match(plan('100').text,/Rotated: 6 sheets; last sheet uses 10 of 18; unused positions: 8\./);
 assert.match(plan('18').text,/Rotated: 1 sheet; last sheet uses 18 of 18; unused positions: 0\./);
 assert.equal(sheet.isFictionalRun({...x,pieces:'100'}),true);
 assert.equal(sheet.isFictionalRun({...x,pieces:'101'}),false);
 for(const pieces of ['0','1.2','-3','1234567890123','1e6'])assert.throws(()=>plan(pieces),/Order quantity/);
 assert.match(sheet.run({...x,itemW:'500',itemH:'400',pieces:'100'}),/Upright: no fit.\nRotated: no fit./);
 assert.equal(sheet.plan({...x,itemW:60,itemH:60}).preferred.label,'Upright');
});
