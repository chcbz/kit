'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
require('./free-reference-handoff.js');
const tool=KitPack.find(t=>t.id==='annotation-text-position-selection-readback');
test('multiline selection including supplementary points round-trips in both coordinate systems',()=>{
 const source='A😀\nB👋🏽z';
 const offsets=tool.offsets(source,4,9);
 assert.deepEqual(offsets,{start:3,end:6});
 assert.deepEqual(tool.selection({source,...offsets}),{i:3,j:6,from:4,to:9});
 assert.match(tool.run({source,...offsets}),/Text: "B👋🏽"/);
 assert.deepEqual(tool.offsets(source,0,3),{start:0,end:2});
});
test('rejects a split surrogate and empty selection, retains the grapheme warning',()=>{
 assert.throws(()=>tool.offsets('A😀B',1,2),/complete Unicode/);
 assert.throws(()=>tool.offsets('A😀B',2,3),/complete Unicode/);
 assert.throws(()=>tool.offsets('A😀B',1,1),/Select some/);
 assert.match(tool.run({source:'e\u0301',start:'0',end:'1'}),/boundaries: no/);
 assert.match(tool.run({source:'e\u0301',start:'0',end:'2'}),/boundaries: yes/);
 assert.throws(()=>tool.selection({source:'😀',start:0,end:2}),/ordered offsets/);
});

test('valid boundaries may still select the wrong text after an edit',()=>{
 for(const demo of Object.values(tool.quickDemos))assert.ok(tool.isFictionalRun(demo));
 assert.match(tool.run(tool.quickDemos.beforeEdit),/exact match/);
 assert.match(tool.run(tool.quickDemos.afterEdit),/mismatch.*\[4, 7\).*\n.*\nboth endpoints on grapheme boundaries: yes.\nText: " ca"/i);
 assert.match(tool.run(tool.quickDemos.checkedEdit),/exact match/);
});
test('finds only unique exact quotes, including overlapping matches and supplementary characters',()=>{
 const check=(source,quote)=>tool.run({source,quote,start:0,end:1});
 assert.match(check('😀x🐈z','🐈z'),/code points \[2, 4\)/);
 assert.match(check('aaaa','aaa'),/Multiple occurrences/);
 assert.match(check('a b',' '),/code points \[1, 2\)/);
 assert.match(check('aé','e\u0301'),/No exact occurrence/);
 assert.match(check('x'.repeat(1501),'x'.repeat(1500)+'y'),/No exact occurrence/);
 assert.throws(()=>check('abc','\uD800'),/complete Unicode/);
});

test('Quill 2 plain text retains the terminal LF and spans five code points',()=>{
 const example=tool.quickDemos.quillRange;
 assert.equal(example.source,'A😀\nB👋🏽z\n');
 assert.deepEqual(tool.offsets(example.source,1,9),{start:1,end:6});
 assert.match(tool.run(example),/exact match.*\nSelected code points: 5. UTF-16 range: \[1, 9\).*\nBoth endpoints on grapheme boundaries: yes/);
});
