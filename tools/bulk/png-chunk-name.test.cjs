'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const pack=vm.runInNewContext(fs.readFileSync(require.resolve('./free-png-structure-handoff.js'),'utf8')+';KitPack');
const tool=pack.find(t=>t.id==='png-chunk-type-property-bits');
const run=data=>tool.run({data});
test('all sixteen case patterns: unknown critical chunks override the copy bit',()=>{
 for(let flags=0;flags<16;flags++){
  const name=[...'VPAG'].map((c,i)=>flags&(8>>i)?c.toLowerCase():c).join('');
  const text=run(name);
  assert.ok(text.startsWith(name+': '+(flags&8?'Ancillary':'Critical')+'; '+(flags&4?'private':'public')));
  assert.equal(text.includes('must stop'),!(flags&8));
  assert.equal(text.includes('Invalid critical type'),(flags&9)===1);
  assert.equal(text.includes('Nonconforming'),!!(flags&2));
  assert.equal(text.includes('it may be copied'),(flags&11)===9);
  assert.equal(text.includes('do not copy after critical edits'),(flags&11)===8);
 }
});
test('preserve order and duplicates; avoid reporting partial batches',()=>{
 assert.equal(run('vpAg\r\n vpAG\tvpAg'),['vpAg','vpAG','vpAg'].map(run).join('\n\n'));
 assert.throws(()=>run('IHDR vpÄg IEND'),/Name 2/);
 assert.throws(()=>run('IDAT '.repeat(101)),/100/);
 assert.equal(run('IDAT '.repeat(100)).split('\n\n').length,100);
 assert.equal(tool.isFictionalRun(tool.quickDemos.chunkFlags),true);
 assert.equal(tool.isFictionalRun({data:'vpAG'}),false);
});
