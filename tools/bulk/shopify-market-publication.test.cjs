'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const tool=vm.runInNewContext(fs.readFileSync(require.resolve('./exp-commerce.js'),'utf8')+
 '\nKitPack.find(t=>t.id==="shopify-market-publication-capture-review")');
const input=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
function change(edit){
 const response=JSON.parse(input.response), product=response.data.product;
 edit(product.resourcePublicationsV2,product,response);
 return {...input,response:JSON.stringify(response)};
}
test('an ACTIVE product with a scheduled V2 record is staged, not published',()=>{
 assert.equal(tool.run(input),tool.expected);
 assert.equal(tool.isFictionalRun({...input,response:'\uFEFF'+JSON.stringify(JSON.parse(input.response))}),true);
 assert.match(tool.run(change(conn=>conn.nodes[0].publishDate=null)),/staged, no publish date supplied/);
 assert.match(tool.run(change(conn=>conn.nodes[0].isPublished=true)),/published in the saved V2 record/);
});
test('missing targets and pagination do not imply nonpublication',()=>{
 assert.match(tool.run(change(conn=>conn.nodes=[])),/not observed.*unverified/);
 assert.match(tool.run(change(conn=>{conn.nodes=[];conn.pageInfo.hasPreviousPage=true;})),/This is a partial page/);
 assert.match(tool.run({...input,publication:'gid://shopify/Publication/999'}),/not observed.*unverified/);
 assert.throws(()=>tool.run({...input,product:'gid://shopify/Product/999'}),/different product/);
 assert.throws(()=>tool.run({...input,publication:'gid://shopify/MarketCatalog/26'}),/not a catalog ID/);
});
test('partial errors, wrong catalog type, duplicate IDs and malformed field types fail closed',()=>{
 const examples=[
  [change((_,p,r)=>r.errors=[{message:'private'}]),/GraphQL errors/],
  [change(c=>c.nodes[0].publication.catalog.__typename='AppCatalog'),/MARKET catalog filter/],
  [change(c=>c.nodes.push(c.nodes[0])),/repeated publication ID/],
  [change(c=>c.nodes[0].isPublished='true'),/V2 Boolean/],
  [change(c=>c.nodes[0].publishDate='tomorrow'),/timestamp or null/],
  [change(c=>delete c.pageInfo.hasPreviousPage),/both pageInfo flags/],
  [change((_,p)=>delete p.status),/product ID and status/],
 ];
 for(const [value,reason] of examples)assert.throws(()=>tool.validateJsonFile('response',value.response),reason);
});
test('handoff CSV uses only fixed codes and never promotes missing evidence',()=>{
 const header='product_status_in_capture,market_publication_state_in_capture,page_scope,storefront_check\r\n';
 assert.equal(tool.reviewCsv(input),header+'ACTIVE,staged_date_present,no_adjacent_pages_reported,not_checked\r\n');
 const examples=[
  [c=>{c.nodes[0].publishDate=null;},'staged_date_not_supplied,no_adjacent_pages_reported'],
  [c=>{c.nodes[0].isPublished=true;c.pageInfo.hasPreviousPage=true;},'published_in_saved_record,adjacent_pages_reported'],
  [c=>{c.nodes=[];c.pageInfo.hasNextPage=true;},'not_observed_unverified,adjacent_pages_reported'],
  [c=>{c.nodes=[];},'not_observed_unverified,no_adjacent_pages_reported'],
 ];
 for(const [edit,codes] of examples){
  const snapshot=change((c,p,r)=>{
   c.pageInfo.endCursor='private-cursor';
   p.title='=private-title';
   r.extensions={requestId:'private-request'};
   edit(c);
  });
  assert.equal(tool.reviewCsv(snapshot),header+'ACTIVE,'+codes+',not_checked\r\n');
 }
 assert.throws(()=>tool.reviewCsv({...input,product:'gid://shopify/Product/999'}),/different product/);
 assert.throws(()=>tool.reviewCsv(change((_,p,r)=>r.errors=[{message:'private'}])),/GraphQL errors/);
});
