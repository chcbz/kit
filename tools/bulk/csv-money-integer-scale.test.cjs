'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./free-csv-delivery-handoff.js');
const tool=KitPack.find(t=>t.id==='csv-money-integer-scale-readback');
test('money readback separates exact thousand-fold magnitude and sign changes without changing old codes',()=>{
 const data=tool.scaleSignFixture;
 assert.match(tool.run({data}),/Matched: 1\. Different: 3\. Not checked: 0\./);
 assert.match(tool.run({data}),/1000× expected, with the opposite sign/);
 assert.match(tool.run({data}),/1\/1000 of expected, with the same sign/);
 assert.match(tool.reviewCsv({data}),/2,2,2,mismatch,factor_1000_high_opposite_sign\r\n3,3,3,mismatch,factor_1000_low\r\n4,4,4,mismatch,opposite_sign\r\n$/);
 assert.ok(tool.isFictionalRun({data:data.replaceAll('\n','\r\n')+'\r\n'}));
 assert.doesNotMatch(tool.reviewCsv({data}),/1250000/);
});
const head='decimal_places,source_amount,observed_integer', input=(...rows)=>({data:[head,...rows].join('\n')});
test('worked CSV distinguishes amount scale, sign, and exact representation',()=>{
 const data=tool.fields[0][2];
 assert.equal(tool.run({data}),tool.expected);
 assert.equal(tool.isFictionalRun({data:'\ufeff'+data.replaceAll('\n','\r\n')+'\r\n'}),true);
 assert.equal(tool.reviewCsv({data}),[
  'record,start_line,end_line,status,issue','2,2,2,mismatch,factor_100_high',
  '4,4,4,mismatch,opposite_sign','5,5,5,unchecked,source_precision','',
 ].join('\r\n'));
});
test('keeps exact large integers, rejects malformed cells, accepts trailing zeroes',()=>{
 const d=input('2,-90071992547409.93,-9007199254740993','3,1.10000,1100','0,-0.00,0',
  '6,0.000001,+1','0,5e2,500','9,1,1000000000','2,2.51,2.51','2,"1,000.51",100051','2,1');
 assert.match(tool.run(d),/^Rows: 9\. Matched: 4\. Different: 0\. Not checked: 5\./);
 assert.doesNotMatch(tool.reviewCsv(d),/900719|100051/);
 assert.throws(()=>tool.run({data:'amount,currency\n1,USD'}),/three headings/);
 assert.throws(()=>tool.run(input('2,"10,100')),/not closed/);
 assert.throws(()=>tool.run(input()),/at least one amount/);
});
test('fixed-dot eight-place amounts remain exact without accepting a localized decimal or rounding',()=>{
 const data=tool.eightPlaceFixture;
 assert.match(tool.run({data}),/Matched: 1\. Different: 0\. Not checked: 2/);
 assert.equal(tool.reviewCsv({data}),'record,start_line,end_line,status,issue\r\n3,3,3,unchecked,invalid_amount\r\n4,4,4,unchecked,source_precision\r\n');
 assert.equal(tool.isFictionalRun({data:'\ufeff'+data.replaceAll('\n','\r\n')+'\r\n'}),true);
 const digits='9'.repeat(32),fraction='00000001';
 assert.match(tool.run(input('8,-'+digits+'.'+fraction+',-'+digits+fraction,'7,0.0000001,1')),/Matched: 2\. Different: 0\. Not checked: 0/);
});
test('skips blank records and treats negative scaling and combined errors independently',()=>{
 const d=input('', '2,"-10.00",-100','0,500,5000','0,100,1','0,1,-100',
  '0,"5\n00",500');
 assert.equal(tool.reviewCsv(d),[
  'record,start_line,end_line,status,issue','3,3,3,mismatch,factor_10_low','4,4,4,mismatch,factor_10_high',
  '5,5,5,mismatch,factor_100_low','6,6,6,mismatch,factor_100_high_opposite_sign','7,7,8,unchecked,invalid_amount','',
 ].join('\r\n'));
});
test('clipboard TSV and semicolon CSV with decimal comma agree with the standard example',()=>{
 const original=tool.reviewCsv({data:tool.fields[0][2]});
 for(const input of [{data:tool.tabFixture,separator:'tab'},{data:tool.localeFixture,separator:'semicolon',decimal:'comma'}]){
  assert.equal(tool.isFictionalRun(input),true);
  assert.equal(tool.reviewCsv(input),original);
 }
 assert.throws(()=>tool.run({data:tool.localeFixture,decimal:'comma'}),/selected field separator/);
 assert.match(tool.run({data:tool.localeFixture,separator:'semicolon'}),/Not checked: 4/);
 assert.match(tool.run({...input('2,"1,23",123'),decimal:'comma'}),/Matched: 1/);
 assert.match(tool.run({...input('2,"1 234,56",123456'),decimal:'comma'}),/Not checked: 1/);
});
test('distinguishes blank evidence, malformed text and a matched zero',()=>{
 const data=tool.missingFixture;
 assert.match(tool.run({data}),/^Rows: 6\. Matched: 1\. Different: 0\. Not checked: 5\./);
 assert.equal(tool.reviewCsv({data}),[
  'record,start_line,end_line,status,issue','3,3,3,unchecked,missing_observed_integer',
  '4,4,4,unchecked,missing_source_amount','5,5,5,unchecked,invalid_amount',
  '6,6,6,unchecked,missing_both_amounts','7,7,7,unchecked,missing_scale','',
 ].join('\r\n'));
 assert.equal(tool.isFictionalRun({data:data.replaceAll('\n','\r\n')+'\r\n'}),true);
 assert.match(tool.reviewCsv(input('2," ",0','2,0','0,1,0')),/missing_source_amount\r\n.*invalid_width\r\n.*mismatch,different/);
});
