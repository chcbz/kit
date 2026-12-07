'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
require('./media.js');
const tool=globalThis.KitPack.find(t=>t.id==='voiceover-read-estimate');
const data={src:'Welcome back. Our next story begins.',wpm:'120',pauses:'2'};
test('optional narration target distinguishes over, under, and exact at a fixed pace',()=>{
  assert.equal(tool.run(data),'6 words; estimated 5.0 s');
  assert.equal(tool.run({...data,target:'4.5'}),'6 words; estimated 5.0 s\nOver the available time by 0.5 s (estimate only).');
  assert.match(tool.run({...data,target:'5.5'}),/Under the available time by 0.5 s/);
  assert.match(tool.run({...data,target:'5'}),/At the available time exactly/);
});
test('comparison does not use the estimate rounded to tenths',()=>{
  assert.match(tool.run({...data,target:'4.999'}),/Over the available time by 0.001 s/);
  assert.match(tool.run({...data,wpm:'120.001',target:'5'}),/Under the available time by less than 0.001 s/);
  assert.throws(()=>tool.run({...data,target:'4.9999'}),/up to three decimal places/);
  assert.throws(()=>tool.run({...data,target:'0'}),/number out of range/);
});
