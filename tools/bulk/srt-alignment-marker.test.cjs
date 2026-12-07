'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-srt-alignment-marker.js');
const [tool]=KitPack,fixture=tool.fields[0][2];
const run=srt=>tool.run({srt});
test('report positions without dialogue, on LF or BOM with CRLF',()=>{
  const copy='\uFEFF'+fixture.replace(/\n/g,'\r\n');
  assert.equal(run(copy),tool.expected);
  assert.equal(tool.isFictionalRun({srt:copy}),true);
  assert.doesNotMatch(run(copy),/Sample first|Fictional combined/);
});
test('other markup is not an alignment hit; unsupported forms are not interpreted',()=>{
  const head='0009\n00:00:01,000 --> 00:00:02,000\n';
  assert.match(run(head+'<i>Text</i> an8 {\\animation} {\\pos(1,2)}'),/Standalone markers: 0\. Combined or unsupported: 0\./);
  assert.match(run(head+'{\\an0}{\\an88}{\\t(\\an7)}{\\an2}'),/Standalone markers: 1\. Combined or unsupported: 3\./);
});
test('missing blank line or a non-SRT input does not return a partial inventory',()=>{
  assert.throws(()=>run(fixture.replace('\n\n2\n','\n2\n')),/no partial inventory/);
  assert.throws(()=>run('[Script Info]\n[Events]\nDialogue: {\\an9}'),/numbered SRT/);
});
