'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./media.js');
const pair=globalThis.KitPack.find(t=>t.id==='bilingual-cue-pairer');
const src='1\n00:00:01,000 --> 00:00:02,000\nOne\n\n2\n00:00:03,000 --> 00:00:04,000\nTwo';
const other=src.replace('One','一').replace('Two','二');
test('local files and pasted tracks reject nested timing lines on either side',()=>{
 for(const key of ['src','other']){
  const bad=src.replace('\n\n','\n');
  assert.throws(()=>pair.validateFile(key,bad),/missing blank line/);
  assert.throws(()=>pair.run({src,other,[key]:bad}),/missing blank line/);
  assert.throws(()=>pair.run({src:bad,other:bad}),/missing blank line/);
 }
 assert.equal(pair.holdFailedFileInputs,true);
});
test('CRLF and a plain dialogue arrow survive; changing one boundary blocks pairing',()=>{
 pair.validateFile('src',src);
 assert.match(pair.run({src:src.replace('One','One --> two'),other:other.replaceAll('\n','\r\n')}),/One --> two\n一/);
 assert.throws(()=>pair.run({src,other:other.replace('04,000','04,250')}),/end \+250 ms/);
});
