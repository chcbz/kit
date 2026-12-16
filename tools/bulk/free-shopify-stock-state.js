(() => {
'use strict';
const states=['available','committed','reserved','damaged','safety_stock','quality_control'];
const required=['on_hand',...states];
const messages={
 location_missing:'location ID missing',duplicate_location:'location appears more than once in the supplied page',
 quantities_missing:'quantities list unavailable',ambiguous_quantity:'a required quantity state occurs more than once',
 missing_quantity:'at least one required state was not returned',invalid_quantity:'a required state is not a safe JSON integer',
 on_hand_below_sum:'reported on hand is below the six-state total',on_hand_above_sum:'reported on hand is above the six-state total'
};
const sample={
 data:{inventoryItem:{id:'gid://shopify/InventoryItem/501',inventoryLevels:{pageInfo:{hasNextPage:true},nodes:[
  {location:{id:'gid://shopify/Location/101'},quantities:[
   {name:'on_hand',quantity:12},{name:'available',quantity:7},{name:'committed',quantity:3},{name:'reserved',quantity:1},{name:'damaged',quantity:0},{name:'safety_stock',quantity:1},{name:'quality_control',quantity:0},{name:'incoming',quantity:9}
  ]},
  {location:{id:'gid://shopify/Location/102'},quantities:[
   {name:'on_hand',quantity:11},{name:'available',quantity:7},{name:'committed',quantity:3},{name:'reserved',quantity:1},{name:'damaged',quantity:0},{name:'safety_stock',quantity:1},{name:'quality_control',quantity:0}
  ]},
  {location:{id:'gid://shopify/Location/103'},quantities:[
   {name:'on_hand',quantity:12},{name:'available',quantity:7},{name:'committed',quantity:3},{name:'damaged',quantity:0},{name:'safety_stock',quantity:1},{name:'quality_control',quantity:0}
  ]}
 ]}}}
};
function snapshot(raw){
 if(typeof raw!=='string'||!raw.trim()||raw.length>160000)throw Error('Supply one GraphQL JSON response within 160,000 characters.');
 let data;
 try{data=JSON.parse(raw.replace(/^\uFEFF/,''));}catch{throw Error('Invalid JSON response.');}
 if(data?.errors!==undefined&&(!Array.isArray(data.errors)||data.errors.length))
   throw Error('GraphQL returned errors; resolve those before reviewing inventory.');
 const conn=data?.data?.inventoryItem?.inventoryLevels;
 if(!conn||!Array.isArray(conn.nodes)||typeof conn.pageInfo?.hasNextPage!=='boolean')
   throw Error('Expected data.inventoryItem.inventoryLevels.nodes and pageInfo.hasNextPage.');
 if(conn.nodes.length>100)throw Error('Review up to 100 locations in one response page.');
 return {...conn,itemId:data.data.inventoryItem.id};
}
const locGid=id=>typeof id==='string'&&/^gid:\/\/shopify\/Location\/[0-9]+$/.test(id)&&id.trim()===id;
const itemGid=id=>typeof id==='string'&&/^gid:\/\/shopify\/InventoryItem\/[0-9]+$/.test(id)&&id.trim()===id;
const locationId=node=>locGid(node?.location?.id)?node.location.id:null;
function review(raw){
 const {nodes,pageInfo}=snapshot(raw),findings=[],counts=new Map();
 for(const node of nodes){
  const id=locationId(node);
  if(id)counts.set(id,(counts.get(id)||0)+1);
 }
 for(const [i,node] of nodes.entries()){
  const add=issue=>findings.push([i+1,issue]),id=locationId(node);
  if(!id){add('location_missing');continue;}
  if(counts.get(id)!==1){add('duplicate_location');continue;}
  if(!Array.isArray(node.quantities)){add('quantities_missing');continue;}
  const selected=new Map();
  let ambiguous=false;
  for(const row of node.quantities)if(required.includes(row?.name)){
   if(selected.has(row.name))ambiguous=true;
   selected.set(row.name,row.quantity);
  }
  if(ambiguous){add('ambiguous_quantity');continue;}
  if(required.some(name=>!selected.has(name))){add('missing_quantity');continue;}
  if(required.some(name=>!Number.isSafeInteger(selected.get(name)))){add('invalid_quantity');continue;}
  const sum=states.reduce((n,name)=>n+BigInt(selected.get(name)),0n),onHand=BigInt(selected.get('on_hand'));
  if(onHand!==sum)add(onHand<sum?'on_hand_below_sum':'on_hand_above_sum');
 }
 return {count:nodes.length,findings,next:pageInfo.hasNextPage};
}
const planExample={input:{name:'available',quantities:[
 {inventoryItemId:'gid://shopify/InventoryItem/501',locationId:'gid://shopify/Location/101',quantity:9,changeFromQuantity:7},
 {inventoryItemId:'gid://shopify/InventoryItem/501',locationId:'gid://shopify/Location/102',quantity:9,changeFromQuantity:6},
 {inventoryItemId:'gid://shopify/InventoryItem/501',locationId:'gid://shopify/Location/103',quantity:9,changeFromQuantity:null}
]}};
const snapshotExample=sample;
const gqlInt=n=>Number.isInteger(n)&&n>=-2147483648&&n<=2147483647;
function plan(raw){
 if(typeof raw!=='string'||!raw.trim()||raw.length>160000)throw Error('Supply an inventory variables JSON within 160,000 characters.');
 let root;
 try{root=JSON.parse(raw.replace(/^\uFEFF/,''));}catch{throw Error('Invalid variables JSON.');}
 const input=root?.input;
 if(!input||!['available','on_hand'].includes(input.name)||!Array.isArray(input.quantities)||!input.quantities.length||input.quantities.length>100)
   throw Error('Expected a variables object with input.name (available or on_hand) and 1–100 input.quantities rows.');
 if(Object.hasOwn(input,'ignoreCompareQuantity')||Object.hasOwn(input,'compareQuantity'))
   throw Error('Legacy compare field in input. This check uses the Admin API 2026-04 variables shape.');
 return input;
}
function snapshotPlan(raw){
 const view=snapshot(raw);
 if(!itemGid(view.itemId))throw Error('Readback must include data.inventoryItem.id (an InventoryItem ID).');
 return view;
}
function comparePlan({variables,readback}){
 const input=plan(variables),view=snapshotPlan(readback),levels=new Map(),seen=new Map(),findings=[];
 const append=(m,k,value)=>{
   if(!m.has(k))m.set(k,[]);
   m.get(k).push(value);
 };
 for(const node of view.nodes)if(locationId(node))append(levels,node.location.id,node);
 for(const row of input.quantities)if(row?.inventoryItemId===view.itemId&&locGid(row?.locationId))append(seen,row.locationId,row);
 for(const [i,row] of input.quantities.entries()){
   const flag=issue=>findings.push([i+1,issue]);
   if(!itemGid(row?.inventoryItemId)||!locGid(row?.locationId)){flag('invalid_target');continue;}
   if(row.inventoryItemId!==view.itemId){flag('different_inventory_item');continue;}
   if(seen.get(row.locationId).length!==1){flag('duplicate_planned_location');continue;}
   if(Object.hasOwn(row,'compareQuantity')||Object.hasOwn(row,'ignoreCompareQuantity')){flag('legacy_row_field');continue;}
   if(!gqlInt(row.quantity)){flag('invalid_target_quantity');continue;}
   if(!Object.hasOwn(row,'changeFromQuantity')){flag('missing_change_from');continue;}
   if(row.changeFromQuantity===null){flag('guard_disabled');continue;}
   if(!gqlInt(row.changeFromQuantity)){flag('invalid_change_from');continue;}
   const exact=levels.get(row.locationId);
   if(!exact){flag('location_not_in_page');continue;}
   if(exact.length!==1){flag('duplicate_readback_location');continue;}
   const state=Array.isArray(exact[0].quantities)?exact[0].quantities.filter(q=>q?.name===input.name):[];
   if(state.length!==1||!gqlInt(state[0].quantity)){flag('unresolved_readback_state');continue;}
   if(row.changeFromQuantity!==state[0].quantity)flag('stale_change_from');
 }
 return {total:input.quantities.length,next:view.pageInfo.hasNextPage,state:input.name,findings};
}
const guardMessage={
 invalid_target:'use explicit Shopify InventoryItem and Location IDs',different_inventory_item:'not the inventory item in this readback',
 duplicate_planned_location:'duplicate planned location for this item',legacy_row_field:'legacy compare field in this row',
 invalid_target_quantity:'target quantity is not a GraphQL Int',missing_change_from:'required changeFromQuantity field is missing',
 guard_disabled:'explicit null bypasses the Shopify comparison',invalid_change_from:'changeFromQuantity is not a GraphQL Int',
 location_not_in_page:'location not present in supplied page',duplicate_readback_location:'location is ambiguous in this readback',
 unresolved_readback_state:'selected quantity state is missing, duplicated or invalid',stale_change_from:'changeFromQuantity differs from this readback'
};
function guardHandoff(findings,next){
 const codes=new Set(findings.map(([,code])=>code)),note=[];
 if(codes.has('stale_change_from'))note.push('Refresh the same state and reconcile intervening stock movement. Do not simply replace the old value and retry.');
 if(codes.has('missing_change_from')||codes.has('guard_disabled')||codes.has('invalid_change_from'))
  note.push('Review missing, invalid or disabled guards with the plan owner. Do not substitute null to clear a missing guard.');
 if(codes.has('location_not_in_page')||codes.has('unresolved_readback_state')||codes.has('duplicate_readback_location'))
  note.push(next?'Retrieve the relevant location from the remaining pages or get a fresh, unambiguous readback.':'Obtain a fresh, unambiguous readback for the exact location and state.');
 if([...codes].some(code=>['different_inventory_item','invalid_target','duplicate_planned_location','legacy_row_field','invalid_target_quantity'].includes(code)))
  note.push('Correct the source plan, then repeat this review for the intended item, state and locations.');
 if(!findings.length)note.push('One supplied snapshot matched. It does not approve the write or rule out subsequent changes.');
 return note;
}
const pagingItem='gid://shopify/InventoryItem/501';
const pagingExample=(ids,endCursor,hasNextPage)=>({data:{inventoryItem:{id:pagingItem,inventoryLevels:{
 pageInfo:{endCursor,hasNextPage},nodes:ids.map(id=>({location:{id:'gid://shopify/Location/'+id}}))
}}}});
const earlierPage=pagingExample([101,102],'fictional-end-page-one',true);
const followingPage=pagingExample([102,103],'fictional-end-page-two',true);
const followingRequest={inventoryItemId:pagingItem,after:'fictional-end-page-one'};
function pagingRequest(raw){
 if(typeof raw!=='string'||!raw.trim()||raw.length>160000)throw Error('Supply the variables JSON for the request that returned the following page.');
 let value;
 try{value=JSON.parse(raw.replace(/^\uFEFF/,''));}catch{throw Error('Invalid request variables JSON.');}
 if(!itemGid(value?.inventoryItemId))throw Error('Expected the inventoryItemId variable with a Shopify InventoryItem ID.');
 return value;
}
const cursorValue=x=>typeof x==='string'&&x.length>0&&x.length<=4096&&!/\s/u.test(x);
function pageHandoff({earlier,request,following}){
 const a=snapshotPlan(earlier),b=snapshotPlan(following),req=pagingRequest(request),findings=[];
 if(a.itemId!==b.itemId||req.inventoryItemId!==a.itemId)
   throw Error('Both response pages and the following request must refer to the same inventory item.');
 const flag=(issue,first='',second='')=>findings.push([first,second,issue]);
 if(!a.pageInfo.hasNextPage)flag('earlier_page_did_not_indicate_more');
 if(!cursorValue(a.pageInfo.endCursor))flag('earlier_end_cursor_unavailable');
 if(!cursorValue(req.after))flag('following_after_missing_or_invalid');
 if(cursorValue(a.pageInfo.endCursor)&&cursorValue(req.after)&&a.pageInfo.endCursor!==req.after)flag('following_after_differs');
 if(b.pageInfo.hasNextPage&&!cursorValue(b.pageInfo.endCursor))flag('following_end_cursor_unavailable');
 if(cursorValue(req.after)&&b.pageInfo.endCursor===req.after&&(b.nodes.length||b.pageInfo.hasNextPage))flag('following_end_cursor_did_not_advance');
 if(!a.nodes.length&&a.pageInfo.hasNextPage)flag('earlier_page_empty_with_more');
 if(!b.nodes.length)flag(b.pageInfo.hasNextPage?'following_page_empty_with_more':'following_page_empty');
 const index=(page,side)=>{
  const positions=new Map();
  for(const [i,node] of page.nodes.entries()){
   const id=locationId(node);
   if(!id){if(side===0)flag('location_id_missing',i+1);else flag('location_id_missing','',i+1);continue;}
   if(!positions.has(id))positions.set(id,[]);
   positions.get(id).push(i+1);
  }
  return positions;
 };
 const scan=(index,side)=>{
  for(const rows of index.values())if(rows.length>1)
    for(const row of rows){if(side===0)flag('location_repeated_in_page',row);else flag('location_repeated_in_page','',row);}
 };
 const aIds=index(a,0),bIds=index(b,1);
 scan(aIds,0);scan(bIds,1);
 for(const [id,prior] of aIds){
   const next=bIds.get(id);
   if(prior.length===1&&next?.length===1)flag('location_repeated_across_pages',prior[0],next[0]);
 }
 return {counts:[a.nodes.length,b.nodes.length],more:b.pageInfo.hasNextPage,findings};
}
const pageMessages={
 earlier_page_did_not_indicate_more:'the earlier response did not indicate a following page',
 earlier_end_cursor_unavailable:'the earlier response is missing a usable endCursor',
 following_after_missing_or_invalid:'the following request did not record a usable after cursor',
 following_after_differs:'the following request after does not match the earlier endCursor',
 following_end_cursor_unavailable:'the following page indicates more results but has no usable endCursor',
 following_end_cursor_did_not_advance:'the following endCursor repeats the request after value',
 earlier_page_empty_with_more:'the earlier page is empty despite indicating more results',
 following_page_empty_with_more:'the following page is empty despite indicating more results',
 following_page_empty:'the supplied following terminal page is empty; check filters and timing',
 location_id_missing:'location ID unavailable',
 location_repeated_in_page:'location occurs more than once within this response page',
 location_repeated_across_pages:'the same location occurs in both supplied pages'
};
const inventoryPolicyId='shopify-variant-inventory-policy-readback';
const variantGid=id=>typeof id==='string'&&id.trim()===id&&/^gid:\/\/shopify\/ProductVariant\/[1-9]\d{0,19}$/.test(id);
const policyValue=p=>p==='DENY'||p==='CONTINUE';
const policyPlanSample=[{id:'gid://shopify/ProductVariant/101',policy:'DENY'},
 {id:'gid://shopify/ProductVariant/102',policy:'DENY'},{id:'gid://shopify/ProductVariant/103',policy:'CONTINUE'}];
const policySnapshotSample={data:{productVariants:{pageInfo:{hasNextPage:true},nodes:[
 {id:'gid://shopify/ProductVariant/102',inventoryPolicy:'CONTINUE',inventoryQuantity:0,inventoryItem:{tracked:true}},
 {id:'gid://shopify/ProductVariant/101',inventoryPolicy:'DENY',inventoryQuantity:3,inventoryItem:{tracked:true}}
]}}};
const restoreIds=['gid://shopify/ProductVariant/91001','gid://shopify/ProductVariant/91002'];
const restorePlan=restoreIds.map((id,i)=>({id,policy:i?'DENY':'CONTINUE'}));
const restoreSnapshot=policies=>({data:{productVariants:{
 pageInfo:{hasNextPage:false},nodes:restoreIds.map((id,i)=>({
  id,inventoryPolicy:policies[i],inventoryQuantity:0,inventoryItem:{tracked:true}
 }))
}}});
const policyRestoreFixtures=Object.fromEntries(Object.entries({
 approved:restorePlan,
 stuck:restoreSnapshot(['DENY','DENY']),
 sibling:restoreSnapshot(['CONTINUE','CONTINUE']),
 restored:restoreSnapshot(['CONTINUE','DENY'])
}).map(([name,value])=>[name,JSON.stringify(value,null,2)]));
const restoreFixtureSignature=raw=>{
 if(typeof raw!=='string'||raw.length>4096)return '';
 try{return JSON.stringify(JSON.parse(raw.replace(/^\uFEFF/,'')));}catch{return '';}
};
const restorePlanSignature=restoreFixtureSignature(policyRestoreFixtures.approved);
const restoreCaptureSignatures=new Set(['stuck','sibling','restored'].map(name=>restoreFixtureSignature(policyRestoreFixtures[name])));
function readPolicyJson(raw,label){
 if(typeof raw!=='string'||!raw.trim()||raw.length>160000)throw Error('Supply '+label+' JSON within 160,000 characters.');
 try{return JSON.parse(raw.replace(/^\uFEFF/,''));}catch{throw Error('Invalid '+label+' JSON.');}
}
function approvedPolicies(raw){
 const rows=readPolicyJson(raw,'approved plan');
 if(!Array.isArray(rows)||!rows.length||rows.length>100)throw Error('Provide 1–100 approved variant IDs and policies.');
 for(const [i,row] of rows.entries())
  if(!variantGid(row?.id)||!policyValue(row?.policy)||Object.keys(row).length!==2)
   throw Error('Plan row '+(i+1)+': expected only a ProductVariant ID and policy DENY or CONTINUE.');
 return rows;
}
function capturedPolicies(raw){
 const root=readPolicyJson(raw,'captured response');
 if(root?.errors!==undefined&&(!Array.isArray(root.errors)||root.errors.length))
  throw Error('GraphQL returned errors; get a clean response before reviewing.');
 const page=root?.data?.productVariants;
 if(!Array.isArray(page?.nodes)||typeof page.pageInfo?.hasNextPage!=='boolean'||page.nodes.length>100)
  throw Error('Expected data.productVariants.nodes (up to 100) and pageInfo.hasNextPage.');
 return page;
}
const soldOutExample={
 approved:JSON.stringify([restorePlan[1]]),
 capture:JSON.stringify({data:{productVariants:{pageInfo:{hasNextPage:false},nodes:[
  {id:restoreIds[1],inventoryPolicy:'DENY',inventoryItem:{tracked:true},inventoryQuantity:10,availableForSale:true}
 ]}}}),
 storefront:JSON.stringify({available:true,variants:[{id:91001,available:true},{id:91002,available:false}]})
};
function storefrontFlags(raw){
 if(!raw?.trim())return null;
 const {variants}=readPolicyJson(raw,'Ajax product')??{};
 if(!Array.isArray(variants)||variants.length>250)throw Error('Expected one Ajax product with up to 250 variants. Keep just variants with id and available if the response is large.');
 const flags=new Map();
 for(const [i,row] of variants.entries()){
  const id=row?.id;
  if(!(Number.isSafeInteger(id)&&id>0)&&!(typeof id==='string'&&/^[1-9][0-9]{0,19}$/.test(id)&&id.trim()===id))
   throw Error('Storefront row '+(i+1)+': use a positive safe integer ID or exact decimal string from the original response.');
  const key='gid://shopify/ProductVariant/'+id;
  if(flags.has(key))throw Error('Storefront row '+(i+1)+': repeated variant ID.');
  flags.set(key,row.available);
 }
 return flags;
}
function inventoryPolicyReview({approved,capture,storefront}){
 const flags=storefrontFlags(storefront);
 let agree=0,disagree=0;
 const plan=approvedPolicies(approved),page=capturedPolicies(capture),findings=[];
 const targets=new Map(),observed=new Map();
 for(const row of plan)targets.set(row.id,(targets.get(row.id)||0)+1);
 for(const [i,row] of page.nodes.entries())if(variantGid(row?.id)){
  if(!observed.has(row.id))observed.set(row.id,[]);
  observed.get(row.id).push([i+1,row]);
 }
 let matched=0,drift=0,unresolved=0;
 for(const [i,row] of plan.entries()){
  const add=(issue,captureRow='',kind='')=>findings.push([i+1,captureRow,issue,kind]);
  const hits=observed.get(row.id);
  if(targets.get(row.id)!==1){unresolved++;add('duplicate_plan_id');continue;}
  if(!hits){unresolved++;add('variant_not_in_capture');continue;}
  if(hits.length!==1){unresolved++;add('duplicate_capture_id');continue;}
  const [[pos,saved]]=hits;
  if(!policyValue(saved.inventoryPolicy)){unresolved++;add('captured_policy_unknown',pos);continue;}
  if(flags){
   const ajax=flags.get(row.id);
   if(!flags.has(row.id))add('ajax_variant_absent',pos,'context');
   else if(typeof ajax!=='boolean'||typeof saved.availableForSale!=='boolean')add('availability_unknown',pos,'context');
   else if(ajax===saved.availableForSale)agree++;
   else{
    disagree++;
    add(ajax?'ajax_only_available':'admin_only_available',pos,'context');
   }
  }
  if(row.policy===saved.inventoryPolicy)matched++;
  else{
   drift++;
   add(saved.inventoryPolicy==='CONTINUE'?'observed_continue_expected_deny':'observed_deny_expected_continue',pos);
  }
  if(saved.inventoryItem?.tracked===false)add('tracking_off',pos,'context');
  else if(saved.inventoryPolicy==='CONTINUE'){
   if(saved.inventoryItem?.tracked!==true||!gqlInt(saved.inventoryQuantity))
    add('stock_context_unavailable',pos,'context');
   else if(saved.inventoryQuantity<=0)add('continue_zero_or_negative',pos,'context');
  }
 }
 return {total:plan.length,more:page.pageInfo.hasNextPage,matched,drift,unresolved,findings,availability:flags?{agree,disagree,missing:plan.length-agree-disagree}:null};
}
const policyMessages={
 ajax_variant_absent:'variant not in supplied Ajax product; not evidence of sold out',
 availability_unknown:'need Boolean Admin availableForSale and Ajax variant available',
 admin_only_available:'Admin availableForSale is true but Ajax variant available is false',
 ajax_only_available:'Admin availableForSale is false but Ajax variant available is true',
 duplicate_plan_id:'variant ID repeats in the approved plan',variant_not_in_capture:'variant not present in the supplied response',
 duplicate_capture_id:'variant ID repeats in the supplied response',captured_policy_unknown:'captured policy is missing or unrecognized',
 observed_continue_expected_deny:'observed CONTINUE, approved DENY',observed_deny_expected_continue:'observed DENY, approved CONTINUE',
 tracking_off:'Shopify reports that inventory is not tracked',stock_context_unavailable:'tracking or sellable quantity was not verified',
 continue_zero_or_negative:'CONTINUE with tracked sellable quantity at or below zero; check the intended storefront separately'
};
globalThis.KitPack=[{
 id:'shopify-on-hand-inventory-state-tieout',title:'Shopify on-hand inventory states tie-out',zh:'Shopify 实物库存六状态核对',
 desc:'Check whether Shopify on_hand equals six returned quantity states per location in a read-only GraphQL response. Missing states are not zero; incoming stock is excluded. No API calls or stock changes.',
 zhDesc:'按仓点核对 Shopify 已导出 GraphQL 响应里 on_hand 是否等于六类库存状态之和；不把缺项当零、不计在途。不连接 API 或修改库存。',
 fields:[['snapshot','One inventoryItem inventoryLevels GraphQL response',JSON.stringify(sample,null,2),'area']],
 evidence:['https://shopify.dev/docs/apps/build/orders-fulfillment/inventory-management-apps/manage-quantities-states','https://shopify.dev/docs/api/admin-graphql/latest/objects/InventoryLevel','https://github.com/MiladArbabi/SynchroFlow/issues/1138'],
 offlineInvalid:{key:'snapshot',value:'{}'},
 validateJsonFile(key,raw){snapshot(raw);},
 run({snapshot:raw}){
  const {count,findings,next}=review(raw);
  return ['Locations on this page: '+count+'. Tied out: '+(count-findings.length)+'. Needs review: '+findings.length+'.',
    next?'More pages exist; this result covers this page only.':'Only the supplied page is reviewed; no other pages or timestamps are inferred.',
    ...findings.slice(0,80).map(([i,code])=>'Location record '+i+': '+messages[code]+'.'),
    ...(findings.length>80?['Only the first 80 findings are displayed; download the CSV for the rest.']:[])].join('\n');
 },
 reviewCsv({snapshot:raw}){return ['location_record,issue',...review(raw).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
 expected:'Locations on this page: 3. Tied out: 1. Needs review: 2.\nMore pages exist; this result covers this page only.\nLocation record 2: reported on hand is below the six-state total.\nLocation record 3: at least one required state was not returned.'
},{
 id:'shopify-inventory-change-from-quantity-review',title:'Shopify inventory changeFromQuantity review',zh:'Shopify 库存写入前旧值核对',
 desc:'Check one Shopify Admin API 2026-04 inventory set plan against a read-only location snapshot. Find stale, absent or disabled compare guards without calling a mutation or preparing an import.',
 zhDesc:'把 Shopify Admin API 2026-04 的库存写入变量和只读库存页对照，找出过期、缺失或显式停用的旧值保护，不执行写入。',
 fields:[['variables','Prepared inventorySetQuantities variables JSON',JSON.stringify(planExample,null,2),'area'],
  ['readback','Read-only inventoryItem response with its ID',JSON.stringify(snapshotExample,null,2),'area']],
 evidence:['https://shopify.dev/changelog/finalizing-compare-and-swap-redesign-for-inventory-set-quantities','https://shopify.dev/docs/api/admin-graphql/2026-04/mutations/inventorySetQuantities','https://github.com/kisasa/shopify-mcp/issues/1'],
 offlineInvalid:{key:'variables',value:'{}'},
 validateJsonFile(key,raw){if(key==='variables')plan(raw);else snapshotPlan(raw);},
 run(input){
  const {total,next,state,findings}=comparePlan(input);
  return ['Planned rows: '+total+'. Guards matching the supplied readback: '+(total-findings.length)+'. Needs review: '+findings.length+'.',
   'Compared state: '+state+'.',
   ...(next?['The readback has more pages; absent locations remain unresolved.']:[]),
   ...findings.slice(0,80).map(([row,issue])=>'Plan row '+row+': '+guardMessage[issue]+'.'),
   ...(findings.length>80?['Only the first 80 findings are displayed; download the CSV for the rest.']:[]),
   '', 'Before continuing:', ...guardHandoff(findings,next).map(note=>'- '+note)].join('\n');
 },
 reviewCsv(input){return ['plan_record,issue',...comparePlan(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
 expected:'Planned rows: 3. Guards matching the supplied readback: 1. Needs review: 2.\nCompared state: available.\nThe readback has more pages; absent locations remain unresolved.\nPlan row 2: changeFromQuantity differs from this readback.\nPlan row 3: explicit null bypasses the Shopify comparison.\n\nBefore continuing:\n- Refresh the same state and reconcile intervening stock movement. Do not simply replace the old value and retry.\n- Review missing, invalid or disabled guards with the plan owner. Do not substitute null to clear a missing guard.'
},{
 id:'shopify-inventory-level-page-handoff',title:'Shopify inventory-level page handoff',zh:'Shopify 仓点库存分页交接核对',
 desc:'Review two captured consecutive inventoryLevels pages and the following request variables. Catch a wrong after cursor, repeated location or an unrecorded continuation without querying Shopify.',
 zhDesc:'核对相邻两页 Shopify 仓点库存与后一页请求变量；标出游标未续接、仓点重复或缺少续页记录，不连接 Shopify。',
 fields:[['earlier','Earlier inventoryItem response JSON',JSON.stringify(earlierPage,null,2),'area'],
  ['request','Variables of the following request JSON',JSON.stringify(followingRequest,null,2),'area'],
  ['following','Following inventoryItem response JSON',JSON.stringify(followingPage,null,2),'area']],
 evidence:['https://shopify.dev/docs/api/usage/pagination-graphql','https://github.com/techmore/rupert/pull/35','https://github.com/openlinker-project/openlinker/pull/4237'],
 offlineInvalid:{key:'earlier',value:'{}'},
 validateJsonFile(key,raw){if(key==='request')pagingRequest(raw);else snapshotPlan(raw);},
 run(input){
  const {counts,more,findings}=pageHandoff(input);
  return ['Earlier page: '+counts[0]+' location records. Following page: '+counts[1]+'. Findings: '+findings.length+'.',
   more?'The following page says more results remain.':'The following page says no more results; earlier pages were not verified.',
   'Only this supplied handoff is checked, not full inventory coverage or quantities.',
   ...findings.slice(0,80).map(([a,b,issue])=>[a?'Earlier row '+a:'',b?'following row '+b:''].filter(Boolean).join(' / ')+(a||b?': ':'')+pageMessages[issue]+'.'),
   ...(findings.length>80?['Only the first 80 findings are displayed; download the CSV for the rest.']:[])].join('\n');
 },
 reviewCsv(input){return ['earlier_record,following_record,issue',...pageHandoff(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
 expected:'Earlier page: 2 location records. Following page: 2. Findings: 1.\nThe following page says more results remain.\nOnly this supplied handoff is checked, not full inventory coverage or quantities.\nEarlier row 2 / following row 1: the same location occurs in both supplied pages.'
},{
 id:inventoryPolicyId,title:'Shopify variant inventory policy readback',zh:'Shopify 缺货继续销售设置核对',
 desc:'Compare approved DENY or CONTINUE settings with saved Shopify variant fields. Flag settings that drifted or were not verified. No Admin calls, stock changes or checkout tests.',
 zhDesc:'按变体 ID 将批准的拒绝缺货销售／继续销售设置与 Shopify 已保存响应对照，找出不符或未核实设置。不连接后台、不改库存、不测试结账。',
 fields:[['approved','Approved variant IDs and policies JSON',JSON.stringify(policyPlanSample,null,2),'area'],
  ['capture','One captured Shopify productVariants response JSON',JSON.stringify(policySnapshotSample,null,2),'area'],
  ['storefront','Optional: storefront Ajax product JSON (variants with id and available)','', 'area']],
 policyRestoreFixtures,
 quickDemos:{soldOut:soldOutExample,...Object.fromEntries(['stuck','sibling','restored'].map(key=>[key,{
  approved:policyRestoreFixtures.approved,capture:policyRestoreFixtures[key]
 }]))},
 acceptsJsonArray:true,
 isFictionalRun({approved,capture}){
  if(restoreFixtureSignature(approved)===restoreFixtureSignature(soldOutExample.approved)&&
     restoreFixtureSignature(capture)===restoreFixtureSignature(soldOutExample.capture))return true;
  return restoreFixtureSignature(approved)===restorePlanSignature&&restoreCaptureSignatures.has(restoreFixtureSignature(capture));
 },
 evidence:['https://shopify.dev/docs/api/admin-graphql/latest/enums/ProductVariantInventoryPolicy','https://shopify.dev/docs/api/admin-graphql/latest/objects/ProductVariant',
  'https://github.com/microsoft/BCApps/issues/10758','https://github.com/Shopify/hydrogen-v1/issues/2395'],
 offlineInvalid:{key:'capture',value:'{}'},
 validateJsonFile(key,raw){if(key==='approved')approvedPolicies(raw);else capturedPolicies(raw);},
 run(input){
  const r=inventoryPolicyReview(input);
  return ['Approved rows: '+r.total+'; matched: '+r.matched+'; policy differences: '+r.drift+'; unresolved: '+r.unresolved+'.',
   ...(r.availability?['Admin vs storefront availability: agree '+r.availability.agree+'; differ '+r.availability.disagree+'; not compared '+r.availability.missing+'.',
    'Check the same shop, market, variant and capture time. Only variants with a verified policy field are compared.']:[]),
   r.more?'More response pages exist. Missing variants were not verified.':'Only this response page was checked; missing variants were not verified.',
   'A policy or quantity result does not prove storefront availability or checkout behavior.',
   ...r.findings.slice(0,80).map(([i,j,code,kind])=>'Plan row '+i+(j?' / response row '+j:'')+': '+(kind?'context — ':'')+policyMessages[code]+'.'),
   ...(r.findings.length>80?['Only the first 80 findings are displayed; download the CSV for the rest.']:[])].join('\n');
 },
 reviewCsv(input){return ['plan_record,response_record,issue,kind',
   ...inventoryPolicyReview(input).findings.map(([i,j,code,kind])=>[i,j,code,kind||'review'].join(','))].join('\r\n')+'\r\n';},
 expected:'Approved rows: 3; matched: 1; policy differences: 1; unresolved: 1.\nMore response pages exist. Missing variants were not verified.\nA policy or quantity result does not prove storefront availability or checkout behavior.\nPlan row 2 / response row 1: observed CONTINUE, approved DENY.\nPlan row 2 / response row 1: context — CONTINUE with tracked sellable quantity at or below zero; check the intended storefront separately.\nPlan row 3: variant not present in the supplied response.'
}];
})();
