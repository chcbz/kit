'use strict';
const {test}=require('node:test'), a=require('node:assert/strict');
require('./free-csv-delivery-handoff.js');
const t=globalThis.KitPack.find(x=>x.id==='pdf-form-handoff-missing-comment-review');
const [before,after]=t.formCommentExamples, p={column:'Reading',comment:'Comments'};
const report=data=>t.reviewCsv({data,...p});
const head='data_record,first_line,last_line,issue\r\n';
test('example reports only an undocumented blank, not 0, 0017 or quoted notes',()=>{
  a.equal(t.run({data:before,...p}),t.expected);
  a.equal(report(before),head+'4,6,6,missing_comment\r\n');
  a.equal(report(after),head);
});
test('BOM, a quoted multiline whitespace value, and physical source positions',()=>{
  a.equal(report('\uFEFFReading,Comments\r\nN/A,\r\n" \r\n ",\r\n\r\n,\r\n,"Call, verify"'),head+'2,3,4,missing_comment\r\n3,6,6,missing_comment\r\n');
  a.ok(t.isFictionalRun({data:'\uFEFF'+before.replaceAll('\n','\r\n')+'\r\n'}));
});
test('ambiguous headers, wrong width, empty body, or malformed quotes cannot pass',()=>{
  for(const [s,m] of [['Reading,Comments,Reading\n1,,',/unique/],['Reading,Comments\n1',/width/],
    ['Reading,Comments\n\n',/data record/],['Reading,Comments\n,"unfinished',/not closed/]])
    a.throws(()=>report(s),m);
  a.throws(()=>t.run({data:before,column:'reading',comment:'Comments'}),/exactly/);
  a.throws(()=>t.run({data:before,column:'Reading',comment:'Reading'}),/different/);
});
test('CSV keeps all exceptions, without original data',()=>{
  const data='Secret,Reading,Comments\n'+Array.from({length:120},(_,i)=>'private-'+i+',,').join('\n');
  const out=t.run({data,...p});
  a.match(out,/Missing comments: 120/);
  a.doesNotMatch(out,/private-|Data record 101/);
  a.equal(report(data).split('\r\n').length,122);
  a.doesNotMatch(report(data),/private-|Secret|Reading/);
});
