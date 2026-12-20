'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-database-handoff.js');
const t=KitPack.find(x=>x.id==='postgres-copy-csv-null-review');
test('same zero change count, different outcomes for intentionally empty text',()=>{
 for(const [name,n,b,a] of [['copyPlain',1,1,0],['copyBoth',0,2,2],['copySecond',0,1,1]]){
  const f=t.quickDemos[name],r=t.run(f);
  assert(t.isFictionalRun(f));assert(r.startsWith('After save: '+n+' '));
  for(const [label,count] of [['Original',b],['Saved',a]])
   assert(r.includes(label+': '+count+' SQL NULL, '+(2-count)+' empty string(s), 2 nonempty text.'));
  assert.doesNotMatch(r,/XY|note/);
 }
});
test('nonempty custom marker stays text when quoted unless forced',()=>{
 const r=t.run({record:'hidden,"MISSING",',saved:'hidden,MISSING,',marker:'MISSING',forceNull:'',forceNotNull:''});
 assert.match(r,/Original: 0 SQL NULL, 1 empty string[(]s[)], 2 nonempty text/);
 assert.match(r,/Saved: 1 SQL NULL, 1 empty string[(]s[)], 1 nonempty text/);
 assert.doesNotMatch(r,/hidden|MISSING/);
});
