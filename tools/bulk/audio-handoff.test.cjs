'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
require('./media.js');
const tool=id=>globalThis.KitPack.find(x=>x.id===id);
const gain=tool('loudness-gain-cap').run, notes=tool('review-notes-by-owner').run;
const volume=(p,c='-1',t='-16')=>gain({l:'-21',t,p,c});
test('reports a realizable tenth of a dB, below both constraints',()=>{
 assert.equal(volume('-1.06'),'Gain 0.0 dB; estimated -21.0 LUFS');
 assert.equal(volume('-1.10'),'Gain 0.1 dB; estimated -20.9 LUFS');
 assert.equal(volume('-0.94'),'Gain -0.1 dB; estimated -21.1 LUFS');
 assert.equal(volume('-0.9'),'Gain -0.1 dB; estimated -21.1 LUFS');
 assert.equal(volume('-3','-1','-20.94'),'Gain 0.0 dB; estimated -21.0 LUFS');
 assert.equal(volume('-3','-1','-21.01'),'Gain -0.1 dB; estimated -21.1 LUFS');
 assert.throws(()=>volume('-1.0000001'),/up to six decimal places/);
});
test('preserves literal pipes in the request and sorts each owner by elapsed time',()=>{
 assert.equal(notes({src:'Audio | 0:47 | Fade\nColor | 1:03 | Match\nAudio | 0:12 | Compare A | B'}),
  'Audio\n- 0:12 Compare A | B\n- 0:47 Fade\n\nColor\n- 1:03 Match');
});
test('rejects incomplete notes and distinguishes blank lines from note row numbers',()=>{
 assert.throws(()=>notes({src:'Audio | 0:47 | Fade\n\nColor | nope | Match'}),/Nonblank row 2: Use mm:ss/);
 assert.throws(()=>notes({src:'Audio | 0:47 | '}),/Nonblank row 1: expected owner/);
});
