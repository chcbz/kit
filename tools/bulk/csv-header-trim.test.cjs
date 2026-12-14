'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-csv-delivery-handoff.js');
const tool=globalThis.KitPack.find(t=>t.id==='csv-import-header-collision-review');
test('trimming can merge two different source names',()=>{
  const demo=tool.quickDemos.trimBoth;
  assert.match(tool.run({...demo,matching:'exact'}),/findings: 0/);
  assert.match(tool.run(demo),/Column 2: matches after the selected normalization at column 1/);
  assert.ok(tool.isFictionalRun(demo));
  assert.ok(!tool.isFictionalRun({...demo,observed:'city,country'}));
});
test('source comparison does not discard potentially unmapped columns',()=>{
  const demo=tool.quickDemos.extraOnly;
  assert.match(tool.run(demo),/findings: 1/);
  assert.match(tool.run(demo),/Column 3: .*column 2/);
  assert.ok(tool.isFictionalRun(demo));
});
