'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./commerce.js');
const t=globalThis.KitPack.find(x=>x.id==='catalog-price-direction');
const check=rows=>t.run({csv:'sku,price,compare_at\n'+rows});
test('blank comparison prices are not a passed test',()=>{
  assert.equal(check('A,10,\nB,0,'),'Compared 0 of 2 rows; blank comparison prices skipped: 2.\nNo rows compared: all comparison prices are blank.');
  assert.match(check('A,10,25\nB,0,'),/Compared 1 of 2 rows/);
  assert.equal(check('A,10,25'),'Compared 1 of 1 rows; blank comparison prices skipped: 0.\nNo price inversions in the compared rows.');
});
test('zero and equal comparison values are flagged; invalid prices still fail',()=>{
  assert.match(check('A,1,0\nB,10,10'),/^Compared 2 of 2 rows; blank comparison prices skipped: 0\.\nData row 1 · A: comparison price is not higher\nData row 2 · B: comparison price is not higher$/);
  assert.throws(()=>check('A,invalid,'),/Price/);
  assert.throws(()=>check('A,10,not-a-price'),/Comparison price/);
});
test('mixed findings retain coverage and source rows with repeated identifiers',()=>{
  assert.equal(check('001,10,9\n001,5,\n001,1,2'),'Compared 2 of 3 rows; blank comparison prices skipped: 1.\nData row 1 · 001: comparison price is not higher');
  assert.throws(()=>check('"A\nB",10,20'),/SKU at data row 1 must be on one line/);
  assert.throws(()=>check('A,1,2\nB,2,other'),/Comparison price at data row 2/);
});
