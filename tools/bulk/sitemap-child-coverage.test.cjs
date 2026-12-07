'use strict';
const test=require('node:test'),a=require('node:assert/strict');
require('./free-sitemap-child-coverage.js');
const [tool]=globalThis.KitPack, demo=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
test('equal row totals can hide a cross-child repeat and one omission',()=>{
 a.equal(tool.run(demo),tool.expected);
 a.match(tool.run(tool.quickDemos.fixed),/Captured rows: 4; distinct URLs: 4\.\nAdditional child occurrences: 0; repeats in the same child: 0\.\nApproved URLs absent: 0; distinct captured URLs not approved: 0\./);
});
test('literal spellings stay distinct and duplicate occurrences cite physical rows',()=>{
 const output=tool.run({captured:'\uFEFFa\thttps://private.test/A\r\n\r\na\thttps://private.test/A\r\nb\thttps://private.test/A\r\nb\thttps://private.test/a\r\nc\thttps://private.test/a/'});
 a.match(output,/distinct URLs: 3/);
 a.match(output,/lines 1 and 4: same URL in different children/);
 a.match(output,/lines 1 and 3: repeat in the same child/);
 a.match(output,/missing and unapproved URLs not checked/);
 a.doesNotMatch(output,/private\.test/);
});
test('validate all inputs without leaking URLs',()=>{
 for(const url of ['https://a.test/x#fragment','/relative','https://user@a.test','https:///a.test','https://@a.test']){
  a.throws(()=>tool.run({captured:'a\t'+url}),/Captured line 1: enter an absolute/);
 }
 a.throws(()=>tool.run({...demo,approved:'https://e.test/x\nhttps://e.test/x'}),/Approved line 2: duplicate/);
});
