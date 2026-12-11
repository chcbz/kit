'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./free-idml-page-size.js');
const [tool]=globalThis.KitPack;
const capture=tool.fields[0][2];

test('inches and unitless points produce the same IDML report and position-only CSV',()=>{
  const points={capture,width:'612',height:'792 pt',tolerance:'0.01'};
  const inches={capture,width:'8.5in',height:'11 IN',tolerance:'0.01 pt'};
  assert.equal(tool.run(points),tool.expected);
  assert.equal(tool.run(inches),tool.expected);
  assert.equal(tool.reviewCsv(inches),'page_position,spread_position,page_in_spread,issue\r\n2,2,1,width_and_height\r\n');
});

test('A4 mm values select the A4 page and tighten the tolerance only when explicitly requested',()=>{
  const a4={capture,width:'210 mm',height:'297mm',tolerance:'0.1 mm'};
  assert.match(tool.run(a4),/^Approved: 595\.2755906 × 841\.8897638 pt; per-dimension tolerance: 0\.2834646 pt\./);
  assert.equal(tool.reviewCsv(a4),'page_position,spread_position,page_in_spread,issue\r\n1,1,1,width_and_height\r\n');
  assert.match(tool.run({...a4,tolerance:'0 mm'}),/outside tolerance: 2/);
  for(const width of ['210 cm','210,0 mm','-1 pt','0 mm','210 mm extra','200000 in','1e2 mm'])
    assert.throws(()=>tool.run({...a4,width}),/Approved width needs a positive number/);
  assert.throws(()=>tool.run({...a4,tolerance:'-0.1 mm'}),/Tolerance needs a nonnegative number/);
});
