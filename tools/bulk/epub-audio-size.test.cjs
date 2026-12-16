'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const compare=require('./epub-smil-local.js');
const run=(entry,file)=>compare(entry,file,()=>false);
test('ZIP directory size mismatch skips reads and never estimates duration',async()=>{
  for(const [size,expected] of [[40000,/33917 bytes smaller/],[42,/6041 bytes larger/]]){
    assert.match(await run({size:6083},{size}),expected);
  }
  assert.match(await run({size:0},{size:0}),/empty recording/);
  const size=256*1024*1024+1;
  assert.match(await run({size},{size}),/limited/);
});
test('equal sizes need CRC comparison; interrupted and short reads never report agreement',async()=>{
  const entry={size:9,crc:0xcbf43926};
  assert.match(await run(entry,new Blob(['123456789'])),/CRC-32 match the directory/);
  assert.match(await run(entry,new Blob(['123456780'])),/different CRC-32/);
  const bytes=Buffer.alloc(524289,65);
  const crc=require('node:zlib').crc32(bytes);
  assert.match(await run({size:bytes.length,crc},new Blob([bytes])),/CRC-32 match the directory/);
  await assert.rejects(run(entry,{size:9,slice:()=>new Blob(['short'])}),/Incomplete/);
  let n=0;
  assert.equal(await compare(entry,new Blob(['123456789']),()=>++n===2),'');
});
