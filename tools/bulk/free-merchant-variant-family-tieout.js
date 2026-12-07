(() => {
'use strict';
const id='merchant-item-group-family-tieout';
const headers={plan:'id\tapproved_family',feed:'id\titem_group_id'};
const fixture={
 plan:headers.plan+'\n001\tBoard\n002\tBoard\n003\tBoard\n004\tCase\n005\tCase\n006\tSingle\n007\tCable\n008\tCable',
 feed:headers.feed+'\n005\tcase-b\n001\tBoard-A\n002\tboard_a2\n004\tboard-a\n006\t\n007\t\n008\tCable1\n009\tcase-b',
};
// Parent/SKU pairs from the pinned WooCommerce demo CSV; feed assignments are simulated.
const demoRows=[
 ['woo-vneck-tee-red','woo-vneck-tee'],['woo-vneck-tee-green','woo-vneck-tee'],['woo-vneck-tee-blue','woo-vneck-tee'],
 ['woo-hoodie-red','woo-hoodie'],['woo-hoodie-green','woo-hoodie'],['woo-hoodie-blue','woo-hoodie'],['woo-hoodie-blue-logo','woo-hoodie']
];
const demoText=(key,group)=>[headers[key],...demoRows.map(([sku,parent],i)=>[sku,group(parent,i)].join('\t'))].join('\n');
const wooFiles={plan:demoText('plan',x=>x),control:demoText('feed',x=>x),
 drift:demoText('feed',(parent,i)=>i===0?'WOO-HOODIE':parent)};
const labels={plan:'Plan',feed:'Feed'};
const normalize=raw=>String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').replace(/\n$/,'');
function parse(k,raw){
 const text=normalize(raw);
 if(text.length>160000)throw Error(labels[k]+': limit input to 160,000 characters.');
 const lines=text.split('\n'),map=new Map();
 if(lines[0]!==headers[k]||lines.length>1001||(k==='plan'&&lines.length<2))throw Error(labels[k]+': use its exact two-column header and at most 1,000 rows; plan must have a data row.');
 for(let i=1;i<lines.length;i++){
  const pair=lines[i].split('\t'),[key,value]=pair,n=i+1,prefix=labels[k]+' line '+n+': ';
  const literal=s=>s.length<=512&&s===s.trim()&&!/[\x00-\x1f\x7f]/.test(s);
  if(pair.length!==2||!key||!literal(key)||!literal(value)||(k==='plan'&&!value)||
    (k==='feed'&&value&&!/^[A-Za-z0-9_-]{1,50}$/.test(value)))throw Error(prefix+'use an exact item ID and '+(k==='plan'?'a nonempty approved family.':'a blank or ASCII group ID (1–50 letters, digits, underscores or hyphens).'));
  if(map.has(key))throw Error(prefix+'duplicate item ID; first seen on line '+map.get(key).n+'.');
  map.set(key,{n,value});
 }
 return map;
}
function push(map,k,v){if(!map.has(k))map.set(k,[]);map.get(k).push(v);}
function run({plan,feed}){
 const expected=parse('plan',plan),submitted=parse('feed',feed),families=new Map(),groups=new Map(),issues=[];
 let missing=0,unplanned=0,ungrouped=0,splits=0,merges=0;
 for(const [key,p] of expected)push(families,p.value,{p,f:submitted.get(key)});
 for(const [key,f] of submitted){
  const p=expected.get(key);
  if(!p){unplanned++;issues.push('Feed line '+f.n+': NO_APPROVED_ITEM.');continue;}
  if(f.value)push(groups,f.value.toLowerCase(),{f,p});
 }
 for(const members of families.values()){
  const seen=new Set();
  for(const {p,f} of members){
   if(!f){missing++;issues.push('Plan line '+p.n+': APPROVED_ITEM_NOT_SEEN.');continue;}
   if(f.value){seen.add(f.value.toLowerCase());continue;}
   if(members.length>1){ungrouped++;issues.push('Plan line '+p.n+' / feed line '+f.n+': NO_GROUP_FOR_FAMILY_MEMBER.');}
  }
  if(seen.size>1){splits++;issues.push('Plan family starting on line '+members[0].p.n+': SPLIT_ACROSS_FEED_GROUPS (feed lines '+members.filter(r=>r.f?.value).map(r=>r.f.n).join(', ')+').');}
 }
 for(const entries of groups.values())if(new Set(entries.map(r=>r.p.value)).size>1){
  merges++;issues.push('Feed lines '+entries.map(r=>r.f.n).join(', ')+': SHARED_ACROSS_APPROVED_FAMILIES.');
 }
 return [`Approved items: ${expected.size}; feed items: ${submitted.size}; approved not seen: ${missing}; feed without approval: ${unplanned}.`,
  `Approved families split: ${splits}; feed groups shared across approved families: ${merges}; ungrouped members of multi-item families: ${ungrouped}.`,
  ...issues,'Compared the supplied scope only. ASCII case differences do not separate Google item groups. No Merchant Center approval or storefront selection was tested.'].join('\n');
}
globalThis.KitPack=[{
 id,title:'Google Merchant item group vs approved product family',zh:'Google Merchant 变体组与已批准商品家族核对',
 desc:'Compare an approved item-to-family plan with your feed export. Find families split by item_group_id and unrelated families joined in one group.',
 zhDesc:'对照批准的商品变体清单与 Feed 导出，找同商品变体被拆组、不同商品误合组、未提交与未分组条目。',
 evidence:['https://support.google.com/merchants/answer/6324507?hl=en','https://github.com/run-as-root/Magento-2-Google-Shopping-Feed/issues/34','https://github.com/meta/facebook-for-woocommerce/issues/2393'],
 fields:[['plan','Approved item and family plan',fixture.plan,'area'],['feed','Saved Merchant item and group export',fixture.feed,'area']],
 validateTsvFile:parse,
 wooFiles,
 quickDemos:{wooFamilyDrift:{plan:wooFiles.plan,feed:wooFiles.drift},wooFamilyControl:{plan:wooFiles.plan,feed:wooFiles.control}},
 isFictionalRun:input=>[fixture.plan,wooFiles.plan].includes(normalize(input.plan))||
   [fixture.feed,wooFiles.control,wooFiles.drift].includes(normalize(input.feed)),
 run,
 expected:'Approved items: 8; feed items: 8; approved not seen: 1; feed without approval: 1.\nApproved families split: 2; feed groups shared across approved families: 1; ungrouped members of multi-item families: 1.\nFeed line 9: NO_APPROVED_ITEM.\nPlan line 4: APPROVED_ITEM_NOT_SEEN.\nPlan family starting on line 2: SPLIT_ACROSS_FEED_GROUPS (feed lines 3, 4).\nPlan family starting on line 5: SPLIT_ACROSS_FEED_GROUPS (feed lines 5, 2).\nPlan line 8 / feed line 7: NO_GROUP_FOR_FAMILY_MEMBER.\nFeed lines 3, 5: SHARED_ACROSS_APPROVED_FAMILIES.\nCompared the supplied scope only. ASCII case differences do not separate Google item groups. No Merchant Center approval or storefront selection was tested.',
}];
})();
