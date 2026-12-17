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
test('boundary call index survives wrap, skipped steps and more than 2^63 calls',()=>{
 assert.match(tool.run(demo.gap),/Call 2 first reaches MAX\(id\) = 42/);
 assert.match(tool.run(demo.delayedWrap),/Call 2 first reaches MAX\(id\) = 6/);
 assert.match(tool.run(demo.skipEdge),/No call reaches MAX\(id\) = 7/);
 assert.match(run({value:'-9223372036854775808',min:'-9223372036854775808',
  max:'9223372036854775807',edge:'9223372036854775807'}),/Call 18446744073709551616 first/);
});
test('compare with enumerated sequence calls in both directions',()=>{
 for(const increment of [-5,-2,-1,1,2,5])for(const called of [true,false])for(const cycle of [true,false])
 for(let value=-2;value<=2;value++)for(let edge=-3;edge<=3;edge++){
  const seen=new Set();let n=value;
  for(let i=1;i<=12;i++){
   if(i>1||called)n+=increment;
   if(n< -2||n>2){
    if(!cycle)break;
    n=increment>0?-2:2;
   }
   if(seen.has(n))break;
   seen.add(n);
   if(n===edge)break;
  }
  const text=run({value:String(value),called:String(called),cycle:cycle?'yes':'no',increment:String(increment),min:'-2',max:'2',edge:String(edge)});
  assert(text.includes(seen.has(edge)?'Call '+seen.size+' first reaches':'No call reaches'),text);
 }
});
