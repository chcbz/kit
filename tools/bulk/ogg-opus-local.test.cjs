'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {parse,crc}=require('./ogg-opus-local.js'),{fixture,page}=require('./ogg-opus-silence.cjs');
const sample=fixture();
test('Ogg CRC independent check vector and sample',()=>{
 assert.equal(crc(Buffer.from('123456789'),0,9),0x89a1897f);
 assert.deepEqual(parse(sample),{granule:'59971',skip:'11971',pages:3});
});
test('missing, truncated, corrupted or chained streams',()=>{
 for(const n of [0,26,47,94,sample.length-1])assert.throws(()=>parse(sample.subarray(0,n)));
 const bad=Buffer.from(sample);bad[44]^=1;assert.throws(()=>parse(bad),/checksum/);
 assert.throws(()=>parse(Buffer.concat([sample,sample])),/Chained/);
});
test('signed granule and exact integer above 2^53',()=>{
 const stream=(seq,g)=>Buffer.concat([sample.subarray(0,94),page(seq,4,g,[Buffer.from([0xf8,255,254])])]);
 assert.throws(()=>parse(stream(2,-1)),/usable/);
 assert.throws(()=>parse(stream(3,59971)),/sequential/);
 assert.equal(parse(stream(2,9007199254740993n)).granule,'9007199254740993');
});
