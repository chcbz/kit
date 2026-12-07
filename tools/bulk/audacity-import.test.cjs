'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
const {decodeLabelFile}=require('./audacity-file-import.js');
test('decodes UTF-8 and both marked UTF-16 byte orders without losing label text',()=>{
 const source='0\t1\tRoom tone – 静けさ\r\n';
 const le=Buffer.from('\ufeff'+source,'utf16le');
 const be=Buffer.from(le).swap16();
 for(const bytes of [Buffer.from(source),Buffer.from('\ufeff'+source),le,be])
  assert.equal(decodeLabelFile(bytes,100),source);
});
test('withholds malformed, unmarked UTF-16, blank or oversized source text',()=>{
 assert.throws(()=>decodeLabelFile(Buffer.from([0xff,0xfe,0x61]),100),/byte-order/);
 assert.throws(()=>decodeLabelFile(Buffer.from('0\t1\tLabel','utf16le'),100),/plain label text/);
 assert.throws(()=>decodeLabelFile(Buffer.from(' \n'),100),/no label text/);
 assert.throws(()=>decodeLabelFile(Buffer.from('0\t1\tLabel'),2),/2 characters/);
});
