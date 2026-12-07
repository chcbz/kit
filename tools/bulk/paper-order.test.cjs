'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
require('./print.js');
const tool=globalThis.KitPack.find(t=>t.id==='press-paper-order');
const worked={pieces:920,yieldN:4,reject:8,setup:0,pack:250};

test('an exact pack fit stays at one pack; one setup sheet requires two',()=>{
  assert.equal(tool.run(worked),'Usable sheets needed: 230\nRun + setup: 250 + 0 = 250 sheets\nOrder: 1 pack (250 sheets)');
  assert.match(tool.run({...worked,setup:1}),/250 \+ 1 = 251 sheets\nOrder: 2 packs \(500 sheets\)$/);
});

test('rounds up true shortfalls, not floating-point noise at a pack boundary',()=>{
  const high={pieces:110,yieldN:1,reject:'99.89',setup:0,pack:100000};
  assert.match(tool.run(high),/100000 \+ 0 = 100000 sheets\nOrder: 1 pack \(100000 sheets\)$/);
  assert.match(tool.run({...high,reject:'99.890001'}),/100001 \+ 0 = 100001 sheets\nOrder: 2 packs \(200000 sheets\)$/);
});

test('allows zero and exact exponent notation; rejects precision and range overflow',()=>{
  assert.match(tool.run({...worked,reject:0}),/230 \+ 0 = 230 sheets/);
  assert.equal(tool.run({...worked,reject:'8e0'}),tool.run(worked));
  for(const reject of ['','-1','99.900001','0.0000001','NaN']) {
    assert.throws(()=>tool.run({...worked,reject}),/reject:/);
  }
});

test('deducts usable stock after setup and before rounding to a pack',()=>{
  assert.match(tool.run({...worked,setup:1,stock:'1.00'}),/251 sheets\nUsable stock on hand: 1 sheet\nSheets to buy before pack rounding: 250\nOrder: 1 pack \(250 sheets\)$/);
  assert.match(tool.run({...worked,setup:1,stock:0}),/Sheets to buy before pack rounding: 251\nOrder: 2 packs/);
  for(const stock of [251,500]) assert.match(tool.run({...worked,setup:1,stock}),/Sheets to buy before pack rounding: 0\nOrder: 0 packs \(0 sheets\)$/);
  for(const stock of ['-1','0.5','1.000000000000000001','2000000001']) {
    assert.throws(()=>tool.run({...worked,stock}),/Stock: enter a whole sheet count/);
  }
});
