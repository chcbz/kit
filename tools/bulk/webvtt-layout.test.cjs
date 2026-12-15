'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
require('./free-stream-delivery.js');
const tool=KitPack.find(t=>t.id==='webvtt-cue-layout-setting-review');
const refs=KitPack.find(t=>t.id==='webvtt-region-reference-review');
test('a correctly named region can still be overridden',()=>{
  for(const sample of [tool.suppressedRegion,tool.regionControl]){
    const source='\uFEFF'+sample.replaceAll('\n','\r\n')+'\r\n';
    assert(refs.isFictionalRun({source}));
    assert(tool.isFictionalRun({settings:source}));
    assert.match(refs.run({source}),/Findings: 0/);
  }
  assert.match(tool.run({settings:tool.suppressedRegion}),/Line 6: Region association is suppressed/);
  assert.match(tool.run({settings:tool.regionControl}),/Findings: 0/);
});
test('count only timing settings, omit all user strings in CSV',()=>{
  const settings='WEBVTT\n\nNOTE line:1000%\n\nPrivate\n00:00.000 --> 00:01.000\nsize:300%\n\n00:01.000 --> 00:02.000 region:private line:110% line:10% =secret:no\nPrivate';
  assert.match(tool.run({settings}),/^Cues: 2. Settings: 4. Findings: 4./);
  assert.equal(tool.reviewCsv({settings}),'timing_line,setting_index,issue\r\n9,2,invalid_line\r\n9,3,duplicate_line\r\n9,4,unknown_name\r\n9,,region_suppressed\r\n');
});
test('reject bad files, retain settings-only input, do not truncate CSV',()=>{
  assert.throws(()=>tool.validateVttFile('line:20%'));
  assert.throws(()=>tool.validateVttFile('WEBVTT\n\nNOTE empty'));
  assert.equal(tool.run({settings:tool.fields[0][2]}),tool.expected);
  const settings='WEBVTT\n\n'+'00:01.000 --> 00:02.000 align:bad\nprivate\n\n'.repeat(70);
  assert.match(tool.run({settings}),/Only the first 60/);
  assert.equal(tool.reviewCsv({settings}).trim().split('\n').length,71);
});
