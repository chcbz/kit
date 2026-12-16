'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./commerce.js');
const tool=globalThis.KitPack.find(x=>x.id==='wholesale-tier-order');
const run=(qty,tiers='10,0.04\n1,0.10\n6,0.09')=>tool.run({csv:'minimum,unit_price\n'+tiers,qty:String(qty)});
test('compare the actual request against all higher minima, skipping an expensive adjacent tier',()=>{
 assert.match(run(5),/Lower total at 10 units \(\+5\): 0\.40\. Save 0\.10 vs 5 requested/);
 assert.match(run(3),/No higher tier minimum costs less than 3 requested/);
 assert.doesNotMatch(run(10),/Lower total|No higher/);
});
test('tie picks fewer units and never calls equal spend a saving',()=>{
 assert.match(run(5,'1,0.10\n10,0.04\n8,0.05'),/Lower total at 8 units/);
 assert.match(run(4),/No higher tier minimum costs less/);
});
test('large totals keep cents exact',()=>{
 assert.match(run(999999999,'1,999999999.99\n1000000000,999999998.99'),/Save 0\.01 vs 999999999 requested/);
});
