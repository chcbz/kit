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
const wheelTool=globalThis.KitPack.find(t=>t.id==='python-wheel-filename-tag-match');
test('pip debug native and explicit targets, counted rows and preference',()=>{
  const {linuxArm,linuxX86}=wheelTool.quickDemos;
  assert.match(wheelTool.run({...linuxArm,tags:"Compatible tags: 1 (target: platforms=['manylinux_2_28_aarch64'])\r\n  "+linuxArm.tags}),/platform does not/);
  assert.match(wheelTool.run({...linuxX86,tags:'Compatible tags: 2\n  cp312-abi3-any\n  '+linuxX86.tags}),/First matching target tag: cp312-cp312-manylinux_2_28_x86_64/);
  for(const input of [linuxArm,linuxX86])assert(wheelTool.isFictionalRun(input));
  for(const tags of ['Compatible tags: 771\n  py3-none-any','Compatible tags: 0','pip version: local\nCompatible tags: 1\npy3-none-any','py3-none-any\n...'])
    assert.throws(()=>wheelTool.validateTextFile(tags));
});
test('do not mix Python and ABI matches across rows',()=>{
  const {wheel}=wheelTool.quickDemos.linuxArm;
  assert.match(wheelTool.run({wheel,tags:'cp311-cp312-manylinux_2_28_x86_64\ncp312-abi3-manylinux_2_28_x86_64'}),/No row shares both Python and ABI/);
  assert.match(wheelTool.run({wheel,tags:'cp311-cp311-manylinux_2_28_x86_64'}),/No row shares the Python tag/);
});
