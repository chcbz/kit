const test=require('node:test'),assert=require('node:assert/strict');
require('./free-syndication-handoff.js');
const tool=globalThis.KitPack.find(x=>x.id==='rss-skip-window-utc-readback');
const run=(instant,days,hours)=>tool.run({data:JSON.stringify({instant,days,hours})});
test('skipped partial hour and following hour',()=>assert.equal(tool.run({data:tool.fields[0][2]}),tool.expected));
test('midnight with both rules',()=>assert.match(run('2026-01-04T23:59:59Z',['Sunday'],[0,1,1]),/2026-01-05T02:00:00Z/));
test('unblocked at the instant, not rounded',()=>assert.match(run('2026-01-04T23:59:59Z',[],[]),/Outside both/));
test('whole week by hours or days',()=>{
 const days='Sunday Monday Tuesday Wednesday Thursday Friday Saturday'.split(' ');
 const hours=Array.from({length:24},(_,i)=>i);
 for(const [d,h] of [[days,[]],[[],hours]])assert.match(run('2026-01-05T12:34:56Z',d,h),/All 168/);
 assert.match(run('2026-01-05T00:01:02Z',days.slice(1),hours.slice(0,-1)),/2026-01-11T23:00:00Z/);
});
test('leap date and rollover',()=>{
 assert.match(run('2024-02-29T23:59:59Z',[],[23]),/2024-03-01T00:00:00Z/);
 assert.throws(()=>run('2026-02-29T23:59:59Z',[],[]),/Invalid UTC/);
 assert.throws(()=>run('2026-01-01T00:00:00Z',[],[24]),/integer/);
});
