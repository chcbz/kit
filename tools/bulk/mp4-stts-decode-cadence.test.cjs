'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
require('./free-mp4-box-handoff.js');
const [tool,tie]=['mp4-stts-decode-cadence-review','mp4-stts-decode-duration-tieout'].map(id=>globalThis.KitPack.find(t=>t.id===id));
const defaults=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
const run=overrides=>tool.run({...defaults,...overrides});
test('same decode time but 24 or 30 samples, with independent expected-count tie-out',()=>{
 assert.equal(run(),tool.expected);
 assert.match(run({table:'30,1000'}),/Distinct sample deltas: 1\. Average: 30 samples\/s\.\nNominal 30 fps equals/);
 assert.match(tie.run(tie.handcheckExample),/24 \(difference -6\)\.\nTable decode duration: 30000 ticks \(difference 0\)/);
});
test('exact fractional rate, repeated delta aggregation and byte-clock distinction',()=>{
 assert.match(run({table:'1,1001\n3,1001',nominal:'30000/1001'}),/Average: 30000\/1001 samples\/s\.\nNominal 30000\/1001 fps equals[\s\S]*1001 ticks: 4 samples/);
 assert.match(run({table:'1,1000\n1,1002',nominal:'30000/1001'}),/Distinct sample deltas: 2[\s\S]*equals the aggregate/);
});
test('zero duration stays undefined; invalid tables and fractions do not pass',()=>{
 assert.match(run({table:'1,0'}),/undefined \(total duration is zero\)[\s\S]*Zero-delta samples are present/);
 for(const overrides of [{table:'1,2,3'},{table:'0,1001'},{nominal:'30/0'},{scale:'0'}])assert.throws(()=>run(overrides));
});
test('synthetic cases do not count as actual use',()=>{
 assert.equal(tool.isFictionalRun(defaults),true);
 assert.equal(tool.isFictionalRun({...defaults,table:'30,1000',nominal:''}),true);
 assert.equal(tie.isFictionalRun(tie.handcheckExample),true);
 assert.equal(tool.isFictionalRun({...defaults,table:'2,1000'}),false);
});
test('equal totals and averages can hide different boundaries',()=>{
 const {mixed,uniform}=tie.quickDemos;
 assert.equal(tie.run(mixed),tie.run(uniform));
 for(const [key,n] of [['mixed',2],['uniform',1]]){
  const input=tool.quickDemos[key];
  assert.ok(tool.run(input).includes('Distinct sample deltas: '+n+'. Average: 30 samples/s.'));
  assert.equal(tool.isFictionalRun(input),true);
  assert.equal(tie.isFictionalRun(tie.quickDemos[key]),true);
 }
 assert.deepEqual(tie.reviewCsv(mixed).trim().split('\r\n').slice(1),['1,1,2,500,0,1000','2,3,4,1500,1000,4000']);
 assert.match(tie.reviewCsv(uniform),/1,1,4,1000,0,4000/);
});
test('ordered intervals keep zero deltas and exact 64-bit values',()=>{
 const x={...tie.quickDemos.mixed,table:'4294967295,4294967295\n1,0'};
 assert.match(tie.reviewCsv(x),/2,4294967296,4294967296,0,18446744065119617025,18446744065119617025/);
 assert.throws(()=>tie.reviewCsv({...x,ticks:'?'}));
});
