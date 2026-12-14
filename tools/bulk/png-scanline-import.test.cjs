'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),header=require('./png-scanline-import.js');
const {crc32}=require('node:zlib');
require('./free-png-structure-handoff.js');
function png(method){
 const bytes=Buffer.from('89504e470d0a1a0a0000000d494844520000000200000002080000000000000000','hex');
 bytes[28]=method;bytes.writeUInt32BE(crc32(bytes.subarray(12,29)),29);
 return bytes;
}
test('same grayscale pixels, different filtered lengths; read only 33 bytes',async()=>{
 for(const [method,id,total] of [[0,'png-noninterlaced-filtered-byte-budget',6],[1,'png-adam7-pass-coverage-review',7]]){
  const input=await header({slice(a,b){assert.deepEqual([a,b],[0,33]);return new Blob([png(method)]);}},method);
  assert.deepEqual(input,{width:2,height:2,type:0,bits:8});
  assert.match(KitPack.find(t=>t.id===id).run({data:JSON.stringify(input)}),new RegExp('Total: '+total+'\\b'));
 }
});
test('wrong calculator, unsupported interlace, truncation and bad checksum are not guessed',async()=>{
 const invalid=png(0);invalid[16]^=1;
 for(const [b,method,re] of [[png(1),0,/Adam7/],[png(0),1,/not interlaced/],[png(2),0,/Unsupported/],[invalid,0,/checksum/],[png(0).subarray(0,32),0,/complete/]])
  await assert.rejects(header(new Blob([b]),method),re);
});
