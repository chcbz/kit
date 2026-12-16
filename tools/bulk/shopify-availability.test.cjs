'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
require('./free-shopify-stock-state.js');
const tool=globalThis.KitPack.find(t=>t.id==='shopify-variant-inventory-policy-readback');
const demo=tool.quickDemos.soldOut;
const row=(...variants)=>({...demo,storefront:JSON.stringify({available:true,variants})});
test('Shopify compares variants, not product availability or row order',()=>{
 assert(tool.isFictionalRun(demo));
 assert.match(tool.run(demo),/policy differences: 0; unresolved: 0[\s\S]*differ 1; not compared 0/);
 assert.equal(tool.reviewCsv(demo),'plan_record,response_record,issue,kind\r\n1,1,admin_only_available,context\r\n');
 const same=row({id:'91002',available:true});
 assert.match(tool.run(same),/agree 1; differ 0/);
 const swapped={...same,capture:same.capture.replace('availableForSale":true','availableForSale":false')};
 assert.match(tool.reviewCsv(swapped),/ajax_only_available,context/);
 assert.doesNotMatch(tool.run({...demo,storefront:''}),/Admin vs storefront/);
});
test('Missing or ambiguous responses are not sold out',()=>{
 assert.match(tool.reviewCsv(row()),/ajax_variant_absent/);
 assert.match(tool.reviewCsv(row({id:91002,available:'false'})),/availability_unknown/);
 assert.match(tool.run({...demo,capture:demo.capture.replace('availableForSale','legacy')}),/not compared 1/);
 assert.throws(()=>tool.run(row({id:91002},{id:'91002'})),/repeated/);
 for(const id of [0,-1,1.2,Number.MAX_SAFE_INTEGER+1,null,'01',' 5','1e2'])assert.throws(()=>tool.run(row({id})),/exact decimal/);
 assert.throws(()=>tool.run({...demo,storefront:'{"product":{}}'}),/Ajax product/);
});
