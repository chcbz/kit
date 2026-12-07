'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
require('./free-sheet-handoff.js');
const tool=globalThis.KitPack.find(t=>t.id==='spreadsheet-print-area-block-coverage');
const defaults=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
const run=(options={})=>tool.run({...defaults,...options});
test('stored cell extent misses the fictional chart; deliberate print area covers it',()=>{
 assert.equal(run(),tool.expected);
 assert.match(run({areas:'$A$1:$J$43'}),/Inside one area: 2\. Overlap only: 0\. Outside: 0\./);
});
test('adjacent print areas do not count as one; a touching boundary is inclusive',()=>{
 const result=run({areas:'A1:A4\nB1:B4',blocks:'A4:B4\nA4\nA5\n\nB3'});
 assert.match(result,/Inside one area: 2\. Overlap only: 1\. Outside: 1\./);
 assert.match(result,/Block line 1: overlaps[\s\S]*Block line 5: fits inside print-area line 2/);
});
test('grid limits and ambiguous or reversed inputs are rejected',()=>{
 assert.throws(()=>run({areas:'A1:XFE4'}),/beyond/);
 assert.throws(()=>run({areas:'A4:A1'}),/top-left/);
 assert.throws(()=>run({areas:"Sheet!A1:B5"}),/A1-style/);
 assert.throws(()=>run({areas:'\n'}),/nonempty/);
});
test('both versions of the stock exercise are treated as synthetic usage',()=>{
 assert.ok(tool.isFictionalRun(defaults));
 assert.ok(tool.isFictionalRun({areas:'$A$1:$J$43',blocks:defaults.blocks.replace('\n','\r\n')}));
 assert.equal(tool.isFictionalRun({areas:'$A$1:$J$43',blocks:'A1:B4'}),false);
});
