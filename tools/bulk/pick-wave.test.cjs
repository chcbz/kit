'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
require('./commerce.js');
const tool=globalThis.KitPack.find(t=>t.id==='pick-wave-totals');
const fixture=(...rows)=>({csv:['order,bin,sku,qty',...rows].join('\n')});
test('a pick wave consolidates within a bin but not across bins and exports the same counts',()=>{
  const data=fixture('O1,A1,PEN,2','O2,A1,PEN,3','O2,B1,PEN,4');
  assert.equal(tool.run(data),'A1 / PEN: 5\nB1 / PEN: 4');
  assert.equal(tool.reviewCsv(data),
    '\uFEFF"bin","sku","units_to_pick","source_line_count","picked_qty","notes"\r\n"A1","PEN","5","2","",""\r\n"B1","PEN","4","1","",""\r\n');
  assert.equal(tool.run({csv:tool.fields[0][2]}),tool.expected);
});
test('pick-wave CSV guards formula-like IDs and never joins distinct slash-bearing identities',()=>{
  const data=fixture('O1,A/B,C,2','O2,A,B/C,3','O1,=1+1,"0001,XL",1.0');
  assert.match(tool.run(data),/^Bin "A\/B", SKU "C": 2\nBin "A", SKU "B\/C": 3\n/);
  assert.match(tool.reviewCsv(data),/"'=1\+1","0001,XL","1","1","",""\r\n$/);
  assert.throws(()=>tool.reviewCsv(fixture('O1,A1,PEN,2','O2,"A\n1",PEN,1')),/Bin at data row 2/);
  assert.throws(()=>tool.run(fixture('O1,A1,PEN,1.0000000000000001')),/Qty at data row 1/);
  assert.throws(()=>tool.run(fixture('O1,A1,PEN,0')),/Qty at data row 1/);
});
test('review flags exact matching lines but keeps all quantities and omits order IDs',()=>{
  const data=fixture('PRIVATE-ORDER,B2,0001,2','OTHER,B2,0001,2','PRIVATE-ORDER,B2,0001,2.0','PRIVATE-ORDER,B3,0001,2','PRIVATE-ORDER,B2,0001,1');
  assert.equal(tool.run(data),'B2 / 0001: 7\nB3 / 0001: 2');
  assert.equal(tool.repeatLineCount(data),2);
  assert.equal(tool.repeatLineCsv(data),'\ufeff"data_row","first_matching_row","bin","sku","units_on_line","matching_row_count","review_notes"\r\n"1","1","B2","0001","2","2",""\r\n"3","1","B2","0001","2","2",""\r\n');
  assert.equal(tool.repeatLineCount(fixture('ORDER,A1,PEN,1','order,A1,PEN,1')),0);
  assert.throws(()=>tool.repeatLineCsv(fixture('ORDER,A1,PEN,2','ORDER,A1,PEN,2','OTHER,A1,PEN,0')),/Qty at data row 3/);
});
test('one-bin replenishment draft contains only demand; stock and reserve must be supplied separately',()=>{
  const data=fixture('PRIVATE,A1,0001,2','OTHER,A1,0001,3','PRIVATE,B1,0001,4','OTHER,B1,"X, XL",1');
  assert.deepEqual(tool.replenishmentBins(data),['A1','B1']);
  const draft=tool.replenishmentCsv(data,'A1');
  assert.equal(draft,'\uFEFF"sku","pick_stock","target","reserve"\r\n"0001","","5",""\r\n');
  assert.match(tool.replenishmentCsv(data,'B1'),/"0001","","4",""\r\n"X, XL","","1",""\r\n$/);
  assert.throws(()=>tool.replenishmentCsv(data,''),/Choose one bin/);
  const moves=KitPack.find(x=>x.id==='bin-replenishment-moves');
  assert.throws(()=>moves.run({csv:draft}),/Pick stock at data row 1/);
  assert.equal(moves.run({csv:draft.replace('"0001","","5",""','"0001","1","5","3"')}),'0001: move 3; still short 1');
  assert.throws(()=>tool.replenishmentCsv(fixture('O,A1,＝code,2'),'A1'),/starts like a spreadsheet formula/);
  assert.throws(()=>tool.replenishmentCsv(fixture('O,A1,SKU,1000000000','P,A1,SKU,1'),'A1'),/1 billion unit limit/);
});
test('warehouse exports never silently fold whitespace-padded identifiers into another identity',()=>{
 for(const [row,error] of [
  ['"O2 ",A1,PEN,3',/Order at data row 2 has leading or trailing whitespace/],
  ['O2, A1,PEN,3',/Bin at data row 2 has leading or trailing whitespace/],
  ['O2,A1,"PEN ",3',/SKU at data row 2 has leading or trailing whitespace/],
  ['O2,A1,"PEN\n",3',/SKU at data row 2 must be on one line/],
 ]){
  const data=fixture('O1,A1,PEN,2',row);
  for(const fn of [tool.run,tool.reviewCsv,tool.repeatLineCsv,tool.replenishmentBins])
   assert.throws(()=>fn(data),error);
  assert.throws(()=>tool.replenishmentCsv(data,'A1'),error);
 }
 assert.equal(tool.run(fixture('O1,A1,"PEN, XL", 2.0 ')),'A1 / PEN, XL: 2');
});
