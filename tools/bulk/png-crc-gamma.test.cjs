'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),{crc32}=require('node:zlib');
require('./free-png-structure-handoff.js');
const t=KitPack.find(x=>x.id==='png-single-chunk-crc32-readback');
test('gamma and integrity are separate; check all four controls against zlib',()=>{
 for(const [i,input] of Object.values(t.quickDemos).entries()){
  const bytes=Buffer.from(input.data.replaceAll(' ',''),'hex');
  const computed=crc32(bytes.subarray(4,-4));
  const report=t.run(input);
  assert.equal(computed===bytes.readUInt32BE(12),i===0||i===2);
  assert.ok(report.includes('Computed '+computed.toString(16).toUpperCase().padStart(8,'0')));
  assert.equal(report.endsWith('Match.'),i===0||i===2);
  assert.equal(report.includes('Reversing'),i===3);
  assert.ok(report.includes(i===0||i===3?'0.45455':'0.36785'));
  assert.ok(t.isFictionalRun({data:bytes.toString('hex')}));
 }
});
test('gamma shape errors are independent of a valid CRC; other types stay generic',()=>{
 for(const hex of ['','00','00000000','80000000','ffffffff','0000000000']){
  const payload=Buffer.from('67414d41'+hex,'hex'),chunk=Buffer.alloc(payload.length+8);
  chunk.writeUInt32BE(hex.length/2);payload.copy(chunk,4);chunk.writeUInt32BE(crc32(payload),chunk.length-4);
  assert.match(t.run({data:chunk.toString('hex')}),/gAMA[\s\S]* Match\.$/);
 }
 assert.equal(t.run({data:'0000000049454E44AE426082'}),t.expected);
});
