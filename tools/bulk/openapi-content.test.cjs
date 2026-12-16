'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-openapi-handoff.js');
const t=globalThis.KitPack.find(x=>x.id==='openapi-content-media-type-match-review');
test('problem+json is not an application/json alias and exact keys beat both wildcards',()=>{
 const run=(...keys)=>t.run({observed:'Application/Problem+JSON; charset=utf-8',declared:JSON.stringify(['application/json',...keys])});
 assert.match(run(),/No supplied bare content key matches\.\nThe \+json suffix/);
 assert.match(run('*/*','application/*'),/key: "application\/\*"\.\nThe \+json suffix/);
 const exact=run('*/*','application/*','application/problem+json');
 assert.match(exact,/key: "application\/problem\+json"\.$/);
 assert.doesNotMatch(exact,/suffix/);
 assert.throws(()=>run('application/*+json'),/bare type/);
});
