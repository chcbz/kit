'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
require('./exp-media.js');
const tool=globalThis.KitPack.find(({id})=>id==='ffprobe-chapter-boundary-audit');
const {detachedMetadata,finalM4b}=tool.quickDemos;

test('the two public chapter readbacks differ only at the final tick',()=>{
 const before=JSON.parse(detachedMetadata.src),after=JSON.parse(finalM4b.src);
 assert.equal(before.chapters[1].end,3250);
 assert.equal(after.chapters[1].end,3000);
 before.chapters[1].end=3000;
 assert.deepEqual(before,after);
 assert.equal(tool.run(detachedMetadata),'Chapters checked: 2\nFindings: 1\nChapter 2: ends after final audio');
 assert.equal(tool.run(finalM4b),'Chapters checked: 2\nFindings: 0');
 assert.match(tool.reviewCsv(detachedMetadata),/\r\n2,past_audio_end,,1250,3250,1000,3000000\r\n$/);
 assert.equal(tool.reviewCsv(finalM4b).trim().split('\n').length,1);
});

test('both fixture files stay out of real use counts even when padded or tagged',()=>{
 for(const {src} of [detachedMetadata,finalM4b]){
  const json=JSON.parse(src);
  json.chapters[0].tags={title:'Fictional label'};
  const decorated='\uFEFF'+JSON.stringify(json);
  assert.equal(tool.isFictionalRun({duration:'3.000000',src:decorated}),true);
  assert.equal(tool.isFictionalRun({duration:'3.1',src:decorated}),false);
 }
 assert.equal(tool.isFictionalRun({duration:'3',src:'not JSON'}),false);
});

test('earlier chapter can still overlap after its immediate successor ends',()=>{
 const {nestedLong,nestedShort,nestedTouch}=tool.quickDemos;
 for(const trial of [nestedLong,nestedShort,nestedTouch])assert(tool.isFictionalRun(trial));
 assert(!tool.isFictionalRun({...nestedLong,duration:'13'}));
 assert.match(tool.run(nestedLong),/Findings: 2\nChapter 2: overlaps chapter 1\nChapter 3: overlaps chapter 1$/);
 assert.match(tool.run(nestedShort),/Findings: 1\nChapter 2: overlaps chapter 1$/);
 assert.match(tool.run(nestedTouch),/Findings: 0$/);
 assert.match(tool.reviewCsv(nestedLong),/3,overlap,1,5,6,1,12000000\r\n$/);
});

test('wrong sample duration prompts for the matching exercise without counting a run',()=>{
 for(const sample of Object.values(tool.quickDemos)){
  for(const duration of ['42.242','3.0','12']){
   if(Number(duration)===Number(sample.duration))continue;
   const mixed={...sample,duration};
   assert(tool.isFictionalRun(mixed));
   assert(tool.run(mixed).startsWith('Mixed examples: this chapter exercise uses '+sample.duration+' seconds'));
  }
 }
});
