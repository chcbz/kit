'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
require('./media.js');
const run=globalThis.KitPack.find(t=>t.id==='subtitle-offset-copy').run;

const sample='1\n00:00:01,000 --> 00:00:03,000\nFirst visible line.';
test('reports negative bound and permits a cue starting exactly at zero',()=>{
  assert.throws(()=>run({src:sample,offset:-1001}),
    /Cue position 1 would start before zero.*-1000 to 359996999 ms.*No SRT was created/);
  assert.equal(run({src:sample,offset:-1000}),'1\n00:00:00,000 --> 00:00:02,000\nFirst visible line.');
});
test('uses time extrema, not block IDs or chronological input order',()=>{
  const src='58\n99:59:57,000 --> 99:59:59,990\nEnd\n\n12\n00:00:00,009 --> 00:00:00,010\nStart';
  assert.throws(()=>run({src,offset:10}),/Cue position 1 would end after 99:59:59,999.*-9 to 9 ms/);
  assert.throws(()=>run({src,offset:-10}),/Cue position 2 would start before zero.*-9 to 9 ms/);
  assert.equal(run({src,offset:9}),'1\n99:59:57,009 --> 99:59:59,999\nEnd\n\n2\n00:00:00,018 --> 00:00:00,019\nStart');
});
test('does not mask invalid source timing or round fractional offsets',()=>{
  assert.throws(()=>run({src:sample,offset:0.5}),/Whole number required/);
  assert.throws(()=>run({src:sample.replace('00:00:03,000','00:00:00,000'),offset:0}),/Cue duration must be positive/);
});
