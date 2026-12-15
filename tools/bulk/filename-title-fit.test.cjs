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
test('whole title can fit while transfer suffix forces truncation before the next character',()=>{
 const {transfer,direct}=fit.quickDemos;
 assert.match(run(transfer),/"A.txt"[\s\S]*Original with reserve: 14 bytes. Over limit by: 2 bytes.[\s\S]*Minimum limit to include it: 13 bytes/);
 assert.match(run(direct),/"A界B.txt"[\s\S]*Title shortened: no/);
 for(const sample of Object.values(fit.quickDemos))assert(fit.isFictionalRun(sample));
});
test('shortened EPUB title may overwrite another title, while a lead identifier can distinguish them',()=>{
 const {occupied}=fit.quickDemos;
 assert.match(run(occupied),/Final exact match on line\(s\): 1\./);
 assert.match(run({...occupied,title:'B'+occupied.title.slice(1)}),/Final: no exact or NFC match/);
});
test('report only positions, distinguish temporary, exact, NFC and case variants',()=>{
 const output=run({title:'é',temporary:'.part',existing:'private.epub\r\n\r\ne\u0301.epub\nÉ.epub\né.epub.part\né.epub'});
 assert.match(output,/Final NFC-only match on line\(s\): 3\./);
 assert.match(output,/Final exact match on line\(s\): 6\./);
 assert.match(output,/Temporary exact match on line\(s\): 5\./);
 assert.doesNotMatch(output,/private/);
 assert.throws(()=>run({existing:'dir/file'}),/plain filenames/);
 assert.throws(()=>run({existing:'a\n'.repeat(1001)}),/1,000/);
 assert.match(run({existing:'a\n'.repeat(1000)}),/no exact/);
});
test('reserve a growing numeric suffix before the extension independently of the transfer suffix',()=>{
 const {ninth,tenth}=fit.quickDemos;
 for(const [sample,count,bytes] of [[ninth,79,255],[tenth,78,253]]){
  const out=run(sample);
  assert.equal(JSON.parse(out.split('\n')[0].split(': ')[1]),'abcdefghijk_'+'界'.repeat(count)+sample.counter+'.jpg');
  assert(out.includes('Suggested filename: '+bytes+' bytes.'));
 }
 const out=run({title:'X',counter:'-10',extension:'.tar.gz',temporary:'.part',existing:'X-10.tar.gz.part'});
 assert.match(out,/"X-10.tar.gz"/);assert.match(out,/Temporary exact match/);
 assert.throws(()=>run({counter:'../'}),/hyphen/);
});
