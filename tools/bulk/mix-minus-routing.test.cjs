const test=require('node:test');
const assert=require('node:assert/strict');
require('./media.js');
const run=(src,bed='Playback')=>KitPack.find(tool=>tool.id==='mix-minus-routing').run({src,bed});

test('preserves a compound label as one mic and excludes the guest’s own mic',()=>{
 assert.deepEqual(run('A + B\nA\nB').split('\n'),[
  'Return to "A + B" · other mics: "A", "B" · playback bus: "Playback"',
  'Return to "A" · other mics: "A + B", "B" · playback bus: "Playback"',
  'Return to "B" · other mics: "A + B", "A" · playback bus: "Playback"'
 ]);
});

test('a sole guest gets playback only; identical labels are rejected',()=>{
 assert.equal(run('Remote','Clips, Theme'),'Return to "Remote" · other mics: none · playback bus: "Clips, Theme"');
 assert.throws(()=>run('Remote','Remote'),/unique labels/);
});
