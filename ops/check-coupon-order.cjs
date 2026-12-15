'use strict';
const assert=require('node:assert/strict');
require('../tools/bulk/commerce.js');
const check=globalThis.KitPack.find(t=>t.id==='discount-stack-audit');
function run(subtotal,...lines){return check.run({subtotal,csv:['code,type,value',...lines].join('\n')});}
const fixed='GIFT,fixed,5',pct='WELCOME,percent,10';
assert.equal(run('50',pct,fixed),check.expected);
assert.match(run('50',fixed,pct),/0.50 lower/);
assert.match(run('0.05',pct,'C,fixed,0.01'),/^Entered: 0.03 \| Reversed: 0.04/);
assert.match(run('1',pct,fixed),/^Entered: 0.00 \| Reversed: 0.00\nSame/);
assert.equal(run('50',pct),'WELCOME: remaining 45.00');
assert.match(run('50',pct,fixed,'LAST,percent,50'),/^Entered: 20.00 \| Reversed: 18.00/);
assert.throws(()=>run('50',fixed,'BAD,percent,100.01'),/Percentage/);
console.log('Coupon order, rounding, floor, single, three-step and invalid inputs passed.');
