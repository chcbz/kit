'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-audio-container.js');
const find=id=>KitPack.find(t=>t.id===id);
const comments=find('flac-vorbis-comment-block-review'),md5=find('flac-streaminfo-md5-handoff-review');
test('count marker, all block headers and payloads, not trailing frame bytes',()=>{
 const capture=JSON.stringify([[0,34],[4,8],[1,9],[4,39]]);
 assert.match(comments.run({capture}),/zero-based\): 42, 67\.\nComment payload: 47 bytes. Padding payload: 9 bytes.\nFirst byte after metadata: offset 110 /);
 assert.match(comments.run({capture:'[[0,34]]'}),/offset 42 /);
 const large=JSON.stringify([[0,34],...Array(256).fill([1,16777215])]);
 assert.match(comments.run({capture:large}),/offset 4294968106 /);
});
test('retag pair layouts are excluded from live usage',()=>{
 for(const [key,n] of [['beforeTags',86],['afterTags',1149]]){
  const x=comments.quickDemos[key];
  assert.ok(comments.isFictionalRun(x));
  assert.ok(comments.run(x).includes('offset '+n+' '));
 }
});
test('first and last signature byte, no digest exposure or unknown comparison',()=>{
 for(const i of [0,15]){
  const bytes='ab'.repeat(16),after=bytes.slice(0,i*2)+'ff'+bytes.slice(i*2+2);
  const result=md5.run({bytes,after});
  assert.ok(result.includes('1 of 16. First difference: byte '+(i+1)+' (native FLAC offset '+(26+i)+','));
  assert.ok(!result.includes(after)&&!result.includes(bytes));
 }
 for(const x of Object.values(md5.quickDemos))assert.ok(md5.isFictionalRun(x));
 assert.doesNotMatch(md5.run(md5.quickDemos.unknownDigest),/First difference/);
 assert.doesNotMatch(md5.run(md5.quickDemos.retagMatch),/First difference/);
});
