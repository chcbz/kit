'use strict';
// Offline fixtures for https://kit.chcbz.net/tools/cbor-sequence-item-boundary-review/
// RFC 8742 §2: half-open byte ranges; tail is the first unchecked item, not
// necessarily the failure offset. A complete item removed at EOF is undetectable.
// These are nonempty inputs for a batch inspector, not a streaming decoder test.
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-cbor-handoff.js');
const tool=KitPack.find(t=>t.id==='cbor-sequence-item-boundary-review');
for(const fixture of require('./cbor-sequence-fixtures.json')){
 test(fixture.case,()=>{
  const {hex,ranges,tail,error}=fixture;
  const buf=Buffer.from(hex.replaceAll(' ',''),'hex');
  const read=b=>tool.run({data:b.toString('hex')});
  if(error){
   assert.throws(()=>read(buf),e=>{
    assert.equal(e.tailOffset,tail);
    assert(e.message.includes(error));
    assert(e.message.includes('Complete items: '+ranges.length+'.'));
    assert(e.message.includes('['+tail+', '+buf.length+')'));
    return true;
   });
  }
  if(!ranges.length)return;
  const result=read(buf.subarray(0,tail??buf.length));
  assert.deepEqual(Array.from(result.matchAll(/\[(\d+), (\d+)\)/g),m=>[+m[1],+m[2]]),ranges);
 });
}
