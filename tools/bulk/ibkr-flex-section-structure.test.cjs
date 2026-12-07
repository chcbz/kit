'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-csv-delivery-handoff.js');
const tool=globalThis.KitPack.find(t=>t.id==='ibkr-flex-section-structure-review');
const old=globalThis.KitPack.find(t=>t.id==='csv-import-header-collision-review');
const sample=Object.fromEntries(tool.fields.map(([k,,v])=>[k,v]));
test('same name in different blocks is allowed; required fields are explicit',()=>{
 assert.equal(tool.run(sample),tool.expected);
 assert.match(tool.run({...sample,checklist:''}),/Findings: 0/);
 assert.match(old.run({data:'HEADER,STFU,Currency',delimiter:'comma'}),/first-record check does not validate later sections/);
 assert.equal(tool.isFictionalRun({data:sample.data.replaceAll('\n','\r\n')+'\r\n'}),true);
});
test('repeated section headers do not let a later block inherit the earlier shape',()=>{
 const data='HEADER,TRNT,ID,Cost\nDATA,TRNT,a,3\nHEADER,TRNT,ID\nDATA,TRNT,b,4';
 const report=tool.reviewCsv({data,checklist:'section,field\nTRNT,Cost'});
 assert.match(report,/\r\n3,3,3,,,2,requirement_missing\r\n4,4,3,,,,width_mismatch/);
});
test('quoted multline source positions, duplicates within a block and reporting without private fields',()=>{
 const data='HEADER,TRNT,PRIVATE_COLUMN,PRIVATE_COLUMN\r\nDATA,TRNT,"secret\r\ntext",amount,extra\r\nDATA,CORP,hidden';
 const report=tool.reviewCsv({data,checklist:'section,field\nSTFU,PRIVATE_WANTED'});
 assert.match(report,/\r\n1,1,1,4,3,,duplicate_header\r\n2,3,1,,,,width_mismatch\r\n4,4,,,,,without_header\r\n,,,,,2,section_missing/);
 assert.doesNotMatch(report,/PRIVATE|secret|hidden|TRNT|CORP|STFU/);
});
test('unknown record framing clears context; invalid, repeated and oversized checklist inputs fail closed',()=>{
 const data='HEADER,TRNT,ID\nBAD,TRNT,a\nDATA,TRNT,b';
 assert.match(tool.reviewCsv({data}),/unframed[\s\S]*without_header[\s\S]*empty_block/);
 assert.throws(()=>tool.run({data:'ordinary,header\n1,2'}),/No supported HEADER/);
 assert.throws(()=>tool.run({data,checklist:'section,field\nTRNT,ID\nTRNT,ID'}),/repeated requirement/);
 assert.throws(()=>tool.run({data:'HEADER,TRNT,ID\n'.repeat(201)}),/at most 200 header blocks/);
});
