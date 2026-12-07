'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
require('./commerce.js');
const tool=globalThis.KitPack.find(t=>t.id==='order-packaging-materials');
const fixture=(...rows)=>({csv:['pack_type,orders,supply,per_order',...rows].join('\n')});
const header='\uFEFF"supply","pieces_needed","contributing_data_rows","picked_pieces","notes"\r\n';
test('packing pick list combines exact labels only and preserves contributing data rows',()=>{
 const data=fixture('gift,5,tissue,2','plain,7,tissue,1.0','gift,5,ribbon,1','plain,7,sticker,0','plain,1,Tissue,1');
 assert.equal(tool.run(data),'"tissue": 17 pieces\n"ribbon": 5 pieces\n"Tissue": 1 pieces');
 assert.equal(tool.reviewCsv(data),header+'"tissue","17","1; 2","",""\r\n"ribbon","5","3","",""\r\n"Tissue","1","5","",""\r\n');
});
test('packing rejects forged output lines, rounded fractions and unsafe totals in both formats',()=>{
 for(const run of [tool.run,tool.reviewCsv]){
  assert.throws(()=>run(fixture('gift,5,tissue,2','plain,1,"box\nribbon: 999 pieces",1')),/Supply at data row 2 must be on one line/);
  assert.throws(()=>run(fixture('plain,1.00000000000000001,box,1')),/Orders at data row 1.*whole number/);
  assert.throws(()=>run(fixture('plain,1000000000,box,1000000000')),/too large at data row 1/);
 }
});
test('zero-only plans export headers and formula-like names are neutralized in CSV',()=>{
 assert.equal(tool.run(fixture('plain,0,tissue,2')),'No supplies needed.');
 assert.equal(tool.reviewCsv(fixture('plain,0,tissue,2')),header);
 assert.equal(tool.reviewCsv(fixture('plain,1,=1+1,1')),header+'"\'=1+1","1","1","",""\r\n');
});
