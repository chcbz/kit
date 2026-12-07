'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const tool=vm.runInNewContext(fs.readFileSync(__dirname+'/free-http-delivery.js','utf8')+'\nglobalThis.KitPack',{URL})
  .find(t=>t.id==='sitemap-index-child-placement-check');
const parent='https://private.invalid/maps/index.xml';
const run=(urls,nested='',index=parent)=>tool.run({index,urls,nested});
test('fictional bundle demonstrates distinct flags with physical row positions',()=>{
 assert.equal(tool.run(Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]))),tool.expected);
});
test('root and descendant placement uses a directory boundary, not a string host or sibling prefix',()=>{
 const ok='https://private.invalid/maps/deeper/file.xml';
 const drift='https://private.invalid/maps-other/file.xml';
 const wrongPort='https://private.invalid:81/maps/file.xml';
 assert.match(run([ok,drift,wrongPort].join('\n')),/^Review: 2[\s\S]*Child row 2: outside[\s\S]*Child row 3: different/);
 assert.match(run(drift,'','https://private.invalid/index.xml'),/^Review: 0/);
});
test('flags a self-cycle and known nested child, not a name that merely looks like an index',()=>{
 const other='https://private.invalid/maps/second.xml';
 const misleading='https://private.invalid/maps/sections-index.xml';
 const result=run([parent,other,misleading,other].join('\n'),other+'\nhttps://private.invalid/unrelated.xml');
 assert.match(result,/^Review: 3 child row\(s\); supplied index URL\(s\) not listed as children: 1\.[\s\S]*row 1: index references itself[\s\S]*row 2: confirmed nested[\s\S]*row 4: duplicate of row 2/);
 assert.doesNotMatch(result,/Child row 3|private\.invalid/);
});
test('rejects bad parent and known evidence, reports bad child loc privately',()=>{
 assert.throws(()=>run('/bad','','/parent'),/final absolute/);
 assert.throws(()=>run('https://private.invalid/maps/a.xml','/nested'),/Known index row 1/);
 assert.match(run('https://user:secret@private.invalid/'),/Child row 1: invalid absolute/);
 assert.doesNotMatch(run('https://user:secret@private.invalid/'),/secret|private\.invalid/);
});
