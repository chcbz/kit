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

test('check paragraph spans on the exact clock, not rounded milliseconds',()=>{
 const check=times=>t.checkParagraphPairs({...t.quickDemos.hour24,times});
 assert.match(check('36f\n72f'),/paragraph 1, 1\.502 s/);
 assert.match(check('36f\n72f\n00:00:04:12\n108f'),/paragraph 2, 0\.004 s/);
 assert.match(check('0.000001f\n0.000002f'),/under 0\.001 s/);
 for(const pair of ['0.000002f\n0.000001f','24f\n00:00:01:00','36f\n36.000000f'])
  assert.throws(()=>check('1f\n2f\n'+pair),/Paragraph 2:.*end after begin/);
 assert.throws(()=>check('36f'),/begin and end/);
 assert.match(run({times:'72f\n36f'}),/Line 2: 1\.502 s/);
});
