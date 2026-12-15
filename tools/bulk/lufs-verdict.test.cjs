'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./exp-media.js');
const t=globalThis.KitPack.find(x=>x.id==='lufs-meter-verdict-compare');
const base=Object.fromEntries(t.fields.map(([k,,v])=>[k,v]));
const input=src=>({min:'-22',max:'-16',src:'clip\tmeter_a\tmeter_b\n'+src});
test('verdict agreement is not a pass or a reading match',()=>{
 assert.equal(t.run(base),t.expected);
 assert.match(t.run(t.quickDemos.opposite),/disagreements: 0[\s\S]*opposite sides: 1[\s\S]*gap: 10 LU/);
 assert.match(t.run(t.quickDemos.boundary),/disagreements: 1[\s\S]*A outside, B inside/);
 for(const x of [base,...Object.values(t.quickDemos)])assert.ok(t.isFictionalRun({...x,src:'\ufeff'+x.src.replaceAll('\n','\r\n')+'\r\n'}));
});
test('millidecimals, inclusivity, physical lines and untrusted labels',()=>{
 const v=input('=private\t-22.001\t-22\n\nB\t-16\t-15.999\nC\t-22\t-16\nD\t-15\t+1');
 assert.equal(t.reviewCsv(v),'line,meter_a_status,meter_b_status,absolute_gap_lu,verdict\r\n2,below,inside,0.001,disagree\r\n4,inside,above,0.001,disagree\r\n5,inside,inside,6,both_inside\r\n6,above,above,16,both_above\r\n');
 assert.doesNotMatch(t.run(v),/private/);
 assert.ok(!t.isFictionalRun(v));
 assert.throws(()=>t.run({...v,min:'-10'}),/Minimum/);
});
test('TSV validation rejects malformed imports; all 2000 clips export beyond the preview',()=>{
 const v=input(Array.from({length:2000},(_,i)=>i+'\t-23\t-15').join('\n'));
 assert.match(t.run(v),/Showing 60 of 2000/);
 assert.equal(t.reviewCsv(v).trimEnd().split('\r\n').length,2001);
 for(const bad of [v.src+'\nother\t0\t0','x',input('foo\t-18.0004\t0').src,input('a\t1\t2\na\t2\t3').src])
  assert.throws(()=>t.validateTsvFile('src',bad));
});
