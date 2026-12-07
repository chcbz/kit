'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
require('./free-unicode-handoff.js');
const [budget,fit]=['utf8-filename-component-budget-review','filename-title-fit-preserve-extension'].map(id=>globalThis.KitPack.find(t=>t.id===id));
const defaults=Object.fromEntries(fit.fields.map(([k,,v])=>[k,v]));
const run=(options={})=>fit.run({...defaults,...options});
test('EPUB preview distinguishes the two names and fitting restores the byte cap',()=>{
 assert.match(budget.run(budget.epubPreview),/Findings: 1\.\nLine 2, component 1: 257 bytes/);
 assert.equal(budget.reviewCsv(budget.epubPreview),'line,component,utf8_bytes,issue_code\r\n2,1,257,name_over_byte_limit\r\n');
 assert.equal(run(),fit.expected);
 assert.match(run({temporary:'.part'}),/Suggested filename: 248 bytes\. With reserve: 253 of 255 bytes/);
});
test('keep a compound extension and avoid splitting ZWJ or combining sequences',()=>{
 assert.match(run({title:'Xe\u0301👩‍💻Q',extension:'.tar.gz',limit:'12'}),/Suggested filename \(JSON string\): "Xé\.tar\.gz"/);
 assert.match(run({title:'Xe\u0301👩‍💻Q',extension:'.tar.gz',limit:'22'}),/Suggested filename: 22 bytes\. With reserve: 22 of 22 bytes/);
 assert.match(run({title:'AB',limit:'7'}),/Title shortened: no/);
});
test('refuse path syntax and a budget that cannot fit the first complete title cluster',()=>{
 assert.throws(()=>run({title:'a/b'}),/without paths/);
 assert.throws(()=>run({title:'👩‍💻A',limit:'10'}),/No usable title prefix/);
 assert.throws(()=>run({extension:'.foo/bar'}),/ASCII extension/);
 assert.throws(()=>run({temporary:'/.part'}),/ASCII suffix/);
 assert.throws(()=>run({limit:'0'}),/1 to 65,535/);
});
test('reopening the download does not manufacture an effective usage event',()=>{
 assert.equal(budget.isFictionalRun({...budget.epubPreview,paths:budget.epubPreview.paths.replace('\n','\r\n')+'\r\n'}),true);
 assert.equal(budget.isFictionalRun({...budget.epubPreview,limit:'254'}),false);
 assert.equal(fit.isFictionalRun({...defaults,temporary:'.part'}),true);
 assert.equal(fit.isFictionalRun({...defaults,title:'Actual title'}),false);
});
