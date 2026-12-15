'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const read=require('./font-style-import.js');
function sample(){
 const b=Buffer.alloc(176);
 b.writeUInt32BE(65536);b.writeUInt16BE(2,4);
 b.write('head',12);b.writeUInt32BE(44,20);b.writeUInt32BE(54,24);
 b.write('OS/2',28);b.writeUInt32BE(100,36);b.writeUInt32BE(76,40);
 b.writeUInt16BE(3,88);b.writeUInt16BE(33,162);
 return b;
}
test('Read only directory and both style words, including OTTO',async()=>{
 for(const otto of [false,true]){
  const b=sample(),reads=[];
  if(otto)b.write('OTTO',0);
  const result=await read({size:b.length,slice(a,z){reads.push([a,z]);return new Blob([b.subarray(a,z)])}});
  assert.deepEqual(result,{selection:'0021',mac:'0003'});
  assert.deepEqual(reads,[[0,12],[12,44],[162,164],[88,90]]);
 }
});
test('Reject invalid or ambiguous headers before filling either field',async()=>{
 for(const [edit,reason] of [
  [b=>b.write('wOF2',0),/uncompressed/],[b=>b.write('ttcf',0),/uncompressed/],
  [b=>b.write('head',28),/Duplicate/],[b=>b.write('name',28),/required/],
  [b=>b.writeUInt32BE(96,36),/overlap/],[b=>b.writeUInt32BE(63,40),/bounds/],
  [b=>b.writeUInt16BE(513,4),/512/],[b=>b.writeUInt32BE(0xffffffff,36),/bounds/]
 ]){
  const b=sample();edit(b);await assert.rejects(read(new Blob([b])),reason);
 }
 await assert.rejects(read(new Blob([sample().subarray(0,33)])),/Truncated/);
});
