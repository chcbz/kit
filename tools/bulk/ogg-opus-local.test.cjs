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

const {compareEnd}=require('./ogg-opus-local.js');
test('SMIL end vs sample clock without millisecond rounding',()=>{
 const {granule,skip}=parse(sample);
 for(const t of ['1','1.000s','1000ms'])assert.match(compareEnd(granule,skip,t),/Exact match/);
 assert.match(compareEnd(granule,skip,'1001ms'),/48 samples per channel after/);
 assert.match(compareEnd('48313','312','1s'),/1 sample per channel before/);
 assert.match(compareEnd('48311','312','1s'),/1 sample per channel after/);
 assert.match(compareEnd('0','0','0.000000001ms'),/0[.]000000048 samples/);
 assert.match(compareEnd('9600000000000001','0','200000000000s'),/1 sample per channel before/);
});
test('reject invalid clocks, sentinels and unsupported units',()=>{
 for(const t of ['','-1s','1m','1e4','00:01','1.1234567890'])assert.throws(()=>compareEnd('1','0',t));
 for(const g of ['-1','1','9223372036854775808',''])assert.throws(()=>compareEnd(g,'2','1s'));
 assert.throws(()=>compareEnd('70000','65536','1s'));
});

test('non-final audio granules follow packet endings, not the continuation flag',()=>{
 const split=(g,first=[])=>Buffer.concat([sample.subarray(0,94),
   page(2,0,g,[...first,Buffer.alloc(255)]),page(3,5,59971,[Buffer.from([1])])]);
 assert.equal(parse(split(-1)).pages,4);
 for(const g of [0,4000,-2])assert.throws(()=>parse(split(g)),/Page 2 completes no audio packet/);
 const complete=[Buffer.from([0xf8,255,254])];
 assert.equal(parse(split(960,complete)).pages,4);
 assert.throws(()=>parse(split(-1,complete)),/Expected a nonnegative granule/);
 const damaged=split(4000);damaged[126]^=1;
 assert.throws(()=>parse(damaged),/checksum/);
});
