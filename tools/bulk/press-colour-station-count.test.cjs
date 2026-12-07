const test=require('node:test');
const assert=require('node:assert/strict');
require('./print.js');
const run=spots=>KitPack.find(x=>x.id==='press-colour-station-count').run({process:'CMYK',spots,available:5});
test('distinguishes exact repeats from names that differ in case',()=>{
 assert.equal(run('Gold\ngold\nGold'),'Process: 4; distinct spot inks: 2\nStations needed: 6\nSingle-pass capacity: short by 1\nConfirm case variants (counted separately): "Gold", "gold"');
 assert.equal(run('Gold\nGold'),'Process: 4; distinct spot inks: 1\nStations needed: 5\nSingle-pass capacity: fits');
});
