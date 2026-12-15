'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-print.js');
const tool=KitPack.find(t=>t.id==='usps-postcard-dimension-screen');
const run=(length,height,thickness)=>tool.run({length,height,thickness});
test('Compare metric values without rounding near either threshold',()=>{
 assert.match(run('152.4 mm','107.95mm','.1778 mm'),/^Supplied/);
 assert.match(run('152.400001mm','107.95 mm','8 mil'),/^Thickness/);
 assert.match(run('152.4 mm','107.950001 mm','8.999 mils'),/^Thickness/);
 assert.match(run('7','5','.228599 mm'),/^Thickness/);
 assert.match(run('7','5','.2286 MM'),/^Supplied/);
 assert.match(run('7','5','.406401mm'),/^Thickness/);
});
test('Mixed stock units, cut-sheet case and rejected units',()=>{
 for(const t of ['8 MIL','8.000 mils','0.2032 mm','.008 in','.008"'])assert.equal(run('7','5',t),tool.expected);
 assert.match(run('139.7 mm','107.95mm','7mil'),/exception/);
 assert.match(run('101.6mm','152.4 mm','9 mil'),/^Length/);
 for(const t of ['8pt','300gsm','9.0001 mil','9 m','8mm in',''])assert.throws(()=>run('7','5',t));
 assert.throws(()=>run('6 mil','4','8 mil'));
});
