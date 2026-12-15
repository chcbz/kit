const {test}=require('node:test'),a=require('node:assert/strict');
require('./free-ical-timed-day-boundary.js');
const [duration,timed]=KitPack;
test('explicit elapsed minutes with 30 and 60 minute transitions',()=>{
 for(const [name,elapsed] of [['halfHour','24 h 30 min'],['parisSpring','23 h 0 min'],['parisFall','25 h 0 min']])
  a.ok(duration.run(duration.quickDemos[name]).includes('Elapsed to nominal end: '+elapsed));
 a.match(duration.run(duration.quickDemos.repeat),/24 h 0 min; 25 h 0 min/);
 a.doesNotMatch(duration.run(duration.quickDemos.gap),/Elapsed to/);
});
test('exclusive instant in a repeated hour and millisecond at midnight',()=>{
 const run=k=>timed.run(timed.quickDemos[k]);
 a.match(run('plusOne'),/same at the last.*\n.*millisecond 00:00:00.000; exclusive end 00:00:00.001/);
 a.match(run('repeatedHour'),/start 01:30:00.000.*exclusive end 01:30:00.000.*\n.*1 h 0 min/);
 a.match(run('springDay'),/23 h 0 min/);
 a.match(timed.run({start:'1969-12-31T23:59:59.999Z',end:'1970-01-01T00:00:00Z',zone:'UTC'}),/23:59:59.999.*\n.*0.001 s/);
});
test('all demos are excluded',()=>{
 for(const tool of KitPack)for(const d of Object.values(tool.quickDemos))a.ok(tool.isFictionalRun(d));
});
