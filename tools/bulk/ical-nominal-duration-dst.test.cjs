'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./free-ical-timed-day-boundary.js');
const t=globalThis.KitPack.find(x=>x.id==='ical-nominal-duration-dst-readback');
const demo=Object.fromEntries(t.fields.map(([key,,value])=>[key,value]));
test('a Paris calendar day differs from 24 elapsed hours after spring-forward',()=>{
 assert.equal(t.run(demo),t.expected);
 assert.match(t.run({...demo,zone:'UTC'}),/Both end instants agree/);
 assert.equal(t.isFictionalRun({...demo,start:'2025-03-29T10:00:00+01:00'}),true);
});
test('Lord Howe half-hour fall-back changes the end of P2W by thirty minutes',()=>{
 const r=t.run({start:'2025-03-30T00:00:00+11:00',duration:'P2W',zone:'Australia/Lord_Howe'});
 assert.match(r,/Fixed 336 elapsed hours: .*2025-04-12T13:00:00Z/);
 assert.match(r,/Nominal P2W: .*2025-04-12T13:30:00Z/);
 assert.match(r,/Fixed end is 30 minutes earlier/);
});
test('skipped and repeated local clock times do not silently pick a UTC offset',()=>{
 const zone='America/New_York',duration='P1D';
 assert.match(t.run({zone,duration,start:'2026-03-07T02:30:00-05:00'}),/No matching instant/);
 assert.match(t.run({zone,duration,start:'2026-10-31T01:30:00-04:00'}),/Ambiguous nominal clock time; no offset selected. Matching instants: 2026-11-01T05:30:00Z, 2026-11-01T06:30:00Z/);
});
test('out-of-scope duration kinds and date range are rejected',()=>{
 for(const duration of ['P0D','P367D','PT24H','P1WT1H','P1DT','P1DT1H1S','P1DT1M1H','P1DT2.5H','P1M','-P1D','P53W'])assert.throws(()=>t.run({...demo,duration}),/up to 366 days/);
 assert.throws(()=>t.run({...demo,start:'1999-12-31T14:00:00Z'}),/2000–2099/);
 assert.throws(()=>t.run({...demo,zone:'Private/Unknown'}),/Unknown IANA zone in this browser/);
});

test('day then elapsed hour vs fixed 25 hours across both Paris transitions',()=>{
 for(const [key,hour,utc] of [['mixedSpring','12','09'],['mixedFall','10','10']]){
  const input=t.quickDemos[key],out=t.run(input);
  assert(out.includes('Fixed 25 h 0 min: '+(key==='mixedSpring'?'2025-03-30':'2025-10-26')+' '+hour+':00:00'));
  assert.match(out,/Nominal P1DT1H: .* 11:00:00 local/);
  assert(out.includes('T'+utc+':00:00Z.'));
  assert(t.isFictionalRun(input));
 }
});
test('resolve calendar step before adding elapsed time, including gaps and folds',()=>{
 const mixed=(input,duration)=>t.run({...input,duration});
 assert.match(mixed(t.quickDemos.gap,'P1DT30M'),/No matching instant/);
 assert.match(mixed(t.quickDemos.repeat,'P1DT1H'),/After the elapsed step.*06:30:00Z.*07:30:00Z/);
 assert.match(mixed({...demo,start:'2025-03-29T01:30:00+01:00'},'P1DT1H0M1S'),/Nominal P1DT1H0M1S: .*03:30:01 local/);
 assert.match(mixed(demo,'P1DT30M5S'),/10:30:05 local/);
 assert.match(mixed(demo,'P1DT45S'),/10:00:45 local/);
 assert.throws(()=>mixed({...demo,start:'2099-12-30T10:00:00Z'},'P1DT24H'),/2099/);
});
