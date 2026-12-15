'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-epub-package.js');
const tool=KitPack.find(t=>t.id==='epub-opf-manifest-zip-member-review');
const fixture={capture:tool.fields[0][2]},head='manifest_item_position,issue_code\r\n';
const input=codes=>({capture:JSON.stringify({codes})});
test('resolve one href against the OPF, without fetching or folding case',()=>{
 const names=new Set(['EPUB/Text/page.xhtml','Images/figure one.png','Images/100% #.png']);
 const code=(href,base=false)=>tool.manifestMemberCode('EPUB/package.opf',href,base,n=>names.has(n));
 for(const href of ['./Text/page.xhtml','../Images/figure%20one.png','../Images/100%25%20%23.png'])assert.equal(code(href),'');
 assert.equal(code('text/page.xhtml'),'missing_member');
 assert.equal(code('./Text/page.xhtml',true),'unchecked_base');
 assert.equal(code(null),'absent_href');
 for(const href of ['https://example.com/a','//example.com/a','/a','a#frag','a?query','../../a','%2e%2e/a','a/%2fetc','a/%00','%zz'])
  assert.equal(code(href),'unchecked_href',href);
});
test('reports positions only and does not mistake skipped refs for absent resources',()=>{
 assert.equal(tool.run(fixture),tool.expected);
 assert.equal(tool.reviewCsv(fixture),head+'3,missing_member\r\n4,unchecked_href\r\n');
 assert.equal(tool.isFictionalRun(fixture),true);
 assert.equal(tool.isFictionalRun(input(['missing_member'])),false);
 const many=input(Array(82).fill('unchecked_base'));
 assert.match(tool.run(many),/Showing the first 60 findings/);
 assert.doesNotMatch(tool.run(many),/Item 82:/);
 assert.ok(tool.reviewCsv(many).endsWith('82,unchecked_base\r\n'));
 for(const invalid of [['=1+1'],['toString'],[],Array(5001).fill('')])assert.throws(()=>tool.reviewCsv(input(invalid)));
});

test('case hints never satisfy exact OPF paths and stay private in reports',()=>{
 const names=new Set(['Images/figure one.png','IMAGES/figure one.png','Images/Ä.png']);
 const folded=new Set(['images/figure one.png','images/Ä.png']);
 const code=href=>tool.manifestMemberCode('EPUB/package.opf',href,false,n=>names.has(n),folded);
 assert.equal(code('../Images/figure%20one.png'),'');
 assert.equal(code('../images/figure%20One.png'),'case_mismatch');
 assert.equal(code('../Images/ä.png'),'missing_member');
 assert.equal(code('https://example.org/x'),'unchecked_href');
 const data=input(['','case_mismatch','missing_member']);
 assert.match(tool.run(data),/ZIP name matches: 1; missing ZIP members: 2 .*including 1 with ASCII case variants/);
 assert.equal(tool.reviewCsv(data),head+'2,case_mismatch\r\n3,missing_member\r\n');
});
