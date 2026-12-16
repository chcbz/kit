const fs=require('node:fs'),path=require('node:path'),test=require('node:test'),assert=require('node:assert/strict');
require('./free-shopify-stock-state.js');
const [tool,guard,handoff,policy]=KitPack;
const policyInput=()=>Object.fromEntries(policy.fields.filter(([key,,value])=>key!=='storefront'||value!=='').map(([key,,sample])=>[key,JSON.parse(sample)]));
const policySerialize=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,JSON.stringify(v)]));
test('inventory policy compares exact variant IDs, preserves unresolved rows and redacts the report',()=>{
 const input=policySerialize(policyInput());
 assert.equal(policy.run(input),policy.expected);
 assert.equal(policy.reviewCsv(input),'plan_record,response_record,issue,kind\r\n2,1,observed_continue_expected_deny,review\r\n2,1,continue_zero_or_negative,context\r\n3,,variant_not_in_capture,review\r\n');
 assert.doesNotMatch(policy.run(input)+policy.reviewCsv(input),/gid:\/\/|ProductVariant/);
});
test('null policies, duplicate plan or capture and GraphQL errors never pass the policy check',()=>{
 const input=policyInput(),page=input.capture.data.productVariants;
 input.approved.push({...input.approved[0]});
 page.nodes.push({...page.nodes[0]});
 page.nodes.push({id:input.approved[2].id,inventoryPolicy:null});
 assert.match(policy.run(policySerialize(input)),/matched: 0; policy differences: 0; unresolved: 4/);
 assert.equal(policy.reviewCsv(policySerialize(input)),
  'plan_record,response_record,issue,kind\r\n1,,duplicate_plan_id,review\r\n2,,duplicate_capture_id,review\r\n3,4,captured_policy_unknown,review\r\n4,,duplicate_plan_id,review\r\n');
 input.capture.errors=[{message:'private error'}];
 assert.throws(()=>policy.run(policySerialize(input)),/GraphQL returned errors/);
 input.approved[0].id+='\n';
 assert.throws(()=>policy.run(policySerialize(input)),/Plan row 1/);
});
test('stock context never substitutes for policy, and agreement is not a storefront finding',()=>{
 const input=policyInput(),page=input.capture.data.productVariants;
 page.pageInfo.hasNextPage=false;
 input.approved[0].policy='CONTINUE';
 page.nodes[0].inventoryItem={tracked:false};
 page.nodes.push({id:input.approved[2].id,inventoryPolicy:'CONTINUE',inventoryItem:{tracked:true},inventoryQuantity:null});
 assert.match(policy.run(policySerialize(input)),/matched: 1; policy differences: 2; unresolved: 0/);
 assert.match(policy.reviewCsv(policySerialize(input)),/1,2,observed_deny_expected_continue,review\r\n2,1,observed_continue_expected_deny,review\r\n2,1,tracking_off,context\r\n3,3,stock_context_unavailable,context/);
});
const fixture=JSON.parse(fs.readFileSync(path.join(__dirname,'../../public/collections/commerce/shopify-inventory-state-example.json'),'utf8'));
const receive=(nodes,hasNextPage=false)=>JSON.stringify({data:{inventoryItem:{inventoryLevels:{nodes,pageInfo:{hasNextPage}}}}});
const sample=()=>structuredClone(fixture.data.inventoryItem.inventoryLevels.nodes[0]);
test('fictional response preserves explicit zeros and excludes incoming units only',()=>{
 const snapshot=JSON.stringify(fixture);
 assert.deepEqual(JSON.parse(tool.fields[0][2]),fixture);
 assert.equal(tool.run({snapshot}),tool.expected);
 assert.equal(tool.reviewCsv({snapshot}),'location_record,issue\r\n2,on_hand_below_sum\r\n3,missing_quantity\r\n');
});
test('duplicates, invalid states and missing quantities do not inflate match count',()=>{
 const a=sample(),b=sample(),c=sample(),d=sample(),e=sample();
 c.location.id='gid://shopify/Location/303';
 d.location.id='gid://shopify/Location/404';
 e.location.id='gid://shopify/Location/505';
 c.quantities[1].quantity=null;
 d.quantities.push(d.quantities[1]);
 delete e.quantities;
 const snapshot=receive([a,b,c,d,e]);
 assert.equal(tool.reviewCsv({snapshot}),'location_record,issue\r\n1,duplicate_location\r\n2,duplicate_location\r\n3,invalid_quantity\r\n4,ambiguous_quantity\r\n5,quantities_missing\r\n');
 assert.doesNotMatch(tool.run({snapshot}),/gid:|303|404|505/);
});
test('signed safe integers and large sums are exact, and API errors are never accepted',()=>{
 const signed=sample();
 signed.quantities[0].quantity=0;
 signed.quantities[1].quantity=-5;
 assert.match(tool.run({snapshot:receive([signed])}),/Tied out: 1/);
 const a=sample();
 a.quantities[0].quantity=Number.MAX_SAFE_INTEGER;
 a.quantities[1].quantity=Number.MAX_SAFE_INTEGER;
 assert.match(tool.reviewCsv({snapshot:receive([a])}),/on_hand_below_sum/);
 assert.throws(()=>tool.validateJsonFile('snapshot',JSON.stringify({...fixture,errors:[{message:'private'}]})),/returned errors/);
 assert.throws(()=>tool.validateJsonFile('snapshot','{"data":{"inventoryItem":{"inventoryLevels":{"nodes":[]}}}}'),/pageInfo.hasNextPage/);
});
const guardFixture=()=>({
 variables:JSON.parse(fs.readFileSync(path.join(__dirname,'../../public/collections/commerce/shopify-change-from-variables-example.json'),'utf8')),
 readback:structuredClone(fixture)
});
const serialize=({variables,readback})=>({variables:JSON.stringify(variables),readback:JSON.stringify(readback)});
test('guard review fixture reports stale and disabled compare fields, without exposing IDs or counts',()=>{
 const input=serialize(guardFixture());
 assert.deepEqual(guard.fields.map(([key,,example])=>[key,JSON.parse(example)]),Object.entries(guardFixture()));
 assert.equal(guard.run(input),guard.expected);
 assert.equal(guard.reviewCsv(input),'plan_record,issue\r\n2,stale_change_from\r\n3,guard_disabled\r\n');
 assert.doesNotMatch(guard.run(input)+guard.reviewCsv(input),/gid:|Location\/|InventoryItem\/|501/);
});
test('old compare fields, missing guard, explicit null and invalid integers are distinct',()=>{
 const input=guardFixture(),[a,b,c]=input.variables.input.quantities;
 delete a.changeFromQuantity;
 b.compareQuantity=6;
 input.variables.input.quantities.push({...a,locationId:'gid://shopify/Location/104',changeFromQuantity:2147483648});
 assert.match(guard.reviewCsv(serialize(input)),/1,missing_change_from\r\n2,legacy_row_field\r\n3,guard_disabled\r\n4,invalid_change_from/);
 input.variables.input.ignoreCompareQuantity=true;
 assert.throws(()=>guard.run(serialize(input)),/Legacy compare field/);
 assert.equal(c.changeFromQuantity,null);
});
test('guard review requires exact identity, leaves unseen pages unresolved and rejects ambiguity',()=>{
 const input=guardFixture(),[a,b,c]=input.variables.input.quantities;
 const levels=input.readback.data.inventoryItem.inventoryLevels;
 a.inventoryItemId='gid://shopify/InventoryItem/502';
 b.locationId='gid://shopify/Location/999';
 c.changeFromQuantity=7;
 levels.nodes[2].quantities.push({name:'available',quantity:7});
 assert.match(guard.reviewCsv(serialize(input)),/1,different_inventory_item\r\n2,location_not_in_page\r\n3,unresolved_readback_state/);
 levels.nodes.push(structuredClone(levels.nodes[2]));
 assert.match(guard.reviewCsv(serialize(input)),/3,duplicate_readback_location/);
 input.variables.input.quantities.push({...c});
 assert.match(guard.reviewCsv(serialize(input)),/3,duplicate_planned_location\r\n4,duplicate_planned_location/);
 delete input.readback.data.inventoryItem.id;
 assert.throws(()=>guard.run(serialize(input)),/must include data.inventoryItem.id/);
});
test('handoff advice distinguishes fresh lookup from missing protection and does not approve matched snapshots',()=>{
 const input=guardFixture(),[first,second,third]=input.variables.input.quantities;
 input.variables.input.name='on_hand';
 first.changeFromQuantity=12;
 input.variables.input.quantities=[first];
 const matched=guard.run(serialize(input));
 assert.match(matched,/Compared state: on_hand/);
 assert.match(matched,/does not approve the write/);
 second.locationId='gid://shopify/Location/980';
 input.variables.input.quantities=[first,second,third];
 const partial=guard.run(serialize(input));
 assert.match(partial,/remaining pages/);
 assert.match(partial,/Do not substitute null/);
 assert.doesNotMatch(partial,/980|does not approve the write/);
 input.readback.data.inventoryItem.inventoryLevels.pageInfo.hasNextPage=false;
 assert.match(guard.run(serialize(input)),/exact location and state/);
});
const pages=()=>Object.fromEntries(['earlier','request','following'].map(key=>[key,
 JSON.parse(fs.readFileSync(path.join(__dirname,'../../public/collections/commerce/shopify-inventory-page-'+key+'-example.json'),'utf8'))]));
