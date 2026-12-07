'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
require('./free-pdf-package-handoff.js');
const get=id=>globalThis.KitPack.find(x=>x.id===id);
const tool=get('pdf-print-crop-media-size-readback'),old=get('pdf-rotated-page-userunit-size');
const sample=Object.fromEntries(tool.fields.map(([k,,v])=>[k,v]));
test('published qpdf pair keeps the physical dimensions but not the rotation',()=>{
  for(const [input,angle] of [[old.quickDemos.qpdfRotated,90],[old.quickDemos.qpdfFlattened,0]]){
    assert.equal(old.run(input),`Normalized rotation: ${angle}°.\nDisplay size: 216.000 × 108.000 pt.\nDisplay size: 76.200 × 38.100 mm (rounded).`);
    assert.equal(old.isFictionalRun({...input,box:' '+input.box.replace(/ /g,'.00\t')+'.00 ',unit:'1.50'}),true);
  }
  assert.equal(old.isFictionalRun({...old.quickDemos.qpdfFlattened,unit:'1.6'}),false);
});
test('print case links old resolved box and joint readback',()=>{
 assert.equal(tool.run(sample),tool.expected);
 assert.match(old.run(old.labelCrop),/29\.000 × 46\.000 mm/);
 assert.match(tool.run({...sample,observed:'29 46',rotate:'-270',unit:''}),/match CropBox only/);
 assert.equal(tool.isFictionalRun({...sample,observed:'29 46'}),true);
});
test('orientation, tolerance and shared size produce honest alternatives',()=>{
 assert.match(tool.run({...sample,observed:'63.5 38.1'}),/neither box/);
 assert.match(tool.run({...sample,crop:sample.media,tolerance:'0'}),/both boxes/);
 assert.match(tool.run({...sample,unit:'2',observed:'76.201 127',tolerance:'0.001'}),/MediaBox only/);
 assert.match(tool.run({...sample,unit:'2',observed:'76.201001 127',tolerance:'0.001'}),/neither box/);
});
test('does not guess malformed or clipped boxes',()=>{
 assert.throws(()=>tool.run({...sample,crop:'-1 0 170 100'}),/inside MediaBox/);
 assert.throws(()=>tool.run({...sample,crop:'0 10 1 10'}),/positive width and height/);
 assert.throws(()=>tool.run({...sample,rotate:'91'}),/multiple of 90/);
 assert.throws(()=>tool.run({...sample,tolerance:'-0.01'}),/nonnegative tolerance/);
});
test('local-size mode does not require an observed size and defaults blank comparison tolerance',()=>{
 const stock={media:'0 0 175.748031 82.204724',crop:'0 0 175.748031 82.204724',rotate:'0',unit:'1',tolerance:''};
 assert.match(tool.run(stock),/62\.000 × 29\.000 mm[\s\S]*dimensions only/);
 assert.match(tool.run({...stock,observed:'62 29'}),/both boxes/);
 assert.ok(tool.isFictionalRun(stock));
});
