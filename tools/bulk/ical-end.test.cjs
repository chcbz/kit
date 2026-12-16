'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-calendar.js');
const tool=KitPack.find(t=>t.id==='ical-all-day-dtend-readback');
const file=s=>tool.readAllDayFile(new Blob([s]));
const sample=tool.allDayFixtures[4];
test('local leap-day fixture and manual dates agree',async()=>{
 const {dates,fictional}=await file(sample);
 assert(fictional&&tool.isFictionalRun(dates));
 assert.equal(tool.run(dates),tool.run(tool.quickDemos.leapDate)+'\nEquivalent exclusive DTEND;VALUE=DATE:20240301.');
 assert.equal(tool.run({start:'20261101',end:'20261104'}),tool.expected);
});
test('weeks roll over the year, VALARM duration is ignored',async()=>{
 const s=sample.replace('20240228','20261229').replace('DURATION:P2D','duration:+p1w\r\nBEGIN:VALARM\r\nDURATION:PT10M\r\nEND:VALARM');
 const {dates,fictional}=await file(s);
 assert(!fictional&&!tool.isFictionalRun(dates));
 assert.match(tool.run(dates),/2027-01-04.*\nCalendar days: 7.*\n.*20270105/);
});
test('reject mixed end properties, invalid units, duplicate and overflowing values',async()=>{
 for(const value of ['P1D\r\nDTEND;VALUE=DATE:20240301','P1D\r\nDURATION:P1D','PT24H','P0D','-P1W','P1DT1H','P9999999999999999999D','P1D\r\nRRULE:FREQ=YEARLY']){
  await assert.rejects(file(sample.replace('DURATION:P2D','DURATION:'+value)));
 }
 assert.throws(()=>tool.run({start:'99991231',end:'P1D'}),/year range/);
 assert.throws(()=>tool.run({start:'20240101',end:'P0W'}),/positive/);
});

test('visible days use overlap, including a Sunday start before the view',async()=>{
 const {priorWeek,priorWeekDuration}=tool.quickDemos;
 const {dates,fictional}=await file(tool.allDayFixtures[5]);
 assert(fictional);
 const out=tool.run(priorWeek);
 assert.equal(out,tool.run({...dates,week:'20261214'}));
 assert.match(out,/Days in this view: 2 of 7\.\n2026-12-14\n2026-12-15$/);
 assert.ok(tool.run(priorWeekDuration).endsWith('2026-12-14\n2026-12-15'));
 assert.ok(tool.isFictionalRun(priorWeek)&&!tool.isFictionalRun({...priorWeek,week:'20261215'}));
});
test('seven-day view handles both boundaries and dates over year and leap day',()=>{
 const count=(week,start,end)=>tool.run({week,start,end}).match(/Days in this view: (\d)/)[1];
 assert.equal(count('20261216','20261213','20261216'),'0');
 assert.equal(count('20261216','20261223',''),'0');
 assert.equal(count('20261216','20261222',''),'1');
 assert.equal(count('20261229','20260101','20280101'),'7');
 assert.equal(count('20240229','20240228','P2D'),'1');
 assert.equal(count('99991225','99991231',''),'1');
 assert.throws(()=>count('99991226','99991231',''),/year range/);
 assert.throws(()=>count('20260229','20261231',''),/valid calendar/);
});
