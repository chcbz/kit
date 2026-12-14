'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-spatial-package.js');
const tool=globalThis.KitPack.find(t=>t.id==='geotiff-single-nodata-tag-fit');
const run=bands=>tool.run({bands});
test('preserves band order, ranges and exact numeric spelling',()=>{
  assert.equal(run(tool.fields[0][2]),tool.expected);
  assert.match(run('-0\n0\nunset\n+0.0\nNaN\nnan\n0'),/-0: bands 1–2, 4, 7\nunset: band 3\nNaN: bands 5–6$/);
  assert.match(run('9007199254740992\n9007199254740993'),/9007199254740992: band 1\n9007199254740993: band 2$/);
});
test('unassigned is not zero and an internal blank cannot renumber bands',()=>{
  assert.match(run(Array(500).fill('unset').join('\n')),/No band requests a NoData tag.\nunset: bands 1–500$/);
  assert.throws(()=>run('0\n\n1'),/Band 2/);
  assert.throws(()=>run('0\n'.repeat(501)),/500 bands/);
});
