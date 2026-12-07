'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./commerce.js');
const sku=KitPack.find(t=>t.id==='sku-case-collision');
test('distinguishes physical CRLF source lines from records and exports positions only',()=>{
 const csv='\uFEFFHandle,Description,Variant SKU\r\nfirst,"text\r\ncontinued",Private-001\r\n\r\nsecond,"has ""quotes""",Private-001\r\nthird,,PRIVATE-001\r\nimage,,\r\n';
 assert.match(sku.run({csv}),/data records 1, 2; source lines 2, 5/);
 assert.match(sku.run({csv}),/"PRIVATE-001" \[records 3; lines 6\]/);
 assert.match(sku.run({csv}),/Blank SKU data rows skipped: 1/);
 assert.equal(sku.reviewCsv({csv}),['data_record,source_start_line,issue','1,2,repeated_sku','1,2,ascii_case_variant','2,5,repeated_sku','2,5,ascii_case_variant','3,6,ascii_case_variant',''].join('\r\n'));
});
test('preserves leading zeros, data positions after blank lines, and invalid-column rejection',()=>{
 const csv='sku\n\n001\n01\n001';
 assert.match(sku.run({csv}),/"001" \(data records 1, 3; source lines 3, 5\)/);
 assert.doesNotMatch(sku.run({csv}),/"01"/);
 assert.throws(()=>sku.reviewCsv({csv:'Handle,Variant SKU\r\n\r\nitem'}),/data record 1 \(source line 3\)/);
});
test('case-only handoff reports two rows, distinct control reports none, both exclude copied fixtures',()=>{
 const {skuCaseConflict:flag,skuCaseDistinct:control}=sku.quickDemos;
 assert.equal(sku.run(flag),'Case variants: "LAMP-07" [records 1; lines 2] / "lamp-07" [records 2; lines 3]');
 assert.equal(sku.reviewCsv(flag),'data_record,source_start_line,issue\r\n1,2,ascii_case_variant\r\n2,3,ascii_case_variant\r\n');
 assert.equal(sku.run(control),'No repeated codes or ASCII case variants.');
 assert.equal(sku.reviewCsv(control),'data_record,source_start_line,issue\r\n');
 for(const {csv} of [flag,control])assert.equal(sku.isFictionalRun({csv:'\uFEFF'+csv.replace(/\n/g,'\r\n')+'\r\n'}),true);
 assert.equal(sku.isFictionalRun({csv:'SKU\nLAMP-07\nLAMP-07'}),false);
});
