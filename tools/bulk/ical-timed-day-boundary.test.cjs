'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./free-ical-timed-day-boundary.js');
const tool=globalThis.KitPack.find(t=>t.id==='ical-timed-exclusive-end-local-day-review');
const demo=Object.fromEntries(tool.fields.map(([k,,v])=>[k,v]));
test('local midnight and midnight plus one minute differ',()=>{
 assert.equal(tool.run(demo),tool.expected);
 assert.match(tool.run({...demo,end:'2026-12-07T00:01:00-05:00'}),/Last included instant local date: 2026-12-07/);
 assert.match(tool.run({...demo,zone:'UTC'}),/End boundary date: same/);
 assert.equal(tool.isFictionalRun({...demo,start:'2026-12-06T23:30:00-05:00'}),true);
});
test('DST day and date-line skip use actual adjacent instants, not end minus 24 hours',()=>{
 assert.match(tool.run({start:'2026-03-08T00:00:00-05:00',end:'2026-03-09T00:00:00-04:00',zone:'America/New_York'}),/Last included instant local date: 2026-03-08/);
 assert.match(tool.run({start:'2011-12-30T09:59:59Z',end:'2011-12-30T10:00:00Z',zone:'Pacific/Apia'}),
  /Last included instant local date: 2011-12-29.*\nExclusive end instant local date: 2011-12-31/);
});
test('unresolved, nonexistent, or zero-width times do not produce a result',()=>{
 for(const start of ['2026-02-30T23:30:00Z','2026-12-07T04:30:00','2026-12-07T04:30:00-00:00','2026-12-07T04:30:00+14:01'])
  assert.throws(()=>tool.run({...demo,start}),/Start:/);
 assert.throws(()=>tool.run({...demo,end:demo.start}),/must be after/);
 assert.throws(()=>tool.run({...demo,zone:'PST'}),/IANA display zone/);
 assert.throws(()=>tool.run({...demo,zone:'Wrong/Name'}),/Unknown display zone/);
});
