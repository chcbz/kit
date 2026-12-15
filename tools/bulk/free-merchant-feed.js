(() => {
'use strict';
const google='https://support.google.com/merchants/answer/';
const source=id=>google+id+'?hl=en';
const f=(k,l,v)=>[k,l,v,'text'];
function integer(raw,label,limit=999999999n){
  const s=String(raw??'').trim();
  if(!/^\d{1,12}$/.test(s)||BigInt(s)>limit)throw Error(label+' needs a whole number from 0 to '+limit+'.');
  return BigInt(s);
}
function measure(raw,units,label){
  const m=/^(\d{1,10})(?:\.(\d{1,6}))?[ \t]+([a-z]+)$/i.exec(String(raw??'').trim());
  if(!m||!units.includes(m[3].toLowerCase()))throw Error(label+' needs a number (up to six decimal places) and one of '+units.join(', ')+'.');
  return [BigInt(m[1])*1000000n+BigInt((m[2]||'').padEnd(6,'0')),m[3].toLowerCase()];
}
function amount(raw,label){
  const m=/^(\d{1,14})(?:\.(\d{1,2}))?\s+([A-Z]{3})$/i.exec(String(raw??'').trim());
  if(!m)throw Error(label+' needs a non-negative amount with at most two decimals, followed by a three-letter currency.');
  return [BigInt(m[1])*100n+BigInt((m[2]||'').padEnd(2,'0')),m[3].toUpperCase()];
}
function display(c){
  const x=c<0n?-c:c;
  return (c<0n?'-':'')+x/100n+'.'+String(x%100n).padStart(2,'0');
}
function instant(raw,label){
  const s=String(raw??'').trim(),m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(Z|[+-]\d{2}:?\d{2})$/.exec(s);
  if(!m||m[1]==='0000'||+m[4]>23||+m[5]>59)throw Error(label+' needs YYYY-MM-DDThh:mm with Z or a numeric offset.');
  const d=new Date(Date.UTC(2000,0,1));
  d.setUTCFullYear(+m[1],m[2]-1,+m[3]);
  if(d.getUTCMonth()!==m[2]-1||d.getUTCDate()!==+m[3])throw Error(label+' is not a valid calendar date.');
  const zone=m[6].replace(':',''),h=zone==='Z'?0:+zone.slice(1,3),m2=zone==='Z'?0:+zone.slice(3);
  if(h>23||m2>59)throw Error(label+' does not have a valid numeric offset.');
  return d.getTime()+(+m[4]*60+ +m[5]+(zone[0]==='-'?1:-1)*(h*60+m2))*60000;
}
globalThis.KitPack=[
  {id:'merchant-variant-price-parity-readback',title:'Merchant variant price parity at landing page and checkout',zh:'Merchant 商品变体 Feed 与结账价核对',
   desc:'Compare the effective feed price with the selected variant’s visible landing-page price and checkout item price. Match market, quantity and tax basis before comparing. Reports currency conflicts without FX; a blank checkout is not a pass.',
   zhDesc:'核对同一商品变体的 Feed 生效价、落地页可见价和结账商品价。先统一市场、数量及税费口径；发现币种冲突时不换汇，未核对结账价不视为通过。',
   evidence:[source('6324371'),source('6324471')],
   offlineInvalid:{key:'page',value:'24.99'},
   fields:[f('feed','Effective feed price (amount and currency)','25.00 USD'),f('page','Same variant’s visible landing-page price','25.00 USD'),f('checkout','Checkout item price, not order total (blank if not checked)','30.00 USD')],
   run({feed,page,checkout}){
     const [base,currency]=amount(feed,'Effective feed price');
     const [landing,landingCurrency]=amount(page,'Landing-page price');
     const captured=String(checkout??'').trim();
     const checks=[['Landing page',landing,landingCurrency],['Checkout',...(captured?amount(captured,'Checkout item price'):[null,null])]];
     let matches=0,findings=0,missing=0;
     const lines=checks.map(([name,n,c])=>{
       if(n===null){missing++;return name+': not checked.';}
       if(c!==currency){findings++;return name+': currency differs from the feed; no amount comparison made.';}
       if(n===base){matches++;return name+': matches the supplied feed price.';}
       findings++;
       return name+': '+display(n>base?n-base:base-n)+' '+currency+' '+(n>base?'above':'below')+' the supplied feed price.';
     });
     return 'Matched: '+matches+' of 2. Differences: '+findings+'. Not checked: '+missing+'.\n'+lines.join('\n');
   },
   expected:'Matched: 1 of 2. Differences: 1. Not checked: 0.\nLanding page: matches the supplied feed price.\nCheckout: 5.00 USD above the supplied feed price.'},
  {id:'merchant-sale-price-window-readback',title:'Merchant sale price effective window readback',zh:'Merchant 促销价生效时段核对',
   desc:'Read one sale_price_effective_date range as UTC and locate an observed storefront time before, inside, or after the window. Resolves date-only defaults and reports exact endpoints separately. Does not verify price amounts, Google processing, or landing-page eligibility.',
   zhDesc:'把一个 sale_price_effective_date 时段换成 UTC，并核对店铺观察时刻在区间前、中还是后。处理仅日期的默认时间，单列端点。不比较报价金额、处理延迟或落地页资格。',
   evidence:[source('6324460'),source('6324471')],
   offlineInvalid:{key:'window',value:'not-a-range'},
   fields:[f('window','Exported start/end (one sale_price_effective_date range)','2026-12-04T20:00-05:00/2026-12-05T23:59-05:00'),f('observed','Observation timestamp with explicit timezone','2026-12-05T00:30Z')],
   run({window,observed}){
     const raw=String(window??'').trim();
     if(!raw)return 'No effective date window supplied. This check cannot infer whether a sale_price is present or currently displayed.';
     const pair=raw.split('/').map(x=>x.trim());
     if(pair.length!==2||pair.some(x=>!x))throw Error('Supply one start/end range separated by a slash.');
     let defaults=false;
     const bound=(x,end)=>{
       if(/^\d{4}-\d{2}-\d{2}$/.test(x)){defaults=true;x+='T'+(end?'23:59':'00:00')+'Z';}
       else if(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(x)){defaults=true;x+='Z';}
       return instant(x,end?'Window end':'Window start');
     };
     const start=bound(pair[0],false),end=bound(pair[1],true),seen=instant(observed,'Observation');
     if(end<=start)throw Error('Window end must be later than start after timezone conversion.');
     const utc=n=>new Date(n).toISOString();
     const verdict=seen<start?'Observation is before the configured window.':seen>end?'Observation is after the configured window.':
       seen===start?'Observation is exactly on the start boundary; check the actual displayed price.':
       seen===end?'Observation is exactly on the end boundary; check the actual displayed price.':
       'Observation is inside the configured window; verify the displayed price separately.';
     return (defaults?'Applied date/time defaults where omitted (UTC; 00:00 start or 23:59 end for date-only values).\n':'')+
       'Start (UTC): '+utc(start)+'.\nEnd (UTC): '+utc(end)+'.\n'+verdict;
   },
   expected:'Start (UTC): 2026-12-05T01:00:00.000Z.\nEnd (UTC): 2026-12-06T04:59:00.000Z.\nObservation is before the configured window.'},
  {id:'merchant-availability-ship-day-readback',title:'Merchant availability date vs storefront ship day',zh:'Merchant 预售与补货发货日期核对',
   desc:'Compare one preorder or backorder availability_date with the shipping day shown to customers for the same variant and market. Resolve date-only feeds using midnight UTC, then apply the storefront offset on the ship date. Does not fetch pages or predict feed approval.',
   zhDesc:'比较一个预售或缺货可下单商品的 Feed 发货日与同一变体、市场页面显示日。仅日期按 UTC 午夜解释，再用发货当天当地的偏移换算。不抓取页面或预测审核。',
   evidence:[source('6324470'),source('6324448')],
   offlineInvalid:{key:'feed',value:'2027-02-29'},
   fields:[f('status','Exported availability (in_stock, out_of_stock, preorder, backorder)','backorder'),f('feed','Exported availability_date (date or minute timestamp with timezone)','2026-12-15'),f('offset','Storefront offset on the ship date (Z or ±HHMM / ±HH:MM)','-0500'),f('shown','Visible ship day (YYYY-MM-DD; missing if absent; blank if not checked)','2026-12-15')],
   run({status,feed,offset,shown}){
     const clean=x=>String(x??'').trim();
     const a=clean(status),d=clean(feed),z=clean(offset),visible=clean(shown);
     if(!['in_stock','out_of_stock','preorder','backorder'].includes(a))throw Error('Use a documented availability value.');
     if(a==='in_stock'||a==='out_of_stock')return 'This check applies only to preorder or backorder. No shipping-day comparison made.';
     if(!d)return 'Missing availability_date for '+a+'. Confirm the estimated ship date with the merchant; do not invent it.';
     const dateOnly=/^\d{4}-\d{2}-\d{2}$/.test(d);
     const ship=instant(dateOnly?d+'T00:00Z':d,'Exported availability date');
     const offsetDelta=instant('2000-01-02T00:00Z','UTC')-instant('2000-01-02T00:00'+z,'Storefront offset');
     const local=new Date(ship+offsetDelta).toISOString().split('T')[0];
     if(!/^\d{4}-\d{2}-\d{2}$/.test(local)||local.startsWith('0000-'))throw Error('Converted ship date falls outside supported years 0001–9999.');
     const prefix=(dateOnly?'Date-only feed: interpreted as 00:00 UTC.\n':'')+'Feed ship day in the supplied storefront offset: '+local+'.\n';
     if(visible==='missing')return prefix+'The page was checked and did not show a ship day. Confirm the visible estimate before publishing.';
     if(!visible)return prefix+'No storefront day supplied; agreement not checked.';
     if(!/^\d{4}-\d{2}-\d{2}$/.test(visible))throw Error('Use YYYY-MM-DD for the visible day, missing if absent, or blank if not checked.');
     instant(visible+'T00:00Z','Visible ship day');
     return prefix+(local===visible?'The supplied day matches. Page visibility and feed approval are not independently verified.':'Mismatch: the page shows '+visible+'. Verify the variant, market and intended shipping date.');
   },
   expected:'Date-only feed: interpreted as 00:00 UTC.\nFeed ship day in the supplied storefront offset: 2026-12-14.\nMismatch: the page shows 2026-12-15. Verify the variant, market and intended shipping date.'},
  {id:'merchant-identifier-exists-readback',title:'Merchant identifier_exists contradiction check',zh:'Merchant 商品标识声明冲突核对',
   desc:'Compare one exported identifier_exists flag with its GTIN, brand and MPN, plus any verified manufacturer evidence. A blank flag defaults to yes; missing feed cells do not prove identifiers do not exist. No account connection or approval prediction.',
   zhDesc:'核对一条商品导出的 identifier_exists 声明是否与 GTIN、品牌、MPN 或已核实的厂商资料冲突。空声明默认 yes；导出空白不等于没有标识。不连接账户或预测审核结果。',
   evidence:[source('6324478')],
   offlineInvalid:{key:'flag',value:'maybe'},
   fields:[f('flag','Exported identifier_exists (blank, yes/no or true/false)','FALSE'),f('gtin','Exported GTIN (optional)','4006381333931'),f('brand','Exported brand (optional)',''),f('mpn','Exported MPN (optional)',''),f('assigned','Assigned relevant identifier verified at source (yes/no/unknown)','unknown')],
   run({flag,gtin,brand,mpn,assigned}){
     const clean=s=>String(s??'').trim();
     const value=clean(flag).toLowerCase(),origin=clean(assigned).toLowerCase()||'unknown';
     if(!['','yes','no','true','false'].includes(value))throw Error('Use blank, yes, no, true or false for the exported flag.');
     if(!['yes','no','unknown'].includes(origin))throw Error('Use yes, no or unknown for verified source evidence.');
     const no=value==='no'||value==='false',g=Boolean(clean(gtin)),b=Boolean(clean(brand)),m=Boolean(clean(mpn));
     const lines=['Effective flag: '+(no?'no.':value?'yes.':'yes (omitted; default).')];
     if(no){
       if(g)lines.push('Conflict: identifier_exists=no with a populated GTIN. Verify the number at source before changing the feed.');
       if(b&&m)lines.push('Conflict: identifier_exists=no with both brand and MPN populated. Verify that the pair applies to this exact product.');
       if(origin==='yes')lines.push('Conflict: identifier_exists=no despite an assigned identifier verified at source.');
       if(!g&&!b&&!m&&origin==='unknown')lines.push('Unverified: empty export fields do not establish that no identifier was assigned.');
       if(b!==m&&!g&&origin==='unknown')lines.push('Review the product category and source records; a lone brand or MPN field does not resolve this check.');
       if(lines.length===1)lines.push('No tested contradiction. This does not verify the category requirements or the supplied source conclusion.');
     }else{
       if(!g&&!(b&&m))lines.push('Check the required fields for this category; a yes flag does not supply missing identifiers.');
       if(origin==='no')lines.push('Review the yes flag: you reported that the source confirms no relevant identifier was assigned.');
       if(lines.length===1)lines.push('No tested contradiction. Check identifier assignment and category requirements separately.');
     }
     return lines.join('\n');
   },
   expected:'Effective flag: no.\nConflict: identifier_exists=no with a populated GTIN. Verify the number at source before changing the feed.'},
  {id:'merchant-shipping-dimension-triplet',title:'Merchant shipping dimension triplet review',zh:'Merchant 包裹三边尺寸核对',
   desc:'Check one Merchant Center carrier-rate length, width and height triplet: all three in cm or all three in in, within documented limits. This checks the feed fields, not a carrier’s package eligibility or dimensional weight.',
   zhDesc:'复核 Merchant Center 运费维度的长宽高：三个字段用同一单位并落在文档区间。不计算体积重，也不判定承运资格。',
   evidence:[source('12472832')],
   fields:[f('length','Shipping length, number and unit','64 cm'),f('width','Shipping width, number and unit','12 in'),f('height','Shipping height, number and unit','0.5 cm')],
   run({length,width,height}){
     const a=[['Length',length],['Width',width],['Height',height]].map(([label,x])=>[label,...measure(x,['cm','in','inch'],label)]);
     const units=new Set(a.map(([,n,u])=>u==='inch'?'in':u)),out=[];
     if(units.size!==1)out.push('Triplet mixes cm and in; use one unit for all three fields.');
     for(const [label,n,u] of a){
       const limit=u==='cm'?400:150;
       if(n<1000000n||n>BigInt(limit)*1000000n)out.push(label+' is outside 1–'+limit+' '+(u==='inch'?'in':u)+'.');
     }
     return out.join('\n')||'All three fields use the same unit and are within its dimension limits.';
   },
   expected:'Triplet mixes cm and in; use one unit for all three fields.\nHeight is outside 1–400 cm.'},
  {id:'merchant-shipping-weight-readback',title:'Merchant shipping weight unit readback',zh:'Merchant 配送重量与单位核对',
   desc:'Inspect a Merchant Center shipping_weight field against the documented metric or imperial family limits, then compare it with your packed-scale readback. Does not select a carrier, round bills or fetch account settings.',
   zhDesc:'按文档的英制或公制上限检查 shipping_weight，并与装箱秤读值比较。不提供承运、计费舍入或账户设置判断。',
   evidence:[source('12472551')],
   fields:[f('feed','Exported shipping_weight','16 oz'),f('scale','Readback from packed scale','1.1 lb')],
   run({feed,scale}){
     const units=['g','kg','oz','lb'],[a,u]=measure(feed,units,'Exported weight'),[b,v]=measure(scale,units,'Scale readback');
     const limits={g:1000000n,kg:1000n,oz:32000n,lb:2000n};
     // Exact common mass scale: 160 million units per gram (includes the exact ounce).
     const mass={g:160000000n,kg:160000000000n,oz:4535923700n,lb:72574779200n};
     const x=a*mass[u],y=b*mass[v];
     return 'Feed weight: '+(a<=limits[u]*1000000n?'within the documented unit ceiling.':'above the documented unit ceiling.')+
       '\nFeed value '+(x===y?'matches':x<y?'is lighter than':'is heavier than')+' the packed-scale readback.';
   },
   expected:'Feed weight: within the documented unit ceiling.\nFeed value is lighter than the packed-scale readback.'},
  {id:'merchant-handling-time-override-review',title:'Merchant shipping handling-time override review',zh:'Merchant 配送备货时间覆盖核对',
   desc:'Read back which complete min/max handling-time pair applies for one submitted destination: shipping subattributes take precedence over the top-level pair. Does not calculate transit or working calendars; incomplete pairs are not inferred.',
   zhDesc:'复核一个提交目的地采用哪一组完整最短／最长备货时间：shipping 子字段优先。只处理两组完整数值，不补全缺项或计算运输与工作日历。',
   evidence:[source('12472338')],
   offlineInvalid:{key:'top',value:'4,1'},
   fields:[f('top','Top-level min,max (business days)','1,2'),f('shipping','Shipping subattribute min,max (optional pair)','0,3')],
   run({top,shipping}){
     function pair(raw,label){
       const s=String(raw??'').trim();
       if(!s)return null;
       const a=s.split(',');
       if(a.length!==2)throw Error(label+' needs a complete min,max pair.');
       const min=integer(a[0],label+' minimum'),max=integer(a[1],label+' maximum');
       if(min>max)throw Error(label+' minimum exceeds maximum.');
       return [min,max];
     }
     const a=pair(top,'Top-level'),b=pair(shipping,'Shipping subattributes'),p=b||a;
     if(!p)throw Error('Supply at least one complete pair.');
     return 'Effective supplied pair: '+p.join('–')+' business days.\n'+(b?a?'Shipping subattributes override the top-level pair.':'Uses the shipping subattribute pair.':'Uses the top-level pair; no shipping override was supplied.');
   },
   expected:'Effective supplied pair: 0–3 business days.\nShipping subattributes override the top-level pair.'},
  {id:'merchant-multipack-group-count-readback',title:'Merchant multipack group count readback',zh:'Merchant 零售组合装组数核对',
   desc:'Separate retailer-grouped identical packs from the count of individual pieces inside them. Compare the export’s multipack attribute with the outer group count, or flag it when the manufacturer’s original package is sold as-is.',
   zhDesc:'区分零售商组合的同款原装包数和内含单件数，复核 multipack 填的是组数。原厂包原样售卖时单独提醒不填。',
   evidence:[source('12472336')],
   fields:[f('groups','Identical manufacturer-defined packs grouped by retailer (1 if as-is)','3'),f('pieces','Pieces per manufacturer-defined pack','5'),f('exported','Exported multipack (blank if omitted)','15')],
   run({groups,pieces,exported}){
     const g=integer(groups,'Grouped packs'),p=integer(pieces,'Pieces per pack'),ex=String(exported??'').trim();
     if(!g||!p)throw Error('Pack and piece counts must be positive.');
     const read=ex?integer(ex,'Exported multipack'):null;
     const summary='Total individual pieces: '+g*p+'.\n';
     if(g===1n)return summary+(read===null?'Manufacturer package as-is: multipack is omitted.':'Manufacturer package as-is: remove the supplied multipack field.');
     return summary+'Expected multipack: '+g+' retailer-grouped pack(s).'+(read===null?' Exported field is missing.':read===g?' Exported count matches.':' Exported '+read+' differs.');
   },
   expected:'Total individual pieces: 15.\nExpected multipack: 3 retailer-grouped pack(s). Exported 15 differs.'},
  {id:'merchant-feed-expiry-refresh-readback',title:'Merchant feed refresh expiry readback',zh:'Merchant 商品刷新到期核对',
   desc:'For a feed-supplied product, compare an explicit expiration timestamp with 30 days after the last successful refresh. Use absolute timestamps; this estimates the earlier boundary, not a promise about removal time or direct-entry products.',
   zhDesc:'对 Feed 商品比较显式下线时刻与上次成功刷新后 30 天，给出较早边界。用带时区时间；不保证实际移除时刻，不用于手动添加。',
   evidence:[source('12471622')],
   fields:[f('refresh','Last successful refresh with timezone','2026-12-01T09:30+0800'),f('expiry','Explicit expiration with timezone (optional)','2027-01-05T17:00Z')],
   isFictionalRun({refresh,expiry}){
     return refresh.trim()==='2026-12-01T00:00Z'&&['2026-12-31T01:00+0200','2026-12-31T01:00Z'].includes(expiry.trim());
   },
   run({refresh,expiry}){
     const last=instant(refresh,'Last refresh'),a=last+30*86400000;
     const b=String(expiry??'').trim()?instant(expiry,'Explicit expiration'):Infinity;
     const utc=value=>new Date(value).toISOString();
     const lines=['Earlier modeled cutoff (UTC): '+utc(Math.min(a,b))+'.',
       a===b?'Explicit expiration and 30-day refresh boundary tie.':a<b?'The 30-day refresh boundary controls.':'The explicit expiration controls.',
       '30-day refresh boundary (UTC): '+utc(a)+'.',
       b===Infinity?'No explicit expiration supplied.':'Explicit expiration (UTC): '+utc(b)+'.'];
     if(b!==Infinity&&a!==b)lines.push('Gap between boundaries: '+Math.abs(a-b)/60000+' minutes.');
     if(b<=last)lines.push('Check the dates: explicit expiration is at or before the last refresh.');
     return lines.join('\n');
   },
   expected:'Earlier modeled cutoff (UTC): 2026-12-31T01:30:00.000Z.\nThe 30-day refresh boundary controls.\n30-day refresh boundary (UTC): 2026-12-31T01:30:00.000Z.\nExplicit expiration (UTC): 2027-01-05T17:00:00.000Z.\nGap between boundaries: 8130 minutes.'},
  {id:'merchant-cogs-currency-tieout',title:'Merchant COGS currency and gross-profit readback',zh:'Merchant 商品成本币种与毛利试核',
   desc:'Compare cost_of_goods_sold and the conversion price for one product before gross-profit reporting. Calculate the simple difference only if the currency codes match. No FX, taxes, refunds, or aggregate profitability analysis.',
   zhDesc:'比较单个商品的 cost_of_goods_sold 与转化价格，只有币种码一致才算简单毛利差额。不换汇，不综合税费、退款或总毛利。',
   evidence:[source('12471621')],
   fields:[f('price','One conversion price plus currency','24.50 USD'),f('cogs','COGS amount plus currency','12.75 EUR')],
   run({price,cogs}){
     const [p,c]=amount(price,'Conversion price'),[q,d]=amount(cogs,'COGS');
     return c!==d?'Currency mismatch: price '+c+' vs COGS '+d+'. No profit estimated.':
       'Price less COGS: '+display(p-q)+' '+c+'.\nThis is an estimate before other costs.';
   },
   expected:'Currency mismatch: price USD vs COGS EUR. No profit estimated.'}
];
})();
