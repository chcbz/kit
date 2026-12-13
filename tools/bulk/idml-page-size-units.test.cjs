'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./free-idml-page-size.js');
const [tool]=globalThis.KitPack;
const capture=tool.fields[0][2];

test('inches and unitless points agree on IDML findings; only the display units differ',()=>{
  const points={capture,width:'612',height:'792 pt',tolerance:'0.01'};
  const inches={capture,width:'8.5in',height:'11 IN',tolerance:'0.01 pt'};
  assert.equal(tool.run(points),tool.expected);
  assert.equal(tool.run(inches).split('\n')[0],tool.expected.split('\n')[0]);
  assert.match(tool.run(inches),/Approved dimensions .*8\.5 in × 11 in/);
  assert.match(tool.run(inches),/Page 2 .*595\.27 × 841\.89 pt; width and height differ\..*8\.2676389 in × 11\.6929167 in/);
  assert.equal(tool.reviewCsv(inches),'page_position,spread_position,page_in_spread,issue\r\n2,2,1,width_and_height\r\n');
});

test('A4 mm values select the A4 page and tighten the tolerance only when explicitly requested',()=>{
  const a4={capture,width:'210 mm',height:'297mm',tolerance:'0.1 mm'};
  assert.match(tool.run(a4),/^Approved: 595\.2755906 × 841\.8897638 pt; per-dimension tolerance: 0\.2834646 pt\./);
  assert.match(tool.run(a4),/Page 1 .*Selected units \(approx\.\): 215\.9 mm × 279\.4 mm/);
  assert.match(tool.run({...a4,height:'792 pt'}),/Approved dimensions .*210 mm × 792 pt/);
  assert.equal(tool.reviewCsv(a4),'page_position,spread_position,page_in_spread,issue\r\n1,1,1,width_and_height\r\n');
  assert.match(tool.run({...a4,tolerance:'0 mm'}),/outside tolerance: 2/);
  for(const width of ['210 cm','210,0 mm','-1 pt','0 mm','210 mm extra','200000 in','1e2 mm'])
    assert.throws(()=>tool.run({...a4,width}),/Approved width needs a positive number/);
  assert.throws(()=>tool.run({...a4,tolerance:'-0.1 mm'}),/Tolerance needs a nonnegative number/);
});

test('swapped axes are a review hint only, using the original point tolerance',()=>{
  const check=(x,y)=>({capture:JSON.stringify({source:'spread',spreads:[[[x,y]]]}),width:'8.5 in',height:'792',tolerance:'0.01 pt'});
  const turned=check(792.01,611.99);
  assert.match(tool.run(turned),/180\.01 pt wider, 180\.01 pt shorter\. Swapping width and height fits tolerance\. Check page orientation\./);
  assert.equal(tool.reviewCsv(turned),'page_position,spread_position,page_in_spread,issue\r\n1,1,1,width_and_height\r\n');
  assert.doesNotMatch(tool.run(check(792.0101,612)),/Swapping/);
  assert.doesNotMatch(tool.run(check(612,792)),/Compared with brief|Swapping/);
  assert.match(tool.run(check(611.98,792.01)),/width differs\. Compared with brief: 0\.02 pt narrower\. Selected units/);
  assert.match(tool.run(check(612,793)),/height differs\. Compared with brief: 1 pt taller\. Selected units/);
});
