'use strict';
const assert=require('node:assert/strict');
const {readFileSync}=require('node:fs'),{join}=require('node:path');
const {test}=require('node:test'),{runInNewContext}=require('node:vm');
const tool=runInNewContext(readFileSync(join(__dirname,'free-object-archive.js'),'utf8')+'\nglobalThis.KitPack')
  .find(t=>t.id==='ustar-path-field-split-review');
test('equal UTF-8 totals do not establish ustar field fit',()=>{
  const {fits,misses}=tool.quickDemos;
  for(const sample of [fits,misses]){
    assert.equal(Buffer.byteLength(sample.path),256);
    assert.equal(tool.isFictionalRun(sample),true);
  }
  assert.match(tool.run(fits),/prefix 155 bytes and name 100 bytes/);
  assert.match(tool.run(misses),/No valid[\s\S]*Final component: 101 bytes/);
  assert.equal(tool.isFictionalRun({path:fits.path.replace('p','q')}),false);
});
test('the one-field boundary and a valid earlier slash remain supported',()=>{
  assert.match(tool.run({path:'a'.repeat(100)}),/Fits entirely in the name field/);
  assert.match(tool.run({path:'a'.repeat(101)}),/Final component: 101 bytes/);
  assert.match(tool.run({path:'p'.repeat(110)+'/'+'d'.repeat(45)+'/f'}),/prefix 110 bytes and name 47 bytes/);
  assert.equal(tool.run({path:tool.fields[0][2]}),tool.expected);
});
