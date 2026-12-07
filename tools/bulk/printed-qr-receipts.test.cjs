'use strict';
const {test}=require('node:test'), A=require('node:assert/strict');
require('./free-printed-qr-receipts');
const [tool]=globalThis.KitPack;
const fixtures=Object.fromEntries(tool.fields.map(([k,,v])=>[k,v]));
const input=(printed,receipts)=>({printed:'printed_url\tapproved_final_url\n'+printed.join('\n'),
 receipts:'tested_url\tobserved_final_url\tfinal_status\n'+receipts.join('\n')});
test('fictional pair distinguishes coverage, wrong target, failed status and multiple receipts',()=>{
 A.equal(tool.run(fixtures),tool.expected);
 A.equal(tool.reviewCsv(fixtures),
  'inventory_line,receipt_line,receipt_count,issue\r\n3,,0,NO_RECEIPT\r\n4,3,1,DIFFERENT_FINAL_URL\r\n5,4,1,NON_200\r\n6,5,2,MULTIPLE_RECEIPTS\r\n,7,1,OUTSIDE_INVENTORY\r\n');
});
test('query order and escaping remain literal; a similar source is not evidence',()=>{
 const x=input(['https://a.invalid/x?k=%2f&a=b\thttps://b.invalid/d'],
  ['https://a.invalid/x?a=b&k=%2F\thttps://b.invalid/d\t200']);
 A.match(tool.run(x),/Matching saved observations: 0/);
 A.match(tool.reviewCsv(x),/NO_RECEIPT[\s\S]*OUTSIDE_INVENTORY/);
});
test('no URLs or spreadsheet formulas can enter the findings CSV',()=>{
 const x=input(['https://private.invalid/test\thttps://a.invalid/?q=+1'],['https://private.invalid/test\t\t502']);
 A.match(tool.reviewCsv(x),/2,2,1,NON_200/);
 A.doesNotMatch(tool.reviewCsv(x),/https|invalid|\+/);
});
test('header-only receipt is supported; malformed URLs and missing final URL with 200 are rejected',()=>{
 const x=input(['https://a.invalid/\thttps://b.invalid/'],[]);
 A.match(tool.run(x),/NO saved receipt/i);
 for(const url of ['https://n:p@x.invalid/','https://x.invalid/#top','https:///x.invalid/','https://x.invalid/?x=%0','/relative']){
  A.throws(()=>tool.run(input([url+'\thttps://b.invalid/'],[])),/line 2/);
 }
 A.throws(()=>tool.run(input(['https://a.invalid/\thttps://b.invalid/'],['https://a.invalid/\t\t200'])),/Receipts line 2/);
});
test('BOM and CRLF normalize for fictional file reselection but distinct files do not',()=>{
 A.equal(tool.isFictionalRun({printed:'\uFEFF'+fixtures.printed.replaceAll('\n','\r\n')+'\r\n'}),true);
 const x=input(['https://a.invalid/\thttps://b.invalid/'],[]);
 A.equal(tool.isFictionalRun(x),false);
});
