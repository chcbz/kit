'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-pdf-package-handoff.js');
const t=KitPack.find(x=>x.id==='pdfimages-effective-ppi-review');
const list=t.fields[0][2].replace(/\n/g,'\r\n');
const wide=Buffer.from('\ufeff'+list,'utf16le');
test('PowerShell and UTF-8 text agree without changing the source line endings',()=>{
 for(const buf of [wide,Buffer.from(wide).swap16(),Buffer.from(list),Buffer.from('\ufeff'+list)]){
  const value=t.decodeTextFile(Uint8Array.from(buf).buffer);
  assert.equal(value,list);t.validateTextFile(value);
  assert.equal(t.run({list:value,target:'600'}),t.expected);
  assert.ok(t.isFictionalRun({list:value}));
 }
});
test('reject binary, broken UTF-16, guessed wide text and invalid listings',()=>{
 for(const bad of [wide.subarray(0,-1),wide.subarray(2),Buffer.from([0xff,0xfe,0x00,0xd8]),Buffer.from('text\ufffd'),Buffer.from('%PDF-1.7')])
  assert.throws(()=>t.decodeTextFile(bad));
 for(const bad of ['PS> '+list,list+'other report',list+list,'x'.repeat(50001)])assert.throws(()=>t.validateTextFile(bad));
});
