'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
require('./media.js');
const tool=globalThis.KitPack.find(t=>t.id==='adr-three-beep');
test('ADR marker export matches the human-readable schedule to the millisecond',()=>{
  const input={start:'00:01:00,250'};
  assert.equal(tool.run(input),'Beep 1 00:00:57.250\nBeep 2 00:00:58.250\nBeep 3 00:00:59.250\nLine in 00:01:00.250');
  assert.equal(tool.audacityPoints(input),'57.250\t57.250\tBeep 1\n58.250\t58.250\tBeep 2\n59.250\t59.250\tBeep 3\n60.250\t60.250\tLine in\n');
  const labels=globalThis.KitPack.find(t=>t.id==='audacity-label-ranges');
  assert.match(labels.run({src:tool.audacityPoints(input)}),/^57\.250000\t57\.250000\tBeep 1\n/);
});
test('exactly three seconds allows a zero marker; shorter starts reject both outputs',()=>{
  assert.match(tool.audacityPoints({start:'00:00:03.000'}),/^0\.000\t0\.000\tBeep 1\n/);
  assert.throws(()=>tool.run({start:'00:00:02,999'}),/three seconds of preroll/);
  assert.throws(()=>tool.audacityPoints({start:'00:00:02,999'}),/three seconds of preroll/);
});
