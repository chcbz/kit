'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./free-calendar.js');
const tool=globalThis.KitPack.find(t=>t.id==='ical-exdate-start-kind-review');
const event=(...lines)=>['BEGIN:VEVENT',...lines,'END:VEVENT'].join('\n');
const csv=src=>tool.reviewCsv({event:src});
const header='property_start_line,value_position,issue\r\n';
test('folded comma lists retain the originating physical line; type and time basis stay separate',()=>{
 const src=event('DTSTART;TZID="Europe/Vienna":20261108T100000','EXDATE;VALUE=DATE:20261115,',' 20261122',
  'EXDATE:20261206T090000Z','EXDATE;TZID=Europe/Vienna:20261213T100000');
 assert.equal(csv(src),header+'3,1,date_kind_mismatch\r\n3,2,date_kind_mismatch\r\n5,1,time_basis_review\r\n');
});
test('DATE, implicit DATE-TIME, invalid date and contradictory parameters give different findings',()=>{
 const src=event('DTSTART;VALUE=DATE:20260228','EXDATE;VALUE=DATE:20260229','EXDATE:20260301',
  'EXDATE;VALUE=DATE;TZID=X:20260301','EXDATE:20260301T100000','EXDATE;VALUE=DATE:20260302');
 assert.equal(csv(src),header+'3,1,invalid_value\r\n4,1,invalid_value\r\n5,,invalid_parameters\r\n6,1,date_kind_mismatch\r\n');
});
test('master scope is not a detached event, malformed component or repeated DTSTART',()=>{
 const a=event('DTSTART:20261201T100000Z');
 assert.match(tool.run({event:a}),/no exclusions checked/);
 assert.throws(()=>csv(event('DTSTART:20261201T100000Z','RECURRENCE-ID:20261201T100000Z')),/master VEVENT/);
 assert.throws(()=>csv(event('DTSTART:20261201T100000Z','DTSTART:20261202T100000Z')),/master VEVENT/);
 assert.throws(()=>csv('BEGIN:VCALENDAR\n'+a+'\n'+a+'\nEND:VCALENDAR'),/exactly one VEVENT/);
 assert.throws(()=>csv(a.replace('END:VEVENT','END:VCALENDAR')),/Unpaired/);
 assert.throws(()=>csv(event('DTSTART;TZID=X:20261201T100000Z')),/valid DTSTART/);
});
test('VTIMEZONE and nested components do not leak into the event report',()=>{
 const src=['BEGIN:VCALENDAR','BEGIN:VTIMEZONE','BEGIN:STANDARD','EXDATE:20261208Q100000','END:STANDARD','END:VTIMEZONE',
 'BEGIN:VEVENT','DTSTART:20261201T100000Z','SUMMARY:PRIVATE','BEGIN:VALARM','EXDATE:20260015','END:VALARM',
 'EXDATE;X-NOTE="literal:;hint":20261203T100000Z','END:VEVENT','END:VCALENDAR'].join('\r\n');
 assert.equal(csv(src),header);
 assert.match(tool.run({event:src}),/EXDATE properties: 1; values with readable parameters: 1/);
});
