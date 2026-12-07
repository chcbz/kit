'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./free-calendar.js');
const tool=globalThis.KitPack.find(t=>t.id==='ical-recurrence-override-key-review');
const sample=tool.fields[0][2], header='event_start_line,recurrence_id_line,first_matching_id_line,issue_code\r\n';
const csv=calendar=>tool.reviewCsv({calendar});
const event=(...rows)=>['BEGIN:VEVENT',...rows,'END:VEVENT'].join('\n');
const wrap=(...events)=>['BEGIN:VCALENDAR',...events,'END:VCALENDAR'].join('\n');
test('moved DTSTART values do not distinguish an exact repeated original slot',()=>{
 assert.equal(tool.run({calendar:sample}),tool.expected);
 assert.equal(csv(sample),header+'16,19,13,repeated_original_slot\r\n');
 assert.equal(csv(tool.cleanFixture),header);
 assert.equal(tool.isFictionalRun({calendar:'\uFEFF'+tool.cleanFixture.replace(/\n/g,'\r\n')+'\r\n'}),true);
});
test('respect exact UID case, time form and full date-time, not calendar day alone',()=>{
 const e=(id,value)=>event('UID:'+id,'RECURRENCE-ID'+value);
 assert.equal(csv(wrap(e('A',':20261210T010000Z'),e('A',':20261210T230000Z'),
  e('a',':20261210T010000Z'),e('A',';TZID="X":20261210T010000'),e('A',':20261210T010000'),e('A',';VALUE=DATE:20261210'))),header);
});
test('folded lines retain positions and RANGE does not change identity',()=>{
 const a=event('UID:A','RECURRENCE-ID;VALUE=DATE-TIME;TZID="X:Test":2026',' 1210T010000');
 const b=event('UID:A','RECURRENCE-ID;RANGE=THISANDFUTURE;TZID="X:Test":20261210T010000');
 assert.equal(csv(wrap(a,b)),header+'7,9,4,repeated_original_slot\r\n');
});
test('reject broken components and report unreadable overrides',()=>{
 assert.throws(()=>csv(sample.replace('END:VCALENDAR','END:VTODO')),/Unpaired/);
 assert.match(csv(wrap(event('RECURRENCE-ID;VALUE=DATE:20261210'),event('UID:A','RECURRENCE-ID;VALUE=DATE:20260229'),
  event('UID:A','RECURRENCE-ID:20261210T090000Z','RECURRENCE-ID:20261210T090000Z'))),
 /unreadable_uid[\s\S]*unreadable_recurrence_id[\s\S]*multiple_recurrence_ids/);
});
