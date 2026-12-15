'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
require('./free-reference-handoff.js');
const get=id=>globalThis.KitPack.find(t=>t.id===id);
const line=get('text-plain-line-fragment-readback'),length=get('text-plain-fragment-length-integrity-review');
const text='A😀\r\nBC',marker='#line=1,2;length=5,UTF-8';
const run=(fragment,src=text)=>line.run({fragment,source:JSON.stringify(src)});
test('RFC 5147 validates the whole source before selecting and retains original endings',()=>{
 assert.match(run(marker),/Length matches: yes[\s\S]*"BC"$/);
 assert.match(run('line=0,1;length=5','\ufeff'+text),/"A😀\\r\\n"$/);
 assert.match(run('line=1;length=5,utf-8'),/Cursor position: 1/);
 assert.match(run(marker,'A😀\nBD'),/"BD"$/);
 assert.match(run('#line=1,;length=5','A😀\rBC'),/"BC"$/);
});
test('Stale length withholds both range and cursor without returning source',()=>{
 for(const fragment of [marker,'#line=1;length=5']){
  const output=run(fragment,text+'.');
  assert.match(output,/Calculated length: 6[\s\S]*Selection withheld/);
  assert.doesNotMatch(output,/BC|position:|Effective line range/);
 }
});
test('Do not silently ignore extra or unsupported integrity fields',()=>{
 for(const fragment of [marker+';length=5','line=1;','line=,;length=5','line=4,1;length=0','line=1;md5=abc','line=1;length=5,UTF-16'])
  assert.throws(()=>run(fragment));
});
test('UTF-8 and UTF-16 diagnostics count the CRLF pair before folding',()=>{
 const check=src=>length.run({source:JSON.stringify(src),length:'length=5,UTF-8'});
 assert.equal(check(text),length.expected);
 assert.match(check('\ufeff'+text),/9 UTF-8 bytes; 7 UTF-16 units.*\nCRLF pairs: 1. Initial BOM removed: yes/);
 assert.match(check('e\u0301\nBC'),/Calculated length: 5/);
 assert.match(check('é\nBC'),/Calculated length: 4/);
});
