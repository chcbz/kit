'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
require('./exp-commerce.js');
const tools=new Map(globalThis.KitPack.map(t=>[t.id,t]));
const fields=t=>Object.fromEntries(t.fields.map(([id,,sample])=>[id,sample]));

test('exact-cent tax overage cannot be offset by an under-refund of merchandise',()=>{
 const t=tools.get('order-refund-component-ceilings'),x=fields(t),head=x.refunds.split('\n')[0];
 assert.equal(t.run(x),t.expected);
 assert.match(t.run({...x,refunds:head+'\nR1\tA100\t0\t10.01\t0\t0'}),/goods tax: 0.01 over/);
 assert.match(t.run({...x,refunds:head+'\nR1\tA100\t0\t10\t0\t0'}),/Components to review: 0/);
 assert.match(t.run({...x,refunds:head+'\nR1\tA100\t0\t10\t0\t0\n\nR2\tA100\t0\t0.01\t0\t0\nR3\tA100\t0\t2\t0\t0'}),/12.01 posted vs 10.00 original; first crossed at refund TSV line 4 in supplied order/);
 const multi=t.run({...x,refunds:head+'\nR1\tA100\t0\t11\t0\t0\nR2\tA100\t101\t0\t0\t0'});
 assert.match(multi,/goods: 1.00 over[^\n]*refund TSV line 3/);
 assert.match(multi,/goods tax: 1.00 over[^\n]*refund TSV line 2/);
 assert.throws(()=>t.run({...x,refunds:x.refunds+'\nR1\tA100\t1\t0\t0\t0'}),/unique refund record ID/);
 assert.throws(()=>t.run({...x,refunds:head+'\nR1\tA100\t1\t-1\t0\t0'}),/unsigned/);
});
test('refund handoff includes physical lines and fixed issue labels, not private values',()=>{
 const t=tools.get('order-refund-component-ceilings'),x=fields(t);
 const header='order_tsv_line,first_crossing_refund_tsv_line,component,issue\r\n';
 const [head,first,last]=x.refunds.replaceAll('A100','=PRIVATE').split('\n');
 const orders=x.orders.replaceAll('A100','=PRIVATE');
 assert.equal(t.reviewCsv(x),header+'2,3,goods_tax,over_original_component\r\n');
 assert.equal(t.reviewCsv({orders,refunds:[head,last,'',first].join('\n')}),header+'2,4,goods_tax,over_original_component\r\n');
 assert.equal(t.reviewCsv({orders,refunds:[head,first].join('\n')}),header);
 assert.throws(()=>t.reviewCsv({orders,refunds:[head,first,first].join('\n')}),/unique refund record ID/);
});
test('carrier credits are linked only by an explicit label and respect the as-of date',()=>{
 const t=tools.get('voided-label-credit-followup'),x=fields(t);
 assert.equal(t.run(x),t.expected);
 const out=t.run({...x,credits:x.credits+'\nC4\tL7\t2026-12-05\t3.00\nC5\tL7\t2026-11-26\t3.00'});
 assert.match(out,/Future credits excluded: 1/);
 assert.match(out,/L7: 3.00 outstanding, 7 days \(follow up\)/);
 assert.match(out,/C5: posted before the supplied void date/);
 assert.match(t.run({...x,credits:x.credits+'\nC4\tL7\t2026-12-04\t3.01'}),/L7: 0.01 above expected credit/);
 assert.throws(()=>t.run({...x,asOf:'2026-02-30'}),/valid YYYY-MM-DD/);
});
test('label exceptions CSV gives only original line positions and fixed issue codes',()=>{
 const t=tools.get('voided-label-credit-followup'),x=fields(t);
 const header='source,physical_line,issue\r\n';
 assert.equal(t.reviewCsv(x),header+'void,2,outstanding_follow_up\r\nvoid,3,outstanding_not_due\r\ncredit,3,missing_label\r\n');
 const credits=x.credits.replaceAll('L7','=PRIVATE')+'\n\nPRIVATE4\t=PRIVATE\t2026-12-05\t3.00\nPRIVATE5\t=PRIVATE\t2026-11-26\t3.00\nPRIVATE6\tother\t2026-12-04\t2.00\nPRIVATE7\t=PRIVATE\t2026-12-04\t3.01';
 const voids=x.voids.replaceAll('L7','=PRIVATE').replace('\nL8','\n\nL8');
 assert.equal(t.reviewCsv({...x,voids,credits}),header+'void,2,above_expected_credit\r\nvoid,4,outstanding_not_due\r\ncredit,3,missing_label\r\ncredit,7,credit_before_void\r\ncredit,8,unknown_label\r\n');
 assert.throws(()=>t.reviewCsv({...x,credits:x.credits+'\nC2\tL9\t2026-12-04\t1'}),/unique transaction ID/);
});
test('label TSV controls distinguish mixed drafts from paired examples',()=>{
 const t=tools.get('voided-label-credit-followup'),x=t.quickDemos.creditLinked;
 assert.equal(t.reviewCsv(x),'source,physical_line,issue\r\nvoid,3,outstanding_not_due\r\n');
 assert.equal(t.isFictionalRun({...x,credits:'\ufeff'+x.credits.replaceAll('\n','\r\n')+'\r\n'}),true);
 assert.equal(t.isFictionalRun({...x,voids:x.voids.replace('L7','NEW')}),false);
 assert.throws(()=>t.validateTsvFile('credits',x.voids));
 assert.throws(()=>t.validateTsvFile('voids',x.voids.split('\n')[0]));
});
