'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./free-merchant-feed.js');
const t=KitPack.find(x=>x.id==='merchant-feed-expiry-refresh-readback');
const refresh='2026-12-01T00:00Z';
test('published default remains reproducible',()=>{
 assert.equal(t.run(Object.fromEntries(t.fields.map(([k,,v])=>[k,v]))),t.expected);
});
test('one offset changes which boundary wins',()=>{
 for(const [expiry,pattern] of [['2026-12-31T01:00+0200',/explicit expiration controls/],['2026-12-31T01:00Z',/refresh boundary controls/]]){
  const result=t.run({refresh,expiry});
  assert.match(result,pattern);assert.match(result,/60 minutes/);
  assert(t.isFictionalRun({refresh,expiry}));
 }
 assert.match(t.run({refresh,expiry:'2026-12-31T01:00+01:00'}),/boundary tie/);
});
test('leap day and past expiry are distinct from omitted expiry',()=>{
 const blank=t.run({refresh:'2024-02-29T23:30-0200',expiry:''});
 assert.match(blank,/2024-03-31T01:30:00/);assert.doesNotMatch(blank,/Infinity|Gap between/);
 assert.match(t.run({refresh,expiry:refresh}),/at or before/);
 assert.throws(()=>t.run({refresh:'2026-02-29T01:00Z'}),/calendar/);
 assert.throws(()=>t.run({refresh,expiry:'2026-12-31T01:00'}),/numeric offset/);
});
