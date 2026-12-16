'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
require('./exp-commerce.js');
const t=KitPack.find(x=>x.id==='packaging-label-listing-log-review');
const fixture=path.join(__dirname,'../../public/collections/commerce/packaging-label-listing-review-example.csv');
const demo=t.fields[0][2], head=demo.split('\n')[0];
test('public worksheet is the fictional sample and preserves both hold reasons',()=>{
 const source=fs.readFileSync(fixture,'utf8');
 assert.equal(t.normalizeExample('source',source),demo);
 assert.equal(t.run({source}),t.expected);
 assert.equal(t.reviewCsv({source}),'line,first_line,issue\r\n3,,hold_unreadable\r\n4,,hold_no_label_value\r\n');
});
test('hold is not approval, and no SKU or transcribed values are exported',()=>{
 const source=head+'\r\n0001,private_field,photo-A,30 mL,50 mL,HOLD_UNREADABLE,30 mL,"secret\r\nnote"\r\n'+
 '0001,private_field,,30 mL,50 mL,MATCH,,\r\n00001,private_field,photo-C,30 mL,30 mL,EDIT,03 mL,';
 const csv=t.reviewCsv({source});
 assert.match(csv,/2,,hold_unreadable\r\n2,,hold_has_transcription\r\n2,,hold_has_proposed_text\r\n/);
 assert.match(csv,/4,2,duplicate_sku_field\r\n4,,missing_evidence_reference\r\n4,,match_values_differ/);
 assert.match(csv,/5,,edit_no_literal_difference\r\n5,,edit_proposal_not_label/);
 assert.doesNotMatch(csv+t.run({source}),/0001|private_field|photo-|30 mL|50 mL|secret/);
});
test('rejects malformed header, row and status; an empty template is not a pass',()=>{
 assert.throws(()=>t.run({source:head}),/at least one/);
 assert.throws(()=>t.run({source:'sku,field\nc,d'}),/eight-column/);
 assert.throws(()=>t.run({source:head+'\n12,x,ref,net,net,DONE,,'}),/HOLD_NO_LABEL_VALUE/);
 assert.throws(()=>t.run({source:head+'\n12,x,ref,net,net,MATCH,'}),/eight fields/);
 assert.throws(()=>t.run({source:head+'\n12,x,ref,"unclosed'}),/malformed quoted/);
});

test('locate an invisible difference without exporting either value',()=>{
 const {nonbreakingSpace,plainSpace}=t.quickDemos;
 for(const input of [nonbreakingSpace,plainSpace])assert.equal(t.isFictionalRun(input),true);
 assert.match(t.run(nonbreakingSpace),/code point 3 \(label: space; listing: no-break space\)/);
 assert.match(t.run(plainSpace),/Rows to review: 0/);
 assert.equal(t.reviewCsv(nonbreakingSpace),'line,first_line,issue\r\n2,,match_values_differ\r\n');
 const source=head+'\nprivate,key,photo,🍐 A,X,EDIT,🍐\u202fA,\nprivate,key2,ref,long,lon,MATCH,,';
 assert.match(t.run({source}),/code point 2 \(label: space; proposed: narrow no-break space\)/);
 assert.match(t.run({source}),/code point 4 \(label: other character; listing: end of text\)/);
 assert.doesNotMatch(t.run({source})+t.reviewCsv({source}),/private|🍐|long/);
});
