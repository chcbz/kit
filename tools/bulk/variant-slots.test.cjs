'use strict';
const test=require('node:test'),a=require('node:assert/strict');
require('./commerce.js');
const tuple=KitPack.find(t=>t.id==='variant-option-collisions');
require('./free-variant-option-publish-order.js');
const order=KitPack[0];
test('report both directions and reject padded SKU before it can merge',()=>{
 a.match(tuple.run(tuple.quickDemos.reusedSku),/\[1, 3\] vs \[2\]/);
 a.equal(tuple.run(tuple.quickDemos.distinctSku),'No conflicting variant assignments.');
 a.match(tuple.run(tuple.quickDemos.bothWays),/Product [^\n]+\nOne exact SKU spans 2/);
 for(const sku of [' abc','abc ','"001 "'])
  a.throws(()=>tuple.run({csv:'product,color,size,sku\ntee,red,M,'+sku}),/SKU at data row 1 has leading/);
 a.equal(tuple.run({csv:'product,color,size,sku\ntee,red,M,abc\nTEE, RED ,m,abc'}),'No conflicting variant assignments.');
});
test('separate cycles, chain, duplicate target, no keys or options in report',()=>{
 const result=order.run(order.quickDemos.independent);
 a.match(result,/2 → 3 → 2\.\nCycle 2 .*4 → 5 → 6 → 4/);
 a.doesNotMatch(result,/V[0-9]|Slot/);
 a.match(order.run(order.quickDemos.chain),/Step 1: plan line 4.\nStep 2: plan line 3.\nStep 3: plan line 2/);
 a.match(order.run(order.quickDemos.duplicate),/REPEATED_COMBINATION/);
 for(const tool of [order,tuple])for(const x of Object.values(tool.quickDemos))a.ok(tool.isFictionalRun(x));
});
test('a thousand variants can form one long cycle without recursion',()=>{
 const sheet=offset=>['variant_key\toption_1\toption_2\toption_3',...Array.from({length:1000},(_,i)=>i+'\t'+(i+offset)%1000+'\t\t')].join('\n');
 const result=order.run({current:sheet(0),plan:sheet(1)});
 a.equal((result.match(/ → /g)||[]).length,1000);
 a.match(result,/1001 → 2\./);
});
