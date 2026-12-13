const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./media.js');
const get=id=>globalThis.KitPack.find(t=>t.id===id);
const clip=get('clip-subtitle-extract');
const webvtt=get('srt-webvtt-export');
const start='00:00:12,000',end='00:00:19,000';
const run=src=>clip.run({src,start,end});

test('out-of-order clip cues can round-trip into chronological WebVTT',()=>{
 const src='1\n00:00:18,000 --> 00:00:20,000\nCafé closing soon.\n咖啡馆即将关门。\n\n2\n00:00:10,000 --> 00:00:12,000\nEnd before clip.\n\n3\n00:00:11,000 --> 00:00:13,000\nOpening line.\n\n4\n00:00:19,000 --> 00:00:21,000\nAfter the clip.';
 const out=run(src);
 assert.equal(out,'1\n00:00:00,000 --> 00:00:01,000\nOpening line.\n\n2\n00:00:06,000 --> 00:00:07,000\nCafé closing soon.\n咖啡馆即将关门。');
 assert.equal(webvtt.run({src:out}),'WEBVTT\n\n00:00:00.000 --> 00:00:01.000\nOpening line.\n\n00:00:06.000 --> 00:00:07.000\nCafé closing soon.\n咖啡馆即将关门。');
});

test('ties after rebasing keep source order and overlapping cues remain separate',()=>{
 const src='1\n00:00:12,000 --> 00:00:14,000\nFirst block\n\n2\n00:00:11,000 --> 00:00:13,000\nSecond block';
 assert.equal(run(src),'1\n00:00:00,000 --> 00:00:02,000\nFirst block\n\n2\n00:00:00,000 --> 00:00:01,000\nSecond block');
});

test('touching a boundary without overlap produces no export',()=>{
 assert.throws(()=>run('1\n00:00:11,000 --> 00:00:12,000\nBefore\n\n2\n00:00:19,000 --> 00:00:20,000\nAfter'),/No cues in this clip/);
});

test('boundary summary counts spanning cues at both ends but counts exact-edge cues only as kept',()=>{
 const src='1\n00:00:11,000 --> 00:00:20,000\nSpans both\n\n2\n00:00:12,000 --> 00:00:19,000\nExact\n\n3\n00:00:10,000 --> 00:00:12,000\nTouches in';
 assert.deepEqual(clip.boundarySummary({src,start,end}),{kept:2,omitted:1,atIn:1,atOut:1});
});

test('clip controls read player clocks or seconds without floating-point drift',()=>{
 const src='1\n01:02:03,000 --> 01:02:04,000\nOne';
 for(const left of ['3723.001','01:02:03,001','1:02:03.001']){
  const x={src,start:left,end:'3723,01'};
  assert.equal(clip.run(x),'1\n00:00:00,000 --> 00:00:00,009\nOne');
  assert.deepEqual(clip.boundarySummary(x),{kept:1,omitted:0,atIn:1,atOut:1});
 }
 const cue='1\n00:00:11,000 --> 00:00:13,000\nOpening line.';
 for(const left of ['12','0:12','00:12','00:00:12',' 12,000 '])
  assert.equal(clip.run({src:cue,start:left,end:'0:12.5'}),'1\n00:00:00,000 --> 00:00:00,500\nOpening line.');
 assert.equal(clip.run({src:cue,start:'0',end:'359999.999'}),cue);
});
test('clip controls reject ambiguous, out-of-range or empty times; SRT timing stays strict',()=>{
 const src='1\n00:00:11,000 --> 00:00:13,000\nOpening line.';
 for(const start of ['','-1','1e1','360000','100:00:00','60:00','00:60','1:2','1:00:00:12','12.0001','12s']){
  assert.throws(()=>clip.run({src,start,end}),/Clip in:/);
  assert.throws(()=>clip.run({src,start:'0',end:start}),/Clip out:/);
 }
 assert.throws(()=>clip.run({src,start:'0:12',end:'12'}),/must follow/);
 assert.throws(()=>clip.run({src:src.replace('00:00:11,000','11'),start:'12',end:'19'}),/HH:MM:SS/);
});

test('explicit duration and absolute end give identical captions and edge counts',()=>{
 const src='1\n00:00:11,000 --> 00:00:20,000\nBoth edges';
 for(const end of ['+7','+0:07','+00:00:07,000']){
  assert.equal(clip.run({src,start,end}),run(src));
  assert.deepEqual(clip.boundarySummary({src,start,end}),{kept:1,omitted:0,atIn:1,atOut:1});
 }
 assert.match(clip.run({src,start:'12.001',end:'+0,099'}),/00:00:00,099/);
 assert.throws(()=>clip.run({src,start,end:'7'}),/must follow/);
 for(const end of ['+','++7','+0','+0.0001','+-2','+1:60'])assert.throws(()=>clip.run({src,start,end}),/duration/);
 assert.throws(()=>clip.run({src,start:'99:59:59.999',end:'+0.001'}),/exceeds/);
 assert.throws(()=>clip.run({src,start:'+12',end:'19'}),/Clip in/);
});
