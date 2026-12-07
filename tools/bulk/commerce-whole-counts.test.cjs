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
 assert.equal(bundle('00010.000','0002.00'),'Complete kits: 5\nLimiting: Lid');
 assert.equal(bundle('0.0','1'),'Complete kits: 0\nLimiting: Lid');
 assert.equal(bundle('1000000000.0','1'),'Complete kits: 1000000000\nLimiting: Lid');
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
