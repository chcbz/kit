'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),paths=require('./zip-path-import.js');
const fixtures=require('./zipjs-name-crc-fixtures.json');
const archive=key=>Buffer.from(fixtures[key].base64,'base64');
const load=b=>paths(new Blob([b]));
test('reads central metadata from the two public fixtures, ignoring local filename changes',async()=>{
 for(const [key,crc] of [['valid','4075633a'],['stale','84a38d50']]){
  const file=archive(key);file[30]=0x42;
  const rows=await load(file);
  assert.equal(rows.length,1);
  assert.equal(rows[0].utf8,false);
  assert.equal(Buffer.from(rows[0].name).toString(),'cafe.txt');
  assert.equal(Buffer.from(rows[0].body).toString('hex'),'01'+crc+'636166c3a92e747874');
 }
});
function pack(entries){
 const b=archive('valid'),prefix=b.subarray(0,78),end=b.subarray(-22);
 end.writeUInt16LE(entries.length,8);end.writeUInt16LE(entries.length,10);
 end.writeUInt32LE(entries.reduce((n,e)=>n+e.length,0),12);
 return Buffer.concat([prefix,...entries,end]);
}
const entry=key=>archive(key).subarray(78,-22);
test('retains ordinal positions, not just matching entry counts',async()=>{
 const first=entry('valid'),last=entry('stale');
 first.writeUInt16LE(0x1234,54);last.writeUInt16LE(0x800,8);
 assert.deepEqual(await load(pack([first])),[]);
 const rows=await load(pack([first,entry('valid'),last]));
 assert.deepEqual(rows.map(r=>[r.index,r.utf8]),[[2,false],[3,true]]);
});
test('rejects malformed blocks, split archives, ZIP64 sentinels and duplicate path fields',async()=>{
 const broken=entry('valid');broken.writeUInt16LE(15,56);
 const split=entry('valid');split.writeUInt16LE(1,34);
 const huge=entry('valid');huge.writeUInt32LE(0xffffffff,24);
 const twice=Buffer.concat([entry('valid'),entry('valid').subarray(54)]);twice.writeUInt16LE(36,30);
 for(const row of [broken,split,huge,twice])await assert.rejects(load(pack([row])));
 await assert.rejects(load(Buffer.alloc(1)),/end record/);
});
test('bounded slices even with a large payload',async()=>{
 const b=archive('valid'),end=b.subarray(-22),reads=[];
 end.writeUInt32LE(10000078,16);
 const file=new Blob([b.subarray(0,78),new Uint8Array(10000000),entry('valid'),end]);
 await paths({size:file.size,slice(a,b){reads.push(b-a);return file.slice(a,b);}});
 assert.deepEqual(reads,[65557,72]);
});
