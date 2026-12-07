'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
require('./media.js');
const tool=globalThis.KitPack.find(t=>t.id==='encode-size-budget');
const run=(cap,seconds,audio,reserve)=>tool.run({cap,seconds,audio,reserve});
test('exact decimal bitrate boundaries do not lose or gain 1 kb/s',()=>{
  assert.equal(run('1','1','0','7'),'7440 kb/s average video budget');
  assert.equal(run('8','15','128','7'),'3840 kb/s average video budget');
  assert.equal(run('7.999999999999','15','128','7'),'3839 kb/s average video budget');
  assert.equal(run('8.000000000001','15','128','7'),'3840 kb/s average video budget');
  assert.equal(run('50','100','128','2'),tool.expected);
});
test('audio is subtracted before flooring and inputs satisfy exact bounds',()=>{
  assert.equal(run('8','15','128.1','7'),'3839 kb/s average video budget');
  assert.throws(()=>run('1','1','7439.1','7'),/No video budget remains/);
  assert.throws(()=>run('1','0.000999999999','0','0'),/Runtime: number out of range/);
  assert.throws(()=>run('1','1','0','99.000000000001'),/Reserve: number out of range/);
  assert.throws(()=>run('1.0000000000001','1','0','0'),/up to twelve decimal places/);
});
test('accepts elapsed clock duration without converting it through floating point',()=>{
  for(const value of ['0:15','0:00:15.000','00:15.0'])
    assert.equal(run('8',value,'128','7'),'3840 kb/s average video budget');
  assert.equal(run('8','1:15.250','128','7'),'662 kb/s average video budget');
  assert.equal(run('100','1:05:00','128','7'),run('100','3900','128','7'));
  assert.equal(run('8','60:00','0','7'),run('8','3600','0','7'));
  assert.throws(()=>run('8','00:60','128','7'),/use seconds/);
  assert.throws(()=>run('8','1:60:00','128','7'),/use seconds/);
  assert.throws(()=>run('8','00:00:15:12','128','7'),/use seconds/);
  assert.throws(()=>run('8','0:15.0000000000001','128','7'),/up to twelve/);
  assert.equal(tool.normalizeExample('seconds','00:00:15.000'),'15');
});
