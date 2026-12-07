const test=require('node:test');
const assert=require('node:assert/strict');
require('./media.js');
const run=(src,stop='18:30:00')=>KitPack.find(t=>t.id==='broadcast-backtime').run({stop,src});
test('inserting a break preserves the hard out and the unchanged credit start',()=>{
 assert.equal(run('Headlines | 45\nInterview | 180\nCredits | 15'),
  '18:26:00 Headlines (45 s)\n18:26:45 Interview (180 s)\n18:29:45 Credits (15 s)\nHard out: 18:30:00 · Total listed runtime: 00:04:00');
 assert.equal(run('Headlines | 45\nInterview | 180\nBreak | 30\nCredits | 15'),
  '18:25:30 Headlines (45 s)\n18:26:15 Interview (180 s)\n18:29:15 Break (30 s)\n18:29:45 Credits (15 s)\nHard out: 18:30:00 · Total listed runtime: 00:04:30');
});
test('identifies the original input line, even when a blank row intervenes',()=>{
 assert.throws(()=>run('News | 45\r\n\r\nBreak | no'),/Line 3:/);
 assert.throws(()=>run('News | 45\n\nBreak | 20','00:01:00'),/Line 3: Total listed runtime would cross midnight/);
});
test('can begin at midnight but rejects an invalid hard out or empty rundown',()=>{
 assert.match(run('Show | 45','00:00:45'),/^00:00:00 Show/);
 assert.throws(()=>run('Show | 45','24:00:00'),/Hard out/);
 assert.throws(()=>run('  '),/Enter at least one segment/);
});
