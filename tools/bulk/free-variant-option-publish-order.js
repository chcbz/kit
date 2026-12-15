(() => {
'use strict';
const id='product-variant-option-publish-order-review';
const header='variant_key\toption_1\toption_2\toption_3';
const lines=rows=>[header,...rows.map(r=>[...r,'',''].join('\t'))].join('\n');
const fixture={
 current:lines([['V01','Small'],['V02','Medium'],['V03','Left'],['V04','Right'],['V05','Unchanged']]),
 plan:lines([['V02','Small'],['V01','Large'],['V03','Right'],['V04','Left'],['V05','Unchanged']]),
};
const cycleCase=targets=>({
 current:lines(targets.map((_,i)=>['V'+i,'Slot'+i])),
 plan:lines(targets.map((v,i)=>['V'+i,'Slot'+v]))
});
const cases={independent:cycleCase([1,0,3,4,2]),chain:cycleCase([1,2,3]),duplicate:cycleCase([1,1,2])};
const labels={current:'Current',plan:'Plan'};
const normalize=raw=>String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').replace(/\n$/,'');
function parse(key,raw){
 const text=normalize(raw),label=labels[key];
 if(text.length>160000)throw Error(label+': limit input to 160,000 characters.');
 const lines=text.split('\n'),items=new Map(),byOptions=new Map();
 if(lines[0]!==header||lines.length<2||lines.length>1001)throw Error(label+': use the exact four-column header and 1–1,000 data rows.');
 let axes=0;
 for(let i=1;i<lines.length;i++){
  const row=lines[i].split('\t'),[variant,one,two,three]=row,n=i+1,prefix=label+' line '+n+': ';
  if(row.length!==4||!variant||!one||(three&&!two)||row.some(x=>x.length>512||x!==x.trim()||/[\x00-\x1f\x7f]/.test(x)))
   throw Error(prefix+'use an exact key and contiguous, unpadded option values in slots 1–3.');
  const width=three?3:two?2:1;
  if(axes&&axes!==width)throw Error(prefix+'all variants must use the same number of option slots.');
  axes=width;
  if(items.has(variant))throw Error(prefix+'duplicate variant key; first seen on line '+items.get(variant).n+'.');
  const signature=JSON.stringify([one,two,three]);
  items.set(variant,{n,signature});
  if(!byOptions.has(signature))byOptions.set(signature,[]);
  byOptions.get(signature).push({variant,n});
 }
 return {items,byOptions,axes};
}
function run(input){
 const current=parse('current',input.current),plan=parse('plan',input.plan),block=[];
 if(current.axes!==plan.axes)block.push('OPTION_SLOT_COUNT_DIFFERS.');
 for(const [key,r] of current.items)if(!plan.items.has(key))block.push('Current line '+r.n+': NO_PLAN_ROW.');
 for(const [key,r] of plan.items)if(!current.items.has(key))block.push('Plan line '+r.n+': NO_CURRENT_ROW.');
 for(const [snapshot,label] of [[current,'Current'],[plan,'Plan']])
  for(const owner of snapshot.byOptions.values())if(owner.length>1)block.push(label+' lines '+owner.map(r=>r.n).join(', ')+': REPEATED_COMBINATION.');
 if(block.length)return ['No order calculated: fix the scope or option combinations first.',...block].join('\n');
 const changes=new Map(),dependents=new Map(),ready=[];
 for(const [key,wanted] of plan.items){
  if(wanted.signature===current.items.get(key).signature)continue;
  const holder=current.byOptions.get(wanted.signature)?.[0]?.variant;
  changes.set(key,{line:wanted.n,holder});
  if(holder)dependents.set(holder,key);else ready.push(key);
 }
 const used=new Set(),order=[];
 for(let i=0;i<ready.length;i++){
  const key=ready[i],job=changes.get(key);
  used.add(key);order.push('Step '+(order.length+1)+': plan line '+job.line+'.');
  if(dependents.has(key))ready.push(dependents.get(key));
 }
 const blocked=[...changes].filter(([key])=>!used.has(key)).map(([,r])=>r.line);
 // With distinct current and target tuples, each remaining component is a cycle.
 const cycles=[];
 for(const key of changes.keys()){
  if(used.has(key))continue;
  const path=[];
  let cursor=key;
  do{
   used.add(cursor);
   const job=changes.get(cursor);
   path.push(job.line);cursor=job.holder;
  }while(cursor!==key);
  cycles.push('Cycle '+(cycles.length+1)+' (plan line needs the next line to move): '+path.join(' → ')+' → '+path[0]+'.');
 }
 return [`Variants: ${plan.items.size}; unchanged: ${plan.items.size-changes.size}; changes: ${changes.size}; orderable one at a time: ${order.length}; blocked by swaps/cycles: ${blocked.length}.`,
  ...order,...(blocked.length?['Plan lines '+blocked.join(', ')+': OPTION_COMBINATION_IN_USE_IN_CYCLE.']:[]),
  ...cycles,
  'Assumes one variant update at a time and exact option equality. A bulk platform operation may behave differently. Nothing was sent or changed.'].join('\n');
}
globalThis.KitPack=[{
 id,title:'Product variants: option change publish order',zh:'商品变体选项修改：发布顺序与交换冲突',
 desc:'Compare current and approved option combinations for one product. Identify which variant must move first and which swaps cannot proceed one at a time.',
 zhDesc:'对比同一商品当前与批准的变体选项，找出需先释放选项组合的记录，以及无法逐条发布的循环交换。',
 evidence:['https://github.com/payloadcms/payload/issues/19020','https://github.com/chladog/vendure-duplicator/issues/2','https://shopify.dev/docs/api/admin-graphql/latest/enums/ProductVariantsBulkUpdateUserErrorCode'],
 fields:[['current','Currently published variant options',fixture.current,'area'],['plan','Approved target variant options',fixture.plan,'area']],
 validateTsvFile:parse,
 quickDemos:cases,
 isFictionalRun:obj=>[fixture,...Object.values(cases)].some(x=>Object.entries(x).some(([k,v])=>normalize(obj[k])===v)),
 run,
 expected:'Variants: 5; unchanged: 1; changes: 4; orderable one at a time: 2; blocked by swaps/cycles: 2.\nStep 1: plan line 3.\nStep 2: plan line 2.\nPlan lines 4, 5: OPTION_COMBINATION_IN_USE_IN_CYCLE.\nCycle 1 (plan line needs the next line to move): 4 → 5 → 4.\nAssumes one variant update at a time and exact option equality. A bulk platform operation may behave differently. Nothing was sent or changed.',
}];
})();
