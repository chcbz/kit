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
