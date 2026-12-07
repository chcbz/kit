'use strict';
const test=require('node:test'),a=require('node:assert/strict');
require('./free-srt-page-boundary.js');
const [tool]=globalThis.KitPack,fixture=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
test('reset identifies all three independent boundary signals',()=>{
  a.equal(tool.run(fixture),tool.expected);
  a.equal(tool.reviewCsv(fixture),'earlier_timing_line,following_timing_line,issue\r\n2,2,start_did_not_advance\r\n2,2,cross_page_overlap\r\n2,2,number_not_consecutive\r\n');
});
test('shared timeline handles touching, a gap, BOM and CRLF',()=>{
  a.match(tool.run(tool.control),/0 ms\.\nBoundary findings: 0\./);
  const aged={prior:'\uFEFF'+tool.control.prior.replaceAll('\n','\r\n'),next:tool.control.next.replace('02,000','03,000')};
  a.match(tool.run(aged),/\+1000 ms\.\nBoundary findings: 0\./);
});
test('overlap cites the earlier cue whose end actually crosses the boundary',()=>{
  const prior='\n'+fixture.prior+'\n\n2\n00:00:01,000 --> 00:00:02,000\nPrivate dialogue.';
  const next=tool.control.next.replace(/^2/,'3').replace('02,000','03,000');
  a.equal(tool.reviewCsv({prior,next}),'earlier_timing_line,following_timing_line,issue\r\n3,2,cross_page_overlap\r\n');
});
test('overlap exercise recognizes normalized fictional files, not changed inputs',()=>{
  const {pageOverlap}=tool.quickDemos;
  a.ok(tool.isFictionalRun({prior:'\uFEFF'+pageOverlap.prior.replaceAll('\n','\r\n'),next:pageOverlap.next+'\n'}));
  a.equal(tool.isFictionalRun({...pageOverlap,next:pageOverlap.next.replace('The next page starts here.','Different cue.')}),false);
  a.equal(tool.reviewCsv(pageOverlap),'earlier_timing_line,following_timing_line,issue\r\n2,2,cross_page_overlap\r\n');
});
test('malformed timing, missing separator and disordered page fail closed',()=>{
  a.throws(()=>tool.run({...fixture,next:fixture.next.replace('00:00:05,000','00:00:00,000')}),/cue end must be after/);
  a.throws(()=>tool.run({...fixture,next:fixture.next+'\n'+fixture.next}),/missing blank separator/);
  a.throws(()=>tool.run({...fixture,next:tool.control.next+'\n\n'+tool.control.prior}),/not in timeline order/);
});
