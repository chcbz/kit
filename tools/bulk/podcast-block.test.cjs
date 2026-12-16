'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-podcast-block-readback.js');
const [tool]=globalThis.KitPack;
const inventory=(channel,items)=>['channel_block\t'+channel,'item_block',...items].join('\n');
test('an explicit Yes and a malformed declaration at the other scope remain visible together',()=>{
 const src=inventory('yes',['yes','absent','invalid','no']);
 assert.match(tool.run({src}),/a Yes in scope: 4;.*\nInvalid declarations .*channel 0; items 1\. First invalid item: 3\./);
 assert.match(tool.reviewCsv({src}),/3,yes,invalid,signaled\r\n4,yes,no,signaled/);
 assert.match(tool.run({src:inventory('invalid',['yes'])}),/a Yes in scope: 1;.*\nInvalid declarations .*channel 1; items 0\./);
 assert.equal(tool.run({src:tool.fields[0][2]}),tool.expected);
});
test('5000 invalid item states fit both LF and CRLF inventories; 5001 never pass',()=>{
 const items=Array(5000).fill('invalid'),text=inventory('invalid',items);
 assert.equal(text.length,40032);
 for(const src of [text,text.replaceAll('\n','\r\n')]){
  assert.match(tool.run({src}),/channel 1; items 5000\. First invalid item: 1\./);
  assert.match(tool.reviewCsv({src}),/5000,invalid,invalid,review\r\n$/);
 }
 assert.throws(()=>tool.run({src:inventory('no',Array(5001).fill('no'))}),/sample format|5,000/);
 items.fill('yes',0,4999);
 assert.match(tool.run({src:inventory('no',items)}),/First invalid item: 5000\./);
});
