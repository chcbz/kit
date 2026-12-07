'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
require('../bulk/media.js');
const tool=globalThis.KitPack.find(e=>e.id==='chapter-ffmetadata');
test('sample with whole seconds remains unchanged',()=>assert.equal(tool.run(Object.fromEntries(tool.fields.map(([k,,v])=>[k,v]))),tool.expected));
test('fractional chapter boundaries keep exact integer milliseconds and UTF-8 titles',()=>{
  const got=tool.run({src:'0:00.1 | Intro\n0:00.12 | Café\n0:00.121 | 夜',end:'0:01.007'});
  assert.deepEqual([...got.matchAll(/START=(\d+)\nEND=(\d+)/g)].map(m=>m.slice(1)),[['100','120'],['120','121'],['121','1007']]);
  assert.ok(got.includes('title=Café'));assert.ok(got.endsWith('title=夜'));
});
test('handles hour rollover and equal instants in different spellings',()=>{
  assert.match(tool.run({src:'00:59:59.999 | Last',end:'01:00:00'}),/START=3599999\nEND=3600000/);
  assert.throws(()=>tool.run({src:'0:00.10 | A\n0:00.100 | B',end:'0:01'}),/increase/);
});
test('does not silently truncate fractions, accept invalid sexagesimal fields, or overflow',()=>{
  for(const t of ['0:20.1234','0:20.','0:60.1','0:01:64.1','0:20,50','0:1.123'])
    assert.throws(()=>tool.run({src:'0:00 | Start',end:t}),/Use mm:ss/);
  assert.throws(()=>tool.run({src:'0:00 | A',end:'150119987579017:00.001'}),/too large/);
});
test('pasted timestamp-first notes produce the same chapters as explicit separators',()=>{
  const end='0:03';
  const plain=tool.run({src:'0:00 Opening\r\n0:01.250\tDemo | part #2',end});
  const separated=tool.run({src:'0:00 | Opening\n0:01.250|Demo | part #2',end});
  assert.equal(plain,separated);
  assert.match(plain,/START=1250\nEND=3000\ntitle=Demo \| part \\#2$/);
});
test('reports the source line on missing titles, headings, invalid timecodes and duplicates',()=>{
  for(const src of ['0:00 Opening\n\n0:01.25 |','0:00 Opening\n\nChapters','0:00 Opening\n\n0:70 More'])
    assert.throws(()=>tool.run({src,end:'0:03'}),/Line 3:/);
  assert.throws(()=>tool.run({src:'0:01.25 Intro\n0:01.250 Another',end:'0:03'}),/Line 2:.*increase/);
  assert.throws(()=>tool.run({src:'0:01 Intro',end:'0:01'}),/Program end:.*increase/);
  assert.throws(()=>tool.run({src:'0:00 Chapter\tname',end:'0:03'}),/Line 1:.*control characters/);
});
