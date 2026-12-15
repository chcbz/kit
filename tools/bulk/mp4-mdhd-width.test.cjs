'use strict';
const test=require('node:test'),a=require('node:assert/strict');
require('./free-mp4-box-handoff.js');
const t=KitPack.find(x=>x.id==='mp4-mdhd-media-duration-review');
const {narrow,wide,mediaBox}=t.quickDemos;
const read=boxHex=>t.run({...narrow,boxHex});
test('the same decimal tick count has two meanings; the raw box overrides manual values',()=>{
 for(const demo of [narrow,wide,mediaBox])a(t.isFictionalRun(demo));
 a.match(t.run(narrow),/unknown sentinel for version 0/);
 a.match(t.run(wide),/4294967295\.000000000 s/);
 a.match(read(mediaBox.boxHex),/Manual inputs ignored[\s\S]*90\.002562500 s/);
 a.match(read(mediaBox.boxHex.replace('0041eb7b','ffffffff')),/unknown sentinel for version 0/);
});
test('64-bit mdhd duration is exact with both explicit size widths',()=>{
 const body='01000000'+'00'.repeat(16)+'00000001'+'0020000000000001'+'00000000';
 for(const header of ['0000002c6d646864','000000016d6468640000000000000034']){
  a.match(read(header+body),/9007199254740993\.000000000 s/);
  a.match(read(header+body.replace('0020000000000001','f'.repeat(16))),/unknown sentinel for version 1/);
 }
});
test('reject unrelated type, mismatched sizes, unsupported flags and zero timescale',()=>{
 for(const [src,to] of [['6d646864','6d766864'],['00000020','00000021'],['00000020','00000000'],['00000000','01000000'],['00000000','00000001'],['0000bb80','00000000']])
  a.throws(()=>read(mediaBox.boxHex.replace(src,to)));
 a.throws(()=>read(mediaBox.boxHex+'ff'));
});
const box=KitPack.find(x=>x.id==='mp4-box-header-size-readback');
test('UUID offset subtraction keeps large integers exact and stops for a partial header',()=>{
 const {uuidFits,uuidShort}=box.quickDemos;
 a(box.isFictionalRun(uuidFits)&&box.isFictionalRun(uuidShort));
 a.match(box.run(uuidFits),/start: 40[\s\S]*payload: 8 bytes[\s\S]*Fits/);
 a.match(box.run(uuidShort),/extends 1 byte past/);
 a.match(box.run({...uuidFits,remaining:'9007199254741033 - 9007199254740993'}),/start: 40/);
 for(const remaining of ['100 - 101','100 - 69','100 - 0 - 1','1+2','100 - -3'])
  a.throws(()=>box.run({...uuidFits,remaining}));
 a.match(box.run({header:'000000006d646174',remaining:'0x80 - 0x10'}),/payload: 104 bytes/);
});
