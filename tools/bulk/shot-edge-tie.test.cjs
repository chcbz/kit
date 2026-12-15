'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./exp-media.js');
const t=KitPack.find(x=>x.id==='srt-shot-edge-distance');
test('nearest cut ties show both signs, not two edges; CSV keeps earlier sign',()=>{
 const {betweenCuts:a,laterCut:b}=t.quickDemos;
 assert.match(t.run(a),/Nearby offsets: 1\nCue position 1 end: tie: \+40 ms from earlier cut \/ -40 ms from later cut/);
 assert.equal(t.reviewCsv(a),'cue_position,edge,offset_ms\r\n1,end,40\r\n');
 assert.match(t.run(b),/end: -39 ms from nearest cut/);
 assert.match(t.run({...a,window:'39'}),/Nearby offsets: 0/);
 assert.ok(t.isFictionalRun(a)&&t.isFictionalRun(b));
 assert.ok(!t.isFictionalRun({...a,src:a.src+'!'}));
});
test('unsorted and duplicate cuts, inclusive windows and exact matches against brute force',()=>{
 const cuts=[2000,1920,1920,2042];
 for(let ms=1880;ms<=2082;ms++){
  const clock=n=>'00:00:0'+(n/1000).toFixed(3).replace('.',',');
  const x={src:'1\n00:00:01,000 --> '+clock(ms)+'\nEnd',cuts:cuts.map(clock).join('\n'),window:'40'};
  const ds=[...new Set(cuts)].map(n=>ms-n).sort((a,b)=>Math.abs(a)-Math.abs(b)||b-a);
  const {found,exact}=t.review(x);
  assert.equal(exact,Number(ds[0]===0));
  assert.equal(found.length,Number(ds[0]!==0&&Math.abs(ds[0])<=40));
  if(found.length){assert.equal(found[0].delta,ds[0]);assert.equal(found[0].tied,ds[0]===-ds[1]);}
 }
});
