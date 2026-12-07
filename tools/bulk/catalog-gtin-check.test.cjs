const test=require('node:test');
const assert=require('node:assert/strict');
require('./commerce.js');
const run=(...rows)=>KitPack.find(tool=>tool.id==='catalog-gtin-check').run({csv:['sku,gtin',...rows].join('\n')});

test('keeps leading zeros and locates ambiguous repeated SKU rows',()=>{
 assert.deepEqual(run('A,01234565','A,01234566','A,1234565').split('\n'),[
  'Checksum only; GTIN assignment and ownership not checked.',
  'Data row 1 · "A": checksum matches',
  'Data row 2 · "A": last digit 6; expected 5',
  'Data row 3 · "A": enter 8, 12, 13 or 14 digits; keep leading zeros'
 ]);
});

test('all-zero mathematical match does not imply a real assignment',()=>{
 assert.match(run('A,00000000'),/^Checksum only; GTIN assignment and ownership not checked\.\nData row 1 · "A": checksum matches$/);
 assert.throws(()=>run('A,01234565',',01234565'),/SKU at data row 2 is missing/);
});

test('spreadsheet numeric artifacts are not silently converted back to GTINs',()=>{
 const output=run('A,4.00638E+12','B,01234565.0','C,"4,00638E+12"','D,01234565');
 assert.equal((output.match(/re-export the original GTIN as text/g)||[]).length,3);
 assert.match(output,/Data row 4 · "D": checksum matches/);
});
