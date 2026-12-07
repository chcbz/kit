'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
globalThis.KitPack=[];
require('./print.js');
const {run}=globalThis.KitPack.find(t=>t.id==='panorama-tile-budget');
const output=(overlap,target='10000',tile='4000')=>run({overlap,target,tile});

test('tile count rounds up on the exact overlap boundary, not the rounded display',()=>{
  assert.match(output('25'),/Minimum horizontal tiles: 3\b/);
  assert.match(output('24.999999999999'),/Minimum horizontal tiles: 3\b/);
  assert.match(output('25.000000000001'),/Minimum horizontal tiles: 4\b/);
  assert.equal(output('25.0000000001'),'New span per additional tile: 3000 px\nMinimum horizontal tiles: 4\nEstimated combined span: 13000 px');
});

test('one tile and endpoint overlaps preserve bounds',()=>{
  assert.match(output('99','4000'),/Minimum horizontal tiles: 1\b/);
  assert.match(output('99','4001'),/Minimum horizontal tiles: 2\b/);
  assert.match(output('0'),/Minimum horizontal tiles: 3\b/);
  assert.throws(()=>output('99.000000000001'),/from 0 to 99/);
  assert.throws(()=>output('25.0000000000001'),/up to twelve decimal places/);
});
