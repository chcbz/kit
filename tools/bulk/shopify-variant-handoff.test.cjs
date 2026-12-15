'use strict';
const assert=require('node:assert/strict'),test=require('node:test');
require('./free-shopify-variant-link-readback.js');
const [links]=KitPack;
require('./free-shopify-variant-id-drift.js');
const [drift]=KitPack;
test('preserve bundled examples and recognize paired fictional inputs',()=>{
 for(const tool of [links,drift]){
  assert.equal(tool.run(Object.fromEntries(tool.fields.map(([k,,v])=>[k,v]))),tool.expected);
  for(const input of Object.values(tool.quickDemos))assert(tool.isFictionalRun(input));
 }
});
test('compare exact text beyond binary64 and never accept a product GID',()=>{
 const {sameId,lastDigit}=links.quickDemos;
 assert.equal(links.reviewCsv(lastDigit),'capture_line,issue\r\n2,LINK_ID_DIFFERS\r\n');
 assert.equal(links.reviewCsv(sameId),'capture_line,issue\r\n');
 const capture=sameId.capture.replace('\n900','\ngid://shopify/ProductVariant/900');
 assert.match(links.run({capture}),/both agree: 1/);
 assert.throws(()=>links.run({capture:capture.replace('ProductVariant','Product')}),/Line 2/);
 assert.match(links.run({capture:capture.replace('?variant=', '?variant=gid://shopify/ProductVariant/')}),/INVALID_VARIANT_PARAMETER/);
});
test('one line can have two independent issues without leaking a URL or ID',()=>{
 const capture=links.quickDemos.lastDigit.capture.replace(/993$/,'994');
 assert.equal(links.reviewCsv({capture}),'capture_line,issue\r\n2,LINK_ID_DIFFERS\r\n2,OBSERVED_ID_DIFFERS\r\n');
});
test('numerical and GID references count as two rows but one affected ID',()=>{
 const {repeated,retained}=drift.quickDemos;
 assert.match(drift.run(repeated),/review old ID 2; outside before snapshot 1.\nDistinct referenced IDs: 2; distinct old IDs to review: 1/);
 assert.match(drift.run(retained),/distinct old IDs to review: 0/);
 assert.equal(drift.reviewCsv(retained).trim().split('\n').length,2);
});
test('a reassigned old ID and its stable key lead to different after rows',()=>{
 const input={...drift.quickDemos.repeated,after:'variant_key\tvariant_id\nprivate\t101\nA\t201'};
 const csv=drift.reviewCsv(input);
 assert.match(csv,/2,3,2,2,ID_NOW_UNDER_DIFFERENT_KEY/);
 assert.match(csv,/2,3,2,3,ID_NOW_UNDER_DIFFERENT_KEY/);
 assert.doesNotMatch(csv,/private|101|201|999|gid:/);
 assert.throws(()=>drift.reviewCsv({...input,after:input.after+'\nB\t101'}),/duplicate/);
});
