'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-stream-delivery.js');
const track=KitPack.find(t=>t.id==='webvtt-track-inline-timestamp-review');
const cue=KitPack.find(t=>t.id==='webvtt-inline-timestamp-window');
test('a partial recovery is still behind the high-water mark, reset per cue',()=>{
 const x=cue.quickDemos.rewind;
 assert.equal(cue.run(x),'Line 2, column 14: timestamp does not increase.\nLine 2, column 27: timestamp does not increase.');
 assert.equal(cue.run({start:'00:01.000',end:'00:05.000',inline:'00:04.000\n00:02.000\n00:03.000'}).split('\n').length,2);
 const source=track.quickDemos.rewind.source+'\n\n00:01.500 --> 00:05.000\n<00:02.000>OK';
 assert.match(track.run({source}),/Findings: 2\./);
});
test('only parsed tags count toward the interior millisecond capacity',()=>{
 for(const t of [cue,track]){
  for(const x of Object.values(t.quickDemos))assert.ok(t.isFictionalRun(x));
  assert.match(t.run(t.quickDemos.crowded),/2 timestamps but only 1 distinct millisecond slot inside/);
  assert.doesNotMatch(t.run(t.quickDemos.fits),/only|must exceed|not increase/);
  assert.match(t.run(t.quickDemos.rawAngle),/unclosed/);
  assert.doesNotMatch(t.run(t.quickDemos.escapedAngle),/unclosed/);
 }
 assert.equal(track.reviewCsv(track.quickDemos.crowded),'cue_timing_line,payload_line,utf16_column,issue\r\n3,4,14,timestamp_not_increasing\r\n');
 assert.match(track.run({source:'WEBVTT\n\n00:01.000 --> 00:01.001\n<00:01.000>A'}),/only 0 distinct/);
});
test('line positions and nested ambiguity agree across payload lines',()=>{
 const block='ID\r\n00:00.000 --> 00:04.000\r\n<draft\r\n🎵<00:03.000>A <00:02.000>B';
 assert.match(cue.run({block}),/^Line 4, column 3: .*unclosed.*\.$/);
 assert.match(track.reviewCsv({source:'WEBVTT\n\n'+block}),/4,6,3,timestamp_after_unclosed_angle\r\n$/);
});
