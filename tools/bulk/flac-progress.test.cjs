'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {ordered,fixture}=require('../../ops/flac-seektable-fixture.cjs');
require('./free-audio-container.js');
const native=KitPack.find(t=>t.id==='flac-seektable-metadata-readback');
const text=KitPack.find(t=>t.id==='flac-seekpoint-order-review');
test('exact fit, overrun and non-audio controls',async()=>{
 for(const n of [808,809]){
  const clip=ordered();
  [4096,4096,n].forEach((c,i)=>clip.writeUInt16BE(c,62+i*18));
  const capture=await native.readLocal(new Blob([clip]));
  assert.ok(native.isFictionalRun({capture}));
  assert.match(native.run({capture}),n===808?/Findings: 0/:/Point 3: target frame exceeds the declared stream by 1 sample/);
 }
});
test('ignore unknown total, placeholder counts and avoid double counting starts',async()=>{
 for(const total of [0n,2n]){
  const clip=fixture([2n,0xffffffffffffffffn],total);
  clip.writeUInt16BE(65535,62);clip.writeUInt16BE(65535,80);
  assert.match(native.run({capture:await native.readLocal(new Blob([clip]))}),total?/Findings: 1\.\nPoint 1: sample is outside/:/Findings: 0/);
 }
 for(const frameSamples of [null,[],[-1],[65536],[1.2],['1']])
  assert.throws(()=>native.run({capture:JSON.stringify({total:'2',points:['1'],frameSamples})}),/16-bit/);
});
test('optional 36-bit total does not change order-only reports',()=>{
 assert.equal(text.run({points:text.fields[0][2]}),text.expected);
 for(const x of Object.values(text.quickDemos))assert.ok(text.isFictionalRun(x));
 assert.match(text.run(text.quickDemos.lastIndex),/No flags/);
 assert.match(text.run(text.quickDemos.firstOutside),/Line 2: outside/);
 assert.match(text.run(text.quickDemos.unknownCount),/bounds not checked/);
 assert.throws(()=>text.run({points:'0',total:'68719476736'}),/whole/);
 assert.match(text.run({points:'0\n18446744073709551615',total:'1'}),/No flags/);
});
