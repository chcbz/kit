'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./media.js');
const t=KitPack.find(tool=>tool.id==='chapter-ffmetadata');
test('chapter WebVTT shares nonzero starts, boundaries, final stop and plaintext titles with FFmetadata',()=>{
 const input={src:'0:00.500 Intro & context\n1:00.005 | 中文 <end>',end:'1:23.250'};
 assert.match(t.run(input),/START=500\nEND=60005\ntitle=Intro & context/);
 assert.equal(t.chapterVtt(input),'WEBVTT\n\n00:00:00.500 --> 00:01:00.005\nIntro &amp; context\n\n00:01:00.005 --> 00:01:23.250\n中文 &lt;end&gt;\n');
 const defaultInput=Object.fromEntries(t.fields.map(([name,,value])=>[name,value]));
 assert.equal(t.run(defaultInput),t.expected);
});
test('both formats reject invalid chapter boundaries; WebVTT hours are not wrapped',()=>{
 for(const convert of [t.run,t.chapterVtt]){
  assert.throws(()=>convert({src:'0:01 One\n0:01 Two',end:'1:00'}),/Line 2: Chapter boundaries must increase/);
  assert.throws(()=>convert({src:'0:01 One',end:'0:01'}),/Program end: Chapter boundaries must increase/);
 }
 assert.match(t.chapterVtt({src:'100:00:00 Long timeline',end:'100:00:01'}),/100:00:00\.000 --> 100:00:01\.000/);
});
test('chapter timing review uses exact shared boundaries, duration and spreadsheet-safe titles',()=>{
 const input={src:'0:00.500 | 中文, "intro"\n1:00.005 | =title',end:'1:23.250'};
 assert.deepEqual(t.chapterReview(input),[
  [1,'00:00:00.500','00:01:00.005','00:00:59.505','中文, "intro"'],
  [2,'00:01:00.005','00:01:23.250','00:00:23.245','=title'],
 ]);
 assert.equal(t.chapterReviewCsv(input),'\uFEFF"chapter","start","end","duration","title"\r\n'+
  '"1","00:00:00.500","00:01:00.005","00:00:59.505","中文, ""intro"""\r\n'+
  '"2","00:01:00.005","00:01:23.250","00:00:23.245","\'=title"\r\n');
 assert.throws(()=>t.chapterReviewCsv({...input,end:'0:01'}),/Program end: Chapter boundaries must increase/);
});

test('chapter preview exposes an unmarked opening without changing export or source row numbers',()=>{
 const input={src:'\n0:00.500 Intro\n\n1:00.005 | Last',end:'1:23.250'};
 assert.deepEqual(t.chapterPreview(input),{count:2,openingGap:'00:00:00.500',rows:[
  [1,'00:00:00.500','00:01:00.005','00:00:59.505','Intro',2],
  [2,'00:01:00.005','00:01:23.250','00:00:23.245','Last',4]
 ]});
 assert.equal(t.chapterPreview({...input,src:input.src.replace('0:00.500','0:00')}).openingGap,null);
 assert.match(t.run(input),/START=500\nEND=60005/);
 assert.match(t.chapterVtt(input),/00:00:00\.500 --> 00:01:00\.005/);
 assert.equal(t.chapterReviewCsv(input).trimEnd().split('\r\n').length,3);
});
test('YouTube timing review distinguishes a short final chapter from valid FFmetadata',()=>{
 const bad={src:'0:00 Intro\n\n0:10 Main\n0:24 End',end:'0:33.999'};
 assert.deepEqual(t.chapterYouTubeReview(bad),{startsAtZero:true,count:3,short:[{chapter:3,sourceLine:4,duration:'00:00:09.999'}]});
 assert.match(t.run(bad),/START=24000\nEND=33999/);
 assert.deepEqual(t.chapterYouTubeReview({...bad,end:'0:34'}).short,[]);
 const opening={src:'0:01 Intro\n0:20 Main',end:'0:30'};
 assert.deepEqual(t.chapterYouTubeReview(opening),{startsAtZero:false,count:2,short:[]});
 assert.throws(()=>t.chapterYouTubeReview({...opening,end:'0:20'}),/Program end/);
});
