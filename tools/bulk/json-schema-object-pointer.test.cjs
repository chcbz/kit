'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-json-schema-handoff.js');
const t=KitPack.find(t=>t.id==='json-schema-no-additional-property-review');
const check=(data,pointer,allowed='[]')=>t.run({data,allowed,pointer});
test('readback selects one schema level and does not treat a parent check as recursive',()=>{
 const {root,nested,fixed}=t.quickDemos;
 assert.match(t.run(root),/properties: 1; additionalProperties findings: 0/);
 assert.match(t.run(nested),/properties: 2; additionalProperties findings: 1[\s\S]*"\/profile\/debug"$/);
 assert.match(t.run(fixed),/findings: 0/);
 assert(t.isFictionalRun(nested));assert(!t.isFictionalRun({...nested,pointer:''}));
});
test('JSON Pointer resolves escaped tokens, array indices, empty and literal keys',()=>{
 assert.match(check('{"a/b":[{"~1":{"a/b~":true}}]}','/a~1b/0/~01'),/"\/a~1b\/0\/~01\/a~1b~0"$/);
 assert.match(check('{"":{"":{"x":0}}}','//'),/"\/\/\/x"$/);
 assert.match(check('{"01":{"x":0}}','/01'),/"\/01\/x"$/);
 assert.match(check('{"__proto__":{"constructor":0}}','/__proto__'),/"\/__proto__\/constructor"$/);
 assert.match(check('{"a ":{"x":1}}','/a '),/findings: 1/);
});
test('invalid input never falls back to root or follows inherited keys',()=>{
 for(const p of ['/constructor','/__proto__','/toString'])assert.throws(()=>check('{}',p),/does not exist/);
 for(const p of ['a','#/a','/a~','/a~2','/'.repeat(2049)])assert.throws(()=>check('{}',p),/plain JSON Pointer/);
 for(const p of ['/01','/length','/-','/1e0'])assert.throws(()=>check('[{}]',p),/array index/);
 assert.throws(()=>check('[{}]','/1'),/does not exist/);
 for(const d of ['[null]','[5]','[[]]'])assert.throws(()=>check(d,'/0'),/JSON object/);
});

test('array reports count all unexpected keys without values or recursive checks',()=>{
 const {lines,cleanLines}=t.quickDemos;
 assert(t.isFictionalRun(lines));assert(t.isFictionalRun(cleanLines));
 assert.equal(t.run(lines),'Objects checked: 3; objects with extra keys: 2; additionalProperties findings: 2.\nUnexpected properties (JSON Pointer):\n"/lines/1/debug"\n"/lines/2/tax~1id"');
 assert.match(t.run(cleanLines),/extra keys: 0; additionalProperties findings: 0\.$/);
 assert.equal(check('[{"a":{"x":1},"":null,"__proto__":"secret","~/":1},{}]','','["a"]'),
   'Objects checked: 2; objects with extra keys: 1; additionalProperties findings: 3.\nUnexpected properties (JSON Pointer):\n"/0/"\n"/0/__proto__"\n"/0/~0~1"');
 assert.match(check('{"a/b":[{"a":1},{"x":true}]}','/a~1b','["a"]'),/"\/a~1b\/1\/x"$/);
});
test('array reports bound the preview and reject incomplete reviews',()=>{
 const out=check(JSON.stringify(Array(31).fill({a:1,b:2})),'');
 assert.match(out,/extra keys: 31; additionalProperties findings: 62/);
 assert.match(out,/"\/9\/b"\nMore paths not shown: 42\.$/);
 assert.throws(()=>check('[]',''),/No JSON objects/);
 for(const v of ['null','false','1','[]','"text"'])
   assert.throws(()=>check('[{},'+v+']',''),/index 1 must be a JSON object/);
 assert.throws(()=>check('[{}]','','["a","a"]'),/repeat/);
});
