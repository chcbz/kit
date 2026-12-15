'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./commerce.js');
const t=globalThis.KitPack.find(x=>x.id==='supplier-case-order');
const {splitRequests:x,combinedRequest:y}=t.quickDemos;
test('shared-case comparison does not change either purchase line',()=>{
 assert.match(t.run(x),/Data rows 1, 2: 2 cases separately vs 1 case together; extra units: 12 vs 0/);
 assert.equal(t.run(y),'PEN: 1 case; 0 extra units');
 assert.equal(t.reviewCsv(x).trim().split('\r\n').length,3);
 assert.equal(t.isFictionalRun({csv:x.csv.replaceAll('\n','\r\n')}),true);
});
test('mixed pack, different case, no improvement and padded SKU',()=>{
 for(const csv of [x.csv+'\nPEN,1,6',x.csv.replace('PEN','Pen'),x.csv.replace('5,12','6,12')])
  assert.doesNotMatch(t.run({csv}),/together/);
 for(const fn of [t.run,t.reviewCsv,t.mixedPackCsv])assert.throws(()=>fn({csv:x.csv.replace('PEN','PEN ')}),/whitespace/);
});
test('interleaved repeated requests use original row numbers and whole packs',()=>{
 const csv=x.csv.replace('PEN,7','OTHER,1,2\nPEN,6');
 assert.match(t.run({csv}),/Data rows 1, 3: 2 cases separately vs 1 case together; extra units: 13 vs 1/);
 assert.equal(t.isFictionalRun({csv}),false);
});
