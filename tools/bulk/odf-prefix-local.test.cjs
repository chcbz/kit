'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),prefix=require('./odf-prefix-local.js');
function header(name='mimetype',size=10){
 const h=Buffer.alloc(30);
 h.writeUInt32LE(0x04034b50);
 h.writeUInt16LE(name.length,26);
 h.writeUInt32LE(size,18);h.writeUInt32LE(size,22);
 return Buffer.concat([h,Buffer.from(name),Buffer.from('text/plainSECRET')]);
}
test('read exactly the declared payload, never a fixed sample of the archive',async()=>{
 for(const [name,offset,value,limit] of [['mimetype',8,0,48],['content.xml',8,0,41],['mimetype',8,8,38],['mimetype',6,8,38],['mimetype',6,1,38],['mimetype',28,4,38],['mimetype',22,9,38]]){
  const h=header(name);h.writeUInt16LE(value,offset);
  const file={size:h.length,slice(a,b){assert(b<=limit);return new Blob([h.subarray(a,b)]);}};
  assert.equal((await prefix(file)).split(' ').length,limit);
 }
});
test('truncated, non-ZIP and oversized records',async()=>{
 await assert.rejects(prefix(new Blob([header().subarray(0,47)])),/Incomplete/);
 await assert.rejects(prefix(new Blob([Buffer.alloc(30)])),/ZIP local header/);
 await assert.rejects(prefix(new Blob([header('mimetype',3963)])),/4,000/);
});
