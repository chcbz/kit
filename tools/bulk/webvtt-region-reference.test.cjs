'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-stream-delivery.js');
const tool=KitPack.find(t=>t.id==='webvtt-region-reference-review');
const source=tool.fields[0][2],header='source_line,first_region_line,issue\r\n';
const csv=value=>tool.reviewCsv({source:value});
test('case-sensitive matching, same-line REGION settings and both synthetic exports',()=>{
  assert.equal(tool.run({source}),tool.expected);
  assert.equal(csv(source),header+'6,,missing_region\r\n');
  assert.equal(csv(tool.repairedFixture),header);
  assert.equal(csv(tool.repairedFixture.replace('id:lower width:80% lines:2','width:80%\tlines:2\nid:lower')),header);
  assert.equal(tool.isFictionalRun({source:'\uFEFF'+tool.repairedFixture.replace(/\n/g,'\r\n')+'\r\n'}),true);
});
test('duplicate and late regions, repeated settings, preserve original line numbers without identifiers',()=>{
  const a=['WEBVTT','','REGION','id:PrivateKey','','REGION','id:PrivateKey','','Cue-id','00:00.000 --> 00:01.000 region:PrivateKey','Secret caption','','REGION','id:Delayed-Zone','','00:01.000 --> 00:02.000 region:Delayed-Zone region:Independent','More'];
  assert.equal(csv(a.join('\r\n')),header+'6,3,duplicate_region_id\r\n10,3,ambiguous_region\r\n13,,late_region\r\n16,,region_setting_repeated\r\n');
  assert.doesNotMatch(tool.run({source:a.join('\n')}),/PrivateKey|Secret caption|Delayed-Zone|Cue-id|00:00/);
});
test('unusable definitions and unsupported boundaries cannot silently pass',()=>{
  assert.equal(csv(source.replace('id:lower','width:20%')),header+'3,,region_id_missing\r\n6,,missing_region\r\n');
  assert.equal(csv(source.replace('id:lower','id:lower id:other')),header+'3,,region_id_repeated\r\n6,,missing_region\r\n');
  assert.throws(()=>csv(source.replace('WEBVTT','WEBVTT\nRegion: id=lower')),/Legacy Region/);
  assert.throws(()=>csv(source.replace('Fictional caption','raw --> arrow')),/may hide a block boundary/);
  assert.throws(()=>csv('not a VTT'),/valid WEBVTT header/);
});
