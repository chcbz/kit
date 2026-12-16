'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-accessibility-handoff.js');
const tool=globalThis.KitPack.find(t=>t.id==='wcag-text-contrast-size-threshold');
const values={size:'16px',bold:'no',back:'#fff'};
const run=text=>tool.run({...values,text});
test('OKLCH: compare light and dark themes against the unthemed pair',()=>{
 const d=tool.quickDemos;
 for(const row of Object.values(d))assert(tool.isFictionalRun(row));
 assert.match(tool.run(d.lightError),/4\.950542:1[\s\S]*#994a37[\s\S]*#ffdfd6 \(out of gamut/);
 assert.match(tool.run(d.darkError),/5\.283258:1[\s\S]*#e69783[\s\S]*#5a2619/);
 assert.match(tool.run(d.fallbackError),/3\.514459:1[\s\S]*Below/);
 assert.match(run('oklch(0 0 0)'),/21\.000000:1/);
 assert.match(run('oklch(100% 0% 90deg)'),/1\.000000:1[\s\S]*#ffffff\./);
 assert.equal(run('oklch(.75 .1 35)'),run('oklch(75% 25% -325deg / 100%)'));
 assert.equal(run('oklch(62.7955% 0.257683 29.2339)').split('\n')[0],run('#ff0000').split('\n')[0]);
});
test('partial drafts cannot pass as samples or crash the replace prompt',()=>{
 for(const text of ['oklch(0 0 0 / .5)','oklch(0 0 0,1)','oklch(-.1 0 0)','oklch(75% -0.4 0)','oklch(75% 10% 20turn)','oklch(0 var(--x) 0)','oklch(0 0 0)junk','oklch(50% 0.2 none)']){
  assert.throws(()=>run(text));
  assert.equal(tool.isFictionalRun({...values,text}),false);
 }
});
