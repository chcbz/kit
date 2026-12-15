'use strict';
const {readFileSync}=require('node:fs'),vm=require('node:vm');
const test=require('node:test'),assert=require('node:assert/strict');
const context={};
vm.runInNewContext(readFileSync(require.resolve('./free-srt-separators.js'),'utf8'),context);
const [tool]=context.KitPack;
const broken=tool.fields[0][2],clean=tool.cleanFixture;
const header='number_line,timing_line,issue\r\n';
test('two missing separators, same physical lines with BOM and CRLF',()=>{
  const srt='\uFEFF'+broken.replace(/\n/g,'\r\n')+'\r\n';
  assert.equal(tool.run({srt}),tool.expected);
  assert.equal(tool.reviewCsv({srt}),header+'4,5,missing_blank_separator\r\n7,8,missing_blank_separator\r\n');
  assert.equal(tool.isFictionalRun({srt}),true);
});
test('whitespace-only boundaries are separate compatibility findings; numeric dialogue is not a cue',()=>{
  const srt=clean.replace('Sample first caption.','101\nKeep this line.').replace(/\n\n/g,'\n \t\n');
  assert.match(tool.run({srt}),/Numbered timing pairs: 3\.\nPossible missing separators: 0\. Other timing lines to review: 0/);
  assert.match(tool.run({srt}),/Space\/tab-only separators to review: 2/);
  assert.equal(tool.reviewCsv({srt}),header+'6,7,whitespace_only_separator\r\n10,11,whitespace_only_separator\r\n');
  assert.equal(tool.isFictionalRun({srt}),false);
});
test('one actually empty line clears the compatibility finding; fixtures are excluded from usage',()=>{
  const spaces=tool.quickDemos.frenchSpaces.srt;
  assert.equal(tool.reviewCsv({srt:spaces}),header+'5,6,whitespace_only_separator\r\n');
  assert.equal(tool.reviewCsv({srt:spaces.replace('\n \t\n','\n\n \t\n')}),header);
  assert.equal(tool.isFictionalRun({srt:spaces.replaceAll('\n','\r\n')+'\r\n'}),true);
});
test('truncated range and an unnumbered timing line are reported separately',()=>{
  const srt=clean.replace('00:00:03,000 --> 00:00:04,000','00:00:03,000 -->').replace('\n3\n','\n');
  assert.match(tool.run({srt}),/Numbered timing pairs: 1\.\nPossible missing separators: 0\. Other timing lines to review: 2/);
  assert.equal(tool.reviewCsv({srt}),header+'5,6,unsupported_timing\r\n,9,unnumbered_timing\r\n');
});
test('unsupported-only input and oversize input are rejected; display limit does not truncate CSV',()=>{
  assert.throws(()=>tool.run({srt:'1\n00:00:03.000 --> 00:00:04.000'}),/No basic numbered SRT cue/);
  assert.throws(()=>tool.run({srt:'a'.repeat(100001)}),/100,000/);
  const srt=Array(45).fill(broken).join('\n\n');
  assert.match(tool.run({srt}),/Showing 80 findings/);
  assert.equal(tool.reviewCsv({srt}).trimEnd().split('\r\n').length,91);
});
test('mixed punctuation excludes a range, preserves CSV contract and identifies first physical line',()=>{
  const x=tool.quickDemos.frenchPeriod;
  assert.equal(x.srt.replace('04.000','04,000'),tool.quickDemos.frenchClean.srt);
  assert.equal(tool.isFictionalRun(x),true);
  assert.match(tool.run(x),/Numbered timing pairs: 1.[\s\S]*first at line 6/);
  assert.equal(tool.reviewCsv(x),header+'5,6,unsupported_timing\r\n');
  assert.throws(()=>tool.run({srt:x.srt.replaceAll(',','.')}),/milliseconds: 2 \(first at line 2\)/);
  assert.doesNotMatch(tool.run({srt:x.srt.replace('04.000','64.000')}),/first at line/);
  assert.doesNotMatch(tool.run(tool.quickDemos.frenchClean),/first at line/);
});
