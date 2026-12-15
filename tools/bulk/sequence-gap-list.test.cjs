const test=require('node:test');
const assert=require('node:assert/strict');
require('./media.js');
const run=(src,expected='')=>KitPack.find(x=>x.id==='sequence-gap-list').run({src,expected});
test('expected bounds surface edge gaps and unexpected delivered filenames',()=>{
 assert.equal(run('shot.1007.exr\nshot.1004.exr\nshot.1002.exr','1001,1005'),
  'Expected inclusive range: 1001–1005\nMissing at start (1):\nshot.1001.exr\nMissing inside delivery (1):\nshot.1003.exr\nMissing at end (1):\nshot.1005.exr\nUnexpected outside expected range (1):\nshot.1007.exr');
 assert.match(run('shot.1007.exr','1005,1006'),/none delivered in range\) \(2\):\nshot.1005.exr\nshot.1006.exr/);
 assert.match(run('shot.1001.exr','1001,1001'),/No missing expected frames/);
});
test('legacy internal check handles large identifiers exactly and preserves padding',()=>{
 assert.equal(run('shot.9007199254740993.exr\nshot.9007199254740995.exr'),'shot.9007199254740994.exr');
 assert.equal(run('shot.0001.exr\nshot.0003.exr'),'shot.0002.exr');
});
test('rejects mismatched patterns, inconsistent bounds and excessive span',()=>{
 assert.throws(()=>run('shot.0001.exr\nshot.2.exr'),/Mixed filename patterns/);
 assert.throws(()=>run('shot.0001.exr','1,10000'),/observed filename padding/);
 assert.throws(()=>run('shot.000001.exr','1,100002'),/Span exceeds/);
});
test('review CSV coalesces only adjacent findings of the same type without including filenames',()=>{
 const csv=(src,expected='')=>KitPack.find(x=>x.id==='sequence-gap-list').reviewCsv({src,expected});
 const files=[0,3,3,7,12,13].map(n=>'=fictional,shot.'+String(n).padStart(4,'0')+'.exr').join('\n');
 const header='finding,first_frame,last_frame,frame_count,review_notes\r\n';
 assert.equal(csv(files,'1,10'),header+[
  'missing_start,0001,0002,2,',
  'missing_inside,0004,0006,3,',
  'missing_end,0008,0010,3,',
  'unexpected_outside,0000,0000,1,',
  'unexpected_outside,0012,0013,2,',''].join('\r\n'));
 assert.equal(csv('shot.0099.exr','1,2'),header+'none_delivered,0001,0002,2,\r\nunexpected_outside,0099,0099,1,\r\n');
 assert.equal(csv('shot.0008.exr\nshot.0009.exr'),header);
 assert.equal(csv('shot.9007199254740993.exr\nshot.9007199254740996.exr'),header+
  'missing_inside,9007199254740994,9007199254740995,2,\r\n');
});
test('a large per-frame result falls back to counts without preventing full range CSV',()=>{
 const tool=KitPack.find(x=>x.id==='sequence-gap-list');
 const input={src:'shot.000001.exr\nshot.050001.exr\nshot.100001.exr\nshot.100003.exr',expected:'1,100000'};
 const lines=tool.run(input);
 assert.match(lines,/Missing inside delivery \(49999\)\nMissing at end \(49999\)\nUnexpected outside expected range \(2\)/);
 assert.match(lines,/Download frame ranges CSV for the complete findings/);
 assert.equal(tool.reviewCsv(input),[
  'finding,first_frame,last_frame,frame_count,review_notes','missing_inside,000002,050000,49999,',
  'missing_end,050002,100000,49999,','unexpected_outside,100001,100001,1,','unexpected_outside,100003,100003,1,','',
 ].join('\r\n'));
 assert.match(tool.run({src:'take.000001.exr\ntake.100001.exr',expected:''}),/^Missing inside delivery \(99999\)/);
});
test('repeated numbers do not fill a missing endpoint',()=>{
 const dup='shot.1001.exr\nshot.1001.exr';
 assert.match(run(dup),/Repeated frame numbers: 1; extra entries: 1.*Frames: 1001\.\nNo internal gaps/);
 assert.match(run(dup,'1001,1002'),/Frames: 1001\.\nMissing at end \(1\):\nshot.1002.exr/);
 assert.doesNotMatch(run('shot.1001.exr\nshot.1002.exr','1001,1002'),/Repeated|Missing at/);
});
test('notice counts extra entries and lists at most five distinct numbers in numeric order',()=>{
 const src=[9,9,9,8,7,6,5,4,4,5,6,7,8].map(n=>'a0'+n+'.png').join('\n');
 assert.match(run(src,'5,8'),/Repeated frame numbers: 6; extra entries: 7.*Frames: 04, 05, 06, 07, 08, …\./);
 const name='shot.9007199254740993.exr';
 assert.match(run(name+'\n'+name),/Frames: 9007199254740993\./);
});
