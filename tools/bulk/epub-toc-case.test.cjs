const {test}=require('node:test'),assert=require('node:assert/strict');
require('./free-epub-package.js');
const tool=KitPack.find(t=>t.id==='epub-toc-fragment-target-review');
const make=code=>({capture:JSON.stringify({total:2,checked:1,whole:1,caseHints:[2],findings:[[2,code]]})});
test('a near match is still missing in reports and anonymized CSV',()=>{
 const data=make('missing_id');
 assert.match(tool.run(data),/Confirmed target problems: 1[\s\S]*case-only ASCII/);
 assert.equal(tool.reviewCsv(data),'toc_link,issue_code\r\n2,missing_id\r\n');
 assert.doesNotMatch(tool.run(make('duplicate_id')),/case-only/);
 assert.equal(tool.run({capture:tool.fields[0][2]}),tool.expected);
});
test('the same link points to zero, one or two exact IDs in the selected chapter',()=>{
 assert.match(tool.fixtureNav,/two.xhtml#section-b/);
 for(const [name,count] of Object.entries({stale:0,case:0,restored:1,duplicate:2}))
   assert.equal(tool.anchorVariants[name].split('id="section-b"').length-1,count);
 assert.match(tool.anchorVariants.case,/id="Section-B"/);
});

const coverage=KitPack.find(t=>t.id==='epub-toc-spine-coverage-review');
test('Case hints never turn missing expected destinations into accepted links',()=>{
 const capture=coverage.fields[0][2];
 const x={capture,expected:'\nEPUB/One.xhtml'};
 assert.match(coverage.run(x),/matched: 0 of 1[\s\S]*Expected line 2: .*ASCII letter case/);
 assert.equal(coverage.reviewCsv(x),'spine_entry,expected_line,issue_code\r\n2,,not_linked\r\n,2,not_declared\r\n');
 assert.doesNotMatch(coverage.run(x),/EPUB\/|\.xhtml/);
 assert.match(coverage.run({capture,expected:'EPUB/one.xhtml'}),/matched: 1 of 1/);
});
test('Case hints require one declared spelling, same fragment and an existing ZIP member',()=>{
 const report=(destinations,expected='EPUB/One.xhtml#part')=>coverage.run({expected,
  capture:JSON.stringify({states:['linked'],links:destinations.length,others:0,destinations})});
 const one=['EPUB/one.xhtml','part',true],hint=/ASCII letter case/;
 assert.match(report([one]),hint);
 assert.match(report([one],'epub/%4Fne.xhtml#part'),hint);
 for(const other of [[...one.slice(0,2),false],['EPUB/one.xhtml','Part',true],['EPUB/One.xhtml','part',false]])
  assert.doesNotMatch(report([other]),hint);
 assert.doesNotMatch(report([one,['EPUB/ONE.xhtml','part',true]]),hint);
 assert.doesNotMatch(report([one,['EPUB/One.xhtml','other',true]]),hint);
 assert.doesNotMatch(report([['EPUB/é.xhtml','part',true]],'EPUB/É.xhtml#part'),hint);
});

test('A possible document-top fallback does not suppress a missing ID',()=>{
 const args=n=>({capture:JSON.stringify({total:2,checked:1,whole:1,findings:[[2,'missing_id']],topFallbacks:n})});
 assert.match(tool.topNav,/two.xhtml#top/);
 assert.match(tool.run(args(1)),/Missing #top IDs.*: 1/);
 assert.doesNotMatch(tool.run(args(0)),/Missing #top IDs/);
 assert.equal(tool.reviewCsv(args(1)),'toc_link,issue_code\r\n2,missing_id\r\n');
 for(const v of [-1,0.5,2,3,'1',null])assert.throws(()=>tool.run(args(v)),/fallback count/);
});
