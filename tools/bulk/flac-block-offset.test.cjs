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

test('distinguish absent, empty and mixed PADDING blocks without reading tag data',()=>{
 for(const [k,n] of [['noPad',119],['zeroPad',123]]){
  const demo=comments.quickDemos[k],text=comments.run(demo);
  assert(comments.isFictionalRun(demo));
  assert(text.includes('offset '+n+' (zero-based)'));
  assert.match(text,/Padding payload: 0 bytes/);
  assert.match(text,k==='noPad'?/No PADDING block/:/PADDING blocks: 1 .1 empty.*Total including payload: 4 bytes/);
 }
 const report=comments.run({capture:'[[0,34],[1,0],[4,73],[1,5],[1,0]]'});
 assert.match(report,/PADDING blocks: 3 .2 empty.*Header bytes: 12.*Total including payload: 17 bytes/);
 assert(report.includes('42, 123, 132.'));
});
