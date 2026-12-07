'use strict';
const assert=require('node:assert/strict'),{test}=require('node:test');
require('./print.js');
const tube=globalThis.KitPack.find(tool=>tool.id==='poster-tube-clearance');
const run=edits=>tube.run({...Object.fromEntries(tube.fields.map(([key,,value])=>[key,value])),...edits});
test('the recorded one-millimetre shortfall still identifies the limiting axis',()=>{
  assert.equal(run({bore:'60'}),'Axial clearance: 16 mm\nDiametral clearance: -1 mm\nGeometry: does not fit');
});
test('exact decimal equality is not rejected by binary floating-point error',()=>{
  assert.equal(run({roll:'0.1',depth:'0.3',pad:'0.1',dia:'0.1',bore:'0.3',wrap:'0.1'}),'Axial clearance: 0 mm\nDiametral clearance: 0 mm\nGeometry: fits');
});
test('sub-centimetre and sub-centesimal negatives retain their sign and field',()=>{
  assert.equal(run({depth:'524.199999',pad:'12.1',dia:'55.1',bore:'61.4',wrap:'3.15'}),'Axial clearance: -0.000001 mm\nDiametral clearance: 0 mm\nGeometry: does not fit');
  assert.match(run({bore:'60.999'}),/Diametral clearance: -0\.001 mm\nGeometry: does not fit$/);
});
test('invalid measurements do not produce a verdict',()=>{
  for(const [edits,error] of [[{roll:'0'},/roll: enter a positive dimension/],[{wrap:'-1'},/wrap: enter a decimal/],[{roll:'500.0000001'},/up to six decimal places/],[{bore:'10000001'},/dimensions must be within/]])assert.throws(()=>run(edits),error);
});
