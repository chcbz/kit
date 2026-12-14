'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-ttml-timing.js');
const t=KitPack.find(x=>x.id==='ttml-media-frame-multiplier-readback');
const run=values=>t.run({...t.quickDemos.hour24,...values});
test('the exact fraction survives decimal rounding and rate-only mode',()=>{
 assert.match(run({times:''}),/24000\/1001 fps\.\nDecimal rate \(rounded\): 23\.976024 fps\.\nRate only/);
 assert.match(run({rate:'60',times:'\n'}),/60000\/1001 fps[\s\S]*59\.940060 fps/);
 assert.match(run({rate:'25',multiplier:'1 1',times:''}),/25\/1 fps[\s\S]*25\.000000 fps/);
 assert.throws(()=>run({base:'smpte',times:''}),/media/);
 assert.throws(()=>run({multiplier:'1000\/1001',times:''}),/positive integers/);
});
test('nominal-hour offsets scale while whole clock seconds do not',()=>{
 for(const values of Object.values(t.quickDemos)){
  assert.match(t.run(values),/Line 1: 3603\.600 s.*\+3\.600 s.*\nLine 2: 3600\.000 s.*; 0\.000 s/);
  assert(t.isFictionalRun({...values,times:values.times.replace('\n','\r\n')}));
  assert(!t.isFictionalRun({...values,times:'5f'}));
 }
 assert.equal(run({times:'36f\n00:00:01:12\n24000f'}),t.expected);
});
