'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./exp-media.js');
const t=globalThis.KitPack.find(t=>t.id==='podcast-rss-chapters-readiness');

test('chapter controls isolate a duplicate start and do not count as real runs',()=>{
 const {duplicateStart,distinctStart}=t.quickDemos;
 const src=JSON.parse(duplicateStart.src);
 src.chapters[1].startTime=1;
 assert.deepEqual(src,JSON.parse(distinctStart.src));
 assert.match(t.run(duplicateStart),/Findings: 1\nChapter 2: duplicate startTime \(first seen at chapter 1\)$/);
 assert.match(t.run(distinctStart),/Findings: 0$/);
 for(const demo of Object.values(t.quickDemos))
  assert.ok(t.isFictionalRun({src:JSON.stringify(JSON.parse(demo.src))}));
});

test('report the first matching position including hidden markers, never private content',()=>{
 const chapters=[{startTime:-1},{startTime:0.5,toc:false},{startTime:20},{startTime:0.5},{startTime:0.5}];
 const src=JSON.stringify({version:'1.2.0',chapters:chapters.map(c=>({...c,title:'Private',url:'https://private.example/'}))});
 assert.ok(!t.isFictionalRun({src}));
 const report=t.run({duration:120,src});
 for(const n of [4,5])assert.ok(report.includes('Chapter '+n+': duplicate startTime (first seen at chapter 2)'));
 assert.match(report,/Chapter 4: startTime moves backward/);
 assert.doesNotMatch(report,/private/i);
});
