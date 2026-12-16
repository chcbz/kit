'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const diff=require('./srt-offset-pair.js');
test('target minus current start, with decimal seconds and hour rollover',()=>{
  assert.equal(diff('00:00:12,500','00:00:11.75'),-750);
  assert.equal(diff('00:00:11.75','00:00:12,500'),750);
  assert.equal(diff('00:59:59.999','01:00:00'),1);
  assert.equal(diff('00:00:00','99:59:59,999'),359999999);
  assert.equal(diff(' 01:01:01.3 ','01:01:01,300'),0);
});
test('reject missing times, ambiguous frames, out-of-range clocks and fractional milliseconds',()=>{
  for(const value of ['','10','00:00:00:15','00:60:00','00:00:60','00:00:00,1234','100:00:00','-01:00:00'])
    assert.ok(Number.isNaN(diff(value,'00:00:00'))&&Number.isNaN(diff('00:00:00',value)));
});
