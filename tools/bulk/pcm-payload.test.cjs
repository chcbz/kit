'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
require('./media.js');
const tool=globalThis.KitPack.find(t=>t.id==='pcm-payload-size');
const run=(dur,extra={})=>tool.run({rate:44100,ch:2,bits:24,dur,...extra});
test('rounds the exact half frame up at 44.1 kHz',()=>{
  assert.equal(run('0.175'),'46308 bytes PCM payload');
  assert.equal(run('0.174999999999'),'46302 bytes PCM payload');
  assert.equal(run('.1750000000000'),'46308 bytes PCM payload');
  assert.equal(run('0.175000000001'),'46308 bytes PCM payload');
});
test('PCM keeps zero, high-rate payloads and actual byte-aligned container size',()=>{
  assert.equal(run('0'),'0 bytes PCM payload');
  assert.equal(run('86400',{rate:768000,ch:256,bits:64}),'135895449600000 bytes PCM payload');
  assert.throws(()=>run('86400.000000000001'),/0 to 86400/);
  assert.throws(()=>run('0.1750000000001'),/up to twelve/);
  assert.throws(()=>run('0.175',{bits:20}),/byte-aligned/);
});
