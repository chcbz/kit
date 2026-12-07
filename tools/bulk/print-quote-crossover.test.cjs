'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
require('./print.js');
const tool=globalThis.KitPack.find(t=>t.id==='print-quote-crossover');
const run=setupB=>tool.run({setupA:0,unitA:2,setupB,unitB:1});
test('first strictly cheaper whole quantity distinguishes below, equal to and above the integer boundary',()=>{
  assert.equal(run('4.9999999995'),'Equal-price quantity: 5\nFirst whole quantity where B costs less: 5\nAt 5: A 10.00; B 10.00\nDisplayed totals round to the same amount; B is cheaper before currency rounding.');
  assert.match(run('5'),/First whole quantity where B costs less: 6/);
  assert.match(run('5.0000000005'),/First whole quantity where B costs less: 6/);
});
test('crossover handles ordinary cents, invalid precision and big whole quantities without exponent notation',()=>{
  assert.equal(tool.run(Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]))),tool.expected);
  assert.throws(()=>run('4.9999999999999'),/up to twelve decimal places/);
  assert.throws(()=>run('10000000.000000000001'),/cost from 0 to 10,000,000/);
  assert.match(tool.run({setupA:0,unitA:'0.000000000001',setupB:'10000000',unitB:0}),/First whole quantity where B costs less: 10000000000000000001\n/);
});
test('planned quantity shows exact A, tie, or B, independent of display rounding',()=>{
  const base={setupA:20,unitA:1.2,setupB:120,unitB:0.7};
  const planned=quantity=>tool.run({...base,quantity});
  assert.match(planned('150'),/Planned 150 copies: A 200\.00; B 225\.00\nA costs less/);
  assert.match(planned('000200'),/Planned 200 copies: A 260\.00; B 260\.00\nThe quotes tie/);
  assert.match(planned('201'),/Planned 201 copies: A 261\.20; B 260\.70\nB costs less/);
  assert.match(tool.run({setupA:0,unitA:2,setupB:'4.9999999995',unitB:1,quantity:'5'}),/B costs less before currency rounding\. Both displayed totals round to the same amount/);
  for(const quantity of ['0','1.0000000000000001','10000001','-3','2e2'])assert.throws(()=>planned(quantity),/whole number of copies/);
});
test('review CSV records normalized inputs and exact versus rounded totals without formulas',()=>{
  const x={setupA:'+0',unitA:'2e0',setupB:'4.9999999995',unitB:'1',quantity:'0005'};
  const lines=tool.reviewCsv(x).trimEnd().split('\r\n');
  assert.match(lines[0],/planned_total_exact,planned_total_rounded,comparison_before_rounding,minimum_copies,planned_minimum_check,first_comparable_quantity_where_b_costs_less,review_notes$/);
  assert.equal(lines[1],'A,0,2,5,5,10,10.00,B costs less,,,,');
  assert.equal(lines[2],'B,4.9999999995,1,5,5,9.9999999995,10.00,B costs less,,,,');
  assert.equal(tool.reviewCsv({...x,quantity:''}).trimEnd().split('\r\n')[1],['A',0,2,5,'','','','','','','',''].join(','));
  assert.throws(()=>tool.reviewCsv({...x,unitA:'=2+2'}),/decimal currency value/);
});
test('minimum order quantities exclude unorderable rates rather than raising planned copies',()=>{
  const values={setupA:0,unitA:2,setupB:'4.9999999995',unitB:1,quantity:'5',minimumA:'3',minimumB:'8'};
  assert.match(tool.run(values),/both meet entered minimums and B costs less: 8/);
  assert.match(tool.run(values),/Planned 5 copies: A 10\.00; B below minimum \(8\)\nOnly A meets entered minimums/);
  assert.match(tool.run({...values,quantity:'8'}),/Planned 8 copies: A 16\.00; B 13\.00\nB costs less/);
  assert.match(tool.run({...values,minimumA:'6'}),/Both below minimum/);
  assert.match(tool.run({...values,minimumA:'12',minimumB:'2'}),/Only B meets entered minimums/);
  assert.match(tool.run({...values,minimumA:'12',minimumB:'2'}),/B costs less: 12/);
  assert.match(tool.run({...values,minimumB:'1'}),/B costs less: 5/);
  assert.equal(tool.reviewCsv(values).trimEnd().split('\r\n')[2],
   'B,4.9999999995,1,5,5,,,Only A meets entered minimums,8,Below minimum,8,');
  for(const minimumB of ['0','2.5','10000001','1e3'])assert.throws(()=>tool.run({...values,minimumB}),/Minimum for B/);
});
