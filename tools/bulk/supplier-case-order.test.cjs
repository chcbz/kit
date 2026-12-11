'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
require('./commerce.js');
const tool=globalThis.KitPack.find(t=>t.id==='supplier-case-order');
const fixture=(...rows)=>({csv:['sku,needed,case_pack',...rows].join('\n')});

test('same-price quote exercise agrees with whole-case and surplus calculations',()=>{
 const {readFileSync}=require('node:fs'),{join}=require('node:path');
 const sheet=readFileSync(join(__dirname,'../../public/collections/commerce/case-pack-quote-readback.csv'),'utf8');
 const rows=sheet.trimEnd().split(/\r?\n/).slice(1);
 assert.equal(rows.length,2);
 for(const row of rows){
   const [name,price,pack,need,sale,unit,margin,cases,cash,surplus]=row.split(',');
   assert.equal(tool.run(fixture(`${name},${need},${pack}`)),`${name}: ${cases} case${cases==='1'?'':'s'}; ${surplus} extra units`);
   assert.equal(Number(price)/Number(pack),Number(unit));
   assert.equal(((Number(sale)-Number(unit))/Number(sale)*100).toFixed(1),margin);
   assert.equal(Number(cases)*Number(price),Number(cash));
 }
});

test('review retains base-unit inputs, rounded case count, actual units and surplus',()=>{
 const inputs=fixture('"0001,XL",25,12','PIN,10,5','PIN,0,5');
 assert.equal(tool.run(inputs),'0001,XL: 3 cases; 11 extra units\nPIN: 2 cases; 0 extra units\nPIN: 0 cases; 0 extra units');
 assert.equal(tool.reviewCsv(inputs),
  '\uFEFF"data_row","sku","units_needed","units_per_case","cases_to_review","units_in_cases","extra_units","review_notes"\r\n'+
  '"1","0001,XL","25","12","3","36","11",""\r\n"2","PIN","10","5","2","10","0",""\r\n"3","PIN","0","5","0","0","0",""\r\n');
});

test('each bad quantity or multiline SKU blocks the whole export and names its row',()=>{
 const first='001,25,12';
 assert.throws(()=>tool.reviewCsv(fixture(first,'PIN,5,0')),/Case pack at data row 2/);
 assert.throws(()=>tool.reviewCsv(fixture(first,'PIN,1.00000000000000001,2')),/Needed at data row 2/);
 assert.throws(()=>tool.reviewCsv(fixture(first,'"PIN\nXL",1,2')),/SKU at data row 2/);
 assert.match(tool.reviewCsv(fixture('=SUM(1),7.00,2.0')),/"'=SUM\(1\)","7","2","4","8","1"/);
});

test('surplus-only review skips zero and exact multiples, preserves row number and validates excluded rows',()=>{
 const input=fixture('PIN,0,5','BOLT,12,6','MUG,25,12');
 const [header,...data]=tool.reviewCsv(input,true).trimEnd().split('\r\n');
 assert.match(header,/"extra_units"/);
 assert.deepEqual(data,['"3","MUG","25","12","3","36","11",""']);
 assert.equal(tool.reviewCsv(fixture('BOLT,12,6'),true),header+'\r\n');
 assert.throws(()=>tool.reviewCsv(fixture('BOLT,0,0','MUG,25,12'),true),/Case pack at data row 1/);
});

test('mixed pack review includes every line of an exact repeated SKU only if pack sizes differ',()=>{
 const input=fixture('MUG,25,12','MUG,6,6','MUG,0,12','PIN,10,5','PIN,20,5','mug,1,2');
 assert.equal(tool.mixedPackCount(input),1);
 assert.deepEqual(tool.mixedPackCsv(input).trimEnd().split('\r\n').slice(1),[
  '"1","MUG","25","12",""','"2","MUG","6","6",""','"3","MUG","0","12",""'
 ]);
 assert.throws(()=>tool.mixedPackCsv(fixture('MUG,25,12','MUG,0,0')),/Case pack at data row 2/);
});
