'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {fixture,box}=require('../../ops/mp4-edit-list-fixture.cjs');
require('./mp4-edit-list-read.js');
require('./free-mp4-edit-gap.js');
const [tool]=KitPack;
const scan=(opts)=>KitMp4EditList(new Blob([fixture(opts)]));
test('a two-track file requires the correct track, and does not read the mdat payload',async()=>{
 const raw=fixture({mediaBytes:10000}),blob=new Blob([raw]),mdat=raw.indexOf('mdat')+4;
 const movie=await KitMp4EditList({size:blob.size,slice(start,end){
  assert(!(start<mdat+10000&&end>mdat),'no reads inside media payload');
  return blob.slice(start,end);
 }});
 assert.deepEqual(movie.tracks,[{id:7,kind:'video'},{id:10,kind:'audio'}]);
 assert.equal(tool.run(await movie.select(7)),tool.expected);
 assert.equal(tool.isFictionalRun(await movie.select(7)),true);
 await assert.rejects(movie.select(10),/no edit list/);
 await assert.rejects(movie.select(8),/Choose a track/);
});
test('version 1 preserves unsigned duration and signed media time',async()=>{
 const movie=await scan({version:1,rows:[[4294967299n,-1],[5000,48000]]});
 assert.match(tool.run(await movie.select(7)),/4294967299 movie ticks = 4294967.299000000[\s\S]*48000 track ticks = 1.000000000/);
});
test('invalid rate fraction, negative time and absent tables are not usable',async()=>{
 for(const [opt,expected] of [[{rate:0x10001},/non-unit/],[{rows:[[100,-2]]},/negative/],[{rows:[]},/complete entries/],[{rows:null},/no edit list/]]){
  const movie=await scan(opt);await assert.rejects(movie.select(7),expected);
 }
});
test('length bounds and cancellation fail before returning a result',async()=>{
 const bytes=fixture();
 const bad=Buffer.concat([bytes.subarray(0,-1)]);
 await assert.rejects(KitMp4EditList(new Blob([bad])),/outside its parent/);
 await assert.rejects(KitMp4EditList(new Blob([bytes]),()=>true),/changed/);
 await assert.rejects(KitMp4EditList(new Blob([...Array.from({length:513},()=>box('free')),bytes])),/512 box/);
 const wide=Buffer.alloc(16);wide.writeUInt32BE(1);wide.write('free',4);wide.writeBigUInt64BE(16n,8);
 assert.equal((await KitMp4EditList(new Blob([wide,bytes]))).tracks.length,2);
});
