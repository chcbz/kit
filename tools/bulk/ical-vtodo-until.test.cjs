'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
require('./free-calendar.js');
const [batch,single]=['ical-vtodo-until-kind-batch-review','ical-rrule-until-kind-review'].map(id=>globalThis.KitPack.find(t=>t.id===id));
const fixture=batch.fields[0][2],run=tasks=>batch.run({tasks});
const wrap=(...lines)=>['BEGIN:VTODO',...lines,'END:VTODO'].join('\n');
test('tasks without and with due times are checked against DTSTART, not DUE',()=>{
 assert.equal(run(fixture),batch.expected);
 assert.match(run(batch.cleanFixture),/Findings: 0\./);
 assert.match(single.run(single.taskUntilDemo),/For UTC DTSTART.*UTC/);
 assert.equal(batch.reviewCsv({tasks:fixture}),'task_start_line,dtstart_line,rrule_line,issue_code\r\n4,7,8,until_not_utc\r\n');
});
test('folded starts report the original physical RRULE line and nested alarms are not task rules',()=>{
 const task=wrap('DTSTART;VALUE=DATE:20261207','RRULE:FREQ=DAILY;',' UNTIL=20261209T000000Z','BEGIN:VALARM','RRULE:FREQ=DAILY;UNTIL=bad','END:VALARM');
 assert.match(run(task),/Task at line 1, RRULE at line 3: DATE DTSTART/);
 assert.match(run(task),/Findings: 1\./);
});
test('detached versions, open rules, ambiguity and invalid starts stay distinct',()=>{
 assert.match(run(wrap('RECURRENCE-ID:20261209T090000Z','RRULE:FREQ=DAILY;UNTIL=bad')),/Overrides skipped: 1/);
 assert.match(run(wrap('RRULE:FREQ=DAILY;COUNT=3')),/Without UNTIL: 1/);
 assert.match(run(wrap('RRULE:FREQ=DAILY;COUNT=3;UNTIL=20261101')),/COUNT and UNTIL/);
 assert.match(run(wrap('RRULE:FREQ=DAILY;UNTIL=20261101')),/one direct DTSTART is required/);
 assert.match(run(wrap('DTSTART:20260230T071500Z','RRULE:FREQ=DAILY;UNTIL=20261101')),/DTSTART syntax/);
 assert.throws(()=>run('BEGIN:VTODO\nEND:VEVENT'),/Unpaired/);
});
test('downloaded fixtures with transport line endings are excluded from usage',()=>{
 assert.ok(batch.isFictionalRun({tasks:'\ufeff'+fixture.replace(/\n/g,'\r\n')+'\r\n'}));
 assert.ok(batch.isFictionalRun({tasks:batch.cleanFixture}));
 assert.equal(batch.isFictionalRun({tasks:wrap('RRULE:FREQ=DAILY')}),false);
});
