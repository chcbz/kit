'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-mp4-edit-gap.js');
const [tool]=KitPack;
const base=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
const head=base.entries.split('\n')[0];
const run=rows=>tool.run({...base,entries:head+'\n'+rows});
test('separates movie leading gap from track media origin',()=>{
 assert.equal(tool.run(base),tool.expected);
 assert.match(tool.run({...base,entries:tool.editGapControl}),/Declared leading gap: 0 movie ticks[\s\S]*24000 track ticks = 0.500000000/);
 assert.match(run('200\t-1\t1\n800\t-1\t1\n400\t0\t1\n700\t-1\t1'),/Leading empty edits: 2[\s\S]*1000 movie ticks[\s\S]*Later empty edits: 1[\s\S]*2100 movie ticks/);
 assert.doesNotMatch(run('123\t-1\t1'),/First media edit/);
 assert.match(run('123\t-1\t1'),/All entries are empty; there is no media start/);
});
test('exact integer widths and opposite timescales without floating point',()=>{
 const report=tool.run({movie:'3',media:'7',entries:head+'\n18446744073709551615\t-1\t1\n1\t1\t1'});
 assert.match(report,/18446744073709551615 movie ticks = 6148914691236517205.000000000/);
 assert.match(report,/1 track ticks = 0.142857142/);
 assert.match(report,/18446744073709551616 movie ticks/);
});
test('unsupported rate, missing fields and illegal values fail closed',()=>{
 assert.match(run('2\t0\t0x00010000'),/Leading empty edits: 0/);
 for(const bad of ['2\t-2\t1','2\t0\t0','2\t0\t1.5','2\t0\t0x00010001','2\t0\t0x0001','-1\t0\t1','2\t0','2\t0\t1\t','18446744073709551616\t0\t1','2\t9223372036854775808\t1'])
  assert.throws(()=>run(bad),/Line 2/);
 assert.throws(()=>tool.run({...base,movie:'0'}),/positive/);
 assert.throws(()=>tool.run({...base,entries:''}),/exact TSV/);
});
test('both downloadable tables, including BOM and CRLF variants, are not real uses',()=>{
 for(const entries of [base.entries,tool.editGapControl])
  assert(tool.isFictionalRun({...base,entries:'\uFEFF'+entries.replaceAll('\n','\r\n')+'\r\n'}));
 assert(!tool.isFictionalRun({...base,entries:base.entries.replace('3000','3001')}));
});

test('gap controls keep the media origin fixed and are not user runs',()=>{
 for(const [name,ticks] of [['withGap',8000],['noGap',5000]]){
  const values={...base,...tool.quickDemos[name]};
  assert(tool.isFictionalRun(values));
  const report=tool.run(values);
  assert(report.includes('24000 track ticks = 0.500000000 s into the media'));
  assert(report.includes('Total declared edit duration: '+ticks+' movie ticks'));
 }
});
