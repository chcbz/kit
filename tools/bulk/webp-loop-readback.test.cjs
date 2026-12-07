'use strict';
const assert=require('node:assert/strict'),test=require('node:test'),vm=require('node:vm');
const {readFileSync}=require('node:fs'),path=require('node:path');
const scope={};vm.runInNewContext(readFileSync(path.join(__dirname,'free-webp-loop-readback.js'),'utf8'),scope);
const tool=scope.KitPack[0], [finite,infinite]=Array.from(tool.fixtures,f=>Buffer.from(f));
const read=b=>tool.readLocal(new Blob([b]));
test('finite and infinite fixtures differ only in the stored count',async()=>{
 assert.deepEqual([...finite.keys()].filter(i=>finite[i]!==infinite[i]),[42]);
 for(const [b,n] of [[finite,3],[infinite,0]]){
  const capture=await read(b);
  assert.deepEqual(JSON.parse(capture),{loop:n,frameCount:2,fictional:true});
  assert.ok(tool.isFictionalRun({capture}));
 }
 const max=Buffer.from(finite);max.writeUInt16LE(65535,42);
 const capture=await read(max);
 assert.match(tool.run({capture}),/65535 total plays/);
 assert.equal(tool.isFictionalRun({capture}),false);
});
test('truncation, bad flag and missing or repeated ANIM do not yield a count',async()=>{
 await assert.rejects(read(finite.subarray(0,-1)),/RIFF size/);
 const flag=Buffer.from(finite);flag[20]=0;
 await assert.rejects(read(flag),/six-byte ANIM/);
 const missing=Buffer.from(finite);missing.write('TEST',30);
 await assert.rejects(read(missing),/after ANIM/);
 const duplicate=Buffer.concat([finite.subarray(0,44),finite.subarray(30,44),finite.subarray(44)]);
 duplicate.writeUInt32LE(duplicate.length-8,4);
 await assert.rejects(read(duplicate),/one six-byte ANIM/);
});
test('a static WebP is not an unlimited animation',async()=>{
 const vp8=finite.subarray(68,128);
 assert.equal(vp8.toString('ascii',0,4),'VP8 ');
 const file=Buffer.concat([finite.subarray(0,12),vp8]);file.writeUInt32LE(file.length-8,4);
 assert.match(tool.run({capture:await read(file)}),/Static WebP structure. No animation loop count/);
});
test('compare an optional uint32 APNG source with the actual WebP declaration',async()=>{
 const three=await read(finite),zero=await read(infinite);
 assert.match(tool.run({capture:three,sourcePlays:'3'}),/Declarations agree: APNG 3 → WebP 3/);
 assert.match(tool.run({capture:zero,sourcePlays:'3'}),/APNG 3 → WebP 0. The output now declares unlimited playback/);
 assert.match(tool.run({capture:three,sourcePlays:'0'}),/APNG 0 → WebP 3. The output now declares finite playback/);
 assert.match(tool.run({capture:three,sourcePlays:'4294967295'}),/declared total plays differ/);
 assert.throws(()=>tool.run({capture:three,sourcePlays:'4294967296'}),/whole APNG num_plays/);
 assert.throws(()=>tool.run({capture:three,sourcePlays:'3.0'}),/whole APNG num_plays/);
});
