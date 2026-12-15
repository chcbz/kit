'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./free-subtitle-ms-rounding.js');
const [t]=KitPack,fixture=t.fields[0][2],head='start_us\tend_us';
test('the two independent historical pairs collapse but positive and invalid source rows differ',()=>{
 assert.equal(t.run({mode:'half-even',source:fixture}),t.expected);
 assert.equal(t.reviewCsv({mode:'half-even',source:fixture}),'source_line,issue_code\r\n2,rounding_collapses\r\n3,rounding_collapses\r\n5,source_equal\r\n');
 assert.match(t.reviewCsv({mode:'half-even',source:head+'\n\n840\t839'}),/3,source_reversed/);
});
test('explicit modes distinguish ties to even, ties up, and truncation',()=>{
 const source=head+'\n500\t501\n1500\t1501\n990\t1001';
 const csv=mode=>t.reviewCsv({mode,source});
 assert.doesNotMatch(csv('half-even'),/2,rounding_collapses/);
 assert.match(csv('half-even'),/3,rounding_collapses/);
 assert.match(csv('half-up'),/2,rounding_collapses/);
 assert.match(csv('floor'),/2,rounding_collapses/);
 assert.match(csv('half-up'),/4,rounding_collapses/);
 assert.doesNotMatch(csv('floor'),/4,rounding_collapses/);
 assert.throws(()=>csv(''),/rounding rule/);
});
test('rejects unit ambiguity and accepts BOM CRLF variants as examples',()=>{
 for(const row of ['0.001\t2','-1\t2','1,2','1\t2\ttext','1e3\t1200'])
   assert.throws(()=>t.validateTsvFile('source',head+'\n'+row),/integer microsecond/);
 assert.equal(t.isFictionalRun({source:'\uFEFF'+fixture.replaceAll('\n','\r\n')+'\r\n'}),true);
 assert.equal(t.isFictionalRun({source:fixture.replace('1400','1401')}),false);
});

test('one millisecond can collapse at two half-even endpoints',()=>{
 const source=require('node:fs').readFileSync(__dirname+'/../../public/caption-preflight/fictional-half-ms.tsv','utf8');
 assert(t.isFictionalRun({source}));
 assert(!t.isFictionalRun({source:source.replace('2500','2501')}));
 assert.match(t.run({source,mode:'half-even'}),/Line 3: .*same even millisecond/);
 assert.equal(t.reviewCsv({source,mode:'half-even'}),'source_line,issue_code\r\n3,rounding_collapses\r\n');
 for(const mode of ['floor','half-up'])assert.match(t.run({source,mode}),/findings: 0/);
});
