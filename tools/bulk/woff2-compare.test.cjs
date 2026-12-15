'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {Blob}=require('node:buffer');
const compare=require('./woff2-compare.js');
const build=new Blob(['wOF2',new Uint8Array(65533)]);
test('Equal size is not equal content: check across the read boundary',async()=>{
 assert.match(await compare(build,build),/Identical bytes/);
 const changed=new Blob([build.slice(0,-1),new Uint8Array([255])]);
 assert.match(await compare(build,changed),/offset 65536 .*original 0x00, download 0xFF/);
 assert.match(await compare(build,new Blob(['<html>'])),/offset 0 /);
 assert.equal(await compare(build,changed,()=>false),'');
});
test('Classify prefix-only truncation separately from a differing byte',async()=>{
 assert.match(await compare(build,build.slice(0,-28)),/ends 28 bytes early/);
 assert.match(await compare(build,new Blob([build,'abcd'])),/4 extra trailing/);
 assert.match(await compare(build,new Blob([])),/ends 65537 bytes early/);
 await assert.rejects(compare(new Blob(['abcd']),build),/signature/);
 await assert.rejects(compare(build,{size:67108865}),/64 MiB/);
});
