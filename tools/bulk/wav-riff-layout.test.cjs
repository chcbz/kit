'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {read}=require('./wav-riff-layout.js'),{wave,chunk,pcm,sample}=require('../../ops/wav-riff-fixture.cjs');
require('./free-audio-container.js');
const tool=KitPack.find(t=>t.id==='wav-riff-data-extent-review');
const input=b=>new Blob([b]);
test('walks odd metadata without reading content or audio bytes',async()=>{
 const b=sample(),parts=[],file={size:b.length,slice(a,z){parts.push([a,z]);return input(b.subarray(a,z));}};
 const {result,format}=await read(file,()=>false,true);
 assert.deepEqual(parts,[[0,12],[12,20],[24,32],[32,48],[48,56]]);
 assert.deepEqual(result,{physical:62,riffEnd:62,data:6,available:6,flags:[]});
 assert.deepEqual(format,{channels:2,rate:48000,bits:24,align:6,byteRate:288000});
});
test('reports physical truncation independently of the top-level RIFF boundary',async()=>{
 const {result}=await read(input(sample().subarray(0,-1)));
 assert.equal(tool.run({capture:JSON.stringify(result)}),tool.expected);
 const b=sample();b.writeUInt32LE(53,4);
 const shortForm=(await read(input(b))).result;
 assert.deepEqual(shortForm.flags,['trailing_outside_riff','chunk_crosses_riff']);
 assert.equal(shortForm.available,5);
});
test('distinguishes placeholder lengths, missing padding and zero-sized data',async()=>{
 const placeholder=(await read(input(wave([pcm(),chunk('data',Buffer.alloc(4),0xffffffff)],0xffffffff)))).result;
 assert.deepEqual(placeholder.flags,['riff_size_placeholder','data_size_placeholder']);
 assert.equal(placeholder.available,null);
 const pad=(await read(input(wave([pcm(),chunk('data',Buffer.alloc(1),1,{pad:false})])))).result;
 assert.equal(pad.available,1);assert.deepEqual(pad.flags,['missing_chunk_pad']);
 const zero=(await read(input(wave([pcm(),chunk('data',Buffer.alloc(0))])))).result;
 assert.equal(zero.available,0);assert.deepEqual(zero.flags,[]);
});
test('refuses duplicate data, unsupported RF64, and stale reads',async()=>{
 const z=chunk('data',Buffer.alloc(2));
 const duplicate=(await read(input(wave([pcm(),z,z])))).result;
 assert.deepEqual(duplicate.flags,['duplicate_data']);assert.equal(duplicate.data,null);
 const rf=sample();rf.write('RF64',0);await assert.rejects(read(input(rf)),/little-endian RIFF/);
 await assert.rejects(read(input(sample()),()=>true),/canceled/);
 assert.equal((await read(input(wave([pcm({tag:65534}),z])),()=>false,true)).format,null);
 assert.equal((await read(input(wave([z,pcm()])),()=>false,true)).format,null);
});
