'use strict';
const test=require('node:test'), assert=require('node:assert/strict');
require('./media.js');
const sheet=globalThis.KitPack.find(t=>t.id==='contact-sheet-layout');
const run=opts=>sheet.run({count:10,cols:4,thumb:'320x180',gap:8,margin:16,...opts});
test('contact sheet places the tenth frame on a partial row',()=>{
  assert.equal(run(),sheet.expected);
  assert.match(run(),/x=344, y=392/);
  assert.match(run(),/layout=4x3:nb_frames=10:margin=16:padding=8$/);
});
test('contact sheet trims excess columns and measures odd gaps from the top left',()=>{
  assert.match(run({count:1,margin:0}),/1 column × 1 row; canvas 320 × 180 px; empty cells 0\nFrame 1: row 1, column 1; top-left pixel x=0, y=0/);
  assert.match(run({count:4,cols:2,thumb:'3x5',margin:1,gap:3}),/canvas 11 × 15 px; empty cells 0\nFrame 4: row 2, column 2; top-left pixel x=7, y=9/);
});
test('contact sheet retains layout but withholds invalid or oversized filter hints',()=>{
  assert.match(run({margin:1024,gap:1024}),/margin=1024:padding=1024/);
  for(const opts of [{margin:1025},{gap:1025},{thumb:'100000x100000'}]){
    assert.match(run(opts),/canvas/);
    assert.doesNotMatch(run(opts),/tile=/);
  }
  assert.throws(()=>run({count:1.5}),/Whole/);
});
