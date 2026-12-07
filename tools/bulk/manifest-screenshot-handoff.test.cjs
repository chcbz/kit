'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-manifest-screenshot-handoff.js');
const [tool]=globalThis.KitPack;
const run=(rows,platform='android')=>tool.run({rows,platform});
test('before and after leave desktop unchanged and repair two Android findings',()=>{
  assert.equal(run(tool.fixture),tool.expected);
  assert.match(run(tool.repairedFixture),/3 applicable rows; 3 fit/);
  assert.equal(run(tool.fixture,'desktop'),run(tool.repairedFixture,'desktop'));
});
test('only applicable rows, exactly 2.3, inclusive 320–3840 and physical line numbers',()=>{
  const rows='wide 320x736\r\n\r\nwide 320x737\r\nwide 319x700\r\nwide 3840x3840\r\n- 400x920';
  assert.match(run(rows,'desktop'),/4 applicable rows; 1 fit/);
  assert.match(run(rows,'desktop'),/Line 3: long edge.*\nLine 4: both sides.*\nLine 5: aspect ratio/);
  assert.match(run('wide 3841x3840','desktop'),/0 fit these dimension checks.*\nLine 1: both sides/);
  assert.match(run('wide 1280x720'),/No applicable rows/);
});
test('opposite orientations do not match, and inputs are bounded',()=>{
  assert.match(run('- 400x800\n- 800x400'),/Line 2: aspect ratio differs/);
  assert.throws(()=>run('- 400x800','ios'),/desktop or android/);
  assert.throws(()=>run('wide https://example.com/a.png'),/Line 1/);
  assert.throws(()=>run('- 400x800\n'.repeat(61)),/1 to 60/);
});
test('both fixture inventories stay synthetic under whitespace and platform edits',()=>{
  assert.ok(tool.isFictionalRun({platform:'desktop',rows:' \r\n'+tool.repairedFixture.replaceAll('x','X').replaceAll('\n','\r\n')+'  \r\n'}));
  assert.ok(!tool.isFictionalRun({rows:tool.repairedFixture.replace('1280','640')}));
});
