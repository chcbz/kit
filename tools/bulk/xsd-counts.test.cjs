'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-xml-schema-handoff.js');
const tool=globalThis.KitPack.find(t=>t.id==='xsd-particle-occurrence-count-review');
const review=(seen,min='',max='')=>tool.run({seen,min,max});
test('one count keeps its original output; absent bounds both mean one',()=>{
 assert.equal(review('4','1','3'),tool.expected);
 assert.equal(review('1\r\n'),'Occurrence bound: 1 through 1.\nObserved: 1. Within bounds.');
});
test('equal totals are not interchangeable across parents',()=>{
 assert.match(review('0\r\n2\r\n'),/below: 1; above: 1; within: 0/);
 assert.match(review('1\n1'),/within: 2/);
 assert.match(review('0\n2','0'),/below: 0; above: 1/);
 assert.match(review('0\n9007199254740993','','unbounded'),/below: 1; above: 0; within: 1/);
 for(const input of Object.values(tool.quickDemos))assert.ok(tool.isFictionalRun(input));
 assert.ok(!tool.isFictionalRun({min:'1',max:'1',seen:'1\n2'}));
});
test('row numbers survive mixed line endings; no silent blank counts',()=>{
 assert.throws(()=>review('0\n\n3'),/line 2/);
 assert.throws(()=>review('1\r2\r-3'),/line 3/);
 assert.match(review('1\n'.repeat(500)),/within: 500/);
 assert.throws(()=>review('1\n'.repeat(501)),/500/);
 assert.throws(()=>review('0','2','1'),/exceeds/);
});
