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
