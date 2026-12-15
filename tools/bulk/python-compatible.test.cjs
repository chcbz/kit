'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-release-handoff.js');
const tool=globalThis.KitPack.find(t=>t.id==='python-compatible-release-prefix-review');
const run=(candidate,clause='~=2.2.0',other='~=2.2')=>tool.run({candidate,clause,other});
test('compatible release branch and floor are separate conditions',()=>{
  assert.equal(run('2.3.0'),tool.expected);
  assert.match(run('2.2.1','~=2.2.2','~=2.2.1'),/first: no \(below floor\); second: yes/);
  assert.match(run('2.10'),/first: no \(outside prefix\); second: yes/);
  assert.match(run('3'),/second: no \(outside prefix\)/);
});
test('missing numeric components are zeros; long components retain precision',()=>{
  assert.match(run('2','~=2.0.0','~=2.0.0.0'),/first: yes; second: yes/);
  assert.match(run('2.9007199254740992','~=2.9007199254740993','~=2.2'),/first: no \(below floor\); second: yes/);
});
test('comparison without candidate preserved; no prerelease or metadata guessing',()=>{
  assert.doesNotMatch(run(''),/Candidate/);
  for(const v of ['2.2rc1','02.2','2.2+cpu','2.3.','1!2.2','1'.repeat(161)])assert.throws(()=>run(v),/normalized numeric/);
});
