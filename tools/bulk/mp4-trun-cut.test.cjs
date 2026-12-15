'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
require('./free-mp4-box-handoff.js');
const tool=globalThis.KitPack.find(t=>t.id==='mp4-trun-entry-byte-budget');
const run=(flags,samples,measured)=>tool.run({flags,samples,measured});
test('trun identifies partial prefix words even without per-sample fields',()=>{
  for(const [at,field] of [[0,'sample_count'],[5,'data_offset'],[11,'first_sample_flags']])
    assert.ok(run(5,0,at).includes(field+' ('+(at%4)+'/4 bytes present)'));
  assert.match(run(0,4294967295,4),/Byte count matches/);
  assert.doesNotMatch(run(5,0,13),/incomplete/);
});
test('trun example isolates the missing size in the third record',()=>{
  assert.equal(run('0x301',3,28),tool.expected);
  assert.match(run('0x301',3,30),/sample 3 sample_size \(2\/4 bytes present\).*\nField starts at byte 28; first missing byte 30/);
  assert.match(run('0x301',3,32),/Byte count matches/);
});
test('trun reports the final field of a maximum sample count without allocating a table',()=>{
  const end=8+16*4294967295;
  assert.match(run('0xf01',4294967295,end-1),/sample 4294967295 sample_composition_time_offset \(3\/4/);
  assert.match(run('0xf01',4294967295,end-5),/sample 4294967295 sample_flags \(3\/4/);
});
