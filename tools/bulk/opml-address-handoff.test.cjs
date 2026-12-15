'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-delivery.js');
const tool=KitPack.find(t=>t.id==='podcast-opml-feed-url-preflight');
const header='outline_position,issue\r\n';
test('published OPML controls export findings only and do not count as real use',()=>{
  const {opmlBroken,opmlCorrected}=tool.quickDemos;
  assert.equal(tool.run(opmlBroken),tool.expected);
  assert.equal(tool.reviewCsv(opmlBroken),header+'outline 1.2,blank\r\noutline 1.3,missing\r\noutline 2,invalid\r\n');
  assert.match(tool.run(opmlCorrected),/^Feed outlines checked: 4\. Address findings: 0\./);
  assert.equal(tool.reviewCsv(opmlCorrected),header);
  assert.equal(tool.isFictionalRun(opmlBroken),true);
  assert.equal(tool.isFictionalRun(opmlCorrected),true);
});
test('OPML CSV keeps all distinct positions as text, even beyond the screen cap',()=>{
  const rows=Array.from({length:101},(_,i)=>'1.'+(i+1)+'\tmissing').join('\r\n');
  assert.match(tool.run({rows}),/Showing the first 100 findings/);
  const csv=tool.reviewCsv({rows});
  assert.match(csv,/\r\noutline 1\.1,missing\r\n/);
  assert.match(csv,/\r\noutline 1\.10,missing\r\n/);
  assert.match(csv,/\r\noutline 1\.101,missing\r\n$/);
  assert.throws(()=>tool.reviewCsv({rows:'1\t=malicious'}),/unique position and status/);
});

test('plain HTTP is a compatibility warning, not an invalid address',()=>{
  const {opmlHttp}=tool.quickDemos;
  assert.equal(tool.isFictionalRun(opmlHttp),true);
  assert.match(tool.run(opmlHttp),/Address findings: 1\.\nSeparate HTTP compatibility warnings: 1\./);
  assert.equal(tool.reviewCsv(opmlHttp),header+'outline 1.2,http\r\noutline 2,blank\r\n');
  const rows=Array.from({length:103},(_,i)=>(i+1)+'\thttp').join('\n');
  assert.match(tool.run({rows}),/Address findings: 0\.\nSeparate HTTP compatibility warnings: 103\./);
  assert.match(tool.reviewCsv({rows}),/outline 103,http\r\n$/);
});

test('zero extracted feeds is not a checked feed with zero findings',()=>{
 const empty={rows:'-'},one={rows:'1\tready'};
 assert.match(tool.run(empty),/checked: 0[\s\S]*No feed outlines detected/);
 assert.equal(tool.reviewCsv(empty),header+',no_feed_outlines\r\n');
 assert.match(tool.run(one),/checked: 1\. Address findings: 0/);
 assert.equal(tool.reviewCsv(one),header);
 assert(tool.isFictionalRun(empty));
 assert(!tool.isFictionalRun(one));
});

test('feed descendants have an independent nesting warning; folders do not',()=>{
 const nested={rows:'1\tready\n1.1\tready'};
 assert.match(tool.run(nested),/Address findings: 0\.[\s\S]*Separate nesting warnings: 1\.[\s\S]*positions: 1\.1\./);
 assert.equal(tool.reviewCsv(nested),header+'outline 1.1,nested_under_feed\r\n');
 for(const rows of ['1\tready\n2\tready','1.1\tready\n1.2\tready','1\tready\n10.1\tready'])
  assert.equal(tool.reviewCsv({rows}),header);
 assert.equal(tool.reviewCsv({rows:'1\tblank\n1.1\tready'}),header+'outline 1,blank\r\n');
 assert.equal(tool.reviewCsv({rows:'1.1.2\thttp\n1\tready'}),header+'outline 1.1.2,http\r\noutline 1.1.2,nested_under_feed\r\n');
 assert.equal((tool.reviewCsv({rows:'1\tready\n1.1\tready\n1.1.1\tready'}).match(/nested_under_feed/g)||[]).length,2);
 assert.throws(()=>tool.run({rows:'1\tnested_under_feed'}),/unique position/);
});
