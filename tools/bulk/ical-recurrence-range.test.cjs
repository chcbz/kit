'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('./free-calendar.js');
const t=globalThis.KitPack.find(x=>x.id==='ical-recurrence-range-roundtrip-check');
const before=t.fields[0][2],after=t.fields[1][2],caseControl=t.cleanFixture;
const header='before_recurrence_id_line,after_recurrence_id_line,before_scope,after_scope,change_code\r\n';
test('iCalendar range readback reports loss, addition, and case-only control',()=>{
 assert.equal(t.run({before,after}),t.expected);
 assert.equal(t.reviewCsv({before,after}),header+'13,13,this_and_future,single,range_removed\r\n');
 assert.equal(t.reviewCsv({before:after,after:before}),header+'13,13,single,this_and_future,range_added\r\n');
 assert.equal(t.reviewCsv({before,after:caseControl}),header);
});
test('iCalendar range readback preserves folded line start and ignores moved DTSTART',()=>{
 const a='\uFEFF'+before.replace('RANGE=THIS','\n RANGE=THIS').replaceAll('\n','\r\n');
 const b=after.replace('DTSTART:20261217T110000Z','DTSTART:20261217T120000Z').replace('VERSION:2.0','VERSION:2.0\nX-LOCAL:private-value');
 assert.equal(t.reviewCsv({before:a,after:b}),header+'13,14,this_and_future,single,range_removed\r\n');
 assert.equal(t.isFictionalRun({before:'\uFEFF'+before.replaceAll('\n','\r\n')+'\r\n',after:caseControl}),true);
 assert.equal(t.isFictionalRun({before:a,after:b}),false);
});
test('iCalendar range readback skips unmatched, ambiguous and unreadable declarations',()=>{
 for(const b of [after.replace('20261217T090000Z','20261218T090000Z'),after.replaceAll('fictional-series','other-series')]){
  assert.match(t.run({before,after:b}),/Unpaired readable keys \(before \/ after\): 1 \/ 1/);
  assert.equal(t.reviewCsv({before,after:b}),header);
 }
 const copy=after.split('\n').slice(9,15).join('\n')+'\n';
 assert.match(t.run({before,after:after.replace('END:VCALENDAR',copy+'END:VCALENDAR')}),/ambiguous keys skipped: 1/);
 const bad=before.replaceAll('THISANDFUTURE','THISANDPRIOR');
 assert.match(t.run({before,after:bad}),/Unreadable overrides \(before \/ after\): 0 \/ 1/);
 assert.equal(t.reviewCsv({before,after:bad}),header);
 assert.throws(()=>t.run({before,after:after.replace('END:VCALENDAR','END:VTODO')}),/After: Unpaired/);
});
