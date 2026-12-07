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
