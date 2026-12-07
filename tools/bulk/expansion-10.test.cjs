'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('./exp-media.js');
const tools=new Map(globalThis.KitPack.map(t=>[t.id,t]));
const fields=t=>Object.fromEntries(t.fields.map(([id,,sample])=>[id,sample]));

test('audio plan compares positions and exports codes without track metadata',()=>{
 const t=tools.get('ffprobe-audio-order-handoff'),x=fields(t);
 assert.equal(t.run(x),t.expected);
 assert.equal(t.reviewCsv(x),'track_position,stream_index,issue\r\n2,3,metadata_mismatch\r\n3,,missing_track\r\n');
 assert.equal(t.reviewCsv({...x,observed:t.correctedExample}),'track_position,stream_index,issue\r\n');
 const parsed=JSON.parse(t.correctedExample);
 parsed.streams[0].tags={language:'ENG',title:'private'};
 assert.equal(t.isFictionalRun({observed:JSON.stringify(parsed,null,2)}),true);
 assert.throws(()=>t.validateProbeFile(JSON.stringify({streams:parsed.streams.toReversed()})),/strictly increasing/);
 assert.throws(()=>t.validateProbeFile(JSON.stringify({streams:[{...parsed.streams[0],codec_type:'video'}]})),/audio streams/);
 assert.equal(t.reviewCsv({planned:'language\tchannels\neng\t6',observed:JSON.stringify(parsed)}),
  'track_position,stream_index,issue\r\n2,2,unexpected_track\r\n3,3,unexpected_track\r\n');
});

test('subtitle flags compare by absolute index and do not silently default missing flags',()=>{
 const t=tools.get('mkv-subtitle-disposition-review'),x=fields(t),{streams}=JSON.parse(x.observed);
 const run=arr=>t.run({...x,observed:JSON.stringify({streams:arr})});
 assert.equal(t.run(x),t.expected);
 assert.equal(run(streams.toReversed()),t.expected);
 assert.match(run([streams[0]]),/Stream 3: missing from report/);
 assert.throws(()=>run([{index:2,disposition:{default:1}}]),/missing flags do not mean zero/);
 assert.throws(()=>run([streams[0],streams[0]]),/unique nonnegative/);
 assert.match(t.run({...x,planned:'stream_index\tdefault\tforced\n2\t1\t0\n3\t1\t0'}),/Streams to review: 0/);
 assert.equal(t.reviewCsv(x),'stream_index,issue\r\n3,flag_mismatch\r\n');
 assert.equal(t.reviewCsv({...x,observed:t.correctedExample}),'stream_index,issue\r\n');
 assert.equal(t.reviewCsv({...x,observed:JSON.stringify({streams:[{index:17,disposition:{default:0,forced:1},tags:{title:'PRIVATE'}}]})}),
  'stream_index,issue\r\n2,missing_stream\r\n3,missing_stream\r\n17,unexpected_stream\r\n');
 const equivalent=JSON.stringify({streams:streams.toReversed().map(s=>({...s,tags:{title:'private'}})),programs:[]},null,3);
 assert.equal(t.isFictionalRun({observed:equivalent}),true);
 assert.equal(t.isFictionalRun({observed:t.correctedExample}),true);
 assert.equal(t.isFictionalRun({observed:JSON.stringify({streams:streams.slice(1)})}),false);
 assert.throws(()=>t.validateProbeFile('{"streams":[{"index":2,"codec_type":"audio","disposition":{"default":1,"forced":0}}]}'),/subtitle streams only/);
});
test('Nucleus fixture is isolated from generic readbacks of equal flags',()=>{
 const t=tools.get('mkv-subtitle-disposition-review'),{nucleusMatch,nucleusChangedPlan}=t.quickDemos;
 assert.match(t.run(nucleusMatch),/Streams to review: 0/);
 assert.equal(t.reviewCsv(nucleusChangedPlan),'stream_index,issue\r\n2,flag_mismatch\r\n');
 const {streams}=JSON.parse(nucleusMatch.observed);
 assert.ok(t.isFictionalRun({observed:JSON.stringify({streams:streams.toReversed()},null,2)}));
 assert.equal(t.isFictionalRun({observed:JSON.stringify({streams:streams.map(({index,disposition})=>({index,disposition}))})}),false);
 assert.equal(t.isFictionalRun({observed:''}),false);
});
test('CUE bounds count a previous-file pregap independently from next-file track start',()=>{
 const t=tools.get('cue-file-index-bounds-review'),x=fields(t),head=x.marks.split('\n')[0];
 assert.equal(t.run(x),t.expected);
 assert.match(t.run({...x,marks:head+'\n01.wav\t02\t00\t03:04:74\n02.wav\t02\t01\t00:00:00'}),/Indexes to review: 0/);
 assert.throws(()=>t.run({...x,marks:head+'\n01.wav\t02\t00\t03:04:75'}),/frames 00–74/);
 assert.throws(()=>t.run({...x,marks:head+'\n01.wav\t02\t01\t00:00:00\n02.wav\t02\t01\t00:00:00'}),/unique track/);
});
