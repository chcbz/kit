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

const readHeader=require('./woff2-local.js');
test('wrong web font responses give actionable signatures without exposing page contents',async()=>{
 for(const [s,pattern] of [['<!DOCTYPE html>secret',/1008813135.*HTML/],['export default "secret"',/1702391919.*JavaScript/],['\ufeff <HTML>secret',/HTML/],['wOFF',/WOFF 1/],['OTTO',/uncompressed/],['wOF2',/Incomplete WOFF2/],['',/Incomplete WOFF2/],['expo',/Check the saved response/]]){
  await assert.rejects(readHeader(new Blob([s])),e=>pattern.test(e.message)&&!e.message.includes('secret'));
 }
});
test('replacement bytes get a conditional hint only with mismatched size and the first 48 bytes are the read limit',async()=>{
 const bytes=Buffer.alloc(80);bytes.write('wOF2');bytes.writeUInt32BE(80,8);bytes.writeUInt32BE(10,20);bytes.writeUInt16BE(258,12);bytes.write('\uFFFD',30);
 const read=data=>({size:data.length,slice(a,b){assert.deepEqual([a,b],[0,48]);return new Blob([data.subarray(a,b)]);}});
 const hints=[];
 assert.deepEqual(await readHeader(read(bytes),x=>hints.push(x)),[80,80,10,258]);
 assert.equal(hints.length,0);
 assert.deepEqual(await readHeader(read(bytes.subarray(0,75)),x=>hints.push(x)),[80,75,10,258]);
 assert.match(hints[0],/EF BF BD.*not proof/);
});

test('LFS hints require the complete v1 line, not just the OTS vers prefix',async()=>{
 const version='version https://git-lfs.github.com/spec/v1';
 for(const end of ['\n','\r\n']){
   await assert.rejects(readHeader(new Blob([version+end+'secret'])),e=>
     /1986359923.*Git LFS pointer header/.test(e.message)&&!e.message.includes('secret'));
 }
 for(const wrong of ['vers','version 2.0',version+'0\n',version+' suffix\n',version]){
   await assert.rejects(readHeader(new Blob([wrong])),/1986359923.*Check the saved response/);
 }
});

test('separate bad builds from wrong responses without reporting text excerpts',async()=>{
 const data=Buffer.alloc(80);data.write('wOF2');data.writeUInt32BE(80,8);
 const original=new Blob([data]),html=new Blob(['<!doctype html>PRIVATE']);
 for(const [file,hint] of [[html,/Download: possible HTML/],
   [new Blob(['export default "PRIVATE"']),/Download: possible JavaScript/],
   [new Blob(['version https://git-lfs.github.com/spec/v1\nPRIVATE']),/Download: Git LFS/],
   [new Blob(['version https://git-lfs.github.com/spec/v10\nPRIVATE']),/Download: missing wOF2/]]){
   const msg=await compare(original,file);
   assert.match(msg,hint);assert.match(msg,/offset 0/);assert.doesNotMatch(msg,/PRIVATE/);
 }
 await assert.rejects(compare(html,html),e=>/Original: possible HTML.*Download: possible HTML.*build first/.test(e.message)&&!e.message.includes('PRIVATE'));
 assert.match(await compare(original,original.slice(0,68)),/Download: header declares 80 bytes.*ends 12 bytes early/);
 assert.equal(await compare(html,html,()=>false),'');
 await assert.rejects(compare(original,{size:80,slice:()=>new Blob(['x'])}),/Incomplete file read/);
});
