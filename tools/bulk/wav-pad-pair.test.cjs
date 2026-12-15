'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {wave,chunk,padCases}=require('../../ops/wav-riff-fixture.cjs');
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
