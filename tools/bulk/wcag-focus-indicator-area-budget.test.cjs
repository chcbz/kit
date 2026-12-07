'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-accessibility-handoff.js');
const tool=KitPack.find(x=>x.id==='wcag-focus-indicator-area-budget');
const demo=Object.fromEntries(tool.fields.map(([k,,v])=>[k,v]));
test('converts raster area by the square of effective uniform screenshot scale',()=>{
 assert.equal(tool.run(demo),tool.expected);
 const actual=tool.run({...demo,area:'1728',scale:'2'});
 assert.match(actual,/converted at 2 screenshot pixels per CSS pixel: 432 CSS px²/);
 assert.match(actual,/Area shortfall: 48 CSS px²/);
 assert.match(tool.run({...demo,area:'1080',scale:'1.5'}),/Supplied area reaches the reference/);
 assert.match(tool.run({...demo,area:'120',scale:'.5'}),/Supplied area reaches the reference/);
});
test('rejects invalid effective scale and accepts explicit 1×',()=>{
 for(const scale of ['0','-2','2x','2,3','101'])assert.throws(()=>tool.run({...demo,scale}),/Uniform screenshot scale/);
 assert.match(tool.run({...demo,scale:'1'}),/Area shortfall: 48/);
});
