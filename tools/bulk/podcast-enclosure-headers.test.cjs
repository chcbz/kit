'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-delivery.js');
const [file,range]=['file-readback','range-handoff'].map(s=>KitPack.find(t=>t.id==='podcast-enclosure-'+s));
test('length alone cannot confirm the type; compare measurements independently',()=>{
 const {typeDiff,typeSame}=file.quickDemos;
 assert.match(file.run(typeDiff),/Media type mismatch/);
 assert.match(file.run(typeSame),/agree/);
 const serverType=typeSame.serverType.replace('9000','9100').replace('audio/mpeg','Audio/MPEG; charset=binary')+'\nSet-Cookie: private';
 const text=file.run({...typeSame,serverType});
 assert.match(text,/Content-Length differs/);
 assert.doesNotMatch(text,/private|agree|Media type mismatch/);
 assert.match(file.run({...typeSame,serverType:'HTTP/1.1 200 OK\r\nContent-Type: audio/mpeg'}),/agree/);
});
test('reject ambiguous, partial or encoded GET headers',()=>{
 const input=file.quickDemos.typeSame;
 for(const serverType of [input.serverType.replace('200','206'),input.serverType.replace('200','302'),input.serverType+'\nContent-Range: bytes 0-1/9000',input.serverType+'\nContent-Encoding: gzip',input.serverType+'\ncontent-type: audio/mpeg','HTTP/2 200\nContent-Length: 9000',input.serverType+'\n\nbody','audio/mpeg; foo\nContent-Length: 2'])
  assert.throws(()=>file.run({...input,serverType}));
});
test('optional range type cross-check and fictional demo accounting',()=>{
 const {rangeDiff,rangeSame}=range.quickDemos;
 assert.match(range.run(rangeDiff),/different base media types/);
 assert.match(range.run({...rangeSame,range:rangeSame.range.replace('audio/mpeg','AUDIO/MPEG; foo=bar')}),/^The two captures agree/);
 for(const tool of [range,file])for(const demo of Object.values(tool.quickDemos))assert(tool.isFictionalRun(demo));
});
