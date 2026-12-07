'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./free-zip-handoff.js');
const tool=globalThis.KitPack.find(t=>t.id==='scorm-zip-relative-asset-readback');
const fixture=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
test('the example distinguishes missing, exact and case-only',()=>{
 assert.equal(tool.run(fixture),tool.expected);
 assert.equal(tool.reviewCsv(fixture),'reference_line,result\r\n1,exact\r\n2,case_only\r\n3,missing\r\n');
 assert.equal(tool.isFictionalRun(fixture),true);
});
test('literal dot segments and UTF-8 URI references are resolved without fetching',()=>{
 const document='lesson/deep/a.html';
 const entries=[document,'lesson/assets/音 乐.js','lesson/t.js','lesson/t.js'].join('\n');
 const refs=['../assets/%E9%9F%B3%20%E4%B9%90.js?cache=1#fragment','','../t.js','../../outside.css',
  '../../../escape.css','/shared.css','//cdn.test/script.js','https://cdn.test/script.js','../a%2Fb.css',
  '../%2e%2e/outside.css','./x//y.css','../%FF.js','#fragment'].join('\n');
 assert.equal(tool.reviewCsv({document,entries,refs}),[
  'reference_line,result','1,exact','3,duplicate','4,missing','5,outside_archive','6,server_root_unknown',
  '7,external_or_scheme','8,external_or_scheme','9,unsupported_reference','10,unsupported_reference',
  '11,unsupported_reference','12,unsupported_reference','13,unsupported_reference','',
 ].join('\r\n'));
 assert.doesNotMatch(tool.reviewCsv({document,entries,refs}),/lesson|cdn|escape|%|音/);
});
test('a missing or ambiguous document cannot establish relative scope',()=>{
 assert.throws(()=>tool.run({...fixture,document:'lesson/missing.html'}),/match exactly one ZIP entry/);
 assert.throws(()=>tool.run({...fixture,entries:fixture.entries+'\n'+fixture.document}),/match exactly one ZIP entry/);
 assert.throws(()=>tool.run({...fixture,document:'../lesson/index.html'}),/archive-relative HTML filename/);
 assert.deepEqual(tool.fixtureFieldsToClear('actual/start.html',fixture.document,fixture.refs),['document','refs']);
 assert.deepEqual(tool.fixtureFieldsToClear('actual/start.html','actual/start.html','theme.css'),[]);
});
test('private W64 handoff: four references point to the same missing archive entry',()=>{
 const documents=['lesson/a.html','lesson/b.html','lesson/deep/c.html','lesson/deep/d.html'];
 const entries=['imsmanifest.xml',...documents,'spare/widgets.js'].join('\n');
 for(const [i,document] of documents.entries()){
  const refs=(i<2?'../':'../../')+'libs/widgets.js';
  assert.match(tool.run({entries,document,refs}),/Line 1 \(libs\/widgets\.js\): no exact or case-only ZIP entry\./);
  assert.equal(tool.reviewCsv({entries,document,refs}),'reference_line,result\r\n1,missing\r\n');
  assert.equal(tool.reviewCsv({entries:entries+'\nlibs/widgets.js',document,refs}),'reference_line,result\r\n1,exact\r\n');
 }
});
