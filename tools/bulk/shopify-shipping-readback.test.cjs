'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./exp-commerce.js');
const t=globalThis.KitPack.find(x=>x.id==='shopify-requires-shipping-readback');
const demo=Object.fromEntries(t.fields.map(([key,,value])=>[key,value]));
const codes=x=>t.reviewCsv(x).trim().split('\r\n').slice(1);

test('fictional Shopify flags distinguish wrong, blank and exact match',()=>{
 assert.equal(t.run(demo),t.expected);
 assert.deepEqual(codes(demo),['2,2,shipping_flag_mismatch','4,4,missing_shipping_flag']);
});
test('CSV matches exact SKU text across older header names, not numeric value, case or Unicode',()=>{
 const plan='\uFEFFsku,kind\r\n001,digital\r\nCase,physical\r\n"V,1",digital\r\nñ,physical';
 const observed='Variant Requires Shipping,Variant SKU,Body (HTML)\r\nfalse,1,\r\ntrue,case,\r\nFALSE,"V,1","Private\r\n""row"""\r\ntrue,ñ,';
 assert.match(t.run({plan,observed}),/Exact flag matches: 1.*Planned rows to review: 3/);
 assert.deepEqual(codes({plan,observed}),['2,,missing_export_sku','3,,missing_export_sku','5,,missing_export_sku']);
});
test('duplicates, malformed flags and unknown SKUs stay unresolved; gallery rows are narrowly skipped',()=>{
 const plan='sku,kind\nDUP,physical\nDUP,digital\nPRIVATE_KEY,physical\nBad,digital\n,physical\nUNSET,other';
 const observed='Handle,SKU,Requires shipping,Image Src,Variant Price,Body (HTML)\n'
   +'tee,PRIVATE_KEY,true,,,"sensitive\ncontinuation"\ntee,PRIVATE_KEY,true,,,\ntee,,,example.jpg,,\n'
   +'tee,,,example.jpg,9.99,\ntee,Bad,0,,,\ntee,OTHER,false,,,';
 assert.deepEqual(codes({plan,observed}),['2,,duplicate_plan_sku','3,,duplicate_plan_sku',
  '4,2,duplicate_export_sku','4,4,duplicate_export_sku','5,7,invalid_shipping_flag','6,,invalid_plan_sku','7,,invalid_kind',',6,invalid_export_sku']);
 const report=t.run({plan,observed});
 assert.match(report,/Export rows outside plan: 1 · Image-only rows skipped: 1/);
 assert.doesNotMatch(report,/PRIVATE_KEY|sensitive|example\.jpg|9\.99/);
});
test('rejects ambiguous headers, broken CSV, unacceptable size or an empty plan',()=>{
 const check=observed=>t.run({...demo,observed});
 assert.throws(()=>check('SKU,Variant SKU,Requires shipping\nA,A,false'),/exactly one SKU/i);
 assert.throws(()=>check('SKU,Requires shipping\nA,false,trailing'),/line 2: column count/);
 assert.throws(()=>check('SKU,Requires shipping\n"A,false'),/malformed quoted CSV/);
 assert.throws(()=>check('SKU,Requires shipping\n'+'A,true\n'.repeat(2001)),/2,000/);
 assert.throws(()=>check('SKU,Requires shipping\n'+'A'.repeat(160000)+',true'),/160,000/);
 assert.throws(()=>t.run({...demo,plan:'sku,kind'}),/at least one approved SKU/);
});
test('a structurally readable export can still have no usable keys or no overlapping scope',()=>{
 const check=observed=>t.run({...demo,observed});
 const sheet='Handle,Title,Variant SKU,Variant Requires Shipping,Image Src';
 assert.match(check(sheet+'\nbook,Book,,true,\nbook,,,,gallery.jpg'),/have no usable SKU\. No shipping flags could be compared/);
 assert.match(check(sheet+'\nbook,Book,1,true,'),/No exact SKU is shared/);
 assert.match(check(sheet+'\nbook,,,,gallery.jpg'),/No variant rows were available/);
 assert.doesNotMatch(check(sheet+'\nbook,Book,001,true,'),/No shipping flags could be compared/);
});
test('explicit approved flags do not infer shipping policy from whether a product is tangible',()=>{
 const plan='sku,requires_shipping\nPICKUP_ONLY,false\nPHYSICAL,TRUE\nUNKNOWN,\nINVALID,physical';
 const observed='SKU,Requires shipping\nPICKUP_ONLY,false\nPHYSICAL,false\nUNKNOWN,true\nINVALID,false';
 assert.match(t.run({plan,observed}),/Exact flag matches: 1/);
 assert.deepEqual(codes({plan,observed}),['3,3,shipping_flag_mismatch','4,4,invalid_planned_flag','5,5,invalid_planned_flag']);
});
test('identical flags and contradictory flags both stay unresolved on repeated export rows',()=>{
 const {same,mixed,single}=t.quickDemos;
 for(const input of [same,mixed,single])assert(t.isFictionalRun(input));
 assert.match(t.run(same),/Exact flag matches: 0[\s\S]*Export lines 2, 3; same flags/);
 assert.match(t.run(mixed),/Export lines 2, 3; conflicting flags/);
 assert.match(t.run(single),/Exact flag matches: 1/);
 assert.deepEqual(codes(same),['2,2,duplicate_export_sku','2,3,duplicate_export_sku']);
 assert.deepEqual(codes(single),[]);
 assert.match(t.run({...same,observed:same.observed+'\nPICKUP-1,'}),/blank or invalid/);
});
test('large duplicate groups export every position once without a plan by export product',()=>{
 const plan='sku,kind\nPRIVATE,physical',observed='SKU,Requires shipping\n'+'PRIVATE,true\n'.repeat(2000);
 assert.match(t.run({plan,observed}),/first 12 of 2000/);
 assert.equal(codes({plan,observed}).length,2000);
 assert.equal(codes({plan,observed}).at(-1),'2,2001,duplicate_export_sku');
 assert.doesNotMatch(t.reviewCsv({plan,observed}),/PRIVATE|true/);
 assert.deepEqual(codes({plan:plan+'\nPRIVATE,digital',observed}),['2,,duplicate_plan_sku','3,,duplicate_plan_sku']);
});
