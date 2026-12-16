(() => {
'use strict';
const allocationSample='item\t0\tUSD\t1.20\tKWD\t0.369\nitem\t0\tUSD\t0.30\tKWD\t0.092\nshipping\t1\tUSD\t2.00\tKWD\t0.615';
const splitIndex='item\t2\tUSD\t1.10\tCAD\t1.40\nshipping\t2\tUSD\t0.50\tCAD\t0.60';
const sharedItem=splitIndex.replace('shipping','item');
const allocationControl='item\t0\tUSD\t1.50\tKWD\t0.461\nshipping\t1\tUSD\t2.00\tKWD\t0.615';
const norm=s=>String(s??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');
const factor=1_000_000_000n;
function parseAmount(s,line){
  const m=/^(\d{1,12})(?:\.(\d{1,9}))?$/.exec(s);
  if(!m)throw Error('Line '+line+': use a non-negative decimal string, up to 12 integral and 9 fractional digits.');
  return BigInt(m[1])*factor+BigInt((m[2]??'').padEnd(9,'0'));
}
function amount(n){
  const frac=String(n%factor).padStart(9,'0').replace(/0+$/,'');
  return String(n/factor)+(frac?'.'+frac:'');
}
function summarize(input){
  const s=norm(input);
  if(s.length>60000)throw Error('Use a prepared extract of up to 60,000 characters.');
  let shop='',buyer='',rows=0;
  const groups=new Map();
  for(const [i,line] of s.split('\n').entries()){
    if(!line)continue;
    if(++rows>1000)throw Error('Use at most 1,000 allocation rows.');
    const parts=line.split('\t'),[target,index,shopCode,shopRaw,buyerCode,buyerRaw]=parts,at=i+1;
    if(parts.length!==6||!['item','shipping'].includes(target)||!/^(0|[1-9]\d{0,8})$/.test(index)||
       !/^[A-Z]{3}$/.test(shopCode)||!/^[A-Z]{3}$/.test(buyerCode))
      throw Error('Line '+at+': use item or shipping, application index, shop currency, shop amount, presentment currency, and presentment amount.');
    if(shop&&(shop!==shopCode||buyer!==buyerCode))
      throw Error('Line '+at+': currencies changed within a money side. Keep each shop and presentment currency constant for one saved order.');
    shop=shopCode;buyer=buyerCode;
    const a=parseAmount(shopRaw,at),b=parseAmount(buyerRaw,at),key=target+':'+index;
    const g=groups.get(key)??{target,index,rows:0,shop:0n,buyer:0n};
    g.rows++;g.shop+=a;g.buyer+=b;groups.set(key,g);
  }
  if(!rows)throw Error('Add at least one saved discount allocation row.');
  const items=[...groups.values()];
  const sum=target=>items.filter(g=>g.target===target).reduce((t,g)=>({rows:t.rows+g.rows,shop:t.shop+g.shop,buyer:t.buyer+g.buyer}),{rows:0,shop:0n,buyer:0n});
  return {rows,shop,buyer,groups:items,itemTotal:sum('item'),shippingTotal:sum('shipping')};
}
function report({rows}){
  const d=summarize(rows);
  const itemIndices=new Set(d.groups.filter(g=>g.target==='item').map(g=>g.index));
  const conflicts=d.groups.filter(g=>g.target==='shipping'&&itemIndices.has(g.index)).map(g=>g.index);
  const pair=g=>d.shop+' '+amount(g.shop)+' shop; '+d.buyer+' '+amount(g.buyer)+' presentment';
  return ['Allocation rows: '+d.rows+'; target/application groups: '+d.groups.length+'.',
    ...(conflicts.length?['Check targetType: '+conflicts.length+' application index(es) on both items and shipping: '+conflicts.slice(0,20).join(', ')+(conflicts.length>20?' (first 20)':'')+'. Verify the saved order and index mapping before using these separate totals.']:[]),
    'Items: '+(d.itemTotal.rows?pair(d.itemTotal):'no rows supplied')+'.',
    'Shipping: '+(d.shippingTotal.rows?pair(d.shippingTotal):'no rows supplied')+'.',
    ...d.groups.slice(0,80).map(g=>(g.target==='item'?'Item':'Shipping')+' application '+g.index+' ('+g.rows+' rows): '+pair(g)+'.'),
    ...(d.groups.length>80?['First 80 groups shown; CSV includes all.']:[]),
    'Allocation rows supplied only. No code eligibility, page completeness, tax effect, exchange-rate conversion, or order-total tie-out.'
  ].join('\n');
}
globalThis.KitPack=[{
  id:'shopify-order-discount-allocation-tieout',title:'Shopify order discount allocation readback',zh:'Shopify 订单折扣分项金额核对',
  desc:'Sum already captured actual discount allocations by item or shipping and application index. Shop and presentment money stay separate, without rerunning checkout.',
  zhDesc:'汇总已捕获的实际订单折扣分摊，商品和运费分开，分别保留店铺币种及顾客币种。不会重跑结账或修改订单。',
  evidence:['https://shopify.dev/docs/api/admin-graphql/latest/objects/DiscountAllocation','https://shopify.dev/docs/api/admin-graphql/latest/interfaces/DiscountApplication','https://github.com/fivetran/dbt_shopify/issues/128','https://github.com/Dactopus/dactopus-data-models/issues/7'],
  fields:[['rows','Prepared discount allocation rows (TSV, one saved order, no header)',allocationSample,'area']],
  cleanFixture:allocationControl,
  quickDemos:{splitIndex:{rows:splitIndex},sharedItem:{rows:sharedItem}},
  isFictionalRun({rows}){return [allocationSample,allocationControl,splitIndex,sharedItem].includes(norm(rows));},
  validateTsvFile(_key,rows){summarize(rows);},
  run:report,
  reviewCsv({rows}){
    const d=summarize(rows);
    return 'target,application_index,allocation_rows,shop_currency,shop_amount,presentment_currency,presentment_amount\r\n'+
      d.groups.map(g=>[g.target,g.index,g.rows,d.shop,amount(g.shop),d.buyer,amount(g.buyer)].join(',')+'\r\n').join('');
  },
  expected:'Allocation rows: 3; target/application groups: 2.\nItems: USD 1.5 shop; KWD 0.461 presentment.\nShipping: USD 2 shop; KWD 0.615 presentment.\nItem application 0 (2 rows): USD 1.5 shop; KWD 0.461 presentment.\nShipping application 1 (1 rows): USD 2 shop; KWD 0.615 presentment.\nAllocation rows supplied only. No code eligibility, page completeness, tax effect, exchange-rate conversion, or order-total tie-out.'
}];
})();
