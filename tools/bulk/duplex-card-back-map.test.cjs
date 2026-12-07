const test=require('node:test');
const assert=require('node:assert/strict');
require('./print.js');
const run=(flip)=>KitPack.find(x=>x.id==='duplex-card-back-map').run({front:'A | B,C\nD,E',flip});
test('keeps the piped ID intact for both physical flips',()=>{
 assert.equal(run('left-right'),'Back view, matching IDs (left-right flip):\nRow 1: "C" | "A | B"\nRow 2: "E" | "D"');
 assert.equal(run('top-bottom'),'Back view, matching IDs (top-bottom flip):\nRow 1: "D" | "E"\nRow 2: "A | B" | "C"');
});
