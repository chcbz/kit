'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('./commerce.js');
const tool=id=>KitPack.find(x=>x.id===id);
const bundle=(available,perKit)=>tool('bundle-build-capacity').run({csv:`component,available,per_kit\nLid,${available},${perKit}`});

test('bundle capacity rejects fractional source text even if Number rounds to an integer',()=>{
 for(const fractional of ['1.0000000000000001','0.999999999999999999','999999999.9999999999','1000000000.00000000001']){
  assert.throws(()=>bundle('10',fractional),/Per kit must be a whole number ≥ 1/);
  assert.throws(()=>bundle(fractional,'1'),/Available must be a whole number ≥ 0/);
 }
 assert.throws(()=>bundle('10','0'),/Per kit must be a whole number ≥ 1/);
 assert.throws(()=>bundle('1000000001','1'),/1 billion input limit/);
 assert.equal(bundle('00010.000','0002.00'),'Complete kits: 5\nLimiting: Lid\nNext kit: add 2 at row 1');
 assert.equal(bundle('0.0','1'),'Complete kits: 0\nLimiting: Lid\nNext kit: add 1 at row 1');
 assert.equal(bundle('1000000000.0','1'),'Complete kits: 1000000000\nLimiting: Lid\nNext kit: add 1 at row 1');
});

test('other commerce counts reject precision-hidden fractions while preserving zero decimal padding',()=>{
 const stock=tool('inventory-available-units');
 const header=stock.inputCsvHeader;
 assert.equal(stock.run({csv:`${header}\nX,10.0,2.00,1.0`}), 'X: available 7');
 assert.throws(()=>stock.run({csv:`${header}\nX,10,1.999999999999999999,1`}),/Reserved must be a whole number/);
 const returns=tool('returns-disposition');
 assert.equal(returns.run({csv:'sku,disposition,units\nX,restock,2.000'}),'restock: 2\nrepair: 0\ndiscard: 0');
 assert.throws(()=>returns.run({csv:'sku,disposition,units\nX,restock,2.0000000000000001'}),/Units must be a whole number/);
});

test('possible repeated inspections stay in totals and identify only data row positions',()=>{
 const t=tool('returns-disposition');
 const input={csv:t.inputCsvHeader+'\r\n"private,one",repair,2\r\n\r\n"private,one",repair,2.0\r\n"PRIVATE,one",repair,2\r\n"private,one ",repair,2\r\n"private,one", repair ,02\r\n"private,one",discard,2'};
 assert.match(t.run(input),/repair: 10\ndiscard: 2\nPossible repeated rows: 2/);
 assert.doesNotMatch(t.run(input),/private/i);
 assert.equal(t.reviewCsv(input),'first_data_row,repeated_data_row\r\n1,2\r\n1,5\r\n');
 const large={csv:t.inputCsvHeader+'\n'+'A,repair,2\n'.repeat(2000)};
 assert.match(t.run(large),/repair: 4000[\s\S]*Download the CSV/);
 assert.equal(t.reviewCsv(large).trim().split('\n').length,2000);
 assert.throws(()=>t.reviewCsv({csv:large.csv+'A,repair,2'}),/2,000/);
 for(const demo of Object.values(t.quickDemos))assert(t.isFictionalRun({csv:'\ufeff'+demo.csv.replaceAll('\n','\r\n')+'\r\n'}));
});
test('an unmatched SKU cannot establish barcode preservation',()=>{
 const t=tool('catalog-gtin-export-preservation-review');
 const {skuCaseShift,skuCaseSame}=t.quickDemos;
 assert.match(t.run(skuCaseShift),/columns: 0\.\nFindings: 2\./);
 assert.match(t.run(skuCaseSame),/columns: 1\.\nFindings: 0\./);
 assert(t.isFictionalRun(skuCaseShift)&&t.isFictionalRun(skuCaseSame));
 assert.doesNotMatch(t.reviewCsv(skuCaseShift),/A-1|00123456/i);
});

test('next kit requires all shortages; CSV contains positions and quantities only',()=>{
 const t=tool('bundle-build-capacity'), head='data_row,units_left,units_to_add\r\n';
 const data=csv=>({csv:t.inputCsvHeader+'\n'+csv});
 const x=data('"=private,soap",17,2\n\nPouch,8,1\nRibbon,29,3');
 assert.equal(t.reviewCsv(x),head+'1,1,1\r\n2,0,1\r\n');
 assert.match(t.run(x),/Next kit: add 1 at row 1; add 1 at row 2$/);
 assert.equal(t.reviewCsv(data('Soap,21,2\nPouch,8,1')),head+'2,0,1\r\n');
 assert.equal(t.reviewCsv(data('A,0,1000000000\nB,3,5')),head+'1,0,1000000000\r\n2,3,2\r\n');
 assert.throws(()=>t.reviewCsv(data('A,1,2\nA,2,3')),/Duplicate component/);
 assert.throws(()=>t.reviewCsv(data('A,2,1.0000000000000001')),/whole number/);
});
