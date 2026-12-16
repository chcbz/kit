'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./exp-media.js');
const find=id=>KitPack.find(t=>t.id===id);
const order=find('ffprobe-audio-order-handoff'),av=find('ffprobe-av-endpoint-review');
test('use absolute index and distinguish repeated labels from a unique permutation',()=>{
 const x=order.quickDemos.orderReverse;
 assert.match(order.run(x),/Stream 1 matches planned position 3\.\nStream 3 matches planned position 2\.\nStream 5 matches planned position 1/);
 assert.equal(order.reviewCsv(x),'track_position,stream_index,issue\r\n1,1,metadata_mismatch\r\n3,5,metadata_mismatch\r\n');
 assert.match(order.run(order.quickDemos.orderRepeat),/cannot identify individual tracks/);
 for(const tag of ['und','bad-tag','ita'])assert.doesNotMatch(order.run({...x,observed:x.observed.replace('eng',tag)}),/matches planned/);
});
test('duration difference is independent of inclusive endpoint tolerance',()=>{
 const d=av.quickDemos;
 assert.match(av.run(d.atLimit),/start -40\.000 ms; end \+40\.000 ms — within tolerance\nAudio 3 duration minus picture: \+80\.000 ms/);
 assert.match(av.run(d.noStart),/unknown; end unknown — incomplete\nAudio 3 duration minus picture: -60\.000 ms/);
 assert.match(av.run(d.sameLength),/same offset at both ends/);
 assert.match(av.run(d.shortTail),/end -60\.000 ms — outside tolerance/);
 assert.doesNotMatch(av.run({...d.shortTail,observed:d.shortTail.observed.replace('29.940000','0')}),/duration minus/);
});
test('sample controls do not count as genuine file checks',()=>{
 for(const t of [order,av])for(const x of Object.values(t.quickDemos)){
  assert.ok(t.isFictionalRun({...x,observed:'\uFEFF'+JSON.stringify(JSON.parse(x.observed),null,2)}));
 }
 assert.ok(!av.isFictionalRun({observed:av.quickDemos.atLimit.observed.replace('30.080000','30.080001')}));
});
test('Subtitle end uses absolute stream times, not format.duration or audio tolerance',()=>{
 const d=av.quickDemos.lateSubtitle, data=JSON.parse(d.observed);
 const read=(audio='none')=>av.run({...d,audio,observed:JSON.stringify(data)});
 assert.match(read(),/Audio comparison skipped\.\nFFprobe format.duration: 0\.400000 s\nSubtitle 1 end minus picture end: \+2900\.000 ms \(later\)/);
 data.streams.push({index:5,codec_type:'subtitle',start_time:'-0.010000',duration:'0.409999'},
  {index:7,codec_type:'audio',start_time:'0',duration:'0.400000'},
  {index:8,codec_type:'subtitle',start_time:'0.1',duration:'0.300000'});
 assert.match(read('7'),/Outside tolerance: 0[\s\S]*Subtitle 5 end minus picture end: -0\.001 ms \(earlier\)[\s\S]*Subtitle 8 end minus picture end: 0\.000 ms \(same end\)/);
 delete data.streams[0].duration;
 assert.equal(read().match(/picture end: unknown/g).length,3);
 data.streams[0].duration='0.4';delete data.streams[1].start_time;delete data.format;
 assert.match(read(),/format.duration: unknown\nSubtitle 1 end minus picture end: unknown/);
 data.streams=data.streams.filter(s=>s.codec_type!=='subtitle');
 assert.throws(()=>read(),/No subtitle/);
 assert.throws(()=>read(''),/distinct audio/);
 assert.doesNotMatch(read('7'),/Subtitle|format.duration/);
});
