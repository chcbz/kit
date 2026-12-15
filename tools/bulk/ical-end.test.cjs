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
