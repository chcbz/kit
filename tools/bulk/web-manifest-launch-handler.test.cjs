'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
require('./free-web-manifest-handoff.js');
const tool=globalThis.KitPack.find(x=>x.id==='web-manifest-launch-handler-drift-review');
const manifest=mode=>({launch_handler:{client_mode:mode}});
const run=(saved,released,supports='')=>tool.run({saved:JSON.stringify(saved),released:JSON.stringify(released),supports});

test('fictional manifest pair has declaration drift with a supported secondary choice',()=>{
 const args=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
 assert.equal(tool.run(args),tool.expected);
 assert.match(tool.run({...args,supports:''}),/Same selected mode.*\nauto leaves launch routing/);
});
test('checks candidates in manifest order, ignores nonstrings and never normalizes declared tokens',()=>{
 const result=run(manifest(['focus-existing',null,'navigate-existing']),manifest(['Focus-existing','navigate-existing','focus-existing']),'navigate-existing, focus-existing');
 assert.match(result,/Saved manifest: focus-existing \(first supported entry at position 1\)/);
 assert.match(result,/Deployed manifest: navigate-existing \(first supported entry at position 2\)/);
 assert.match(result,/launchQueue/);
 assert.match(run(manifest(['auto','navigate-existing']),manifest('navigate-existing'),'navigate-existing'),/Saved manifest: auto \(first supported entry at position 1\)/);
});
test('fallback distinguishes absent and invalid declarations without exposing arbitrary values',()=>{
 assert.match(run({launch_handler:[]},{launch_handler:{}}),/Saved manifest: auto \(launch_handler is not an object\).\nDeployed manifest: auto \(no client_mode\)/);
 const r=run(manifest({secret:'private'}),manifest(['SECRET',' navigate-existing ']),'navigate-existing');
 assert.match(r,/client_mode is not a string or array/);
 assert.match(r,/no supported entry/);
 assert.doesNotMatch(r,/private|SECRET/);
 assert.match(run(manifest('ignored-token'),manifest('navigate-new'),'navigate-new'),/Saved manifest: auto \(unsupported string\).\nDeployed manifest: navigate-new \(supported string\)/);
});
test('invalid input identifies the side without reflecting JSON or silently assuming support',()=>{
 assert.throws(()=>run([],{}),/Saved manifest: provide one valid JSON manifest object/);
 assert.throws(()=>tool.run({saved:'{}',released:'SECRET',supports:'auto'}),error=>error.message==='Deployed manifest: provide one valid JSON manifest object.');
 assert.throws(()=>run({},{} ,'navigate-new, unknown'),/Use only auto/);
 assert.throws(()=>tool.run({saved:'{}',released:' '.repeat(48001),supports:''}),/Deployed manifest: paste/);
 assert.deepEqual(tool.exampleIgnoreFields,['supports']);
 assert.equal(tool.normalizeExample('saved','{ "name": "Demo" }'),'{"name":"Demo"}');
});
test('reversed preferences diverge only with both supported, regardless of current assumptions',()=>{
 const before=manifest(['focus-existing','navigate-existing']),after=manifest(['navigate-existing','focus-existing']);
 for(const modes of ['', 'navigate-existing,focus-existing,focus-existing']){
  const result=run(before,after,modes);
  assert.deepEqual(result.split('\n').slice(-3),[
   'Changed support combinations (auto always included): 2/8.',
   'navigate-existing + focus-existing: focus-existing → navigate-existing',
   'navigate-new + navigate-existing + focus-existing: focus-existing → navigate-existing'
  ]);
 }
});
test('explicit auto first masks later choices across all profiles',()=>{
 assert.match(run({},manifest(['auto','navigate-new'])),/0\/8\.$/);
 assert.match(run({},manifest('navigate-new')),/4\/8\./);
});
