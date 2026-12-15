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
