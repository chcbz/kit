'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./free-database-handoff.js');
const tool=globalThis.KitPack.find(t=>t.id==='postgres-sequence-setval-next-preview');
const demo=tool.quickDemos,run=changes=>tool.run({...demo.restoredSequence,...changes});
test('same maximum can represent a gap or an occupied ID',()=>{
 assert.match(run({}),/42 .*Matches MAX.*already exists.*\nAlternative with is_called = true: 43\. Beyond MAX/);
 assert.match(tool.run(demo.gap),/41\. MAX\(id\) alone cannot tell/);
 assert.match(tool.run(demo.advanced),/43\. Beyond MAX.*\nAlternative .*42 .*already exists/);
 assert(!tool.isFictionalRun({...demo.wrap,edge:'9'}));
 assert.throws(()=>run({edge:'42.1'}),/integer/);
 assert.equal(run({edge:' '}),'First nextval: 42 (is_called is false).');
});
test('descending steps and cycling compare the actual next value, not the raw sum',()=>{
 assert.match(run({value:'41',edge:'40',increment:'-1',called:'true'}),/40\. Matches MIN/);
 assert.match(run({value:'40',edge:'40',increment:'-1',called:'true'}),/39\. Beyond MIN/);
 assert.match(run({value:'100',called:'true',edge:'1',cycle:'yes'}),/1 \(cycle wrap\)\. Matches MAX/);
 assert.match(run({value:'100',called:'true'}),/would fail.*\nAlternative .*100 .*Beyond MAX/);
 assert.match(run({value:'9007199254740992',called:'true',edge:'9007199254740993',max:'9223372036854775807'}),/9007199254740993\. Matches MAX/);
});
