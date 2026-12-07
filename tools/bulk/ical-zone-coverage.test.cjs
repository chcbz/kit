'use strict';
const t=require('node:test'),a=require('node:assert/strict');
require('./free-calendar.js');
const tool=KitPack.find(x=>x.id==='ical-tzid-vtimezone-coverage-review');
const bundle=(...body)=>['BEGIN:VCALENDAR',...body,'END:VCALENDAR'].join('\r\n');
const zone=(id,empty=false)=>['BEGIN:VTIMEZONE','TZID:'+id,...(empty?[]:['BEGIN:STANDARD','END:STANDARD']),'END:VTIMEZONE'];
const event=(...lines)=>['BEGIN:VEVENT',...lines,'END:VEVENT'];
t.test('one missing zone and fixed control report position without timezone or time',()=>{
 const calendar=tool.fields[0][2];a.equal(tool.run({calendar}),tool.expected);
 a.equal(tool.reviewCsv({calendar}),'physical_start_line,issue_code\r\n17,missing_local_definition\r\n');
 a.match(tool.run({calendar:tool.cleanFixture}),/Findings: 0/);
});
t.test('unfold lines, handle parameter quoting and text escaping, compare names exactly',()=>{
 const calendar=bundle(...zone('Case\\;Zone'),...event('DTSTART;TZID="Case;',' Zone";X-OTHER="quoted:value":20261201T090000','DTEND;TZID="case;Zone":20261201T110000','DESCRIPTION:do not parse TZID=No','BEGIN:VALARM','DTSTART;TZID=Nested:20261201T090000','END:VALARM'));
 const result=tool.run({calendar});a.match(result,/references: 2; unique local definitions with an observance: 1/);
 a.match(tool.reviewCsv({calendar}),/10,missing_local_definition/);a.doesNotMatch(result,/Case;|case;|Nested/);
});
t.test('distinguishes duplicate IDs, empty observance blocks and qualified external IDs',()=>{
 const calendar=bundle(...zone('Dup'),...zone('Dup'),...zone('Empty',true),...event('DTSTART;TZID=Dup:20261201T100000','DTEND;TZID=Empty:20261201T110000','EXDATE;TZID=/External:20261201T100000','RDATE;TZID=x;TZID=y:20261201T100000'));
 const out=tool.reviewCsv({calendar});
 for(const code of ['ambiguous_local_definition','missing_observance','global_id_not_embedded','unreadable_tzid_parameter'])a.match(out,new RegExp(code));
 a.doesNotMatch(out,/External|2026|Dup|Empty/);
 a.throws(()=>tool.run({calendar:'BEGIN:VCALENDAR\nBEGIN:VEVENT\nEND:VCALENDAR'}),/Unpaired/);
});