const rawPages=objects=>Object.fromEntries(Object.entries(objects).map(([k,v])=>[k,JSON.stringify(v)]));
const pageOf=(input,key)=>input[key].data.inventoryItem.inventoryLevels;
test('page handoff explains cross-page overlap even when cursors match and redacts local data',()=>{
 const input=rawPages(pages());
 assert.deepEqual(Object.fromEntries(handoff.fields.map(([key,,value])=>[key,JSON.parse(value)])),pages());
 assert.equal(handoff.run(input),handoff.expected);
 assert.equal(handoff.reviewCsv(input),'earlier_record,following_record,issue\r\n2,1,location_repeated_across_pages\r\n');
 assert.doesNotMatch(handoff.run(input)+handoff.reviewCsv(input),/gid:|fictional-end|\/102|501/);
});
test('page handoff detects missing after, wrong or stalled cursors and cannot claim complete coverage',()=>{
 const input=pages(),a=pageOf(input,'earlier'),b=pageOf(input,'following');
 b.nodes.shift();
 b.pageInfo.hasNextPage=false;
 assert.match(handoff.run(rawPages(input)),/Findings: 0\.[\s\S]*earlier pages were not verified/);
 b.pageInfo.endCursor=input.request.after;
 assert.match(handoff.reviewCsv(rawPages(input)),/following_end_cursor_did_not_advance/);
 input.request.after='fictional-other-cursor';
 assert.match(handoff.reviewCsv(rawPages(input)),/following_after_differs/);
 delete a.pageInfo.endCursor;
 delete input.request.after;
 assert.match(handoff.reviewCsv(rawPages(input)),/earlier_end_cursor_unavailable\r\n,,following_after_missing_or_invalid/);
 b.nodes=[];
 b.pageInfo={hasNextPage:true};
 assert.match(handoff.reviewCsv(rawPages(input)),/following_end_cursor_unavailable\r\n,,following_page_empty_with_more/);
});
test('page handoff catches within-page duplicates and stops on cross-item or errored captures',()=>{
 const input=pages(),b=pageOf(input,'following');
 b.nodes.push(b.nodes[0],{location:{}});
 assert.match(handoff.reviewCsv(rawPages(input)),/,4,location_id_missing\r\n,1,location_repeated_in_page\r\n,3,location_repeated_in_page/);
 input.request.inventoryItemId='gid://shopify/InventoryItem/999';
 assert.throws(()=>handoff.run(rawPages(input)),/same inventory item/);
 input.following.errors=[{message:'private'}];
 assert.throws(()=>handoff.run(rawPages(input)),/GraphQL returned errors/);
});
