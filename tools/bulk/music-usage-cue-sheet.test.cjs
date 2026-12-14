const test=require('node:test');
const assert=require('node:assert/strict');
require('./media.js');
const run=src=>KitPack.find(t=>t.id==='music-usage-cue-sheet').run({src});

test('locates the real input line for format and order errors',()=>{
  assert.throws(()=>run('A | Lee | 0:10 | 0:40\r\n\r\nA | Lee | 2:10 | 2:10'),/^Error: Line 3: Cue out must follow in\.$/);
  assert.throws(()=>run('\n\nA | Lee | 0:00 | 0:61'),/Line 3: Use mm:ss or hh:mm:ss/);
  assert.throws(()=>run('A | Lee | 0:00'),/Line 1: Expected 4 pipe-separated values/);
});
test('mixed time formats sum separate logged uses and preserve separate composers',()=>{
  assert.equal(run('A | Lee | 0:10 | 0:40\n\nA | Lee | 0:02:10 | 0:02:20\nA | Kim | 0:15 | 0:20'),
    'A | Lee | 2 use(s) | 40 s\nA | Kim | 1 use(s) | 5 s');
});
test('times above safe precision never produce a misleading duration',()=>{
  assert.throws(()=>run('A | Lee | 200000000000000:00 | 200000000000000:01'),/Line 1: Program time is too large/);
  assert.throws(()=>run('A | Lee | 0:00 | 150000000000000:00\nA | Lee | 0:00 | 100000000000000:00'),/Line 2: Total program time is too large/);
});

test('overlaps retain the logged duration and point to physical lines',()=>{
  const {src}=KitPack.find(t=>t.id==='music-usage-cue-sheet').quickDemos.cueOverlap;
  assert.equal(run(src),'Night Walk | Lee | 2 use(s) | 50 s logged | 40 s on timeline | 10 s counted again\n  Review overlapping lines: 1/2');
  assert.match(run('A | X | 0:12 | 0:14\n\nA | X | 0:00 | 0:20\nA | X | 0:10 | 0:30\nA | X | 0:30 | 0:31'),/43 s logged \| 31 s on timeline \| 12 s counted again\n  Review overlapping lines: 3\/4, 4\/1$/);
});
test('touching uses stay separate; three identical uses count once on the timeline',()=>{
  assert.equal(run('A | X | 0:00 | 0:01\nA | X | 0:01 | 0:02'),'A | X | 2 use(s) | 2 s');
  assert.match(run('A | X | 0:00 | 0:10\n'.repeat(3)),/30 s logged \| 10 s on timeline \| 20 s counted again/);
});
