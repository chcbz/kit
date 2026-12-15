'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {wave,chunk,pcm,padCases}=require('../../ops/wav-riff-fixture.cjs');
require('./wav-riff-layout.js');
require('./free-audio-container.js');
const t=KitPack.find(x=>x.id==='wav-riff-data-extent-review');
test('same one-byte payload with missing, out-of-form or present padding',async()=>{
 for(const [key,bytes] of Object.entries(padCases())){
  assert.equal(bytes[44],128);
  const file={name:'fictional-pad-'+key+'.wav',size:bytes.length,slice(start,end){
   assert(end<=44);return new Blob([bytes.subarray(start,end)]);
  }};
  const pair={capture:await t.readLocal(file)};
  assert.deepEqual(pair,t.quickDemos[key]);
  assert(t.isFictionalRun(pair));
  const text=t.run(pair);
  assert.match(text,/data length: 1 byte; within both boundaries: 1 byte\./);
  if(key==='padded')assert.match(text,/No supported size/);
  else assert.match(text,key==='outside'?/offset 45 .*outside the declared RIFF/:/offset 45 .*file ends/);
 }
});
test('odd metadata after complete audio needs padding too',async()=>{
 const b=wave([chunk('data',Buffer.alloc(2)),chunk('JUNK',Buffer.alloc(3),3,{pad:false})]);
 const pair={capture:await t.readLocal(new Blob([b]))};
 assert(!t.isFictionalRun(pair));
 assert.match(t.run(pair),/offset 33 .*file ends/);
 assert.doesNotMatch(t.run(pair),/audio pad/);
});
test('unknown stream sizes, final sizes and short data are different outcomes',async()=>{
 const cases=require('../../ops/wav-riff-fixture.cjs').streamCases();
 assert.deepEqual(cases.piped.subarray(44),cases.finalized.subarray(44));
 assert.deepEqual(cases.piped.subarray(12,40),cases.finalized.subarray(12,40));
 for(const [key,bytes] of Object.entries(cases)){
  const file={name:'fictional-stream-'+key+'.wav',size:bytes.length,slice(start,end){
   assert(end<=44);return new Blob([bytes.subarray(start,end)]);
  }};
  const pair={capture:await t.readLocal(file)};
  assert.deepEqual(pair,t.quickDemos[key]);assert(t.isFictionalRun(pair));
  const report=t.run(pair);
  if(key==='piped'){
   assert.match(report,/does not prove truncation/);assert.doesNotMatch(report,/shortfall/);
  }else if(key==='finalized')assert.match(report,/No supported size/);
  else assert.match(report,/shortfall within the checked boundaries: 2 bytes/);
  file.name='capture.wav';
  assert.equal(t.isFictionalRun({capture:await t.readLocal(file)}),false);
 }
});
test('large declarations keep their literal size; only short 0x7ffff000 gets an advisory',async()=>{
 const n=0x7ffff000;
 const f=wave([pcm(),chunk('data',Buffer.alloc(4),n)],n+36);
 const report=async size=>t.run({capture:await t.readLocal({size,slice(a,z){
  assert(z<=44);return new Blob([f.subarray(a,z)]);
 }})});
 assert.match(await report(48),/2147479552 bytes[\s\S]*0x7FFFF000/);
 assert.doesNotMatch(await report(n+44),/unspecified length|shortfall/);
 f.writeUInt32LE(n-1,40);
 assert.doesNotMatch(await report(48),/unspecified length/);
});
