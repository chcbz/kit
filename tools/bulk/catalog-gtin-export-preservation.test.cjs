'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
require('./commerce.js');
const t=KitPack.find(x=>x.id==='catalog-gtin-export-preservation-review');
const sample=Object.fromEntries(t.fields.map(([key,,value])=>[key,value]));
test('reordered exports distinguish truncation, blank values, numeric text, and missing column',()=>{
  assert.equal(t.run(sample),t.expected);
  assert.match(t.run({...sample,exported:t.repairedExport}),/pairs with both barcode columns: 4\.\nFindings: 0\./);
  assert.equal(t.reviewCsv({...sample,exported:t.missingColumnExport}),'source_line,export_line,issue_code\r\n,1,export_column_missing\r\n');
  assert.ok(t.isFictionalRun({...sample,exported:t.repairedExport.replace(/\n/g,'\r\n')+'\r\n'}));
});
test('joins exact SKU text only, skips duplicated groups and keeps multiline physical positions',()=>{
  const source='sku,gtin,name\r\n\r\nSecret001,00123456,"private\nname"\r\nSecret002,00123456,x\r\nSecret002,,x\r\nsecret003,,x';
  const exported='SKU,Barcode\nSecret001,123456\nSecret002,1.23456e5\nSECRET003,999';
  const report=t.reviewCsv({source,exported});
  assert.equal(report,'source_line,export_line,issue_code\r\n3,2,leading_zero_loss\r\n5,3,source_sku_repeated\r\n6,3,source_sku_repeated\r\n7,,export_row_missing\r\n,4,source_row_missing\r\n');
  assert.doesNotMatch(t.run({source,exported})+report,/secret|private|123456/i);
});
test('refuses ambiguous headers and malformed rows, never treats a source without GTIN as valid',()=>{
  assert.throws(()=>t.validateCsvFile('exported','SKU,Variant SKU,GTIN\nx,y,z'),/exactly one SKU/);
  assert.throws(()=>t.validateCsvFile('source','sku,title\nx,y'),/exactly one GTIN/);
  assert.throws(()=>t.validateCsvFile('exported','SKU,Barcode\nx'),/column count mismatch at line 2/);
  assert.throws(()=>t.validateCsvFile('exported','SKU,Barcode\n x,y'),/invalid SKU whitespace/);
});
