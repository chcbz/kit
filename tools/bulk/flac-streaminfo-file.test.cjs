'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
require('./free-audio-container.js');
const t=globalThis.KitPack.find(x=>x.id==='flac-streaminfo-audio-field-readback');
const prefix=Buffer.from('664c614380000022100010000000000000000bb802f0000012c0','hex');
const md5=globalThis.KitPack.find(x=>x.id==='flac-streaminfo-md5-handoff-review');
const one='aabbccddeeff00112233445566778899',two='112233445566778899aabbccddeeff00',zero='0'.repeat(32);
test('reads only the marker, block header and eight audio-field bytes',async()=>{
 const ranges=[];
 const large={size:2**31,slice:(...range)=>{
  ranges.push(range);return new Blob([prefix]);
 }};
 const bytes=await t.readFlacStreamInfo(large);
 a.deepEqual(ranges,[[0,26]]);
 a.equal(bytes,'0b b8 02 f0 00 00 12 c0');
 a.match(t.run({bytes}),/48000 Hz[\s\S]*Channels: 2[\s\S]*sample: 16[\s\S]*channel: 4800/);
});
test('rejects truncated streaminfo, non-native markers, and wrong first block type or size',async()=>{
 const complete=(overrides=[])=>{
  const head=Buffer.concat([prefix,Buffer.alloc(16)]);
  for(const [position,value] of overrides)head[position]=value;
  return new Blob([head]);
 };
 await a.rejects(t.readFlacStreamInfo(new Blob([prefix])),/complete first STREAMINFO/);
 await a.rejects(t.readFlacStreamInfo(complete([[0,79]])),/native FLAC/);
 await a.rejects(t.readFlacStreamInfo(complete([[4,0x84]])),/34-byte STREAMINFO/);
 await a.rejects(t.readFlacStreamInfo(complete([[7,33]])),/34-byte STREAMINFO/);
 a.equal(await t.readFlacStreamInfo(complete([[4,0]])),'0b b8 02 f0 00 00 12 c0');
});
test('reads exactly 42 bytes and extracts only the 16 stored signature bytes',async()=>{
 const head=Buffer.concat([prefix,Buffer.from(one,'hex')]);
 const ranges=[],file={size:2**31,slice:(...range)=>{
  ranges.push(range);return new Blob([head.subarray(...range)]);
 }};
 a.equal((await md5.readFlacStreamInfo(file)).replace(/ /g,''),one);
 a.deepEqual(ranges,[[0,42]]);
 for(const [offset,value,error] of [[0,79,/native FLAC/],[4,132,/34-byte STREAMINFO/],[7,33,/34-byte STREAMINFO/]]){
  const invalid=Buffer.from(head);invalid[offset]=value;
  await a.rejects(md5.readFlacStreamInfo(new Blob([invalid])),error);
 }
 await a.rejects(md5.readFlacStreamInfo(new Blob([head.subarray(0,41)])),/complete first STREAMINFO/);
});
test('stored signatures compare without reproducing a digest or equating unknown with mismatch',()=>{
 const match=md5.run({bytes:one,after:one.toUpperCase()});
 a.match(match,/Stored signatures match\. This does not verify the decoded samples\./);
 const diff=md5.run({bytes:one,after:two});
 a.match(diff,/Stored signatures differ/);
 for(const value of [match,diff]){a.ok(!value.includes(one));a.ok(!value.includes(two));}
 for(const [bytes,after] of [[zero,one],[one,zero],[zero,zero]]){
  const result=md5.run({bytes,after});
  a.match(result,/Not comparable/);a.doesNotMatch(result,/signatures (match|differ)/);
 }
 a.throws(()=>md5.run({bytes:one,after:'deadbeef'}),/16 paired bytes/);
 const demo=md5.fields[0][2];
 a.equal(md5.isFictionalRun({bytes:demo,after:zero}),true);
 a.equal(md5.isFictionalRun({bytes:one,after:demo}),true);
 a.equal(md5.isFictionalRun({bytes:one,after:zero}),false);
});
