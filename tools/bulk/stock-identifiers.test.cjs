const test=require('node:test');
const assert=require('node:assert/strict');
require('./commerce.js');
const availability=KitPack.find(t=>t.id==='inventory-available-units');
const stockCountTool=KitPack.find(t=>t.id==='stock-count-variance');
const variance=stockCountTool.run;
const availabilityCsv=require('./availability-export.js');
const varianceCsv=require('./stock-variance-export.js');

test('Akeneo example separates duplicates, divergent destinations and missing destinations',()=>{
 const t=KitPack.find(t=>t.id==='catalog-category-remap'),{flagged,resolved}=t.akeneoExample;
 assert.equal(t.run({csv:flagged}),'tvs_projectors: conflict (televisions | video_equipment)\ndemo_audio: unmapped');
 assert.equal(t.run({csv:resolved}),'All categories have one destination.');
 assert.equal(t.run({csv:resolved+'\ntvs_projectors,'}),'All categories have one destination.');
 assert.equal(t.run({csv:t.fields[0][2]}),t.expected);
});

test('inventory text and export reject the same multiline SKU',()=>{
 const csv='sku,on_hand,reserved,safety\n"ABC,01",5,1,1\n"X\nY",3,4,1';
 assert.throws(()=>availability.run({csv}),/SKU at data row 2 must be on one line/);
 assert.throws(()=>availabilityCsv({csv},availability.availabilityReview,true),/SKU at data row 2 must be on one line/);
 assert.equal(availability.run({csv:csv.replace('X\nY','001')}),'ABC,01: available 3\n001: short 2');
});
test('stock count rejects a fractured bin and reports slash-bearing pairs distinctly',()=>{
 const header='bin,sku,system,counted\n';
 const csv=header+'"A\nB",C,5,4';
 assert.throws(()=>variance({csv}),/Bin at data row 1 must be on one line/);
 assert.throws(()=>varianceCsv(csv,stockCountTool.stockVarianceReview),/Bin at data row 1 must be on one line/);
 assert.equal(variance({csv:header+'A / B,C,3,2\nA,B / C,3,2'}),
  'Bin "A / B" · SKU "C": -1\nBin "A" · SKU "B / C": -1');
});
test('cycle count refuses to change identifiers or treat a missing count as zero',()=>{
 const header='bin,sku,system,counted\n',valid='007,0002,4,0';
 for(const run of [csv=>variance({csv}),csv=>varianceCsv(csv,stockCountTool.stockVarianceReview)]){
  assert.throws(()=>run(header+'A,B,2,2\n\n"007 ",0002,4,0'),/Bin at data row 2 has leading or trailing whitespace/);
  assert.throws(()=>run(header+'007,"0002\n",4,0'),/SKU at data row 1 must be on one line/);
  assert.throws(()=>run(header+'007,0002,4,'),/at data row 1 is blank.*confirmed zero/);
  assert.match(run(header+valid),/007.*0002.*-4/);
 }
});

test('two bin differences offset only when the SKUs match exactly',()=>{
 const t=stockCountTool,{differentCase,sameCase}=t.quickDemos;
 assert.equal(t.run(differentCase),'A1 / CUP: -1\nB1 / cup: +1');
 assert.match(t.run(sameCase),/Zero net across entered bins/);
 assert(t.isFictionalRun(differentCase));assert(t.isFictionalRun(sameCase));
});
