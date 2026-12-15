const test=require('node:test');
const assert=require('node:assert/strict');
require('./print.js');
const tool=KitPack.find(x=>x.id==='print-run-paper-mass');
const run=sheets=>tool.run({w:50,h:50,gsm:80,sheets});
test('positive small jobs use grams, including just below one kilogram',()=>{
  assert.equal(run(1),'One sheet: 0.2 g\nNet run: 0.2 g');
  assert.equal(run(4999),'One sheet: 0.2 g\nNet run: 999.8 g');
});
test('one kilogram and larger use kilograms',()=>{
  assert.equal(run(5000),'One sheet: 0.2 g\nNet run: 1 kg');
  assert.equal(run(10000),'One sheet: 0.2 g\nNet run: 2 kg');
});
test('very small positive values and sheet-count bounds',()=>{
  assert.equal(tool.run({w:1,h:1,gsm:1,sheets:1}),'One sheet: 0.000001 g\nNet run: 0.000001 g');
  assert.throws(()=>run(0),/sheets: enter a whole number/);
});
test('do not multiply rounded sheet mass, including a decimal half step',()=>{
  const at=(gsm,sheets)=>tool.run({w:100,h:100,gsm,sheets});
  assert.equal(at('123.44',10),'One sheet: 1.234 g\nNet run: 12.344 g');
  assert.equal(at('123.44',20),'One sheet: 1.234 g\nNet run: 24.688 g');
  assert.equal(at('123.45',20),'One sheet: 1.235 g\nNet run: 24.69 g');
  assert.match(at('99.99999',1000),/below 1 kg before rounding/);
  assert.equal(at('100',1000),'One sheet: 1 g\nNet run: 1 kg');
  assert.throws(()=>at('100','2.0000000000000001'));
});
