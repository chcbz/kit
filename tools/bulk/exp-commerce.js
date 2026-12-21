'use strict';
globalThis.KitPack=(()=>{
 const bail=m=>{throw Error(m);};
 const wooPairsHeader='zone\tclass';
 const wooPairs={wanted:wooPairsHeader+'\nUK\tbulky\nUK\t@none\nIE\tbulky\nIE\t@none',configured:wooPairsHeader+'\nUK\tbulky\nIE\t@none'};
 const normalizeWooPairs=value=>String(value??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');
 function wooClassPairs(value,field){
  const name=field==='wanted'?'Required':'Configured',s=String(value??'').replace(/^\uFEFF/,'');
  const rows=s.split(/\r\n?|\n/);
  if(rows.at(-1)==='')rows.pop();
  if(s.length>120000||rows.shift()!==wooPairsHeader||rows.length>2000)bail(name+': use the sample TSV header and at most 2,000 pairs.');
  const map=new Map();
  for(const [i,row] of rows.entries()){
   if(row==='')continue;
   const cells=row.split('\t');
   if(cells.length!==2||cells.some(x=>!x||x!==x.trim()||x.length>100||/[\u0000-\u001f\u007f]/.test(x)))bail(name+' line '+(i+2)+': enter exactly two nonblank cells.');
   const key=JSON.stringify(cells);
   if(map.has(key))bail(name+' line '+(i+2)+': duplicate zone and class.');
   map.set(key,cells);
  }
  if(field==='wanted'&&!map.size)bail(name+': provide at least one pair.');
  return map;
 }
 const pcbCsv=({findings})=>[
  'designator,issue,detail',
  ...findings.map(row=>row.map(value=>'"'+value.replace(/"/g,'""')+'"').join(','))
 ].join('\r\n')+'\r\n';
 const whole=(value,label,minimum=0)=>{
  const text=String(value);
  if(!/^\d{1,9}$/.test(text)||Number(text)<minimum)bail(label+': enter a whole number from '+minimum+' to 999,999,999.');
  return BigInt(text);
 };
 const cents=(value,label)=>{
  const m=/^(-?)(\d{1,11})(?:\.(\d{1,2}))?$/.exec(String(value));
  if(!m)bail(label+': use a signed amount with up to two decimals and no separators.');
  return (m[1]?-1n:1n)*(BigInt(m[2])*100n+BigInt((m[3]||'').padEnd(2,'0')));
 };
 const money=n=>{const a=n<0n?-n:n;return (n<0n?'-':'')+(a/100n)+'.'+String(a%100n).padStart(2,'0');};
 const payoutHeader='row_id\tgross\tfee\treported_net';
 const payoutExample=payoutHeader+'\nSALE-1\t100.00\t3.00\t96.00\nSALE-2\t42.00\t2.00\t41.00\nREFUND-1\t-20.00\t0.00\t-20.00';
 const payoutRows=src=>{
  const raw=String(src??'').replace(/^\uFEFF/,''),rows=raw.split(/\r\n?|\n/),seen=new Set(),result=[];
  if(raw.length>160000)bail('Use up to 160,000 characters.');
  if(rows.shift()!==payoutHeader)bail('Use the exact tab-separated example header.');
  for(const [i,line] of rows.entries()){
   if(!line.trim())continue;
   const cells=line.split('\t'),[id,g,f,n]=cells,label='Line '+(i+2);
   if(cells.length!==4||!id||id!==id.trim()||id.length>120||seen.has(id)||/[\u0000-\u001f\u007f]/u.test(id))bail(label+': expected a unique row ID and three amounts.');
   if(seen.size===2000)bail('Use up to 2,000 rows.');
   seen.add(id);
   result.push({line:i+2,id,gross:cents(g,label+' gross'),fee:cents(f,label+' fee'),net:cents(n,label+' reported net')});
  }
  if(!result.length)bail('Enter at least one transaction row.');
  return result;
 };
 const payoutSignature=(key,value)=>key==='bank'?(String(value??'').trim()?money(cents(value,'Bank amount')):''):JSON.stringify(
  payoutRows(value).map(r=>[r.id,money(r.gross),money(r.fee),money(r.net)]));
 const stripePayoutFixtureSignature=payoutSignature('src',payoutHeader+'\nrow_2\t100.00\t3.00\t96.00\nrow_4\t-20.00\t-1.25\t-18.75');
 const stripeChannelFixtureSignature=payoutSignature('src',payoutHeader+'\nrow_2\t1000.00\t30.00\t970.00\nrow_3\t-200.00\t0.00\t-200.00\nrow_4\t800.00\t20.00\t780.00');
 const handoffRows=(raw,header,kind,lastMax=160)=>{
  const s=String(raw??'').replace(/^\uFEFF/,''),rows=s.split(/\r\n?|\n/),width=header.split('\t').length;
  if(rows.at(-1)==='')rows.pop();
  if(s.length>160000||rows.shift()!==header||rows.length>2000)bail(kind+': use the sample TSV header and at most 2,000 rows.');
  return rows.flatMap((row,i)=>{
   if(!row)return [];
   const cells=row.split('\t');
   if(cells.length!==width||cells.some((c,j)=>c!==c.trim()||c.length>(j===width-1?lastMax:160)||/[\u0000-\u001f\u007f]/.test(c)))bail(kind+' line '+(i+2)+': invalid tab-separated cells.');
   return [{cells,line:i+2}];
  });
 };
 const labelCase={asOf:'2026-12-04',grace:'7',voids:'label\tvoid_date\texpected_credit\nL7\t2026-11-27\t5.00\nL8\t2026-12-03\t7.00\nL9\t2026-11-26\t6.00',credits:'transaction\tlabel\tposted_date\tcredit\nC1\tL7\t2026-12-01\t2.00\nC2\t\t2026-12-02\t3.00\nC3\tL9\t2026-11-29\t6.00'};
 const linkedCredits=labelCase.credits.replace('C2\t\t','C2\tL7\t');
 const refundHead='order\tgoods\tgoods_tax\tshipping\tshipping_tax';
 const refundComponents=['goods','goods_tax','shipping','shipping_tax'];
 const refundOriginalSample=refundHead+'\nA100\t100\t10\t10\t1';
 const refundPostedSample='refund\t'+refundHead+'\nR1\tA100\t25\t2.50\t0\t0\nR2\tA100\t73\t9.50\t10\t1';
 const refundSampleKey=text=>String(text).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');
 function refundComponentReview({orders,refunds}){
  const nonnegative=(v,where)=>{if(v.startsWith('-'))bail(where+': use unsigned amounts.');return cents(v,where);};
  const map=new Map(),ids=new Set(),findings=[];
  for(const {cells:[id,...amounts],line} of handoffRows(orders,refundHead,'Original')){
   if(!id||map.has(id))bail('Original line '+line+': use a unique order ID.');
   map.set(id,{line,limit:amounts.map(v=>nonnegative(v,'Original line '+line)),sum:[0n,0n,0n,0n],crossed:[0,0,0,0]});
  }
  if(!map.size)bail('Provide at least one original order.');
  for(const {cells:[id,order,...amounts],line} of handoffRows(refunds,'refund\t'+refundHead,'Refund')){
   if(!id||ids.has(id)||!map.has(order))bail('Refund line '+line+': use a unique refund record ID and an order from the original table.');
   ids.add(id);
   const row=map.get(order);
   amounts.forEach((v,i)=>{
    row.sum[i]+=nonnegative(v,'Refund line '+line);
    if(!row.crossed[i]&&row.sum[i]>row.limit[i])row.crossed[i]=line;
   });
  }
  for(const [id,{line,limit,sum,crossed}] of map){
   for(const [i,component] of refundComponents.entries())if(crossed[i])
    findings.push({id,line,component,posted:sum[i],limit:limit[i],crossing:crossed[i]});
  }
  return {orders:map.size,refunds:ids.size,findings};
 }
 const fixedCatalogHeader='catalog\tproduct_key\tvariant_key\tcurrency\tfixed_price\tcompare_at';
 const fixedCatalogPlan=fixedCatalogHeader+'\nCA\ttee\t01\tCAD\t24.95\t29.00\nUS\ttee\t01\tUSD\t19.95\t\nEU\ttee\t01\tEUR\t23.00\t';
 const fixedCatalogObserved=fixedCatalogHeader+'\nCA\ttee\t01\tCAD\t24.950\t\nUS\ttee\t01\tUSD\t20.95\t\nEU\ttee\t01\tGBP\t23.00\t';
 const normalizeFixedSample=raw=>String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');
 const catalogAmount=(s,where)=>{
  if(!s)return null;
  const m=/^(\d{1,11})(?:\.(\d{1,6}))?$/.exec(s);
  if(!m)bail(where+': use a nonnegative price with up to six decimal places, without currency signs or separators.');
  return BigInt(m[1])*1000000n+BigInt((m[2]||'').padEnd(6,'0'));
 };
 function catalogPriceRows(raw,label){
  const result=new Map();
  for(const {cells:[catalog,product,variant,code,p,c],line} of handoffRows(raw,fixedCatalogHeader,label)){
   const where=label+' line '+line,k=JSON.stringify([catalog,product,variant]);
   if(!catalog||!product||!variant||!(/^[A-Z]{3}$/).test(code)||result.has(k))bail(where+': use a unique catalog/product/variant tuple and a three-letter currency code.');
   const fixed=catalogAmount(p,where),compare=catalogAmount(c,where);
   if(label==='Approved'&&fixed===null&&compare!==null)bail(where+': a fixed compare-at price requires a fixed price.');
   result.set(k,{line,code,fixed,compare,raw:[p,c]});
  }
  if(label==='Approved'&&!result.size)bail('Provide at least one approved price row.');
  return result;
 }
 function catalogPriceCompare({plan,observed}){
  const a=catalogPriceRows(plan,'Approved'),b=catalogPriceRows(observed,'Readback');
  const notes=[],findings=[];
  let matched=0;
  for(const [key,v] of a){
   const got=b.get(key),add=code=>findings.push([v.line,got?.line??'',code]);
   if(!got){notes.push('Approved line '+v.line+': no corresponding row in supplied readback');add('missing_readback');continue;}
   const prefix='Approved line '+v.line+' / readback line '+got.line+': ',changes=[];
   const invalid=got.fixed===null&&got.compare!==null;
   if(v.code!==got.code){changes.push('currency differs ('+v.code+' vs '+got.code+'); amounts not compared');add('currency_mismatch');}
   else{
    for(const [i,field,title] of [[0,'fixed','fixed price'],[1,'compare','compare-at']]){
     if(v[field]===got[field])continue;
     changes.push(title+': expected '+(v.raw[i]||'blank')+', found '+(got.raw[i]||'blank'));
     add(field+'_price_mismatch');
    }
   }
   if(invalid){changes.push('compare-at has no fixed price');add('compare_at_without_fixed_price');}
   if(changes.length)notes.push(prefix+changes.join('; '));else matched++;
  }
  for(const [key,v] of b)if(!a.has(key)){
   notes.push('Readback line '+v.line+': price row not in approval scope');
   findings.push(['',v.line,'outside_approval_scope']);
  }
  return {a,b,matched,notes,findings};
 }
 const calendarDay=(s,label)=>{
  const d=typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)?Date.parse(s+'T00:00:00Z'):NaN;
  if(!Number.isFinite(d)||new Date(d).toISOString().slice(0,10)!==s)bail(label+': enter a valid YYYY-MM-DD date.');
  return d/86400000;
 };
 const allocationHeader='allocation\tlot\treceipt_date\texpiry_date\tminimum_days\tunits';
 const receiptFindingsHeader='source_line,status,units,days_remaining,minimum_days,shortfall_days,missing_fields';
 const shelfReceipt=src=>{
  const delays=[1,2,3,7].map(days=>({days,rows:0,units:0n}));
  const exposed=[];
  const ids=new Set(),findings=[];
  let passing=0,below=0,unknown=0,belowUnits=0n,unknownUnits=0n;
  for(const {cells:[id,lot,receipt,expiry,min,units],line} of handoffRows(src,allocationHeader,'Allocation')){
   const label='Line '+line;
   if(!id||!lot||ids.has(id))bail(label+': use a unique allocation reference and a nonblank lot.');
   ids.add(id);
   const qty=whole(units,label+' units',1),required=min?whole(min,label+' minimum days'):null;
   const arrival=receipt?calendarDay(receipt,label+' receipt date'):null;
   const expires=expiry?calendarDay(expiry,label+' expiry date'):null;
   const missing=[arrival===null?'receipt_date':'',expires===null?'expiry_date':'',required===null?'minimum_days':''].filter(Boolean);
   const remaining=arrival===null||expires===null?null:BigInt(expires-arrival);
   if(missing.length){
    unknown++;unknownUnits+=qty;findings.push({line,qty,required,remaining,missing,status:'unverified'});continue;
   }
   if(remaining<required){
    below++;belowUnits+=qty;findings.push({line,qty,required,remaining,shortfall:required-remaining,status:'below_minimum'});
   }else{
    passing++;
    const buffer=remaining-required;
    for(const scenario of delays)if(buffer<BigInt(scenario.days)){
     scenario.rows++;scenario.units+=qty;
    }
    if(buffer<7n)exposed.push('Line '+line+': '+qty+' unit'+(qty===1n?'':'s')+'; first short at +'+(buffer+1n)+'d.');
   }
  }
  if(!ids.size)bail('Provide at least one allocation.');
  return {checked:ids.size,passing,below,unknown,belowUnits,unknownUnits,findings,delays,exposed};
 };
 const normalizeJsonSample=(keys,key,input)=>{
  const text=String(input??'').replace(/^\uFEFF/,'').trim();
  if(!keys.includes(key))return text;
  try{return JSON.stringify(JSON.parse(text),(_,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);}
  catch{return text;}
 };
 const marketProductDemo='gid://shopify/Product/91', marketPublicationDemo='gid://shopify/Publication/26';
 const marketPublicationCapture=JSON.stringify({data:{product:{id:marketProductDemo,status:'ACTIVE',resourcePublicationsV2:{
  nodes:[{publication:{id:marketPublicationDemo,catalog:{__typename:'MarketCatalog'}},isPublished:false,publishDate:'2027-02-01T10:00:00Z'}],
  pageInfo:{hasNextPage:false,hasPreviousPage:false}
 }}}},null,2);
 const normalizedMarketFixture=normalizeJsonSample(['response'],'response',marketPublicationCapture);
 const marketFixtureField=(key,raw)=>({
  product:marketProductDemo,publication:marketPublicationDemo,response:normalizedMarketFixture,
 })[key]===normalizeJsonSample(['response'],key,raw);
 const shopifyProductId=raw=>/^gid:\/\/shopify\/Product\/[1-9]\d{0,24}$/.test(raw);
 const shopifyPublicationId=raw=>/^gid:\/\/shopify\/Publication\/[1-9]\d{0,24}$/.test(raw);
 function readMarketPublications(raw){
  const text=String(raw??'').replace(/^\uFEFF/,'');
  if(text.length>160000)bail('Limit the Shopify response to 160,000 characters.');
  let doc;
  try{doc=JSON.parse(text);}catch{bail('Open a saved Shopify Admin GraphQL JSON response.');}
  if(!doc||Array.isArray(doc)||('errors' in Object(doc)&&(!Array.isArray(doc.errors)||doc.errors.length)))
   bail('The response contains GraphQL errors or an invalid errors field. Do not infer publication state.');
  const product=doc.data?.product, connection=product?.resourcePublicationsV2;
  if(!product||!shopifyProductId(product.id)||!['ACTIVE','ARCHIVED','DRAFT','UNLISTED'].includes(product.status))
   bail('The response must contain a product ID and status from data.product.');
  if(!Array.isArray(connection?.nodes)||connection.nodes.length>250||
     typeof connection.pageInfo?.hasNextPage!=='boolean'||typeof connection.pageInfo?.hasPreviousPage!=='boolean')
   bail('Capture resourcePublicationsV2 nodes and both pageInfo flags with the guide query.');
  const seen=new Map();
  for(const [i,node] of connection.nodes.entries()){
   const where='Publication record '+(i+1), id=node?.publication?.id;
   if(!shopifyPublicationId(id)||node.publication.catalog?.__typename!=='MarketCatalog')
    bail(where+': expected a MarketCatalog publication ID. Check the MARKET catalog filter.');
   if(seen.has(id))bail(where+': repeated publication ID. Use one unedited response page.');
   if(typeof node.isPublished!=='boolean'||!(node.publishDate===null||
      typeof node.publishDate==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:\d\d)$/.test(node.publishDate)&&
      Number.isFinite(Date.parse(node.publishDate))))
    bail(where+': provide the V2 Boolean isPublished and a timestamp or null for publishDate.');
   seen.set(id,node);
  }
  return {product,seen,partial:connection.pageInfo.hasNextPage||connection.pageInfo.hasPreviousPage};
 }
 function marketPublicationReadback({response,product,publication}){
  if(!shopifyProductId(product)||!shopifyPublicationId(publication))bail('Enter the expected Shopify Product and Publication GIDs, not a catalog ID or display title.');
  const capture=readMarketPublications(response);
  if(capture.product.id!==product)bail('The saved response is for a different product. Do not reuse its publication result.');
  const match=capture.seen.get(publication);
  const state=!match?'not_observed_unverified':match.isPublished?'published_in_saved_record':
   match.publishDate?'staged_date_present':'staged_date_not_supplied';
  return {status:capture.product.status,state,partial:capture.partial};
 }
 const variantImageHeader='product_key\tvariant_key\tvariant_image';
 const wooParentHeader='ID,Type,SKU,Parent,Name';
 const wooParentScope='Checks the supplied CSV only. An absent candidate can already exist in the store. Exact SKU matches here do not model WooCommerce database matching, older versions, custom mappings, or attribute validity. No import was run.';
 const wooParentExample=[wooParentHeader,
  '41,variable,DEMO-COAT,,Coat',
  ',variation,DEMO-COAT-BLUE,id:41,Blue with an in-file parent',
  ',variation,DEMO-COAT-BLANK,,Missing parent',
  ',"virtual, variation",DEMO-SHOE-RED,DEMO-SHOE,Parent appears later',
  ',variation,DEMO-OTHER-child,DEMO-NOT-IN-FILE,Store lookup needed',
  ',simple,DEMO-SIMPLE,,Simple product',
  ',variation,DEMO-BAD-TYPE,DEMO-SIMPLE,Nonvariable candidate',
  ',variable,DEMO-SHOE,,Shoe'].join('\n');
 const wooParentControl=wooParentExample
  .replace(',variation,DEMO-COAT-BLANK,,',',variation,DEMO-COAT-BLANK,DEMO-COAT,')
  .replace('Parent appears later','Shoe variation')
  .replace(',variation,DEMO-OTHER-child,DEMO-NOT-IN-FILE,',',variation,DEMO-OTHER-child,DEMO-COAT,')
  .replace(',variation,DEMO-BAD-TYPE,DEMO-SIMPLE,',',variation,DEMO-BAD-TYPE,DEMO-COAT,')
  .replace('\n,variable,DEMO-SHOE,,Shoe','')
  .replace('\n,variation,DEMO-COAT-BLUE','\n,variable,DEMO-SHOE,,Shoe\n,variation,DEMO-COAT-BLUE');
 const wooParentLiteral=s=>s.length<=512&&s===s.trim()&&!/[\u0000-\u001f\u007f]/u.test(s);
 const wooParentId=s=>{
  if(!/^\d{1,20}$/.test(s))return '';
  const id=s.replace(/^0+/,'');
  return id.length<19||id.length===19&&id<='9223372036854775807'?id:'';
 };
 function wooParentRecords(raw){
  const name='WooCommerce CSV', [header,...data]=boundedCsvRecords(raw,name,true);
  if(!header||header.line!==1||header.endLine!==1)bail(name+': start with a single-row header.');
  const labels=header.cells.map(s=>s.trim().toLowerCase());
  const locate=(label,required=true)=>{
   const positions=labels.flatMap((s,i)=>s===label?[i]:[]);
   if(positions.length>1||required&&!positions.length)
    bail(name+': use '+(required?'exactly one ':'no more than one ')+label+' column.');
   return positions[0];
  };
  const typeAt=locate('type'),skuAt=locate('sku'),parentAt=locate('parent'),idAt=locate('id',false);
  if(!data.length)bail(name+': include at least one product record after the header.');
  return data.map(({line,endLine,cells})=>{
   if(cells.length!==labels.length)bail(name+' line '+line+': column count differs from the header.');
   const type=cells[typeAt].split(',').map(s=>s.trim().toLowerCase())
    .find(s=>s&&s!=='virtual'&&s!=='downloadable')||'simple';
   const sku=cells[skuAt],parent=cells[parentAt],id=cells[idAt]||'';
   return {line,endLine,type,sku,parent,id};
  });
 }
 function wooParentReview(raw){
  const records=wooParentRecords(raw),bySku=new Map(),byId=new Map(),issues=[];
  const remember=(map,key,row)=>{
   if(!key)return;
   if(!map.has(key))map.set(key,[]);
   map.get(key).push(row);
  };
  for(const row of records){
   if(wooParentLiteral(row.sku))remember(bySku,row.sku,row);
   remember(byId,wooParentId(row.id),row);
  }
  let variants=0,earlier=0;
  for(const row of records){
   if(row.type!=='variation')continue;
   variants++;
   const {parent,line}=row;
   const put=(issue,target='',count=0)=>issues.push({line,issue,target,count});
   if(!parent.trim()){put('blank_parent');continue;}
   if(!wooParentLiteral(parent)||parent==='0'){put('review_parent_format');continue;}
   // Only id:<digits> occupies the numeric-reference namespace. Bare decimal strings are SKUs.
   const numeric=/^id:(\d+)$/.exec(parent);
   const id=numeric?wooParentId(numeric[1]):'';
   if(numeric&&!id){put('review_parent_format');continue;}
   const hits=(numeric?byId.get(id):bySku.get(parent))||[];
   if(!hits.length){put('not_in_csv_store_unverified');continue;}
   if(hits.length>1){put('multiple_csv_candidates',hits[0].line,hits.length);continue;}
   const [target]=hits;
   if(target===row){put('self_reference',target.line,1);continue;}
   if(target.type!=='variable'){put('csv_candidate_not_variable',target.line,1);continue;}
   if(target.line>line){put('candidate_later_in_csv',target.line,1);continue;}
   earlier++;
  }
  return {rows:records.length,variants,earlier,issues,records};
 }
 const wooParentExampleShape=raw=>JSON.stringify(wooParentRecords(raw).map(({type,sku,parent,id})=>[type,sku,parent,id]));
 const wooParentShapes=[wooParentExample,wooParentControl].map(wooParentExampleShape);
 const wooAttachmentHeader='attachment_id\tattached_file';
 const wooAttachmentBefore=[wooAttachmentHeader,'91001\tmedia/demo/aa/lamp.png','91002\tmedia/demo/bb/lamp.png','91003\tmedia/demo/shelf.png'].join('\n');
 const wooAttachmentAfter=[wooAttachmentBefore,'91004\tlamp.png','91005\tmedia/demo/shelf.png','91006\tnew/stool.png'].join('\n');
 const wooAttachmentScope='Candidates only: compare the originals before deleting files or attachments. Paths are exact-case strings; file contents, gallery links and import causality were not checked.';
 const wooAttachmentNormalize=(_key,raw)=>String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n$/,'');
 const wooAttachmentFictional=(key,raw)=>key==='before'?wooAttachmentNormalize(key,raw)===wooAttachmentBefore:
  [wooAttachmentAfter,wooAttachmentBefore].includes(wooAttachmentNormalize(key,raw));
 function wooAttachmentSide(raw,label){
  const seen=new Set();
  return handoffRows(raw,wooAttachmentHeader,label,1024).map(({cells:[id,file],line})=>{
   if(!/^[1-9]\d{0,19}$/.test(id)||BigInt(id)>18446744073709551615n)bail(label+' line '+line+': use a positive numeric WordPress attachment ID.');
   if(seen.has(id))bail(label+' line '+line+': repeated attachment ID. Use one file-meta row per ID.');
   if(!file||/[:\\?#\uD800-\uDFFF]/u.test(file)||file.split('/').some(part=>!part||part==='.'||part==='..'))
    bail(label+' line '+line+': use a relative uploads path with forward slashes, not an absolute path or URL.');
   seen.add(id);
   return {id,file,base:file.slice(file.lastIndexOf('/')+1),line};
  });
 }
 function wooAttachmentReview({before,after}){
  const prior=wooAttachmentSide(before,'Before'),current=wooAttachmentSide(after,'After');
  if(!prior.length)bail('Before: open the baseline including the pre-registered attachments.');
  if(wooAttachmentFictional('before',before)!==wooAttachmentFictional('after',after))bail('Use two exports from the same store or two fictional exports; do not mix them.');
  const ids=new Set(prior.map(row=>row.id)),paths=new Map(),basenames=new Map(),findings=[];
  function add(map,key,row){
   if(!map.has(key))map.set(key,{line:row.line,count:0});
   map.get(key).count++;
  }
  for(const row of prior){add(paths,row.file,row);add(basenames,row.base,row);}
  let added=0;
  for(const row of current){
   if(ids.has(row.id))continue;
   added++;
   const exact=paths.get(row.file),found=exact||basenames.get(row.base);
   if(found)findings.push({line:row.line,baseline:found.line,count:found.count,reason:exact?'existing_exact_path':'existing_basename_different_path'});
  }
  return {prior:prior.length,current:current.length,added,findings};
 }
 function boundedCsvRecords(raw,label,preserveDelimitedEmpty=false,delimiter=',',firstOnly=false){
  const text=String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  if(text.length>160000||text.includes('\u0000'))bail(label+': use a UTF-8 CSV of up to 160,000 characters.');
  const out=[];
  let line=1,start=1,fields=[],cell='',state='fresh';
  const push=()=>{fields.push(cell);cell='';state='fresh';};
  function record(){
   push();
   if(fields.some(x=>x.trim())||preserveDelimitedEmpty&&fields.length>1)out.push({line:start,endLine:line,cells:fields});
   fields=[];
   if(out.length>2001)bail(label+': use a header and up to 2,000 CSV records.');
  }
  const quoteError=()=>bail(label+' line '+line+': malformed quoted CSV field.');
  for(let i=0;i<text.length;i++){
   const c=text[i];
   if(state==='quoted'){
    if(c==='"'){
     if(text[i+1]==='"'){cell+='"';i++;}else state='closed';
    }else{cell+=c;if(c==='\n')line++;}
   }else if(c===delimiter)push();
   else if(c==='\n'){
    record();
    if(firstOnly&&out.length)return out;
    start=++line;
   }
   else if(c==='"'){if(state!=='fresh')quoteError();state='quoted';}
   else{if(state==='closed')quoteError();cell+=c;state='bare';}
  }
  if(state==='quoted')quoteError();
  record();
  return out;
 }
 const weightHeader='parcel\tbillable_weight';
 const weightMilli=(s,label,zero=false)=>{
  const parts=/^(\d{1,6})(?:\.(\d{1,3}))?$/.exec(String(s));
  if(!parts)bail(label+': use unsigned weights with up to three decimal places.');
  const n=Number(parts[1])*1000+Number((parts[2]||'').padEnd(3,'0'));
  if(!zero&&!n)bail(label+': weight must be positive.');
  return BigInt(n);
 };
 function parcelWeights(raw,name){
  const header=String(raw??'').replace(/^\uFEFF/,'').split(/\r\n?|\n/,1)[0];
  let entries;
  if(header===weightHeader)entries=handoffRows(raw,weightHeader,name);
  else{
   const [head,...records]=boundedCsvRecords(raw,name,true);
   if(head?.line!==1||head.cells.length!==2||head.cells.join('\t')!==weightHeader)
    bail(name+': use the exact parcel and billable_weight header in CSV or TSV.');
   entries=records;
  }
  const rows=new Map();
  for(const {cells,line} of entries){
   const [id,weight]=cells;
   if(cells.length!==2||cells.some(c=>c!==c.trim()||c.length>160||/[\u0000-\u001f\u007f]/.test(c)))
    bail(name+' line '+line+': use only the parcel key and billable weight.');
   if(!id||rows.has(id))bail(name+' line '+line+': keep one final weight per nonblank parcel key.');
   rows.set(id,{weight:weightMilli(weight,name+' line '+line),line});
  }
  return rows;
 }
 const packagingHeaders='sku,field,evidence_ref,label_text,listing_text,decision,proposed_text,review_note';
 const packagingExample=[
  packagingHeaders,
  'DEMO-001,net_content,photo-A/front,50 mL,50ml,EDIT,50 mL,Match the label spacing and capitalisation.',
  'DEMO-001,ingredients,photo-A/back,,Water; Glycerin,HOLD_UNREADABLE,,Retake the back label photo before approving or changing this field.',
  'DEMO-001,price,photo-A/all-panels,,USD 12.00,HOLD_NO_LABEL_VALUE,,Confirm the approved price source separately.',
  'DEMO-002,net_content,photo-B/front,100 mL,100 mL,MATCH,,Verified from the correct variant.',
  'DEMO-002,usage_directions,photo-B/back,"Apply to clean skin, then rinse.",Apply to clean skin then rinse.,EDIT,"Apply to clean skin, then rinse.",Preserve the printed punctuation.'
 ].join('\n');
 const packagingLabels={
  duplicate_sku_field:'SKU and field already reviewed at another position',
  missing_evidence_reference:'confirmed decision lacks an evidence reference',
  blank_label_for_confirmed_decision:'confirmed decision lacks a transcribed label value',
  match_values_differ:'MATCH conflicts with the literal listing text',
  match_has_proposed_text:'MATCH already contains a proposed edit',
  edit_no_literal_difference:'EDIT has no literal difference to correct',
  edit_proposal_not_label:'EDIT proposal does not exactly reproduce the transcription',
  hold_unreadable:'unreadable evidence; request a clearer photo',
  hold_no_label_value:'field not established by the label; verify another source',
  hold_has_transcription:'hold still contains transcribed text; confirm which evidence applies',
  hold_has_proposed_text:'hold contains a proposed edit; do not apply it'
 };
 const packagingNorm=raw=>String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n+$/,'');
 const packagingSpaceDemo=space=>({source:packagingHeaders+'\nDEMO-003,net_content,front,50 mL,50'+space+'mL,MATCH,,'});
 const packagingDemos={nonbreakingSpace:packagingSpaceDemo('\u00a0'),plainSpace:packagingSpaceDemo(' ')};
 function packagingDifference(label,other,field){
  const describe=c=>c===undefined?'end of text':c===' '?'space':c==='\u00a0'?'no-break space':
   c==='\u202f'?'narrow no-break space':c==='\u200b'?'zero-width space':/\s/u.test(c)?'other whitespace':'other character';
  const a=Array.from(label),b=Array.from(other);
  let i=0;
  while(i<a.length&&a[i]===b[i])i++;
  return ' First difference at code point '+(i+1)+' (label: '+describe(a[i])+'; '+field+': '+describe(b[i])+').';
 }
 function packagingReview(raw){
  const [head,...rows]=boundedCsvRecords(raw,'Packaging review',true);
  if(head?.cells.join(',')!==packagingHeaders||head.cells.length!==8) bail('Use the eight-column packaging worksheet with the original header order.');
  if(!rows.length)bail('Enter at least one worksheet row.');
  const hints=new Map(),counts={MATCH:0,EDIT:0,HOLD_UNREADABLE:0,HOLD_NO_LABEL_VALUE:0},findings=[],seen=new Map(),flagged=new Set();
  for(const {line,cells} of rows){
   const [sku,field,ref,label,listing,decision,proposed]=cells;
   if(cells.length!==8||!sku?.trim()||!field?.trim()||sku!==sku.trim()||field!==field.trim()||/[\u0000-\u001f\u007f]/.test(sku+field))
    bail('Worksheet line '+line+': use exactly eight fields and a clean SKU and field key.');
   if(!Object.hasOwn(counts,decision))bail('Worksheet line '+line+': use MATCH, EDIT, HOLD_UNREADABLE or HOLD_NO_LABEL_VALUE.');
   counts[decision]++;
   const add=(code,prior='')=>{findings.push([line,prior,code]);flagged.add(line);};
   const key=JSON.stringify([sku,field]),prior=seen.get(key);
   if(prior)add('duplicate_sku_field',prior);else seen.set(key,line);
   if(decision.startsWith('HOLD_')){
    add(decision==='HOLD_UNREADABLE'?'hold_unreadable':'hold_no_label_value');
    if(label.trim())add('hold_has_transcription');
    if(proposed.length)add('hold_has_proposed_text');
   }else{
    if(!ref.trim())add('missing_evidence_reference');
    if(!label.trim())add('blank_label_for_confirmed_decision');
    if(decision==='MATCH'){
     if(label!==listing){add('match_values_differ');hints.set(line,packagingDifference(label,listing,'listing'));}
     if(proposed.length)add('match_has_proposed_text');
    }else{
     if(label===listing)add('edit_no_literal_difference');
     if(proposed!==label){add('edit_proposal_not_label');hints.set(line,packagingDifference(label,proposed,'proposed'));}
    }
   }
  }
  return {total:rows.length,counts,flagged:flagged.size,findings,hints};
 }
 const nativeCatalogColumns=['Catalog Title','SKU','Handle','Fixed Price','Compare At'];
 const overwriteColumns=['Vendor','Tags','SEO Title','SEO Description'];
 const overwriteDemo={
  before:'URL handle,Title,Vendor,Tags,SEO Description\nsample-mug,Mug,Workbench,"red,steel","first\nsecond"\nsample-bag,Bag,Cloth,Bags,Summary\nsample-bag,,,,',
  draft:'Handle,Title,Vendor,SEO Description,SEO Title\nsample-mug,Mug,,"first\nsecond",Mug details\nsample-bag,Bag,   ,,\nsample-bag,,,,\nsample-new,New,Maker,,',
 };
 const overwriteNorm=raw=>String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').replace(/\n$/,'');
 function overwriteRows(key,raw){
  const label=key==='before'?'Before':'Draft';
  const [head,...body]=boundedCsvRecords(raw,label,true);
  const headers=head?.cells??[],handles=headers.flatMap((v,i)=>v==='URL handle'||v==='Handle'?[i]:[]),title=headers.indexOf('Title');
  if(handles.length!==1||title<0||new Set(headers).size!==headers.length||headers.some(v=>!v.trim()))
   bail(label+': use unique headers, one exact Handle or URL handle column, and Title.');
  const columns=new Map(overwriteColumns.filter(name=>headers.includes(name)).map(name=>[name,headers.indexOf(name)]));
  const groups=new Map();
  for(const {line,cells} of body){
   if(cells.length!==headers.length)bail(label+' line '+line+': column count differs from header.');
   if(cells.every(v=>v===''))continue;
   const handle=cells[handles[0]],titled=Boolean(cells[title].trim());
   if(!handle||handle!==handle.trim()||/[\s\x00-\x1f\x7f]/.test(handle))bail(label+' line '+line+': use the exact product handle on every nonempty row.');
   if(!groups.has(handle))groups.set(handle,{first:line,main:null,ambiguous:false});
   const group=groups.get(handle);
   if(titled){
    if(group.main||group.first!==line)group.ambiguous=true;
    if(!group.main)group.main={line,cells};
   }else if(cells[title]||[...columns.values()].some(i=>cells[i]!==''))group.ambiguous=true;
  }
  if(!groups.size)bail(label+': add at least one product row.');
  return {columns,groups};
 }
 function overwriteCompare(input){
  const before=overwriteRows('before',input.before),draft=overwriteRows('draft',input.draft),notes=[],findings=[];
  const add=(beforeLine,draftLine,field,code,note)=>{
   findings.push([beforeLine,draftLine,field,code]);
   notes.push(note);
  };
  let matched=0,blanks=0,whitespace=0,omitted=0,noBaseline=0,unknown=0,ambiguous=0;
  for(const [handle,item] of draft.groups){
   const prior=before.groups.get(handle);
   if(!prior){unknown++;add('',item.first,'','HANDLE_NOT_SEEN_BEFORE','Draft line '+item.first+': HANDLE_NOT_SEEN_BEFORE.');continue;}
   if(item.ambiguous||prior.ambiguous||!item.main||!prior.main){
    ambiguous++;add(prior.first,item.first,'','AMBIGUOUS_PRODUCT_ROWS','Before line '+prior.first+' / draft line '+item.first+': AMBIGUOUS_PRODUCT_ROWS; not compared.');continue;
   }
   matched++;
   const at='Before line '+prior.main.line+' / draft line '+item.main.line+': ';
   const note=(name,code,tail='.')=>add(prior.main.line,item.main.line,name,code,at+name+' — '+code+tail);
   for(const name of overwriteColumns){
    const a=before.columns.get(name),b=draft.columns.get(name);
    if(a===undefined){
     if(b!==undefined){noBaseline++;note(name,'NO_BASELINE_COLUMN');}
     continue;
    }
    const old=prior.main.cells[a];
    if(!old.trim())continue;
    if(b===undefined){omitted++;continue;}
    const value=item.main.cells[b];
    if(value===''){blanks++;note(name,'BLANK_OVERWRITE_RISK');}
    else if(!value.trim()){whitespace++;note(name,'WHITESPACE_ONLY','; confirm intent.');}
   }
  }
  const text=[`Matched products: ${matched}; draft handles not seen before: ${unknown}; ambiguous products skipped: ${ambiguous}.`,
   `Nonempty fields with a blank in draft: ${blanks}; whitespace-only in draft: ${whitespace}; draft column omitted: ${omitted}; supplied fields without baseline column: ${noBaseline}.`,
   ...notes,'Models the selected fields only when an import overwrites matching handles. Omitted columns and empty cells differ. No product was imported.'].join('\n');
  return {text,findings};
 }
 const variantTargetHeader='URL handle,Title,Option1 name,Option1 value,Option2 name,Option2 value,SKU';
 const variantTargetDemo={
  before:variantTargetHeader+'\nsample-board,Board,Color,Blue,Size,M,001\nsample-board,,Color,Blue,Size,L,002',
  draft:variantTargetHeader+'\nsample-board,Board,Color,Blue,Size,M,011\nsample-board,,Color,Blue,,,012\nsample-board,,Color,Black,Size,M,013\nsample-board,,Color,Blue,Size,M,014\nsample-board,,Color,Blue,Size,L,016\nsample-new,New,Color,Green,Size,L,015',
 };
 const mugHeader='Handle,Title,Option1 name,Option1 value,SKU\n';
 const mugOriginal=mugHeader+'mug,Mug,Color,Teal,A1',mugUpdate=mugHeader+'mug,Mug,Color,Teal,A9';
 const variantControls={
  twoOriginals:{before:mugOriginal+'\nmug,,Color,Teal,A2',draft:mugUpdate},
  oneOriginal:{before:mugOriginal,draft:mugUpdate}
 };
 const variantTargetFields=new Set(['sku','variant sku','weight value (grams)','variant grams','price','variant price','compare-at price','variant compare at price','barcode','variant barcode']);
 function variantTargetRows(key,raw){
  const label=key==='before'?'Before':'Draft';
  const [head,...body]=boundedCsvRecords(raw,label,true);
  const cols=head?.cells.map(v=>v.toLowerCase())??[],handles=cols.flatMap((v,i)=>v==='url handle'||v==='handle'?[i]:[]),title=cols.indexOf('title');
  if(handles.length!==1||title<0||new Set(cols).size!==cols.length||cols.some(v=>!v.trim()))
   bail(label+': use unique headers, one Handle or URL handle column, and Title.');
  const optionIndices=Array.from({length:3},(_,i)=>['name','value'].map(f=>cols.indexOf('option'+(i+1)+' '+f)));
  const fields=cols.flatMap((v,i)=>variantTargetFields.has(v)?[i]:[]);
  if(key==='draft'&&!fields.length)bail('Draft: include a supported variant column (SKU, weight in grams, price, compare-at price or barcode).');
  if(!body.length)bail(label+': include at least one data row.');
  const rows=[];
  for(const {line,cells} of body){
   if(cells.length!==cols.length)bail(label+' line '+line+': column count differs from header.');
   if(cells.every(v=>v===''))continue;
   const handle=cells[handles[0]];
   if(!handle||/[\s\x00-\x1f\x7f]/.test(handle))bail(label+' line '+line+': provide the exact handle on data rows.');
   const options=optionIndices.map(indices=>indices.map(i=>i<0?'':cells[i]));
   const populated=options.some(pair=>pair.some(v=>v!=='')),values=fields.some(i=>cells[i]!=='');
   const last=options.findLastIndex(pair=>pair.some(v=>v!==''));
   const complete=last>=0&&options.slice(0,last+1).every(pair=>pair.every(v=>v.trim()&&v.trim()===v&&!/[\x00-\x1f\x7f]/.test(v)));
   rows.push({handle,line,signature:complete?JSON.stringify(options.slice(0,last+1)):null,width:complete?last+1:0,check:populated||values});
  }
  return rows;
 }
 function variantTargetCompare(input){
  const base=variantTargetRows('before',input.before),draft=variantTargetRows('draft',input.draft);
  const groups=new Map(),shortest=new Map(),repeated=new Map(),issues=[];
  const lookup=(map,key)=>{if(!map.has(key))map.set(key,new Map());return map.get(key);};
  for(const row of base){
   const group=lookup(groups,row.handle);
   if(row.signature){
    const first=group.get(row.signature);
    if(first){
     first.count++;
     if(first.lines.length<5)first.lines.push(row.line);
    }else group.set(row.signature,{count:1,line:row.line,lines:[row.line]});
    shortest.set(row.handle,Math.min(row.width,shortest.get(row.handle)??row.width));
   }
  }
  for(const row of draft)if(row.signature){
   const group=lookup(repeated,row.handle);
   group.set(row.signature,(group.get(row.signature)||0)+1);
  }
  const conflicts=new Map();
  let linked=0,skipped=0,review=0;
  for(const row of draft){
   if(!row.check){skipped++;continue;}
   const group=groups.get(row.handle);
   const target=group?.get(row.signature);
   const out=!group?'HANDLE_NOT_SEEN_BEFORE':!row.signature||row.width<shortest.get(row.handle)?'INCOMPLETE_OPTION_PAIRS':
    !group.size?'NO_BASELINE_OPTION_PAIRS':target?.count>1?'DUPLICATE_BEFORE_TARGET':
    !target?'OPTION_COMBINATION_NOT_SEEN_BEFORE':
    repeated.get(row.handle).get(row.signature)>1?'DUPLICATE_DRAFT_TARGET':'';
   if(out==='DUPLICATE_BEFORE_TARGET')conflicts.set(row.line,target);
   if(out){review++;issues.push([row.line,target?.count===1?target.line:'',out]);}else linked++;
  }
  const text=[`Draft rows: ${draft.length}; exact existing targets: ${linked}; review: ${review}; no option or supported variant values supplied: ${skipped}.`,
   ...issues.map(([line,,code])=>{
    const hit=conflicts.get(line);
    const hint=hit?' Before lines: '+hit.lines.join(', ')+(hit.count>5?' (first 5 of '+hit.count+')':'')+'.':'';
    return 'Draft line '+line+': '+code+'.'+hint;
   }),'Compares literal option names and values under the same handle; it does not validate import acceptance, price, or inventory. No CSV was imported.'].join('\n');
  return {text,issues};
 }
 const nativeCatalogExample='Catalog Title,SKU,Handle,Fixed Price,Compare At,Published\n"Spring, CA",0001,tee,24.950,29.00,TRUE\n"Spring, CA",0002,tee,0,,TRUE\n"Spring, CA",0003,tee,,,FALSE';
 function nativeCatalogScope(raw){
  const label='Shopify catalog CSV',[header,...data]=boundedCsvRecords(raw,label,true);
  const columns=header?.cells;
  const indexes=nativeCatalogColumns.map(key=>columns?.indexOf(key)??-1);
  if(!columns||indexes.includes(-1)||new Set(columns).size!==columns.length)
   bail(label+': use unique Catalog Title, SKU, Handle, Fixed Price and Compare At headers from a Markets catalog export.');
  const seen=new Set(),rows=[];
  for(const {line,cells} of data){
   const where=label+' line '+line;
   if(cells.length!==columns.length)bail(where+': row width does not match the header.');
   if(cells.every(cell=>cell===''))continue;
   const [title,sku,handle,fixed,compare]=indexes.map(i=>cells[i]);
   if([title,sku,handle].some(value=>!value)||[title,sku,handle,fixed,compare].some(value=>
    value!==value.trim()||value.length>160||/[\u0000-\u001f\u007f]/.test(value)))
    bail(where+': use a catalog title, explicit handle and explicit SKU with no tabs, line breaks or outer spaces.');
   if(rows.length&&rows[0].title!==title)bail(where+': multiple catalog titles; split into separate exports before supplying a currency.');
   const key=JSON.stringify([handle,sku]);
   if(seen.has(key))bail(where+': repeated handle and SKU; resolve the source rows before conversion.');
   seen.add(key);
   catalogAmount(fixed,where);catalogAmount(compare,where);
   rows.push({title,sku,handle,fixed,compare});
  }
  if(!rows.length)bail(label+': supply at least one catalog row.');
  return rows;
 }
 function prepareCatalog({csv,currency}){
  const rows=nativeCatalogScope(csv);
  if(!/^[A-Z]{3}$/.test(currency))bail('Enter the three-letter currency shown in this catalog’s settings, for example CAD.');
  const tsv=[fixedCatalogHeader,...rows.map(({title,handle,sku,fixed,compare})=>[title,handle,sku,currency,fixed,compare].join('\t'))].join('\n')+'\n';
  if(tsv.length>160000)bail('The prepared TSV exceeds 160,000 characters. Split its source into smaller batches before comparing.');
  const blanks=rows.filter(r=>!r.fixed&&!r.compare).length;
  const compareOnly=rows.filter(r=>!r.fixed&&r.compare).length;
  return {tsv,text:'Prepared TSV rows: '+rows.length+'\nCurrency from your input: '+currency+'\nRows with no explicit prices: '+blanks+
   '\nRows with compare-at but no fixed price: '+compareOnly+'\nPublished is not used. This is not a Shopify import or a checkout price check.'};
 }
 const catalogMapperFixture=normalizeFixedSample(prepareCatalog({csv:nativeCatalogExample,currency:'CAD'}).tsv);
 const isMappedCatalogFixture=raw=>normalizeFixedSample(raw).replace(/(\t[\d]{4}\t)[A-Z]{3}\t/g,'$1CAD\t')===catalogMapperFixture;
 const placementTsvHeader='designator\tside\tx_mm\ty_mm\trotation_deg';
 const placementCsvHeader='Ref,Val,Package,PosX,PosY,Rot,Side';
 function kicadBomRows(raw){
  const [head,...records]=boundedCsvRecords(raw,'BOM',true);
  const jlc=head?.cells.length===4&&head.cells.join(',')==='Comment,Designator,Footprint,LCSC Part #';
  if(head?.line!==1||(!jlc&&(head.cells.length!==5||head.cells.join(',')!=='Refs,Value,Footprint,Qty,DNP')))
   bail('BOM: use the KiCad CSV header Refs,Value,Footprint,Qty,DNP, the KiBot JLCPCB header Comment,Designator,Footprint,LCSC Part # or the intent TSV template.');
  if(!records.length)bail('Provide at least one BOM designator.');
  let expanded=0;
  return records.map(({line,cells})=>{
   if(jlc&&cells.length!==4)bail('BOM line '+line+': expected four KiBot JLCPCB columns. Quote a comma-separated Designator cell.');
   if(!jlc&&cells.length!==5)bail('BOM line '+line+': expected five columns. Quote a comma-separated Refs cell.');
   const id=cells[jlc?1:0],qty=cells[3],dnp=cells[4];
   const ids=id.split(/, */);
   // A literal family/series/terminal (SMB-19-A1) cannot start with
   // a numbered range endpoint. Do not infer or expand any ranges.
   if(ids.some(ref=>ref.length>64||!(/^[A-Za-z0-9][A-Za-z0-9_.+]*$/.test(ref)||
       /^[A-Za-z]+-\d+-[A-Za-z]+\d+$/.test(ref))))
    bail('BOM line '+line+': list each reference explicitly, without ranges. Use intent TSV for other literal hyphen formats.');
   if(!jlc&&qty!==String(ids.length))bail('BOM line '+line+': Qty must equal the number of explicit references ('+ids.length+').');
   expanded+=ids.length;
   if(expanded>2000)bail('Limit the BOM CSV to 2,000 references after expanding groups.');
   if(jlc)return {line,cells:[id,'LISTED']};
   if(dnp!==''&&dnp!=='DNP')bail('BOM line '+line+': expected a blank or DNP. Use the intent TSV for other markers.');
   return {line,cells:[id,dnp||'FIT']};
  });
 }
 function kicadPlacementRecords(raw,label,membership=false){
  const [head,...records]=boundedCsvRecords(raw,label,true);
  const header=head?.cells.join(',');
  const compact=membership&&head?.cells.length===5&&(
   header==='Designator,Mid X,Mid Y,Layer,Rotation'||header==='Designator,Mid X,Mid Y,Rotation,Layer');
  const cpl=membership&&header==='Designator,Val,Package,Mid X,Mid Y,Rotation,Layer';
  if(!compact&&(head?.cells.length!==7||(!cpl&&header!==placementCsvHeader)))
   bail(label+': use the exact KiCad placement CSV header'+(membership?', a supported JLCPCB CPL header':'')+' or the normalized TSV template.');
  for(const {line,cells} of records)
   if(cells.length!==head.cells.length)bail(label+' line '+line+': expected '+(compact?'five JLCPCB':cpl?'seven KiBot':'seven KiCad')+' placement columns.');
  return records;
 }
 function placementDesignators(raw,csvOnly=false){
  const text=String(raw??'').replace(/^\uFEFF/,''),first=text.split(/\r\n?|\n/,1)[0];
  if(first.startsWith('### Footprint positions - created on ')){
   const bad=detail=>bail('Placement: invalid KiCad ASCII POS '+detail+'.');
   if(text.length>160000||text.includes('\u0000'))bad('(limit 160,000 characters)');
   const lines=text.split(/\r\n?|\n/),rows=[];
   if(!/^### Printed by KiCad version \S/.test(lines[1]??''))bad('version line');
   const header=lines.findIndex((line,i)=>i<10&&/^# Ref\s+Val\s+Package\s+PosX\s+PosY\s+Rot\s+Side\s*$/.test(line));
   if(header<0)bad('column header');
   let ended=false;
   const decimal=/^-?\d+\.\d{4}$/;
   for(let i=header+1;i<lines.length;i++){
    const row=lines[i].trim();
    if(!row)continue;
    if(ended)bad('data after the end marker at line '+(i+1));
    if(row==='## End'){ended=true;continue;}
    const columns=row.split(/[ \t]+/),[x,y,angle,side]=columns.slice(-4);
    if(columns.length<5||columns.length>7||![x,y,angle].every(n=>decimal.test(n))||
       !['top','bottom'].includes(side))bad('row at line '+(i+1));
    rows.push({line:i+1,id:columns[0]});
    if(rows.length>2000)bad('(limit 2,000 records)');
   }
   if(!ended)bad('(missing end marker; reopen a complete export)');
   return {format:'pos',rows};
  }
  const format=csvOnly||first!=='designator'?'csv':'tsv';
  const rows=format==='csv'?kicadPlacementRecords(text,'Placement',true):handoffRows(text,'designator','Placement');
  return {format,rows:rows.map(({line,cells:[id]})=>({line,id}))};
 }
 function placementDecimal(value,label){
  const s=String(value??''),m=/^(-?)(\d{1,6})(?:\.(\d{1,6}))?$/.exec(s);
  if(!m||m[0]!==s)bail(label+': use decimal values with up to six fractional digits.');
  return (m[1]?-1n:1n)*(BigInt(m[2])*1000000n+BigInt((m[3]||'').padEnd(6,'0')));
 }
 function placementReadbackRows(raw,label,csvOnly=false){
  const first=String(raw??'').replace(/^\uFEFF/,'').split(/\r\n?|\n/,1)[0];
  let rows;
  if(!csvOnly&&first===placementTsvHeader)rows=handoffRows(raw,placementTsvHeader,label);
  else {
   rows=kicadPlacementRecords(raw,label).map(({line,cells})=>{
    const [id,,,x,y,r,side]=cells;
    return {line,cells:[id,side==='top'?'Top':side==='bottom'?'Bottom':'',x,y,r]};
   });
  }
  const result=new Map();
  for(const {cells:[id,side,x,y,r],line} of rows){
   const where=label+' line '+line;
   if(!/^[A-Za-z0-9][A-Za-z0-9_.+-]{0,63}$/.test(id)||!['Top','Bottom'].includes(side)||result.has(id))bail(where+': use a unique reference and a top or bottom side.');
   result.set(id,{side,x:placementDecimal(x,where),y:placementDecimal(y,where),r:placementDecimal(r,where)});
  }
  return result;
 }
 const shippingCases=Object.fromEntries(['same','mixed','single'].map(key=>[key,{
  plan:'sku,requires_shipping\nPICKUP-1,false',
  observed:'SKU,Requires shipping\nPICKUP-1,false'+(key==='single'?'':'\nPICKUP-1,'+(key==='same'?'false':'true'))
 }]));
 const shippingDemo={
  plan:'sku,kind\n001,digital\n002,physical\n003,digital',
  observed:'URL handle,Title,SKU,Requires shipping,Product image URL\npattern,Pattern,001,true,\nkit,Kit,002,true,\ncourse,Course,003,,'
 };
 const visibilityDemo={
  plan:'handle,status,published\npattern,draft,false\nkit,active,true\ncourse,active,false',
  observed:'URL handle,Title,Status,Published on online store,SKU\npattern,Pattern,Active,TRUE,001\nkit,Kit,Active,TRUE,002\nkit,,,,003\ncourse,Course,Active,,004'
 };
 const visibilityIssues={
  invalid_plan_handle:'plan handle is blank or invalid',invalid_export_handle:'export row has no usable handle',
  duplicate_plan_handle:'handle occurs more than once in the plan',invalid_plan_status:'plan status must be active, draft or archived',
  invalid_plan_publication:'plan online-store flag must be true or false',missing_product:'no exact handle in the export',
  missing_primary:'no titled product row for this handle',ambiguous_primary:'multiple titled product rows for this handle',
  conflicting_continuation:'a continuation row explicitly disagrees with the titled product row',
  missing_status:'export status is blank; no default inferred',invalid_status:'export status is outside the supported values',
  status_mismatch:'export status differs from the approved status',
  missing_publication:'online-store flag is blank; no default inferred',invalid_publication:'online-store flag is not true or false',
  publication_mismatch:'online-store flag differs from the approved flag'
 };
 function visibilityRows(raw,plan){
  const label=plan?'Plan':'Export',[head,...rows]=boundedCsvRecords(raw,label);
  const headers=head?.cells.map(s=>s.trim().toLowerCase())??[];
  if(plan&&headers.join(',')!=='handle,status,published')bail('Plan: use the exact columns handle,status,published.');
  const field=(...names)=>{
   const hits=headers.flatMap((h,i)=>names.includes(h)?[i]:[]);
   if(hits.length!==1)bail(label+': expected exactly one '+names.join(' or ')+' column.');
   return hits[0];
  };
  const handle=plan?field('handle'):field('url handle','handle');
  const status=field('status'),published=plan?field('published'):field('published on online store','published');
  const title=plan?undefined:field('title');
  if(!rows.length)bail(label+': add data rows.');
  return rows.map(({line,cells})=>{
   if(cells.length!==headers.length)bail(label+' line '+line+': column count differs from the CSV header.');
   return {line,handle:cells[handle],title:!plan&&!!cells[title].trim(),status:cells[status].toLowerCase(),published:cells[published].toLowerCase()};
  });
 }
 const visibilityHandleOk=s=>/^[\p{L}\p{N}]+(?:[\p{L}\p{N}-]*[\p{L}\p{N}])?$/u.test(s);
 function visibilityGroups(rows,onInvalid){
   const groups=new Map();
   for(const row of rows){
    if(!visibilityHandleOk(row.handle)){onInvalid(row);continue;}
    const list=groups.get(row.handle)??[];list.push(row);groups.set(row.handle,list);
   }
   return groups;
 }
 function visibilityPlanDraft(raw){
  let invalidRows=0,withheldHandles=0;
  const groups=visibilityGroups(visibilityRows(raw,false),()=>invalidRows++);
  const unique=[];
  for(const [handle,rows] of groups){
   if(rows.filter(r=>r.title).length===1)unique.push(handle);
   else withheldHandles++;
  }
  if(!unique.length)bail('No plan draft: no handle has exactly one titled product row.');
  return {
   count:unique.length,withheldHandles,invalidRows,
   csv:['handle,status,published',...unique.map(handle=>handle+',,')].join('\r\n')+'\r\n',
  };
 }
 function visibilityReadback({plan,observed}){
  const a=visibilityRows(plan,true),b=visibilityRows(observed,false),issues=[];
  const ag=visibilityGroups(a,r=>issues.push([r.line,'','invalid_plan_handle']));
  const bg=visibilityGroups(b,r=>issues.push(['',r.line,'invalid_export_handle']));
  const statuses=['active','draft','archived'],flags=['true','false'];
  let matched=0;
  for(const [handle,approved] of ag){
   const add=(p,o,code)=>issues.push([p?.line??'',o?.line??'',code]);
   if(approved.length!==1){approved.forEach(p=>add(p,null,'duplicate_plan_handle'));continue;}
   const [p]=approved;
   if(!statuses.includes(p.status)||!flags.includes(p.published)){
    if(!statuses.includes(p.status))add(p,null,'invalid_plan_status');
    if(!flags.includes(p.published))add(p,null,'invalid_plan_publication');
    continue;
   }
   const reported=bg.get(handle);
   if(!reported){add(p,null,'missing_product');continue;}
   const primaries=reported.filter(r=>r.title);
   if(primaries.length!==1){add(p,primaries[1]??reported[0],primaries.length?'ambiguous_primary':'missing_primary');continue;}
   const [o]=primaries,before=issues.length;
   for(const r of reported)if(r!==o&&((r.status&&r.status!==o.status)||(r.published&&r.published!==o.published)))
    add(p,r,'conflicting_continuation');
   if(!o.status)add(p,o,'missing_status');
   else if(!statuses.includes(o.status))add(p,o,'invalid_status');
   else if(o.status!==p.status)add(p,o,'status_mismatch');
   if(!o.published)add(p,o,'missing_publication');
   else if(!flags.includes(o.published))add(p,o,'invalid_publication');
   else if(o.published!==p.published)add(p,o,'publication_mismatch');
   if(issues.length===before)matched++;
  }
  return {total:a.length,matched,outside:[...bg.keys()].filter(handle=>!ag.has(handle)).length,issues};
 }
 const shippingIssues={
  invalid_plan_sku:'blank, padded or invalid plan SKU',
  invalid_export_sku:'blank, padded or invalid export SKU',
  duplicate_plan_sku:'SKU occurs more than once in the plan',
  duplicate_export_sku:'multiple export rows have this SKU',
  invalid_kind:'plan kind must be physical or digital',
  invalid_planned_flag:'expected shipping flag must be true or false',
  missing_export_sku:'no exact SKU in this export',
  missing_shipping_flag:'shipping flag is blank; no default inferred',
  invalid_shipping_flag:'shipping flag is not true or false',
  shipping_flag_mismatch:'explicit flag does not match the approved plan'
 };
 function shippingRows(raw,plan){
  const label=plan?'Plan':'Export';
  const [head,...rows]=boundedCsvRecords(raw,label);
  const headers=head?.cells.map(s=>s.trim().toLowerCase())||[];
  const pick=(aliases,optional=false)=>{
   const hits=headers.flatMap((h,i)=>aliases.includes(h)?[i]:[]);
   if(hits.length>1||(!optional&&hits.length!==1))bail(label+': expected exactly one '+aliases.join(' or ')+' column.');
   return hits[0];
  };
  if(plan&&(headers.length!==2||headers[0]!=='sku'||!['kind','requires_shipping'].includes(headers[1])))
   bail('Plan: use the two-column CSV header sku,kind or sku,requires_shipping.');
  const explicit=plan&&headers[1]==='requires_shipping';
  const sku=pick(plan?['sku']:['sku','variant sku']);
  const value=pick(plan?[explicit?'requires_shipping':'kind']:['requires shipping','variant requires shipping']);
  const image=plan?undefined:pick(['product image url','image src'],true);
  const galleryFields=new Set(['url handle','handle','product image url','image src','image position','image alt text']);
  if(plan&&!rows.length)bail('Plan: add at least one approved SKU.');
  let gallery=0;
  const records=[];
  for(const {line,cells} of rows){
   if(cells.length!==headers.length)bail(label+' line '+line+': column count differs from the CSV header.');
   if(image!==undefined&&cells[image]&&cells.every((cell,i)=>!cell||galleryFields.has(headers[i]))){
    gallery++;continue;
   }
   records.push({line,sku:cells[sku],value:cells[value]});
  }
  return {records,gallery,explicit};
 }
 function shippingReadback({plan,observed}){
  const {records:a,explicit}=shippingRows(plan,true),{records:b,gallery}=shippingRows(observed,false),notes=[];
  const valid=s=>s.length>0&&s===s.trim()&&!/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/u.test(s);
  const group=rows=>{
   const groups=new Map();
   for(const row of rows)if(valid(row.sku)){
    if(!groups.has(row.sku))groups.set(row.sku,[]);
    groups.get(row.sku).push(row);
   }
   return groups;
  };
  const targets=group(a),captures=group(b);
  const duplicateDetails=new Map();
  let matched=0,ignored=0;
  for(const row of a){
   const found=captures.get(row.sku)||[],one=found.length===1?found[0]:null;
   const flag=one?.value.toLowerCase();
   const intended=explicit?row.value.toLowerCase():row.value==='physical'?'true':row.value==='digital'?'false':'';
   const issue=!valid(row.sku)?'invalid_plan_sku':targets.get(row.sku).length>1?'duplicate_plan_sku':
    !['true','false'].includes(intended)?(explicit?'invalid_planned_flag':'invalid_kind'):!found.length?'missing_export_sku':
    !one?'duplicate_export_sku':!flag?'missing_shipping_flag':!['true','false'].includes(flag)?'invalid_shipping_flag':
    flag!==intended?'shipping_flag_mismatch':null;
   if(issue==='duplicate_export_sku'){
    const flags=new Set(found.map(record=>record.value.toLowerCase()));
    const state=[...flags].some(flag=>flag!=='true'&&flag!=='false')?'blank or invalid flag present':
     flags.size===1?'same flags':'conflicting flags';
    duplicateDetails.set(row.line,{lines:found.map(record=>record.line),state});
   }
   if(issue)notes.push([row.line,one?.line||'',issue]);else matched++;
  }
  for(const row of b){
   if(!valid(row.sku))notes.push(['',row.line,'invalid_export_sku']);
   else if(!targets.has(row.sku))ignored++;
  }
  const sharedSku=[...targets.keys()].some(sku=>captures.has(sku));
  const coverage=!b.length?'No variant rows were available in the export. Export the intended products again.':
   !captures.size?'Export variant rows have no usable SKU. No shipping flags could be compared. Do not fill down SKUs.':
   !sharedSku?'No exact SKU is shared by the plan and export. Check shop, variant scope, case and leading zeros.':'';
  return {total:a.length,matched,ignored,gallery,notes,coverage,duplicateDetails};
 }
 const captureHeader='product_name,price,product_url';
 const captureExample=captureHeader+'\nBlue mug,USD 12.00,https://store.example/mug?variant=blue\nRed mug,USD 14.00,https://store.example/mug?variant=red\nRed mug,USD 15.00,https://store.example/mug?variant=red\nNotebook,,/notebook';
 const captureReferenceDemo=captureHeader+'\nBlue mug,USD 11.00,https://store.example/mug?variant=blue\nRed mug,USD 14.00,https://store.example/mug?variant=red\nPocket notebook,USD 5.00,https://store.example/notebook';
 const captureRegionalDemo='product_name;price;product_url\n"Mug; blue";12,50 EUR;https://store.example/mug?variant=blue';
 const captureWideDemo='SKU,product_name,image_url,price,product_url\nMUG-BLUE,Blue mug,https://store.example/mug-blue.png,USD 12.00,https://store.example/mug?variant=blue';
 const captureTabDemo='Product Link\tProduct Name\tPrice\nhttps://store.example/mug?variant=blue\t"Mug,\nblue"\t12,50 EUR';
 const captureMedusaDemo={
  src:['product_name\tprice\tproduct_url','Blue mug\tUSD 12.00\thttps://store.example/us/products/blue-mug','Red mug\tUSD 14.00\thttps://store.example/us/products/red-mug','Red mug\tUSD 15.00\thttps://store.example/us/products/red-mug'].join('\n'),
  reference:[captureHeader,'Blue mug,USD 11.00,https://store.example/us/products/blue-mug','Red mug,USD 14.00,https://store.example/us/products/red-mug'].join('\n')
 };
 const captureExampleText=raw=>String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd();
 const skuDemo={supplier:'0007\n008\n8\nABC-4\n010',store:'7\n008\nABC-4\n10'};
 const skuQsvDemo={supplier:'supplier_sku,cost\n008,10\n8,11\n0007,12\nALPHA,13',
  store:'store_sku,store_id\n008,A\n7,B\nALPHA,C'};
 const skuColumn=sample=>sample.split('\n').slice(1).map(row=>row.split(',')[0]).join('\n');
 const skuExampleSignature=raw=>captureExampleText(raw).split('\n').filter(Boolean).sort().join('\n');
 const captureIssues={
  blank_name:'product name is blank',
  blank_price:'displayed price is blank',
  blank_url:'direct product URL is blank',
  invalid_url:'use a complete HTTP or HTTPS URL without credentials, spaces or backslashes',
  same_url_same_fields:'same exact URL and captured fields; review repeated row',
  same_url_different_fields:'same exact URL but captured names or prices differ; check scope before combining',
  not_in_reference:'exact link not present in the supplied reference',
  not_in_capture:'exact reference link not present in the capture',
  reference_pair_ambiguous:'repeated URL on either side; no one-to-one comparison',
  name_differs:'product name differs from the reference text',
  price_differs:'displayed price differs from the reference text'
 };
 function captureRows(raw,label='Product CSV'){
  const text=String(raw??'');
  const aliases=[['product_name','product name'],['price'],['product_url','product link']];
  const columns=head=>aliases.map(names=>(head?.cells||[]).flatMap((v,i)=>names.includes(v.trim().toLowerCase())?[i]:[]));
  // Inspect only the first logical record for each delimiter, including quoted
  // line breaks in extra fields. Amounts and URLs must not pick the separator.
  const matches=[',',';','\t'].flatMap(d=>{
   try{return [{d,score:columns(boundedCsvRecords(text,label,true,d,true)[0]).filter(hits=>hits.length).length}];}
   catch{return [];}
  });
  const formats=matches.filter(({score})=>score===aliases.length);
  if(formats.length>1)bail(label+': ambiguous header separators; use only one delimiter for the entire file.');
  // For an incomplete schema, use a clear two-field delimiter match only to
  // diagnose the header. The missing field still blocks the comparison.
  const partial=matches.filter(({score})=>score===aliases.length-1);
  const delimiter=formats[0]?.d||(partial.length===1?partial[0].d:',');
  const [head,...body]=boundedCsvRecords(text,label,true,delimiter);
  const mapped=columns(head);
  const conflicts=mapped.flatMap((hits,i)=>hits.length>1?[aliases[i][0]+' in columns '+hits.slice(0,8).map(n=>n+1).join(', ')+(hits.length>8?' (+'+(hits.length-8)+' more)':'')]:[]);
  const missing=aliases.filter((_,i)=>!mapped[i].length).map(([canonical])=>canonical);
  const missingNote=missing.length?' Missing: '+missing.join(', ')+'.':'';
  if(conflicts.length)bail(label+': duplicate required header or alias on line '+head.line+': '+conflicts.join('; ')+'. Keep one column for each required field.'+missingNote);
  if(missing.length)bail(label+': use three columns named product_name,price,product_url (or Product Name,Price,Product Link).'+missingNote+' Extra columns are allowed.');
  const order=mapped.map(([i])=>i);
  if(!body.length)bail(label+': add at least one product row below the header.');
  return body.map(({line,endLine,cells})=>{
   if(cells.length!==head.cells.length)bail(label+' line '+line+': column count differs from the CSV header (expected '+head.cells.length+').');
   return {line,endLine,cells:order.map(i=>cells[i])};
  });
 }
 // Compare exactly the cells used by this checker, not the export's physical
 // ordering, headers, or discarded fields. Repetitions remain significant.
 const captureFixtureSignature=rows=>JSON.stringify(rows.map(({cells})=>JSON.stringify(cells)).sort());
 const captureFixtures=Object.fromEntries(Object.entries({
  src:[captureExample,captureRegionalDemo,captureWideDemo,captureTabDemo,captureMedusaDemo.src],
  reference:[captureReferenceDemo,captureMedusaDemo.reference]
 }).map(([key,examples])=>[key,examples.map(example=>{
  const rows=captureRows(example);
  return {firstUrl:rows[0].cells[2],signature:captureFixtureSignature(rows)};
 })]));
 function captureFictionalField(key,raw){
  const text=String(raw??'');
  if(!text.length||text.length>160000)return false;
  // The known URLs have no escaped characters; skip parsing typical user
  // data during edits unless at least one fixture URL appears.
  const possible=Object.hasOwn(captureFixtures,key)?captureFixtures[key].filter(f=>text.includes(f.firstUrl)):[];
  if(!possible.length)return false;
  try{
   const signature=captureFixtureSignature(captureRows(text));
   return possible.some(f=>f.signature===signature);
  }catch{return false;}
 }
 function validProductLink(raw){
  const authority=/^https?:\/\/([^/?#]+)/i.exec(raw)?.[1];
  if(!authority||authority.includes('@')||/[\s\\\u0000-\u001f\u007f-\u009f]|%(?![a-f\d]{2})/iu.test(raw))return false;
  try{return Boolean(new URL(raw).hostname);}catch{return false;}
 }
 function catalogCapture(raw,label){
  const rows=captureRows(raw,label), groups=new Map(),findings=[];
  for(const {line,cells:[name,price,url]} of rows){
   if(!name.trim())findings.push([line,'','blank_name']);
   if(!price.trim())findings.push([line,'','blank_price']);
   if(!url.trim())findings.push([line,'','blank_url']);
   else if(!validProductLink(url))findings.push([line,'','invalid_url']);
   else{
    if(!groups.has(url))groups.set(url,[]);
    groups.get(url).push({line,name,price});
   }
  }
  let repeated=0;
  for(const group of groups.values()){
   if(group.length<2)continue;
   repeated++;
   const code=new Set(group.map(x=>JSON.stringify([x.name,x.price]))).size===1?'same_url_same_fields':'same_url_different_fields';
   for(const {line} of group)findings.push([line,group[0].line,code]);
  }
  findings.sort((a,b)=>a[0]-b[0]);
  return {rows:rows.length,distinct:groups.size,repeated,findings,groups,ends:new Map(rows.map(r=>[r.line,r.endLine])),
   comparedCells:rows.map(r=>r.cells)};
 }
 function sameCaptureRows(left,right){
  if(left.length!==right.length)return false;
  const remaining=new Map();
  for(const cells of left){
   const key=JSON.stringify(cells);
   remaining.set(key,(remaining.get(key)||0)+1);
  }
  for(const cells of right){
   const key=JSON.stringify(cells), count=remaining.get(key)||0;
   if(!count)return false;
   if(count===1)remaining.delete(key);else remaining.set(key,count-1);
  }
  return remaining.size===0;
 }
 const pageCaptureHeader='page,product_id';
 const pageCaptureSample=pageCaptureHeader+'\n1,0101\n1,0102\n2,0102\n2,0103\n4,0104\n4,0105';
 const pageCaptureFixed=pageCaptureHeader+'\n1,0101\n1,0102\n2,0103\n2,0104\n3,0105\n4,0106';
 function catalogPageDelimiter(raw){
  const first=raw.length<=160000?raw.replace(/^\uFEFF/,'').split(/\r\n?|\n/).find(line=>line.trim()):'';
  return first?.includes('\t')?'\t':',';
 }
 function capturePageNumber(raw,label){
  if(!/^[1-9]\d{0,3}$/.test(String(raw))||Number(raw)>2000)bail(label+': enter a whole number from 1 to 2,000.');
  return Number(raw);
 }
 function catalogPageRows(raw,allowHeaderOnly=false){
  const label='Product page capture',text=String(raw??'');
  const separator=catalogPageDelimiter(text);
  const [head,...records]=boundedCsvRecords(text,label,true,separator);
  if(head?.cells.length!==2||head.cells[0]!=='page'||head.cells[1]!=='product_id')
   bail('Use the two column headers page and product_id in that order, in CSV or TSV.');
  if(!records.length&&!allowHeaderOnly)bail('Include at least one captured product row.');
  return records.map(({cells:[rawPage,id],cells,line})=>{
   if(cells.length!==2||!id||id.length>120||id.trim()!==id||/[\s\u0000-\u001f\u007f-\u009f]/u.test(id))
    bail('Line '+line+': supply a page number and a nonblank product ID without whitespace (up to 120 characters).');
   return {line,page:capturePageNumber(rawPage,'Line '+line+' page'),id};
  });
 }
 const pageCaptureSignature=raw=>JSON.stringify(catalogPageRows(raw).map(({page,id})=>JSON.stringify([page,id])).sort());
 const pageCaptureSamples=[pageCaptureSample,pageCaptureFixed].map(pageCaptureSignature);
 function appendCatalogRestPage({base,page,json}){
  const pageNo=capturePageNumber(page,'Request page');
  const text=String(json??'').replace(/^\uFEFF/,'');
  if(text.length>2097152)bail('Choose a local REST JSON file up to 2 MiB.');
  let entries;
  try{entries=JSON.parse(text);}catch{bail('Use the saved UTF-8 JSON body from one WooCommerce products response.');}
  if(!Array.isArray(entries)||entries.length===0||entries.length>2000)
   bail('Provide a nonempty JSON array of up to 2,000 product objects, not an error body or request log.');
  const ids=entries.map((row,i)=>{
   const id=row?.id;
   if(!row||Array.isArray(row)||typeof row!=='object'||
      !(typeof id==='number'&&Number.isSafeInteger(id)&&id>0||typeof id==='string'&&/^(?=[0-9]*[1-9])[0-9]{1,120}$/.test(id)))
    bail('Product record '+(i+1)+': use a positive safe-integer ID or an exact positive digit string. Export large IDs as strings without reformatting.');
   return String(id);
  });
  let source=String(base??'');
  if(source.trim()){
   const rows=catalogPageRows(source,true);
   if(rows.length&&pageCaptureSamples.includes(pageCaptureSignature(source)))source='';
   else if(rows.some(row=>row.page===pageNo))
    bail('That page already has rows. Remove those rows first to replace the page.');
  }
  const delimiter=catalogPageDelimiter(source),eol=source.includes('\r\n')?'\r\n':'\n';
  if(!source.trim())source=pageCaptureHeader+eol;
  else if(!/[\r\n]$/.test(source))source+=eol;
  const projected=source+ids.map(id=>pageNo+delimiter+id).join(eol);
  catalogPageRows(projected);
  return {projected,count:ids.length};
 }
 const pageCaptureMessages={
  duplicate_within_page:'repeated product on this page',
  duplicate_across_pages:'product also appeared on an earlier captured row of another page',
  page_out_of_scope:'page beyond the stated last page',
  page_not_observed:'no product rows observed for this expected page',
  unique_count_short:'distinct IDs on expected pages below the independent count',
  unique_count_over:'distinct IDs on expected pages above the independent count',
 };
 function catalogPageAudit({src,last,total=''}){
  const max=capturePageNumber(last,'Expected last page');
  const expected=total===''?null:capturePageNumber(total,'Expected distinct count');
  const rows=catalogPageRows(src),pages=new Set(),seen=new Map(),findings=[];
  for(const {line,page,id} of rows){
   if(page>max){findings.push([page,line,'','','page_out_of_scope']);continue;}
   pages.add(page);
   if(!seen.has(id))seen.set(id,new Map());
   const prior=seen.get(id);
   if(prior.has(page))findings.push([page,line,page,prior.get(page),'duplicate_within_page']);
   else{
    if(prior.size){
     const [otherPage,otherLine]=prior.entries().next().value;
     findings.push([page,line,otherPage,otherLine,'duplicate_across_pages']);
    }
    prior.set(page,line);
   }
  }
  for(let p=1;p<=max;p++)if(!pages.has(p))findings.push([p,'','','','page_not_observed']);
  if(expected!==null&&seen.size!==expected)findings.push(['','','','',seen.size<expected?'unique_count_short':'unique_count_over']);
  return {rows:rows.length,pages:pages.size,distinct:seen.size,max,expected,findings};
 }
 function compareCapture(capture,reference){
  const a=capture.groups,b=reference.groups,findings=[],ambiguousGroups=new Map();
  let equal=0,checked=0,ambiguous=0,incomplete=0,captureOnly=0,referenceOnly=0;
  for(const key of new Set([...a.keys(),...b.keys()])){
   const x=a.get(key)||[],y=b.get(key)||[], lines=[x[0]?.line||'',y[0]?.line||''];
   if(!x.length||!y.length){
    if(x.length)captureOnly++;else referenceOnly++;
    findings.push([...lines,x.length?'not_in_reference':'not_in_capture']);continue;
   }
   if(x.length>1||y.length>1){
    ambiguous++;
    ambiguousGroups.set(lines[0],{capture:x.map(row=>row.line),reference:y.map(row=>row.line)});
    findings.push([...lines,'reference_pair_ambiguous']);continue;
   }
   let changed=false,missing=false;
   for(const field of ['name','price']){
    const left=x[0][field],right=y[0][field];
    if(!left.trim()||!right.trim())missing=true;
    else if(left!==right){changed=true;findings.push([...lines,field+'_differs']);}
   }
   if(missing)incomplete++;
   else {checked++;if(!changed)equal++;}
  }
  return {equal,checked,ambiguous,incomplete,captureOnly,referenceOnly,findings,ambiguousGroups};
 }
 function captureReport({src,reference}){
  const capture=catalogCapture(src);
  const ref=String(reference??'').trim()?catalogCapture(reference,'Reference CSV'):null;
  const cmp=ref?compareCapture(capture,ref):null;
  const rows=[...(cmp?.findings||[]).map(([a,b,issue])=>[a,b,'','',issue]),
   ...capture.findings.map(([a,first,issue])=>[a,'',first,'',issue]),
   ...(ref?.findings||[]).map(([b,first,issue])=>['',b,'',first,issue])];
  return {capture,ref,cmp,rows};
 }
 function captureGroupLines(side,lines,limit=lines.length){
  return side+' '+(lines.length===1?'line ':'lines ')+lines.slice(0,limit).join(', ')+
   (lines.length>limit?' (+'+(lines.length-limit)+' more; see downloads)':'');
 }
 const captureQuestions={
  blank_name:'What name appeared in the original capture?',
  blank_price:'What price text appeared in the original capture?',
  blank_url:'Can you supply the direct product link for this record?',
  invalid_url:'Can you confirm a complete direct link without credentials?',
  same_url_same_fields:'Is this a repeated capture or a separate variant?',
  same_url_different_fields:'Which variant or capture condition explains the different fields?',
  not_in_reference:'Was this link within the reference capture scope?',
  not_in_capture:'Was this reference link within the delivery scope?',
  reference_pair_ambiguous:'Can you establish a one-to-one match using independent variant evidence?',
  name_differs:'Which name text was captured under the agreed scope?',
  price_differs:'Were the market, capture time and displayed price conditions the same?'
 };
 function captureFollowup(rows,comparison,fictional){
  if(!rows.length)return '';
  const groups=new Map();
  for(const [left,right,leftFirst,rightFirst,issue] of rows){
   const position=(side,line,first)=>line?side+' line '+line+(first?' (group starts at line '+first+')':''):'';
   if(!groups.has(issue))groups.set(issue,[]);
   const ambiguous=issue==='reference_pair_ambiguous'?comparison.ambiguousGroups.get(left):null;
   groups.get(issue).push(ambiguous
    ?captureGroupLines('Capture',ambiguous.capture)+'; '+captureGroupLines('reference',ambiguous.reference)+' (not paired)'
    :[position('Capture',left,leftFirst),position('Reference',right,rightFirst)].filter(Boolean).join(' / '));
  }
  return [fictional?'FICTIONAL EXAMPLE — Catalog follow-up':'Catalog follow-up — automated draft',
   comparison?'Scope: capture and supplied reference. Confirm they were collected independently for the same market and time window.':'Scope: capture only. No reference comparison was run.',
   'Use physical start lines in the unchanged files. Review before forwarding. This draft does not verify the live shop or approve the delivery.',
   ...[...groups].flatMap(([issue,positions])=>['','['+issue+'] '+captureQuestions[issue],...positions.map(line=>'- '+line)])].join('\n');
 }
 function variantCsvRows(raw,label){
  const out=boundedCsvRecords(raw,label);
  const head=out.shift()?.cells.map(x=>x.trim().toLowerCase())||[];
  const index=(names,required=true)=>{
   const hits=head.flatMap((name,i)=>names.includes(name)?[i]:[]);
   if(hits.length>1||required&&!hits.length)bail(label+': expected one '+names.join(' or ')+' header.');
   return hits[0];
  };
  const product=index(['handle','url handle']),sku=index(['variant sku','sku']),image=index(['variant image','variant image url']);
  const gallery=index(['image src','product image url'],false);
  const title=index(['title'],false);
  const options=head.flatMap((h,i)=>/^option ?[123] value$/.test(h)?[i]:[]);
  let galleryOnly=0;
  const unavailable=[],records=[];
  for(const {line,cells} of out){
   if(cells.length!==head.length)bail(label+' line '+line+': column count differs from the CSV header.');
   if(!cells[sku]&&!cells[image]&&!cells[title]&&cells[gallery]&&!options.some(i=>cells[i])){
    galleryOnly++;continue;
   }
   if(!cells[product]||!cells[sku]){unavailable.push(line);continue;}
   records.push({line,cells:[cells[product],cells[sku],cells[image]]});
  }
  return {records,unavailable,galleryOnly,native:true};
 }
 function imageSnapshot(raw,label){
  const first=String(raw??'').replace(/^\uFEFF/,'').split(/\r\n?|\n/,1)[0];
  const parsed=first===variantImageHeader
   ?{records:handoffRows(raw,variantImageHeader,label,2048),unavailable:[],galleryOnly:0,native:false}
   :variantCsvRows(raw,label);
  const map=new Map();
  for(const {cells,line} of parsed.records){
   const [product,variant,image]=cells;
   if(!product||!variant||cells.some((c,i)=>c!==c.trim()||c.length>(i===2?2048:160)||/[\u0000-\u001f\u007f]/.test(c)))
    bail(label+' line '+line+': use stable nonblank keys without outer whitespace and single-line image values.');
   if(image){
    let url;
    try{url=new URL(image);}catch{bail(label+' line '+line+': use a full HTTP(S) URL or an empty image cell.');}
    if(!/^https?:\/\/[^/?#]/i.test(image)||/[\s\\]/.test(image)||url.username||url.password)
     bail(label+' line '+line+': use a full HTTP(S) URL without credentials or an empty image cell.');
   }
   const key=JSON.stringify([product,variant]);
   if(map.has(key))bail(label+' line '+line+': repeated product/variant key; resolve the duplicate or use stable identifiers in TSV.');
   map.set(key,{line,image});
  }
  return {...parsed,map};
 }
 function imageCompare({plan,observed}){
  const a=imageSnapshot(plan,'Approved'),b=imageSnapshot(observed,'Readback'),notes=[];
  const add=(x,y,issue)=>notes.push([x,y,issue]);
  if(!a.map.size&&!a.unavailable.length)bail('Provide at least one approved variant.');
  let matched=0;
  for(const line of a.unavailable)add(line,'','unusable_identity');
  for(const line of b.unavailable)add('',line,'unusable_identity');
  for(const [k,v] of a.map){
   const other=b.map.get(k);
   if(!other){add(v.line,'','not_in_readback');continue;}
   if(other.image===v.image){matched++;continue;}
   add(v.line,other.line,!other.image?'missing_assignment':!v.image?'unexpected_assignment':'image_differs');
  }
  for(const [k,v] of b.map)if(!a.map.has(k))add('',v.line,'not_in_approval');
  return {a,b,notes,matched};
 }
 const imageDemo={
  plan:variantImageHeader+'\ntee\tBLUE\thttps://cdn.example/blue.jpg\ntee\tGREEN\thttps://cdn.example/green.jpg\ntea\t001\t',
  observed:variantImageHeader+'\ntee\tBLUE\thttps://cdn.example/green.jpg\ntee\tGREEN\t\ntea\t001\t'
 };
 const variantCsvDemo=Object.fromEntries(Object.entries(imageDemo).map(([key,tsv])=>[key,
  ['URL handle,SKU,Variant image URL,Product image URL',...tsv.split('\n').slice(1).map(line=>line.replace(/\t/g,',')+','),
   'tee,,,https://cdn.example/gallery.jpg'].join('\n')]));
 const amazonIssues=({feed,submission,report})=>{
    const read=(value,label)=>{
     const raw=String(value??'').replace(/^\uFEFF/,'');
     if(!raw||raw.length>160000)bail(label+': supply JSON up to 160,000 characters.');
     try{return JSON.parse(raw);}catch{bail(label+': paste valid JSON.');}
    };
    const id=String(feed??'').trim(),a=read(submission,'Submission'),b=read(report,'Report');
    const safeText=(s,max)=>typeof s==='string'&&s.length>0&&s.length<=max&&s===s.trim()&&!/[\u0000-\u001f\u007f]/.test(s);
    if(!safeText(id,100)||a?.header?.version!=='2.0'||b?.header?.version!=='2.0')bail('Provide an exact feed ID and v2.0 submission and report headers.');
    if(!safeText(a.header.sellerId,100)||a.header.sellerId!==b.header.sellerId||b.header.feedId!==id)bail('The report feed ID and seller must match the submission context.');
    if(!Array.isArray(a.messages)||a.messages.length<1||a.messages.length>2000||!Array.isArray(b.issues)||b.issues.length>2000)bail('Use up to 2,000 submitted messages and 2,000 top-level issues.');
    const byId=new Map(),count=x=>Number.isSafeInteger(x)&&x>=0,positive=x=>count(x)&&x>0;
    for(const m of a.messages){
     if(!positive(m?.messageId)||!safeText(m.sku,160)||byId.has(m.messageId))bail('Each submitted message needs a unique positive integer messageId and a SKU.');
     byId.set(m.messageId,m.sku);
    }
    const s=b.summary;
    if(!['errors','warnings','messagesProcessed','messagesAccepted','messagesInvalid'].every(k=>count(s?.[k])))bail('Use the v2 summary with five nonnegative integer counts.');
    const notes=[],linked=new Map();
    const counts=()=>({ERROR:0,WARNING:0,INFO:0}),feedLevel=counts(),unknown=counts();
    let global=0,unattributed=0;
    if(s.messagesProcessed!==byId.size)notes.push('Coverage alert: reported processed count differs from the supplied submission count.');
    if(BigInt(s.messagesAccepted)+BigInt(s.messagesInvalid)!==BigInt(s.messagesProcessed))notes.push('Summary alert: accepted plus invalid does not equal processed.');
    for(const [i,x] of b.issues.entries()){
     if(!['ERROR','WARNING','INFO'].includes(x?.severity)||typeof x.message!=='string'||!x.message.trim()||(x.messageId!==undefined&&!positive(x.messageId)))bail('Issue '+(i+1)+': use a v2 severity, message and optional positive integer messageId.');
     const tag='Issue '+(i+1)+' '+x.severity+(/^[A-Za-z0-9_-]{1,40}$/.test(typeof x.code==='string'?x.code:'')?' ['+x.code+']':'');
     if(x.messageId===undefined){global++;feedLevel[x.severity]++;notes.push(tag+': feed-level (no message ID)');continue;}
     const sku=byId.get(x.messageId);
     if(!sku||x.sku!==undefined&&x.sku!==sku){
      unattributed++;unknown[x.severity]++;notes.push(tag+': message '+x.messageId+(sku?' has a different report SKU; not attributed':' is not in the supplied submission'));continue;
     }
     if(!linked.has(x.messageId))linked.set(x.messageId,counts());
     linked.get(x.messageId)[x.severity]++;notes.push(tag+': message '+x.messageId+', SKU '+JSON.stringify(sku));
    }
    const csv=['scope,submission_position,errors,warnings,info'];
    const add=(scope,position,c)=>csv.push([scope,position,c.ERROR,c.WARNING,c.INFO].join(','));
    a.messages.forEach(({messageId},i)=>{if(linked.has(messageId))add('linked',i+1,linked.get(messageId));});
    if(global)add('feed_level','',feedLevel);
    if(unattributed)add('unattributed','',unknown);
    return {csv:csv.join('\r\n')+'\r\n',text:['Submitted messages in supplied file: '+byId.size,'Reported processed / accepted / invalid: '+s.messagesProcessed+' / '+s.messagesAccepted+' / '+s.messagesInvalid,
     'Reported errors / warnings: '+s.errors+' / '+s.warnings,'Submitted messages linked to issues: '+linked.size,'Feed-level / unattributed issues: '+global+' / '+unattributed,
     'Silence is not a per-message acceptance or publication verdict.',...notes].join('\n')};
 };
 const amazonExampleSubmission="{\"header\":{\"sellerId\":\"DEMO\",\"version\":\"2.0\"},\"messages\":[{\"messageId\":7,\"sku\":\"BOX\"}]}";
 const amazonExampleReports=["{\"header\":{\"feedId\":\"F1\",\"sellerId\":\"DEMO\",\"version\":\"2.0\"},\"issues\":[{\"message\":\"First issue\",\"messageId\":7,\"severity\":\"ERROR\"},{\"message\":\"Second issue\",\"messageId\":7,\"severity\":\"WARNING\"}],\"summary\":{\"errors\":1,\"messagesAccepted\":0,\"messagesInvalid\":1,\"messagesProcessed\":1,\"warnings\":1}}", "{\"header\":{\"feedId\":\"F1\",\"sellerId\":\"DEMO\",\"version\":\"2.0\"},\"issues\":[{\"message\":\"First issue\",\"messageId\":7,\"severity\":\"ERROR\"}],\"summary\":{\"errors\":1,\"messagesAccepted\":0,\"messagesInvalid\":1,\"messagesProcessed\":1,\"warnings\":0}}"];
 return [
  {id:'sku-inbound-coverage-gap',title:'SKU coverage before inbound arrival',zh:'单个 SKU 到货前库存覆盖',
   desc:'Estimate whether one SKU’s sellable stock covers the days before its next confirmed receipt, using observed average daily demand. Not a demand forecast.',
   zhDesc:'按观察期日均需求估算单个 SKU 的可售库存能否撑到下次确认到货；不是需求预测。',
   evidence:['https://github.com/Hirokimm/ai-tool-lab/issues/85','https://help.shopify.com/en/manual/reports-and-analytics/shopify-reports/report-types/default-reports/inventory-reports'],
   fields:[['stock','Sellable units now (after allocations)','12','number'],['sold','Units used or sold in the observed period','15','number'],['days','Whole days in the observed period','10','number'],['arrival','Whole days until next confirmed receipt','9','number']],
   run({stock,sold,days,arrival}){
    const units=whole(stock,'Sellable units'),demand=whole(sold,'Observed units'),period=whole(days,'Observed days',1),lead=whole(arrival,'Days until receipt');
    if(demand===0n)return 'No observed demand. Coverage and shortfall are not estimated.';
    const projected=(demand*lead+period-1n)/period;
    const availableDays=units*period/demand;
    return ['Whole days of stock at observed average: '+availableDays,'Units required until receipt (rounded up): '+projected,'Estimated shortfall before receipt: '+(projected>units?projected-units:0n)].join('\n');
   },expected:'Whole days of stock at observed average: 8\nUnits required until receipt (rounded up): 14\nEstimated shortfall before receipt: 2'},
  {id:'merchant-variant-axis-gaps',title:'Merchant feed variant attribute gaps',zh:'商品 Feed 变体属性漏填复核',
   desc:'Paste CSV or TSV to find blanks in color, size, material, pattern, gender or age_group when another variant in the same item group supplies a value.',
   zhDesc:'在同组变体中查找其他条目有填写而该条目缺失的颜色、尺码、材质、图案、性别或年龄组；不改写商品。',
   evidence:['https://github.com/ansvisor/ansvisor/issues/1280','https://support.google.com/merchants/answer/6324507'],
   fields:[['src','CSV or plain TSV with id, item_group_id and at least one variant attribute','id\titem_group_id\tcolor\tsize\tmaterial\tpattern\nTE1\tTEE\tRed\tM\tCotton\t\nTE2\tTEE\tBlue\t\tCotton\t\nBAG\t\t\t\t\t','area']],
   run({src}){
    const raw=String(src??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
    if(raw.length>160000)bail('Use at most 160,000 characters.');
    const tab=raw.split('\n',1)[0].includes('\t');
    const [header,...records]=tab?raw.split('\n').map((r,i)=>({line:i+1,cells:r.split('\t')}))
     .filter(r=>r.cells.length>1||r.cells[0].trim()):boundedCsvRecords(raw,'Feed',true);
    const columns=header?.cells||[];
    if(!columns.includes('id')||!columns.includes('item_group_id')||new Set(columns).size!==columns.length||
       columns.some(c=>!c||c.trim()!==c||/[\x00-\x1f\x7f]/.test(c)))
     bail('Use distinct column names including id and item_group_id, with no surrounding spaces.');
    const names=['color','size','material','pattern','gender','age_group'].filter(x=>columns.includes(x));
    if(!names.length)bail('Include color, size, material, pattern, gender or age_group.');
    if(records.length>2000)bail('Use up to 2,000 rows.');
    const indexes=['id','item_group_id',...names].map(x=>columns.indexOf(x));
    const groups=new Map(), ids=new Set();
    for(const {cells,line} of records){
     if(cells.length!==columns.length)bail('Line '+line+': expected '+columns.length+' cells to match the header.');
     const selected=indexes.map(i=>cells[i]);
     if(selected.some(x=>/[\x00-\x1f\x7f]/.test(x)))bail('Line '+line+': use plain single-line identifiers and attributes.');
     const [id,group,...values]=selected;
     if(!id||id!==id.trim()||group!==group.trim()||ids.has(id))bail('Line '+line+': missing, duplicate or whitespace-padded identifier.');
     ids.add(id);
     if(!group)continue;
     const key=group.replace(/[A-Z]/g,c=>c.toLowerCase());
     if(!groups.has(key))groups.set(key,[]);
     groups.get(key).push({values:values.map(x=>x.trim()),line});
    }
    if(!ids.size)bail('Paste at least one data row.');
    const notes=[];let checked=0;
    for(const rows of groups.values()){
     if(rows.length<2)continue;
     checked++;
     const used=names.map((_,col)=>rows.some(r=>!!r.values[col]));
     for(const row of rows){
      const missing=names.filter((_,col)=>used[col]&&!row.values[col]);
      if(missing.length)notes.push('Line '+row.line+': missing '+missing.join(', '));
     }
    }
    return ['Variant groups checked: '+checked,'Rows to review: '+notes.length,...notes].join('\n');
   },expected:'Variant groups checked: 1\nRows to review: 1\nLine 3: missing size'},
  {id:'sku-leading-zero-match-review',title:'Leading-zero SKU matches across two exports',zh:'两份导出表的 SKU 前导零匹配复核',
   desc:'Find numeric SKUs that an import could mistakenly join after removing leading zeros. Review both source line numbers without changing any identifiers.',
   zhDesc:'找出删除前导零后可能被误配的跨表数字 SKU，保留双方原始行号，不改编码。',
   evidence:['https://github.com/storytold/gridcraft/issues/1808','https://github.com/kohii/smoothcsv3/issues/311','https://support.microsoft.com/en-us/office/keeping-leading-zeros-and-large-numbers-1bf7b935-36e1-4985-842f-5dfa51f85fe7'],
   fields:[['supplier','Supplier SKU column, no header, one per line',skuDemo.supplier,'area'],['store','Store SKU column, no header, one per line',skuDemo.store,'area']],
   qsvSampleFiles:skuQsvDemo,
   qsvSampleColumns:Object.fromEntries(Object.entries(skuQsvDemo).map(([side,csv])=>[side,skuColumn(csv)])),
   isFictionalRun(input){
    return Object.keys(skuDemo).some(key=>{
     const signature=skuExampleSignature(input[key]);
     return signature===skuExampleSignature(skuDemo[key])||signature===skuExampleSignature(skuColumn(skuQsvDemo[key]));
    });
   },
   paddedGroups({supplier,store}){
    const parse=(raw,label)=>{
     const text=String(raw??'').replace(/^\uFEFF/,'');
     if(text.length>200000)bail(label+': paste at most 200,000 characters.');
     const lines=text.split(/\r\n?|\n/),groups=new Map();let count=0;
     for(const [i,key] of lines.entries()){
      if(key==='')continue;
      if(key!==key.trim()||key.length>100||/[\u0000-\u001f\u007f]/u.test(key))bail(label+' line '+(i+1)+': expected one plain SKU without surrounding whitespace.');
      if(++count>2000)bail(label+': paste at most 2,000 SKUs.');
      if(!/^[0-9]+$/.test(key))continue;
      const normalized=key.replace(/^0+(?=\d)/,'');
      if(!groups.has(normalized))groups.set(normalized,new Map());
      const forms=groups.get(normalized);
      if(!forms.has(key))forms.set(key,[]);
      forms.get(key).push(i+1);
     }
     if(!count)bail(label+': paste at least one SKU.');
     return groups;
    };
    const a=parse(supplier,'Supplier'), b=parse(store,'Store'), groups=[];
    for(const [normalized,left] of a){
     const right=b.get(normalized);
     if(!right||(left.size===1&&right.size===1&&right.has(left.keys().next().value)))continue;
     groups.push([left,right]);
    }
    return groups;
   },
   run(input){
    const describe=forms=>[...forms].map(([sku,lines])=>sku+' (line'+(lines.length===1?' ':'s ')+lines.join(', ')+')').join('; ');
    const count=forms=>[...forms.values()].reduce((n,lines)=>n+lines.length,0);
    const notes=this.paddedGroups(input).map(([left,right])=>{
     const a=count(left),b=count(right);
     const label=a===1&&b===1?'One row per side; different spelling':'Ambiguous after padding removal ('+a+' supplier, '+b+' store rows)';
     return label+': Supplier '+describe(left)+' | Store '+describe(right);
    });
    return ['Cross-file padded SKU groups to review: '+notes.length,...notes].join('\n');
   },
   reviewCsv(input){
    const rows=['review_group,source,input_line,issue'];
    for(const [i,sides] of this.paddedGroups(input).entries()){
     for(const [side,forms] of sides.entries()){
      const lines=[...forms.values()].flat().sort((a,b)=>a-b);
      for(const line of lines)rows.push([i+1,side?'store':'supplier',line,'leading_zero_collision'].join(','));
     }
    }
    return rows.join('\r\n')+'\r\n';
   },expected:'Cross-file padded SKU groups to review: 3\nOne row per side; different spelling: Supplier 0007 (line 1) | Store 7 (line 1)\nAmbiguous after padding removal (2 supplier, 1 store rows): Supplier 008 (line 2); 8 (line 3) | Store 008 (line 2)\nOne row per side; different spelling: Supplier 010 (line 5) | Store 10 (line 4)'},
  {id:'woo-media-attachment-reregistration-review',title:'WooCommerce Media Library re-registration readback',zh:'WooCommerce 媒体迁移重复登记回读',
   desc:'After a WooCommerce product import, compare saved WordPress attachment snapshots from the same store. Flag new attachment IDs that share an exact path or a filename with a pre-registered file. No live store or file comparison.',
   zhDesc:'WooCommerce 商品导入后，离线比对同一站点的两份 WordPress 附件快照，标出与预登记文件路径相同或同名的新附件 ID。不访问店铺，也不比对文件内容。',
   evidence:['https://github.com/woocommerce/woocommerce/issues/30135#issuecomment-914567877',
    'https://github.com/woocommerce/woocommerce/issues/30135#issuecomment-943361798',
    'https://woocommerce.com/document/product-csv-importer-exporter/#images','https://developer.wordpress.org/reference/functions/get_attached_file/'],
   fields:[['before','Before: attachment ID + uploaded file path TSV',wooAttachmentBefore,'area'],['after','After: attachment ID + uploaded file path TSV',wooAttachmentAfter,'area']],
   quickDemos:{wooMediaControl:{before:wooAttachmentBefore,after:wooAttachmentBefore}},
   validateTsvFile(key,text){wooAttachmentSide(text,key==='before'?'Before':'After');},
   offlineInvalid:{key:'after',value:wooAttachmentHeader+'\n91001\thttps://example.org/private.png'},holdFailedFileInputs:true,discardPriorOnFile:true,
   preserveImportedExamplePeers:true,preserveEditedExamplePeers:true,
   normalizeExample:wooAttachmentNormalize,isFictionalField:wooAttachmentFictional,
   clearExamplePeersWhen:(key,raw)=>Boolean(raw.trim())&&!wooAttachmentFictional(key,raw),
   examplePeerNotice:'The other fictional export was cleared. Open both local exports to compare them.',
   isFictionalRun:({before,after})=>wooAttachmentFictional('before',before)&&wooAttachmentFictional('after',after),
   run(input){
    const {prior,current,added,findings}=wooAttachmentReview(input);
    const labels={existing_exact_path:'same exact path',existing_basename_different_path:'same filename in a different path'};
    return ['Baseline attachment records: '+prior+'; after: '+current+'; new IDs: '+added+'.',
     'New attachment IDs to review: '+findings.length+'.',
     ...findings.slice(0,60).map(x=>'After line '+x.line+': '+labels[x.reason]+' (first before line '+x.baseline+'; '+x.count+' matching baseline '+(x.count===1?'row':'rows')+').'),
     ...(findings.length>60?['Preview shows 60 positions; download the CSV for all candidates.']:[]),wooAttachmentScope].join('\n');
   },
   reviewCsv(input){
    return ['after_line,first_before_line,baseline_candidate_count,issue',...wooAttachmentReview(input).findings.map(x=>[x.line,x.baseline,x.count,x.reason].join(','))].join('\r\n')+'\r\n';
   },
   expected:['Baseline attachment records: 3; after: 6; new IDs: 3.','New attachment IDs to review: 2.',
    'After line 5: same filename in a different path (first before line 2; 2 matching baseline rows).',
    'After line 6: same exact path (first before line 4; 1 matching baseline row).',wooAttachmentScope].join('\n')},
  {id:'woo-csv-variation-parent-preflight',title:'WooCommerce CSV variation Parent preflight',zh:'WooCommerce CSV 变体父商品预检',
   desc:'Check Parent before importing WooCommerce variations. Find blanks, ambiguous or nonvariable rows, and later parent candidates; distinguish references that still need store verification.',
   zhDesc:'在 WooCommerce 导入前检查变体 Parent 列，找出空白、歧义、非可变商品或顺序异常，并区分需要到目标店铺核实的引用。',
   evidence:['https://github.com/woocommerce/woocommerce/issues/71132','https://woocommerce.com/document/product-csv-importer-exporter/',
    'https://github.com/woocommerce/woocommerce/blob/8f42ea4d6f5ab728d5d6b8723b03558a00007d89/plugins/woocommerce/includes/import/class-wc-product-csv-importer.php#L271-L330'],
   fields:[['csv','WooCommerce product CSV with Type, SKU and Parent (optional ID, other columns kept local)',wooParentExample,'area']],
   quickDemos:{wooParentControl:{csv:wooParentControl}},
   offlineInvalid:{key:'csv',value:'Type,SKU\nvariation,DEMO'},
   holdFailedFileInputs:true,discardPriorOnFile:true,
   validateCsvFile(_key,raw){wooParentRecords(raw);},
   isFictionalRun({csv}){try{return wooParentShapes.includes(wooParentExampleShape(csv));}catch{return false;}},
   run({csv}){return this.runWithLocalPositions({csv}).text;},
   runWithLocalPositions({csv}){
    const {rows,variants,earlier,issues,records}=wooParentReview(csv);
    const first=issues.slice(0,60).map(({line,issue,target,count})=>'Line '+line+': '+issue+'.'+
     (target?' First candidate line '+target+' ('+count+' matching '+(count===1?'row':'rows')+').':''));
    const text=['CSV product records: '+rows+'; variation records: '+variants+'.',
     'Variation records with one earlier variable candidate: '+earlier+'; records to review: '+issues.length+'.',
     ...first,...(issues.length>60?['Preview shows 60 issues; download the CSV for all positions.']:[]),wooParentScope].join('\n');
    // Use the parser's physical spans, including embedded line breaks in quoted names.
    const starts=[0],ends=[],positions=[];
    for(const match of csv.matchAll(/\r\n?|\n/g)){
     ends.push(match.index);
     starts.push(match.index+match[0].length);
    }
    ends.push(csv.length);
    const last=new Map(records.map(r=>[r.line,r.endLine]));
    const add=(line,label)=>positions.push({field:'csv',line,label,from:starts[line-1],to:ends[last.get(line)-1]});
    for(const {line,target,count} of issues.slice(0,60)){
     add(line,'Variation at line '+line);
     if(count===1&&target!==line)add(target,'Line '+line+' → candidate at '+target);
    }
    return {text,positions,summary:''};
   },
   reviewCsv({csv}){
    const {issues}=wooParentReview(csv);
    return ['variation_line,issue,first_candidate_line,candidate_count',
     ...issues.map(({line,issue,target,count})=>[line,issue,target,count].join(','))].join('\r\n')+'\r\n';
   },
   expected:['CSV product records: 8; variation records: 5.',
    'Variation records with one earlier variable candidate: 1; records to review: 4.',
    'Line 4: blank_parent.','Line 5: candidate_later_in_csv. First candidate line 9 (1 matching row).',
    'Line 6: not_in_csv_store_unverified.','Line 8: csv_candidate_not_variable. First candidate line 7 (1 matching row).',
    wooParentScope].join('\n')},
  {id:'woo-disabled-variation-axis-audit',title:'WooCommerce disabled variation attribute review',zh:'WooCommerce 禁用变体属性冲突复核',
   desc:'Find child rows that reference an attribute the parent intends not to use for variations. Paste a simplified review table, not a WooCommerce CSV.',
   zhDesc:'找出仍引用父商品拟禁用变体属性的子变体；使用摘录表，不直接读 WooCommerce 原始 CSV。',
   evidence:['https://github.com/woocommerce/woocommerce/issues/29903','https://github.com/woocommerce/woocommerce/issues/70953','https://woocommerce.com/document/product-csv-importer-exporter/'],
   fields:[['parents','Tab-separated parent intent: parent, attribute, used_for_variations (0 or 1)','parent\tattribute\tused_for_variations\nCOAT\tcolor\t1\nCOAT\tsize\t0\nHAT\tsize\t1','area'],
    ['variants','Tab-separated child references: parent, variant, attribute (one referenced axis per row)','parent\tvariant\tattribute\nCOAT\tCOAT-BLUE\tcolor\nCOAT\tCOAT-S\tsize\nHAT\tHAT-S\tsize','area']],
   run({parents,variants}){
    const parse=(raw,header,label,accept)=>{
     const text=String(raw??'').replace(/^\uFEFF/,'');
     if(text.length>200000)bail(label+': paste up to 200,000 characters.');
     const lines=text.split(/\r\n?|\n/);
     if(lines.shift()!==header)bail(label+': use the exact tab-separated example header.');
     let valid=0;const seen=new Set();
     for(const [i,line] of lines.entries()){
      if(!line.trim())continue;
      if(++valid>2000)bail(label+': paste up to 2,000 rows.');
      const values=line.split('\t');
      if(values.length!==3||values.some(v=>!v||v.length>100||v!==v.trim()||/[\u0000-\u001f\u007f]/u.test(v)))bail(label+' line '+(i+2)+': expected three unpadded plain cells.');
      const key=label==='Parent'?values.slice(0,2).join('\t'):line;
      if(seen.has(key))bail(label+' line '+(i+2)+': duplicate key.');
      seen.add(key);accept(values,i+2);
     }
     if(!valid)bail(label+': paste at least one row.');
     return valid;
    };
    const decisions=new Map(), notes=[];let missing=0,disabled=0;
    parse(parents,'parent\tattribute\tused_for_variations','Parent',([p,a,v],i)=>{
     if(v!=='0'&&v!=='1')bail('Parent line '+i+': expected an explicit 0 or 1.');
     decisions.set(p+'\t'+a,{line:i,enabled:v==='1'});
    });
    const count=parse(variants,'parent\tvariant\tattribute','Variant',([p,v,a],i)=>{
     const match=decisions.get(p+'\t'+a);
     const ref='Variant line '+i+' ('+v+'): '+a;
     if(!match){
      missing++;
      notes.push(ref+' has no matching parent decision for '+p);
     }else if(!match.enabled){
      disabled++;
      notes.push(ref+' is disabled on parent line '+match.line);
     }
    });
    return ['Child attribute references checked: '+count,'Conflicts with explicit disabled parent attributes: '+disabled,'References missing a parent decision: '+missing,...notes].join('\n');
   },expected:'Child attribute references checked: 3\nConflicts with explicit disabled parent attributes: 1\nReferences missing a parent decision: 0\nVariant line 3 (COAT-S): size is disabled on parent line 3'},
  {id:'payout-itemized-net-tieout',title:'Single payout itemized net and bank tie-out',zh:'单笔打款逐行净额与到账复核',
   desc:'Check gross minus fees line by line for one known payout. Review rows before the bank deposit arrives, or supply its amount for a separate comparison. No transaction matching.',
   zhDesc:'核对同一笔已知打款的逐行毛额与手续费；未到账也能先查明细，填入已核实的银行金额后再对账。不自动匹配交易。',
   evidence:['https://community.shopify.com/t/how-do-you-reconcile-shopify-orders-with-stripe-payouts-without-losing-your-mind/580987','https://docs.stripe.com/reports/payout-reconciliation'],
   fields:[['bank','Bank amount for this payout (optional)','117.00','text'],['src','Tab-separated: row_id, gross, fee, reported_net; charges positive, refunds negative, fee expenses positive',payoutExample,'area']],
   validateTsvFile:(_key,src)=>{payoutRows(src);},
   normalizeExample:payoutSignature,
   isFictionalRun:({src})=>[payoutSignature('src',payoutExample),stripePayoutFixtureSignature,stripeChannelFixtureSignature].includes(payoutSignature('src',src)),
   clearExamplePeersWhen:(key,value)=>key==='src'&&payoutSignature('src',value)!==payoutSignature('src',payoutExample),
   preserveEditedExamplePeers:true,
   examplePeerNotice:'The fictional bank amount was cleared. Check rows now, or enter the amount actually deposited for this payout.',
   run({bank,src}){
    const received=String(bank??'').trim()?cents(bank,'Bank amount'):null,rows=payoutRows(src),notes=[];
    let total=0n,recomputed=0n,above=0n,below=0n;
    for(const {line,gross,fee,net} of rows){
     const calculated=gross-fee;
     if(calculated>net)above+=calculated-net;
     if(calculated<net)below+=net-calculated;
     if(calculated!==net)notes.push('Line '+line+': recomputed '+money(calculated)+' vs reported '+money(net));
     recomputed+=calculated;total+=net;
    }
    const difference=received===null?null:received-total;
    const offsets=[];
    if(above && below){
     offsets.push('Offsetting differences (recomputed minus reported): +'+money(above)+' and -'+money(below)+
      '; net '+money(above-below)+'. Review both directions; this is not a bank adjustment.');
    }
    const bankStatus=difference===null?'Not checked; no bank amount was supplied.':
     difference!==0n?'The entered bank amount and the supplied reported total differ.':
      notes.length?'Amounts agree, but row discrepancies remain.':'Amounts agree for the rows supplied.';
    return ['Rows checked: '+rows.length,'Rows with net discrepancies: '+notes.length,'Recomputed net total: '+money(recomputed),
     'Reported net total: '+money(total),difference===null?'Bank comparison: not run (no bank amount entered).':'Bank amount minus reported total: '+money(difference),
     'Bank result: '+bankStatus,'Scope: one independently identified payout only. This check does not verify payout membership, export completeness, or bank receipt.',...offsets,...notes].join('\n');
   },
   reviewCsv:({src})=>['source_line,issue',...payoutRows(src).flatMap(({line,gross,fee,net})=>
    gross-fee===net?[]:[line+','+(gross-fee>net?'calculated_net_above_reported':'calculated_net_below_reported')])].join('\r\n')+'\r\n',
   expected:'Rows checked: 3\nRows with net discrepancies: 2\nRecomputed net total: 117.00\nReported net total: 117.00\nBank amount minus reported total: 0.00\nBank result: Amounts agree, but row discrepancies remain.\nScope: one independently identified payout only. This check does not verify payout membership, export completeness, or bank receipt.\nOffsetting differences (recomputed minus reported): +1.00 and -1.00; net 0.00. Review both directions; this is not a bank adjustment.\nLine 2: recomputed 97.00 vs reported 96.00\nLine 3: recomputed 40.00 vs reported 41.00'},
  {id:'receipt-allocation-leftover-review',title:'Customer payment allocation remainder review',zh:'客户收款分摊余额复核',
   desc:'Compare customer payments with their already identified invoice allocations. Find unapplied or over-allocated payment amounts. Does not guess matches or calculate invoice balances.',
   zhDesc:'对照客户收款与已明确归属的发票分摊，找出未分摊或超分摊的收款余额；不猜匹配，不计算发票应收余额。',
   evidence:['https://www.freelancer.com/api/projects/0.1/projects/40837484/?full_description=true','https://docs.stripe.com/invoicing/partial-payments'],
   fields:[['payments','Tab-separated payment_id and received amount in one currency','payment_id\treceived\nP1\t100.00\nP2\t50.00\nP3\t20.00','area'],
    ['applied','Tab-separated payment_id, invoice_id and applied amount (one row per pair)','payment_id\tinvoice_id\tapplied\nP1\tI1\t60.00\nP1\tI2\t25.00\nP2\tI3\t55.00\nP3\tI2\t20.00','area']],
   run({payments,applied}){
    const read=(input,header,width,label,visit)=>{
     const raw=String(input??'').replace(/^\uFEFF/,'');
     if(raw.length>200000)bail(label+': use up to 200,000 characters.');
     const lines=raw.split(/\r\n?|\n/);
     if(lines.shift()!==header)bail(label+': use the exact tab-separated header.');
     let count=0;
     for(const [i,line] of lines.entries()){
      if(!line.trim())continue;
      if(++count>2000)bail(label+': use up to 2,000 rows.');
      const row=line.split('\t'),pos=i+2;
      if(row.length!==width||row.some(x=>!x||x.length>120||x!==x.trim()||/[\u0000-\u001f\u007f]/u.test(x)))bail(label+' line '+pos+': expected plain unpadded cells.');
      visit(row,pos);
     }
     return count;
    };
    const records=new Map(),seen=new Set(),notes=[];
    if(!read(payments,'payment_id\treceived',2,'Payment',([id,value],line)=>{
     if(records.has(id))bail('Payment line '+line+': duplicate payment ID.');
     const amount=cents(value,'Payment line '+line);
     if(amount<=0n)bail('Payment line '+line+': only positive receipts are supported.');
     records.set(id,{amount,assigned:0n,line});
    }))bail('Enter at least one payment.');
    const used=read(applied,'payment_id\tinvoice_id\tapplied',3,'Allocation',([id,invoice,value],line)=>{
     if(!records.has(id))bail('Allocation line '+line+': payment ID missing from the receipt list.');
     const key=id+'\t'+invoice;
     if(seen.has(key))bail('Allocation line '+line+': duplicate payment/invoice pair; verify and combine before reviewing.');
     seen.add(key);
     const amount=cents(value,'Allocation line '+line);
     if(amount<=0n)bail('Allocation line '+line+': only positive allocations are supported.');
     records.get(id).assigned+=amount;
    });
    for(const {amount,assigned,line} of records.values()){
     const delta=amount-assigned;
     if(delta!==0n)notes.push('Payment line '+line+': '+money(delta>0n?delta:-delta)+(delta>0n?' unapplied':' over-allocated'));
    }
    return ['Payments checked: '+records.size,'Allocation rows checked: '+used,'Payments to review: '+notes.length,...notes].join('\n');
   },expected:'Payments checked: 3\nAllocation rows checked: 4\nPayments to review: 2\nPayment line 2: 15.00 unapplied\nPayment line 3: 5.00 over-allocated'},
  {id:'woo-flat-rate-class-coverage',title:'WooCommerce flat-rate shipping class coverage',zh:'WooCommerce 固定运费类别漏配复核',
   desc:'Compare desired zone–class pairs to explicitly configured flat-rate class costs, including no-class products. Does not calculate checkout rates or consider fallback methods.',
   zhDesc:'按配送区域和商品运费类别核对明确设置的固定运费，含无类别商品。不计算结账运费，不计其他配送方式。',
   evidence:['https://github.com/ImaginateSolutions/custom-shipping-methods-for-woocommerce/issues/10','https://github.com/ImaginateSolutions/custom-shipping-methods-for-woocommerce/issues/14','https://woocommerce.com/document/product-shipping-classes/'],
   fields:[['wanted','Required pairs (TSV): zone, class. Use @none for no-class products.',wooPairs.wanted,'area'],
    ['configured','Pairs with a nonblank class cost (TSV): zone, class. Include explicitly configured zero.',wooPairs.configured,'area']],
   holdFailedFileInputs:true,
   failedFileLabels:{wanted:'required pairs',configured:'configured pairs'},
   validateTsvFile(field,text){wooClassPairs(text,field);},
   normalizeExample(_field,value){return normalizeWooPairs(value);},
   preserveEditedExamplePeers:true,preserveImportedExamplePeers:true,
   examplePeerFields:['wanted','configured'],
   clearExamplePeersWhen(field,value){return Object.hasOwn(wooPairs,field)&&normalizeWooPairs(value)!==wooPairs[field];},
   examplePeerNotice:'Untouched fictional pairs cleared from the other field. Supply the matching TSV to run.',
   run({wanted,configured}){
    const needs=wooClassPairs(wanted,'wanted'),has=wooClassPairs(configured,'configured');
    const gaps=[...needs].filter(([key])=>!has.has(key)).map(([,pair])=>pair.join(' / '));
    return ['Required pairs: '+needs.size,'Configured pairs supplied: '+has.size,'Pairs missing explicit class cost: '+gaps.length,...gaps].join('\n');
   },expected:'Required pairs: 4\nConfigured pairs supplied: 2\nPairs missing explicit class cost: 2\nUK / @none\nIE / bulky'},
  {id:'order-refund-component-ceilings',title:'Order refund component ceilings',zh:'订单退款分项累计上限复核',
   desc:'Flag order-level merchandise, tax and shipping refunds that exceed their own original amounts, even if the order total still balances. Requires one currency and excludes fees and store credit.',
   zhDesc:'找出商品、商品税、运费或运费税各自累计超出原额的订单，即使合计仍能对平。只用一种币种，不纳入手续费和店铺额度。',
   evidence:['https://github.com/woocommerce/woocommerce/issues/71564','https://github.com/magento/magento2/issues/41434'],
   fields:[['orders','Original net amounts (TSV): order, goods, goods_tax, shipping, shipping_tax',refundOriginalSample,'area'],
    ['refunds','Posted refunds, positive amounts (TSV): refund, order, goods, goods_tax, shipping, shipping_tax',refundPostedSample,'area']],
   discardPriorOnFile:true,holdFailedFileInputs:true,
   failedFileLabels:{orders:'original orders',refunds:'posted refunds'},
   validateTextFileForField(value,field){
    const original=field==='orders';
    const rows=handoffRows(value,(original?'':'refund\t')+refundHead,original?'Original':'Refund');
    if(original&&!rows.length)bail('Provide at least one original order.');
   },
   normalizeExample(field,value){return refundSampleKey(value);},
   clearExamplePeersWhen(field,value){return refundSampleKey(value)!==(field==='orders'?refundOriginalSample:refundPostedSample);},
   run(input){
    const {orders,refunds,findings}=refundComponentReview(input);
    const notes=findings.map(({id,component,posted,limit,crossing})=>id+' / '+component.replaceAll('_',' ')+': '+money(posted-limit)+' over original amount ('+money(posted)+' posted vs '+money(limit)+' original; first crossed at refund TSV line '+crossing+' in supplied order)');
    return ['Orders checked: '+orders,'Refund records: '+refunds,'Components to review: '+findings.length,...notes].join('\n');
   },
   reviewCsv(input){
    return ['order_tsv_line,first_crossing_refund_tsv_line,component,issue',
     ...refundComponentReview(input).findings.map(({line,crossing,component})=>[line,crossing,component,'over_original_component'].join(','))].join('\r\n')+'\r\n';
   },expected:'Orders checked: 1\nRefund records: 2\nComponents to review: 1\nA100 / goods tax: 2.00 over original amount (12.00 posted vs 10.00 original; first crossed at refund TSV line 3 in supplied order)'},
  {id:'voided-label-credit-followup',title:'Voided shipping label credit follow-up',zh:'作废运单退款到账跟进',
   desc:'Compare known voided labels and explicitly linked carrier credits as of a date. Separate pending, due and unlinked entries; never match credits by amount.',
   zhDesc:'按所选日期核对已知作废运单和明确关联的运费退款，区分未到期、需跟进和无法关联的流水。不按金额猜配。',
   evidence:['https://github.com/TheManoeuvre/StockSmith-App/issues/184','https://github.com/jerrashi/wonni/issues/27'],
   fields:[['asOf','Review date, YYYY-MM-DD','2026-12-04','text'],['grace','Follow up at this many calendar days or older','7','number'],
    ['voids','Confirmed voids (TSV): label, void_date, expected_credit',labelCase.voids,'area'],
    ['credits','Posted credits (TSV): transaction, label, posted_date, credit (leave unknown label blank)',labelCase.credits,'area']],
   quickDemos:{creditUnlinked:labelCase,creditLinked:{...labelCase,credits:linkedCredits}},
   holdFailedFileInputs:true,failedFileLabels:{voids:'voids TSV',credits:'credits TSV'},
   validateTsvFile(key,text){
    const expected=labelCase[key].split('\n')[0];
    const rows=handoffRows(text,expected,key==='voids'?'Voids':'Credits');
    if(key==='voids'&&!rows.length)bail('Provide at least one voided label.');
   },
   isFictionalField(key,value){
    const normalized=refundSampleKey(value);
    return (key==='voids'||key==='credits')&&(normalized===labelCase[key]||(key==='credits'&&normalized===linkedCredits));
   },
   isFictionalRun(values){return this.isFictionalField('voids',values.voids)&&this.isFictionalField('credits',values.credits);},
   clearExamplePeersWhen(key,value){return ['voids','credits'].includes(key)&&!this.isFictionalField(key,value);},
   preserveEditedExamplePeers:true,examplePeerFields:['voids','credits'],
   examplePeerNotice:'The other fictional table was cleared. Supply the matching table before running.',
   review({asOf,grace,voids,credits}){
    const day=calendarDay(asOf,'Review date'),threshold=Number(whole(grace,'Follow-up days'));
    if(threshold>365)bail('Follow-up days: use 0 to 365.');
    const positive=(v,label)=>{const n=cents(v,label);if(n<=0n)bail(label+': enter a positive credit.');return n;};
    const open=new Map(),transactions=new Set(),exceptions=[],notes=[],creditFindings=[],voidFindings=[];
    for(const {cells:[label,date,amount],line} of handoffRows(voids,'label\tvoid_date\texpected_credit','Voids')){
     const d=calendarDay(date,'Void line '+line);
     if(!label||open.has(label)||d>day)bail('Void line '+line+': use a unique label and a void date on or before the review date.');
     open.set(label,{day:d,total:positive(amount,'Void line '+line),received:0n,line});
    }
    if(!open.size)bail('Provide at least one voided label.');
    let future=0;
    for(const {cells:[id,label,date,amount],line} of handoffRows(credits,'transaction\tlabel\tposted_date\tcredit','Credits')){
     const d=calendarDay(date,'Credit line '+line),n=positive(amount,'Credit line '+line);
     if(!id||transactions.has(id))bail('Credit line '+line+': use a unique transaction ID.');
     transactions.add(id);
     if(d>day){future++;continue;}
     const target=open.get(label);
     if(!target){
      exceptions.push(id+': no matching label in supplied voids');
      creditFindings.push(['credit',line,label?'unknown_label':'missing_label']);
     }else if(d<target.day){
      exceptions.push(id+': posted before the supplied void date');
      creditFindings.push(['credit',line,'credit_before_void']);
     }
     else target.received+=n;
    }
    for(const [id,r] of open){
     const left=r.total-r.received,age=day-r.day;
     if(left>0n){
      notes.push(id+': '+money(left)+' outstanding, '+age+(age===1?' day':' days')+' ('+(age>=threshold?'follow up':'not yet due')+')');
      voidFindings.push(['void',r.line,age>=threshold?'outstanding_follow_up':'outstanding_not_due']);
     }else if(left<0n){
      notes.push(id+': '+money(-left)+' above expected credit');
      voidFindings.push(['void',r.line,'above_expected_credit']);
     }
    }
    return {checked:open.size,future,notes,exceptions,findings:[...voidFindings,...creditFindings]};
   },
   run(values){
    const {checked,future,notes,exceptions}=this.review(values);
    return ['Voided labels checked: '+checked,'Future credits excluded: '+future,'Label balances to review: '+notes.length,...notes,'Unapplied credit records to review: '+exceptions.length,...exceptions].join('\n');
   },
   reviewCsv(values){
    return ['source,physical_line,issue',...this.review(values).findings.map(x=>x.join(','))].join('\r\n')+'\r\n';
   },expected:'Voided labels checked: 3\nFuture credits excluded: 0\nLabel balances to review: 2\nL7: 3.00 outstanding, 7 days (follow up)\nL8: 7.00 outstanding, 1 day (not yet due)\nUnapplied credit records to review: 1\nC2: no matching label in supplied voids'},
  {id:'split-shipment-tracking-readback',title:'Split-shipment tracking readback check',zh:'拆单多包裹运单号回读复核',
   desc:'Compare warehouse parcels with order tracking readback; find missing numbers, different order assignments and repeated rows. No carrier lookup or customer notification.',
   zhDesc:'对照仓库包裹清单与订单运单号回读，找出漏项、订单关联差异和重复行。不查询物流、不通知客户。',
   evidence:['https://github.com/nozzlegear/ShopifySharp/issues/1050','https://github.com/woocommerce/woocommerce/issues/63476'],
   fields:[['expected','Warehouse export (TSV): order, carrier, tracking','order\tcarrier\ttracking\nO7\tUPS\t000245\nO7\tUPS\t000246\nO8\tUPS\t000247','area'],
    ['published','Store readback (TSV): order, carrier, tracking','order\tcarrier\ttracking\nO7\tUPS\t000245\nO7\tUPS\t000245\nO9\tUPS\t000247','area'],
    ['storeLayout','Store tracking cell format','single','text']],
   exampleIgnoreFields:['storeLayout'],
   run(values){
    const {planCount,storeCount,sourceCount,list,notes}=this.review(values);
    const store=list?['Store source rows: '+sourceCount,'Store tracking entries: '+storeCount]:['Store tracking rows: '+storeCount];
    return ['Warehouse parcels: '+planCount,...store,'Findings: '+notes.length,...notes].join('\n');
   },
   reviewCsv(values){
    return ['finding,warehouse_row,store_row,first_store_row',...this.review(values).refs.map(row=>row.join(','))].join('\r\n')+'\r\n';
   },
   review({expected,published,storeLayout='single'}){
    const header='order\tcarrier\ttracking',plan=new Map(),actual=new Map(),notes=[],refs=[];
    if(!['single','semicolon'].includes(storeLayout))bail('Choose a supported store tracking cell format.');
    const list=storeLayout==='semicolon';
    const note=(kind,warehouse,store,first,message)=>{
     notes.push(message);refs.push([kind,warehouse,store,first]);
    };
    const storeInput=handoffRows(published,header,'Store',list?2000:160),warehouseInput=handoffRows(expected,header,'Warehouse');
    const records=(input,name,asList)=>input.flatMap(({cells:[order,carrier,tracking],line})=>{
     if(!order||!carrier||!tracking)bail(name+' line '+line+': fill the order, carrier, and tracking ID.');
     const numbers=asList?tracking.split(';').map(x=>x.replace(/^ +| +$/g,'')):[tracking];
     if(asList&&numbers.some(x=>!x||x.length>160||x!==x.trim()))bail(name+' line '+line+': each semicolon-separated tracking ID must be nonblank and at most 160 characters.');
     return numbers.map(id=>({order,label:carrier+' / '+id,key:JSON.stringify([carrier,id]),line}));
    });
    for(const r of records(warehouseInput,'Warehouse',false)){
     if(plan.has(r.key))bail('Warehouse line '+r.line+': provide one order per carrier and parcel tracking ID.');
     plan.set(r.key,r);
    }
    if(!plan.size)bail('Provide at least one parcel from the warehouse.');
    const rows=records(storeInput,'Store',list);
    if(rows.length>5000)bail('Store: use at most 5,000 tracking entries after splitting the cells.');
    let cellLine=0,cellKeys=new Set();
    for(const r of rows){
     if(cellLine!==r.line){cellLine=r.line;cellKeys=new Set();}
     if(!actual.has(r.key))actual.set(r.key,new Map());
     const owners=actual.get(r.key);
     if(owners.has(r.order))note(cellKeys.has(r.key)?'REPEATED_TRACKING_IN_CELL':'REPEATED_STORE_ROW',plan.get(r.key)?.line,r.line,owners.get(r.order).line,'Store line '+r.line+': repeated '+r.label+' for '+r.order);
     else owners.set(r.order,r);
     cellKeys.add(r.key);
    }
    for(const [key,r] of plan){
     const owners=actual.get(key);
     if(!owners)note('MISSING_IN_STORE',r.line,null,null,r.label+': missing for '+r.order);
     else for(const [found,row] of owners)if(found!==r.order)
      note('DIFFERENT_STORE_ORDER',r.line,row.line,null,'Store line '+row.line+': '+r.label+' expected '+r.order+'; found '+found);
    }
    for(const [key,owners] of actual)if(!plan.has(key))for(const r of owners.values())
     note('NOT_IN_WAREHOUSE',null,r.line,null,'Store line '+r.line+': '+r.label+' not in supplied warehouse export');
    return {planCount:plan.size,storeCount:rows.length,sourceCount:storeInput.length,list,notes,refs};
   },expected:'Warehouse parcels: 3\nStore tracking rows: 3\nFindings: 3\nStore line 3: repeated UPS / 000245 for O7\nUPS / 000246: missing for O7\nStore line 4: UPS / 000247 expected O8; found O9'},
  {id:'parcel-billed-weight-variance-review',title:'Parcel billed-weight variance review',zh:'包裹计费重量账单差异复核',
   desc:'Compare declared or quoted billable weights with final carrier billed weights for an exact list of parcels. Flag differences above a chosen tolerance without guessing carrier rules or charges.',
   zhDesc:'按准确的包裹编号比较原申报或报价计费重量和承运商最终计费重量，标记超过自定容差的条目。不猜测计费规则或金额。',
   evidence:['https://www.ups.com/us/en/support/shipping-support/shipping-costs-rates/avoid-shipping-charge-corrections','https://www.usps.com/business/verify-postage.htm','https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication811e2008.pdf#page=65'],
   fields:[['unit','Expected weights and tolerance unit: kg or lb','kg','text'],['invoiceUnit','Invoice weight unit (optional): kg or lb','','text'],
    ['tolerance','Allowed difference in the expected unit (up to 3 decimals)','0.05','number'],
    ['baseline','Expected billed weights (CSV or TSV): parcel, billable_weight','parcel\tbillable_weight\nP1\t4.50\nP2\t3.00\nP3\t1.25','area'],
    ['invoice','Final invoice readback (CSV or TSV): parcel, billable_weight','parcel\tbillable_weight\nP1\t5.00\nP2\t3.05\nP4\t2.00','area']],
   billedWeightUnitExample:{unit:'kg',invoiceUnit:'lb',tolerance:'0.036',
    baseline:'parcel\tbillable_weight\nP1\t4.500\nP2\t3.130',
    invoice:'parcel\tbillable_weight\nP1\t10\nP2\t7'},
   exampleIgnoreFields:['tolerance'],
   holdFailedFileInputs:true,failedFileLabels:{baseline:'expected weights',invoice:'invoice weights'},
   validateTextFileForField(raw,key){parcelWeights(raw,key==='invoice'?'Invoice':'Expected');},
   normalizeExample(key,value){
    if(!['baseline','invoice'].includes(key))return value;
    try{return JSON.stringify([...parcelWeights(value,'Example')].map(([id,r])=>[id,r.weight.toString()]));}
    catch{return value;}
   },
   review({unit,invoiceUnit:invoiceChoice,tolerance,baseline,invoice}){
    const invoiceUnit=invoiceChoice||unit,scale={kg:100000000n,lb:45359237n};
    if(!Object.hasOwn(scale,unit)||!Object.hasOwn(scale,invoiceUnit))bail('Enter kg or lb for both lists, or reuse the expected unit for the invoice.');
    const limit=weightMilli(tolerance,'Tolerance',true)*scale[unit],out=[],findings=[];
    const abs=x=>x<0n?-x:x;
    function describe(diff){
     const denominator=scale[unit]*1000n;
     const numerator=diff*1000000n;
     const rounded=(2n*numerator+denominator)/(2n*denominator);
     if(!rounded)return '<0.000001';
     const text=rounded.toString().padStart(7,'0').replace(/(\d{6})$/,'.$1').replace(/\.?0+$/,'');
     return (numerator%denominator===0n?'':'≈')+text;
    }
    const before=parcelWeights(baseline,'Expected'),after=parcelWeights(invoice,'Invoice');
    if(!before.size)bail('Provide expected billable weights for at least one parcel.');
    for(const [id,expected] of before){
     const billed=after.get(id);
     if(!billed){
      out.push(id+': missing from the supplied invoice');
      findings.push([expected.line,'','missing_in_invoice']);
     }
     else {
      const delta=billed.weight*scale[invoiceUnit]-expected.weight*scale[unit];
      if(abs(delta)>limit){
       out.push(id+': billed '+describe(abs(delta))+' '+unit+' '+(delta>0n?'above':'below')+' expected');
       findings.push([expected.line,billed.line,delta>0n?'above_tolerance':'below_tolerance']);
      }
     }
    }
    for(const [id,billed] of after)if(!before.has(id)){
     out.push(id+': not in supplied expected list');
     findings.push(['',billed.line,'not_in_expected']);
    }
    return {expectedCount:before.size,invoiceCount:after.size,out,findings};
   },
   run(input){
    const {expectedCount,invoiceCount,out}=this.review(input);
    return ['Expected parcels: '+expectedCount,'Invoice parcels: '+invoiceCount,'Findings: '+out.length,...out].join('\n');
   },
   reviewCsv(input){
    return ['expected_line,invoice_line,issue',...this.review(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';
   },expected:'Expected parcels: 3\nInvoice parcels: 3\nFindings: 3\nP1: billed 0.5 kg above expected\nP3: missing from the supplied invoice\nP4: not in supplied expected list'},
  {id:'stock-import-movement-readback',title:'Stock import movement readback',zh:'库存导入流水回读',
   desc:'Match one import’s intended stock deltas to ledger movements by explicit batch and source-row references. Never infer missing references from similar quantities.',
   zhDesc:'按明确的导入批次和源行引用，把预期库存增减与流水逐行核对。不按相同数量猜测缺失引用。',
   evidence:['https://github.com/open-mercato/open-mercato/issues/10095','https://docs.frappe.io/erpnext/user/manual/en/stock-ledger','https://docs.inventree.org/en/latest/stock/tracking/'],
   fields:[['batch','Exact import batch reference','IMP-27','text'],
    ['plan','Expected TSV: source_row, warehouse, sku, delta','source_row\twarehouse\tsku\tdelta\n01\tEAST\tA1\t10\n02\tEAST\tB2\t-2\n03\tEAST\tC3\t4','area'],
    ['ledger','Ledger TSV: batch, source_row, warehouse, sku, delta','batch\tsource_row\twarehouse\tsku\tdelta\nIMP-27\t01\tEAST\tA1\t10\nIMP-27\t02\tWEST\tB2\t-2\nIMP-27\t03\tEAST\tC3\t4\nIMP-27\t03\tEAST\tC3\t4\n\t\tEAST\tA1\t10','area']],
   stockBatchExample:{batch:'IMP-27',
    plan:'source_row\twarehouse\tsku\tdelta\n01\tEAST\tA1\t10\n02\tEAST\tB2\t-2',
    ledger:'batch\tsource_row\twarehouse\tsku\tdelta\nIMP-27\t01\tEAST\tA1\t10\nIMP-27\t02\tWEST\tB2\t-2\n\t\tEAST\tB2\t-2'},
   run(input){
    const {expectedCount,selected,matched,other,untagged,unkeyed,notes}=this.compare(input);
    return ['Planned source rows: '+expectedCount,'Ledger rows in selected batch: '+selected,'Matched one-to-one: '+matched,'Other-batch rows ignored: '+other,'Blank-batch rows excluded (attribution unknown): '+untagged,'Selected-batch rows without source reference: '+unkeyed,'Findings: '+notes.length,...notes].join('\n');
   },
   reviewCsv(input){
    return ['plan_line,ledger_line,issue',...this.compare(input).positions.map(row=>row.join(','))].join('\r\n')+'\r\n';
   },
   compare({batch,plan,ledger}){
    const key=String(batch??'');
    if(!key||key!==key.trim()||key.length>160||/[\u0000-\u001f\u007f]/.test(key))bail('Provide one nonblank, exact batch reference.');
    const delta=(v,i)=>{
     if(!/^-?\d{1,9}$/.test(v)||BigInt(v)===0n)bail(i+': enter a nonzero whole stock delta.');
     return BigInt(v);
    };
    const expected=new Map(),observed=new Map(),notes=[],positions=[];
    for(const {cells:[ref,wh,sku,d],line} of handoffRows(plan,'source_row\twarehouse\tsku\tdelta','Plan')){
     if(!ref||!wh||!sku||expected.has(ref))bail('Plan line '+line+': use unique nonblank source row references, warehouse and SKU.');
     expected.set(ref,{wh,sku,n:delta(d,'Plan line '+line),line});
    }
    if(!expected.size)bail('Provide at least one planned source row.');
    let untagged=0,other=0,unkeyed=0,matched=0,selected=0;
    for(const {cells:[tag,ref,wh,sku,d],line} of handoffRows(ledger,'batch\tsource_row\twarehouse\tsku\tdelta','Ledger')){
     if(!tag){untagged++;positions.push(['',line,'blank_batch_attribution_unknown']);continue;}
     if(tag!==key){other++;continue;}
     selected++;
     if(!ref){unkeyed++;notes.push('Ledger line '+line+': selected batch, missing source-row reference');positions.push(['',line,'missing_source_reference']);continue;}
     if(!wh||!sku)bail('Ledger line '+line+': use nonblank warehouse and SKU in the selected batch.');
     const row={wh,sku,n:delta(d,'Ledger line '+line),line};
     if(!observed.has(ref))observed.set(ref,[]);
     observed.get(ref).push(row);
    }
    for(const [ref,a] of expected){
     const b=observed.get(ref)??[];
     if(!b.length){notes.push('Plan line '+a.line+': no keyed movement for this source row');positions.push([a.line,'','missing_movement']);continue;}
     if(b.length>1){
      notes.push('Plan line '+a.line+': multiple keyed ledger rows ('+b.map(x=>x.line).join(', ')+'); confirm split, duplicate export or double posting');
      for(const row of b)positions.push([a.line,row.line,'multiple_keyed_movements']);
      continue;
     }
     const x=b[0],why=[];
     if(a.wh!==x.wh){why.push('warehouse differs');positions.push([a.line,x.line,'warehouse_differs']);}
     if(a.sku!==x.sku){why.push('SKU differs');positions.push([a.line,x.line,'sku_differs']);}
     if(a.n!==x.n){why.push('delta expected '+a.n+', found '+x.n);positions.push([a.line,x.line,'delta_differs']);}
     if(why.length)notes.push('Plan line '+a.line+' / ledger line '+x.line+': '+why.join('; '));
     else matched++;
    }
    for(const [ref,rows] of observed)if(!expected.has(ref))for(const row of rows){
     notes.push('Ledger line '+row.line+': source row not in plan');positions.push(['',row.line,'source_not_in_plan']);
    }
    return {expectedCount:expected.size,selected,matched,other,untagged,unkeyed,notes,positions};
   },expected:'Planned source rows: 3\nLedger rows in selected batch: 4\nMatched one-to-one: 1\nOther-batch rows ignored: 0\nBlank-batch rows excluded (attribution unknown): 1\nSelected-batch rows without source reference: 0\nFindings: 2\nPlan line 3 / ledger line 3: warehouse differs\nPlan line 4: multiple keyed ledger rows (4, 5); confirm split, duplicate export or double posting'},
  {id:'lot-receipt-shelf-days-review',title:'Lot shelf-life days at customer receipt',zh:'客户收货日批次剩余效期复核',
   desc:'Compare allocated lot expiry dates against explicit minimum remaining days on expected customer receipt. Unknown expiry or receipt dates stay unverified.',
   zhDesc:'按预计客户收货日和明确的最少剩余天数核对已分配批次；缺少效期或到货日期不算通过。',
   evidence:['https://learn.microsoft.com/en-us/dynamics365/supply-chain/master-planning/planning-optimization/shelf-life#set-a-sellable-days-rule-for-each-customer','https://github.com/MohHamdallah1/wanasah/pull/361'],
   fields:[['src','Allocation TSV: allocation, lot, receipt_date, expiry_date, minimum_days, units','allocation\tlot\treceipt_date\texpiry_date\tminimum_days\tunits\nA1\tL-10\t2026-12-10\t2027-01-09\t30\t20\nA2\tL-09\t2026-12-10\t2027-01-08\t30\t4\nA3\tL-11\t2026-12-11\t\t30\t3','area']],
   run({src}){
    const {checked,passing,below,unknown,belowUnits,unknownUnits,findings,delays,exposed}=shelfReceipt(src);
    const notes=findings.map(r=>'Line '+r.line+': '+(r.missing
     ?'unverified — missing '+r.missing.map(v=>v.replace('_',' ')).join(', ')
     :r.remaining+' days remaining vs '+r.required+' required; short by '+r.shortfall+' day(s)'));
    return ['Allocations checked: '+checked,'Meet the stated minimum: '+passing,'Below minimum: '+below+' ('+belowUnits+' units)','Unverified: '+unknown+' ('+unknownUnits+' units)',...notes,
     '', 'Newly below minimum if receipt slips (independent scenarios):',
     ...delays.map(s=>'+'+s.days+'d: '+s.rows+' allocation'+(s.rows===1?'':'s')+' ('+s.units+' unit'+(s.units===1n?'':'s')+')'),
     ...exposed.slice(0,80),...(exposed.length>80?['First 80 affected lines shown. Totals include all lines.']:[])].join('\n');
   },reviewCsv({src}){
    return [receiptFindingsHeader,...shelfReceipt(src).findings.map(r=>
     [r.line,r.status,r.qty,r.remaining,r.required,r.shortfall,r.missing?.join(';')].join(','))].join('\r\n')+'\r\n';
   },expected:'Allocations checked: 3\nMeet the stated minimum: 1\nBelow minimum: 1 (4 units)\nUnverified: 1 (3 units)\nLine 3: 29 days remaining vs 30 required; short by 1 day(s)\nLine 4: unverified — missing expiry date\n\nNewly below minimum if receipt slips (independent scenarios):\n+1d: 1 allocation (20 units)\n+2d: 1 allocation (20 units)\n+3d: 1 allocation (20 units)\n+7d: 1 allocation (20 units)\nLine 2: 20 units; first short at +1d.'},
  {id:'catalog-product-page-capture-check',title:'Catalog product pagination capture check',zh:'商品分页采集重复 ID 与缺页核对',
   desc:'Check product IDs from numbered catalog pages, such as a WooCommerce export. Find repeats, missing page rows and count mismatches without requesting pages or inferring missing IDs.',
   zhDesc:'用页号与商品 ID 核对分页导出，发现页内或跨页重复、未看到的页和独立商品数差异。不请求页面，也不推断漏掉的是哪个 ID。',
   evidence:['https://github.com/woocommerce/woocommerce/issues/33386','https://github.com/woocommerce/woocommerce/pull/69259','https://github.com/woocommerce/woocommerce/pull/70748'],
   fields:[['src','Capture CSV or TSV: page,product_id',pageCaptureSample,'area'],
    ['last','Expected last nonempty page (starting at 1)','4','number'],['total','Independent distinct product count (optional)','6','number']],
   correctedExample:pageCaptureFixed,validateCsvFile:(_key,raw)=>catalogPageRows(raw),discardPriorOnFile:true,
   appendRestPage:appendCatalogRestPage,
   isFictionalRun:({src})=>pageCaptureSamples.includes(pageCaptureSignature(src)),
   run(input){
    const {rows,pages,distinct,max,expected,findings}=catalogPageAudit(input);
    return ['Captured rows: '+rows+'; expected pages with rows: '+pages+' of '+max+'.',
     'Distinct IDs on expected pages: '+distinct+(expected===null?'; no independent count supplied.':'; independent count: '+expected+'.'),
     'Findings: '+findings.length,
     ...findings.slice(0,80).map(([page,line,otherPage,otherLine,issue])=>
      (page?'Page '+page+(line?', line '+line:'')+': ':'')+pageCaptureMessages[issue]+
      (otherLine?' (page '+otherPage+', line '+otherLine+')':'')+'.'),
     ...(findings.length>80?['First 80 shown; download the CSV for all positions.']:[])].join('\n');
   },
   reviewCsv(input){return ['page,source_line,other_page,other_source_line,issue',...catalogPageAudit(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'Captured rows: 6; expected pages with rows: 3 of 4.\nDistinct IDs on expected pages: 5; independent count: 6.\nFindings: 3\nPage 2, line 4: product also appeared on an earlier captured row of another page (page 1, line 3).\nPage 3: no product rows observed for this expected page.\ndistinct IDs on expected pages below the independent count.'},
  {id:'catalog-capture-product-link-review',title:'Catalog capture CSV product link review',zh:'商品采集 CSV 直达链接交付核对',
   desc:'Review product names, displayed prices and direct links in a capture CSV or tab-separated spreadsheet paste. Compare a second snapshot by exact URL, without website requests.',
   zhDesc:'核对采集 CSV 或从表格复制的制表符文本中的名称、显示价格和直达链接；可按完整 URL 对照第二份快照，不访问网站。',
   fields:[['src','Capture CSV: product_name,price,product_url',captureExample,'area'],['reference','Reference snapshot CSV (optional; same columns)','','area']],
   evidence:['https://www.freelancer.com/api/projects/0.1/projects/40851244/?full_description=true','https://github.com/Mr04Nazmul/Halal-japan/issues/66','https://developers.google.com/search/docs/appearance/structured-data/product-variants'],
   referenceExample:captureReferenceDemo,
   regionalExample:captureRegionalDemo,
   wideExample:captureWideDemo,
   tabExample:captureTabDemo,
   medusaExample:captureMedusaDemo,
   decodeCsvFile(buffer){
    const b=new Uint8Array(buffer),le=b[0]===255&&b[1]===254,be=b[0]===254&&b[1]===255;
    const encoding=le?'utf-16le':be?'utf-16be':'utf-8';
    try{
     const value=new TextDecoder(encoding,{fatal:true}).decode(b);
     if(value.includes('\u0000'))throw Error('NUL in text');
     return value;
    }catch{throw Error('Use UTF-8 or UTF-16 with a byte-order mark for this capture or reference. XLSX is not text.');}
   },
   validateCsvFile:(key,raw)=>captureRows(raw,key==='reference'?'Reference CSV':'Product CSV'),
   holdFailedFileInputs:true,
   clearExamplePeersOnCsv:true,
   isFictionalField:captureFictionalField,
   clearExamplePeersWhen:(key,raw)=>Boolean(captureExampleText(raw))&&!captureFictionalField(key,raw),
   isFictionalRun:({src,reference})=>captureFictionalField('src',src)||captureFictionalField('reference',reference),
   run({src,reference}){
    const {capture:r,ref,cmp}=captureReport({src,reference});
    const head='Product rows: '+r.rows+' · Distinct usable link strings: '+r.distinct+' · Repeated link groups: '+r.repeated;
    if(ref){
     const structural=(label,rows)=>rows.map(([line,first,issue])=>label+' line '+line+(first?' (group starts at '+first+')':'')+': '+captureIssues[issue]+'.');
     const notes=[...cmp.findings.map(([left,right,issue])=>{
      const group=issue==='reference_pair_ambiguous'?cmp.ambiguousGroups.get(left):null;
      const positions=group?captureGroupLines('Capture',group.capture,12)+'; '+captureGroupLines('reference',group.reference,12):
       [left?'Capture line '+left:'',right?'reference line '+right:''].filter(Boolean).join(' / ');
      return positions+': '+captureIssues[issue]+'.';
     }),
      ...structural('Capture',r.findings),...structural('Reference',ref.findings)];
     const same=sameCaptureRows(r.comparedCells,ref.comparedCells);
     return [head,'Reference rows: '+ref.rows+' · Distinct usable link strings: '+ref.distinct,
      'Scope: two saved snapshots, paired by exact URL. No live page was checked.',
      ...(same?['Same compared rows on both sides, including repeats. Confirm the reference was captured independently before signing off. This comparison does not verify sources.']:[]),
      'Distinct usable links only in capture: '+cmp.captureOnly+' · Only in reference: '+cmp.referenceOnly,
      'One-to-one pairs with both fields present: '+cmp.checked+' · Exact name and price matches: '+cmp.equal,
      'Repeated links not paired: '+cmp.ambiguous+' · Unique pairs with missing fields: '+cmp.incomplete,
      ...(!cmp.checked?['No complete one-to-one pair: no full name-and-price agreement was established. Recheck the saved scope and exact links before sign-off.']:[]),
      'Findings: '+notes.length,...notes.slice(0,80),
      ...(notes.length>80?['First 80 shown; download findings CSV for all positions.']:[])].join('\n');
    }
    return [head,'Scope: capture only. No reference comparison or live-page check was run.',
     'Findings: '+r.findings.length,
     ...r.findings.slice(0,80).map(([line,first,issue])=>'Line '+line+(first?' (group starts at '+first+')':'')+': '+captureIssues[issue]+'.'),
     ...(r.findings.length>80?['First 80 shown; download findings CSV for all positions.']:[])].join('\n');
   },
   reviewCsv({src,reference}){
    const {capture,ref,rows}=captureReport({src,reference});
    if(!ref)return ['source_line,group_first_line,issue',...capture.findings.map(x=>x.join(','))].join('\r\n')+'\r\n';
    return ['capture_line,reference_line,capture_group_first_line,reference_group_first_line,issue',...rows.map(x=>x.join(','))].join('\r\n')+'\r\n';
   },
   findingPositionLists(input){
    const {capture,ref,cmp,rows}=captureReport(input),positions=new Map();
    let preview;
    for(const [index,[left,right]] of rows.entries()){
     if(index===80)preview=[...positions.values()];
     if(left)positions.set('src:'+left,{key:'src',start:left,end:capture.ends.get(left)});
     if(right)positions.set('reference:'+right,{key:'reference',start:right,end:ref.ends.get(right)});
    }
    const issues=new Set(rows.map(row=>row[4]));
    const actions=[
     ['variant',['same_url_same_fields','same_url_different_fields','reference_pair_ambiguous']],
     ['values',['name_differs','price_differs','blank_name','blank_price']],
     ['coverage',['not_in_reference','not_in_capture','blank_url','invalid_url']]
    ].filter(([,codes])=>codes.some(code=>issues.has(code))).map(([name])=>name);
    return {preview:preview||[...positions.values()],all:positions,hasOverflow:preview!==undefined,actions,
     followup:captureFollowup(rows,cmp,this.isFictionalRun(input))};
   },
   findingPositions(input){
    return this.findingPositionLists(input).preview;
   },
   expected:'Product rows: 4 · Distinct usable link strings: 2 · Repeated link groups: 1\nScope: capture only. No reference comparison or live-page check was run.\nFindings: 4\nLine 3 (group starts at 3): same exact URL but captured names or prices differ; check scope before combining.\nLine 4 (group starts at 3): same exact URL but captured names or prices differ; check scope before combining.\nLine 5: displayed price is blank.\nLine 5: use a complete HTTP or HTTPS URL without credentials, spaces or backslashes.'},
  {id:'shopify-product-csv-blank-overwrite-review',title:'Shopify Product CSV: blank overwrite review',zh:'Shopify 商品 CSV 覆盖导入：空值清除核对',
   desc:'Find nonempty Vendor, Tags or SEO fields that a draft CSV leaves blank. Separate blank values from omitted columns and product continuations.',
   zhDesc:'按商品 handle 比较原导出与导入草稿，定位可能清空的供应商、标签和 SEO 字段，区分缺列与空值。',
   fields:[['before','Before: Shopify Product CSV export',overwriteDemo.before,'area'],['draft','Draft: Product CSV to import',overwriteDemo.draft,'area']],
   evidence:['https://help.shopify.com/en/manual/products/import-export/using-csv#overwriting-csv-file','https://help.shopify.com/en/manual/products/import-export/import-products?lang=en','https://community.shopify.com/t/how-do-you-update-just-the-information-in-one-column-of-your-product-data/586838'],
   validateCsvFile:overwriteRows,
   isFictionalRun:input=>Object.entries(overwriteDemo).some(([key,value])=>overwriteNorm(input[key])===value),
   run:input=>overwriteCompare(input).text,
   reviewCsv:input=>['before_line,draft_line,field,issue_code',...overwriteCompare(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n',
   expected:'Matched products: 2; draft handles not seen before: 1; ambiguous products skipped: 0.\nNonempty fields with a blank in draft: 2; whitespace-only in draft: 1; draft column omitted: 2; supplied fields without baseline column: 2.\nBefore line 2 / draft line 2: Vendor — BLANK_OVERWRITE_RISK.\nBefore line 2 / draft line 2: SEO Title — NO_BASELINE_COLUMN.\nBefore line 4 / draft line 4: Vendor — WHITESPACE_ONLY; confirm intent.\nBefore line 4 / draft line 4: SEO Title — NO_BASELINE_COLUMN.\nBefore line 4 / draft line 4: SEO Description — BLANK_OVERWRITE_RISK.\nDraft line 6: HANDLE_NOT_SEEN_BEFORE.\nModels the selected fields only when an import overwrites matching handles. Omitted columns and empty cells differ. No product was imported.'},
  {id:'shopify-product-csv-variant-target-review',title:'Shopify Product CSV: variant target preflight',zh:'Shopify 商品 CSV 导入前变体目标核对',
   desc:'Compare the draft option names and values with an original Product CSV. Find incomplete options, unmatched combinations and repeated variant targets before a partial update.',
   zhDesc:'将批量更新草稿的选项名称和值与原 Shopify 商品 CSV 比对，识别缺选项、找不到的组合和重复目标。',
   evidence:['https://help.shopify.com/en/manual/products/import-export/using-csv','https://community.shopify.com/t/how-do-you-update-just-the-information-in-one-column-of-your-product-data/586838'],
   fields:[['before','Before: original Shopify Product CSV',variantTargetDemo.before,'area'],['draft','Draft: Shopify Product CSV to update',variantTargetDemo.draft,'area']],
   validateCsvFile:variantTargetRows,
   quickDemos:variantControls,
   isFictionalRun:input=>[variantTargetDemo,...Object.values(variantControls)].some(demo=>
    Object.entries(demo).some(([key,value])=>overwriteNorm(input[key])===value)),
   run:input=>variantTargetCompare(input).text,
   reviewCsv:input=>['draft_line,unique_before_line,issue_code',...variantTargetCompare(input).issues.map(row=>row.join(','))].join('\r\n')+'\r\n',
   expected:'Draft rows: 6; exact existing targets: 1; review: 5; no option or supported variant values supplied: 0.\nDraft line 2: DUPLICATE_DRAFT_TARGET.\nDraft line 3: INCOMPLETE_OPTION_PAIRS.\nDraft line 4: OPTION_COMBINATION_NOT_SEEN_BEFORE.\nDraft line 5: DUPLICATE_DRAFT_TARGET.\nDraft line 7: HANDLE_NOT_SEEN_BEFORE.\nCompares literal option names and values under the same handle; it does not validate import acceptance, price, or inventory. No CSV was imported.'},
  {id:'shopify-product-visibility-readback',title:'Shopify Product CSV status and online-store flag check',zh:'Shopify 商品状态与网店发布标记核对',
   desc:'Compare approved product status and online-store flags against a Shopify Product CSV by exact handle. Flag blank fields, missing titled rows, and conflicting continuations. No store access or storefront check.',
   zhDesc:'按商品 handle 对照批准清单与 Shopify 商品 CSV 的状态、网店发布标记。识别空值、缺少商品主行和冲突续行，不连接店铺或验证实际可见性。',
   fields:[['plan','Approved CSV: handle,status,published',visibilityDemo.plan,'area'],['observed','Shopify Product CSV with Title, Status and online-store flag',visibilityDemo.observed,'area']],
   evidence:['https://help.shopify.com/en/manual/products/import-export/using-csv.md','https://github.com/DemonazGH/csv-change-guard/pull/2','https://www.freelancer.com/api/projects/0.1/projects/40850874/?full_description=true'],
   validateCsvFile:(key,raw)=>visibilityRows(raw,key==='plan'),
   planDraftCsv:visibilityPlanDraft,
   examplePeerNotice:'The other fictional input was cleared. Provide an independent approved plan and the corresponding product export.',
   normalizeExample:(_key,value)=>String(value).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd(),
   isFictionalRun(input){return Object.keys(visibilityDemo).some(key=>this.normalizeExample(key,input[key])===visibilityDemo[key]);},
   clearExamplePeersOnCsv:true,preserveEditedExamplePeers:true,
   clearExamplePeersWhen(key,raw){
    return this.normalizeExample(key,raw)!==visibilityDemo[key]&&visibilityRows(raw,key==='plan').length>0;
   },
   run(input){
    const r=visibilityReadback(input);
    return ['Plan rows: '+r.total+' · Fully matched: '+r.matched+' · Plan rows to review: '+(r.total-r.matched),
     'Export handles outside plan: '+r.outside,
     ...r.issues.slice(0,80).map(([a,b,issue])=>[a?'Plan line '+a:'',b?'Export line '+b:''].filter(Boolean).join(' / ')+': '+visibilityIssues[issue]+'.'),
     ...(r.issues.length>80?['First 80 findings shown; download the position report for the rest.']:[])].join('\n');
   },
   reviewCsv(input){return ['plan_line,export_line,issue',...visibilityReadback(input).issues.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'Plan rows: 3 · Fully matched: 1 · Plan rows to review: 2\nExport handles outside plan: 0\nPlan line 2 / Export line 2: export status differs from the approved status.\nPlan line 2 / Export line 2: online-store flag differs from the approved flag.\nPlan line 4 / Export line 5: online-store flag is blank; no default inferred.'},
  {id:'shopify-requires-shipping-readback',title:'Shopify Requires shipping CSV comparison',zh:'Shopify 实物与数字商品运送标记核对',
   desc:'Compare your approved physical or digital SKU list with an exported Shopify Product CSV. Detect wrong, missing or ambiguous Requires shipping flags without uploading either file. Does not test checkout, shipping profiles, rates or digital delivery.',
   zhDesc:'把批准的实物或数字商品 SKU 与 Shopify 商品导出 CSV 对照，找出运送标记错配、缺失或歧义。不上传文件，不验证结账、配送档案、运费或数字交付。',
   fields:[['plan','Approved CSV: sku,kind or sku,requires_shipping',shippingDemo.plan,'area'],['observed','Shopify Product CSV with SKU and Requires shipping',shippingDemo.observed,'area']],
   evidence:['https://help.shopify.com/en/manual/products/import-export/using-csv.md','https://github.com/cardshellz/Echelon/pull/1323','https://github.com/shopifypartners/product-csvs/tree/045fb432d85dc59d558717208399176d62bf106d'],
   validateCsvFile:(key,raw)=>shippingRows(raw,key==='plan'),
   quickDemos:shippingCases,
   isFictionalField(key,raw){
    return [shippingDemo,...Object.values(shippingCases)].some(sample=>this.normalizeExample(key,raw)===this.normalizeExample(key,sample[key]));
   },
   isFictionalRun(input){
    return Object.values(shippingCases).some(sample=>['plan','observed'].every(key=>this.normalizeExample(key,input[key])===this.normalizeExample(key,sample[key])));
   },
   clearExamplePeersOnCsv:true,preserveEditedExamplePeers:true,
   normalizeExample:(key,raw)=>String(raw).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd(),
   clearExamplePeersWhen(key,raw){
    if(this.isFictionalField(key,raw))return false;
    return shippingRows(raw,key==='plan').records.length>0;
   },
   run(input){
    const {total,matched,ignored,gallery,notes,coverage,duplicateDetails}=shippingReadback(input);
    return ['Planned rows: '+total+' · Exact flag matches: '+matched+' · Planned rows to review: '+(total-matched),
     'Export rows outside plan: '+ignored+' · Image-only rows skipped: '+gallery,
     ...(coverage?[coverage]:[]),
     ...notes.slice(0,80).map(([a,b,code])=>{
      const label=[a?'Plan line '+a:'',b?'Export line '+b:''].filter(Boolean).join(' / ')+': '+shippingIssues[code]+'.';
      const detail=duplicateDetails.get(a);
      if(!detail)return label;
      const {lines,state}=detail;
      return label+' Export lines '+lines.slice(0,12).join(', ')+(lines.length>12?' (first 12 of '+lines.length+'; CSV includes all)':'')+'; '+state+'.';
     }),
     ...(notes.length>80?['First 80 findings shown; download the CSV for all findings.']:[])].join('\n');
   },
   reviewCsv(input){
    const {notes,duplicateDetails}=shippingReadback(input);
    return ['plan_line,export_line,issue',...notes.flatMap(([a,b,code])=>{
     const detail=duplicateDetails.get(a);
     return (detail?detail.lines:[b]).map(line=>[a,line,code].join(','));
    })].join('\r\n')+'\r\n';},
   expected:'Planned rows: 3 · Exact flag matches: 1 · Planned rows to review: 2\nExport rows outside plan: 0 · Image-only rows skipped: 0\nPlan line 2 / Export line 2: explicit flag does not match the approved plan.\nPlan line 4 / Export line 4: shipping flag is blank; no default inferred.'},
  {id:'shopify-variant-image-readback',title:'Shopify variant image CSV comparison',zh:'Shopify 变体配图 CSV 对照',
   desc:'Open Shopify Product CSVs or prepared TSVs to find missing or changed variant image assignments. No uploads, image requests or guesses from gallery order.',
   zhDesc:'本地打开 Shopify 商品 CSV 或已整理的 TSV，核对变体配图是否缺失或被替换。不上传、不请求图片、不按图库顺序推断。',
   evidence:['https://help.shopify.com/en/manual/products/import-export/using-csv#variant-image','https://community.shopify.com/t/285604','https://community.shopify.com/t/255955'],
   fields:[['plan','Approved product CSV or prepared TSV',imageDemo.plan,'area'],['observed','Store readback CSV or prepared TSV',imageDemo.observed,'area']],
   variantCsvDemo,
   validateCsvFile:(key,raw)=>imageSnapshot(raw,key==='plan'?'Approved':'Readback'),
   normalizeExample(key,raw){
    const text=String(raw).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd();
    try{
     const {map,unavailable}=imageSnapshot(raw,'Input'),examples=imageSnapshot(imageDemo[key],'Example').map;
     if(!unavailable.length&&map.size===examples.size&&[...map].every(([id,row])=>examples.get(id)?.image===row.image))
      return imageDemo[key].trimEnd();
    }catch{}
    return text;
   },
   run(input){
    const {a,b,matched,notes}=imageCompare(input);
    const messages={unusable_identity:'missing product handle or SKU; not compared',not_in_readback:'no variant with these keys in the readback',
     not_in_approval:'variant not in approval scope',missing_assignment:'approved image assignment is missing',
     unexpected_assignment:'unexpected variant-specific image',image_differs:'variant image URL differs'};
    return ['Approved variants: '+a.map.size,'Readback variants: '+b.map.size,'Exact assignment matches: '+matched,'Findings: '+notes.length,
     ...(a.native||b.native?['Gallery-only CSV records skipped: '+a.galleryOnly+' approved, '+b.galleryOnly+' readback.']:[]),
     ...notes.slice(0,100).map(([x,y,code])=>[x?'Approved line '+x:'',y?(x?'readback':'Readback')+' line '+y:''].filter(Boolean).join(' / ')+': '+messages[code]),
     ...(notes.length>100?['First 100 findings shown; download the CSV for the full list.']:[])].join('\n');
   },
   reviewCsv(input){return ['approved_line,readback_line,issue',...imageCompare(input).notes.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   expected:'Approved variants: 3\nReadback variants: 3\nExact assignment matches: 1\nFindings: 2\nApproved line 2 / readback line 2: variant image URL differs\nApproved line 3 / readback line 3: approved image assignment is missing'},
  {id:'shopify-market-publication-capture-review',title:'Shopify Markets published or staged capture review',zh:'Shopify Markets 商品已发布或待发布回读',
   desc:'Read one saved Admin GraphQL response for an exact product and Market publication. Distinguish a published V2 record, a staged record and no evidence on this page.',
   zhDesc:'读取一份本地 Admin GraphQL 回执，按商品及 Markets 发布 ID 区分已发布、待发布与本页未核实。',
   evidence:['https://shopify.dev/docs/api/admin-graphql/latest/objects/ResourcePublicationV2','https://shopify.dev/docs/api/admin-graphql/latest/objects/ResourcePublication','https://shopify.dev/docs/api/admin-graphql/latest/objects/MarketCatalog','https://shopify.dev/docs/api/admin-graphql/latest/objects/Product'],
   fields:[['response','Saved Admin GraphQL response JSON',marketPublicationCapture,'area'],
    ['product','Expected product GID from your request',marketProductDemo,'text'],
    ['publication','Expected Market catalog publication GID',marketPublicationDemo,'text']],
   validateJsonFile(_key,raw){readMarketPublications(raw);},
   isFictionalField:marketFixtureField,
   normalizeRawExample:(key,raw)=>normalizeJsonSample(['response'],key,raw),
   isFictionalRun:({response})=>marketFixtureField('response',response),
   clearExamplePeersWhen:(key,raw)=>key==='response'&&Boolean(String(raw??'').trim())&&!marketFixtureField(key,raw),
   run(input){
    const {status,state,partial}=marketPublicationReadback(input);
    const wording={
     not_observed_unverified:'not observed in this response page; unverified.',
     published_in_saved_record:'published in the saved V2 record.',
     staged_date_present:'staged, with a publish date; not published in the saved V2 record.',
     staged_date_not_supplied:'staged, no publish date supplied; not published in the saved V2 record.',
    };
    return ['Product status in capture: '+status,'Target Market publication: '+wording[state],
     partial?'This is a partial page; check the other pages before deciding coverage.':'No adjacent pages reported; this does not verify request scope.',
     'Saved evidence only. Does not prove current storefront visibility, market eligibility or checkout.'].join('\n');
   },
   reviewCsv(input){
    const {status,state,partial}=marketPublicationReadback(input);
    const pageScope=partial?'adjacent_pages_reported':'no_adjacent_pages_reported';
    return 'product_status_in_capture,market_publication_state_in_capture,page_scope,storefront_check\r\n'
     +[status,state,pageScope,'not_checked'].join(',')+'\r\n';
   },expected:'Product status in capture: ACTIVE\nTarget Market publication: staged, with a publish date; not published in the saved V2 record.\nNo adjacent pages reported; this does not verify request scope.\nSaved evidence only. Does not prove current storefront visibility, market eligibility or checkout.'},
  {id:'shopify-catalog-csv-to-fixed-price-tsv',title:'Shopify catalog CSV to fixed-price TSV',zh:'Shopify 市场目录 CSV 转固定价 TSV',
   desc:'Prepare one native Shopify Markets catalog CSV for fixed-price comparison. Supply the verified currency separately; preserve SKU text, blank prices and zero.',
   zhDesc:'将单个 Shopify Markets 目录的原生 CSV 转成核对用 TSV。手动确认币种，保留 SKU 前导零、空白价格和零价。',
   evidence:['https://help.shopify.com/en/manual/markets/pricing/price-adjustments','https://github.com/estuary/connectors/pull/5834'],
   fields:[['csv','Native Shopify Markets catalog CSV',nativeCatalogExample,'area'],
    ['currency','Currency shown in this catalog’s settings','CAD','text']],
   validateCsvFile(_key,raw){nativeCatalogScope(raw);},
   normalizeExample:(_key,raw)=>normalizeFixedSample(raw),
   resetDependentFields:{csv:['currency']},
   resetDependentMessage:'Confirm the currency for this catalog again.',
   isFictionalRun({csv}){return normalizeFixedSample(csv)===nativeCatalogExample;},
   run(input){return prepareCatalog(input).text;},
   fileExportFormat:'tsv',
   fileExport(input){return prepareCatalog(input).tsv;},
   expected:'Prepared TSV rows: 3\nCurrency from your input: CAD\nRows with no explicit prices: 1\nRows with compare-at but no fixed price: 0\nPublished is not used. This is not a Shopify import or a checkout price check.'},
  {id:'shopify-catalog-fixed-price-readback',title:'Shopify catalog fixed-price readback',zh:'Shopify 市场目录固定价回读',
   desc:'Compare approved and exported fixed prices and fixed compare-at prices by catalog, product and variant. No exchange rates or customer-facing price checks.',
   zhDesc:'按目录、商品、变体核对固定价和固定划线价。不换汇，不检查实际买家结账价。',
   evidence:['https://help.shopify.com/en/manual/international/pricing/product-prices-by-country','https://community.shopify.com/t/355375','https://github.com/estuary/connectors/pull/5834'],
   fields:[['plan','Approved TSV: catalog, product_key, variant_key, currency, fixed_price, compare_at',fixedCatalogPlan,'area'],
    ['observed','Catalog readback TSV with the same columns',fixedCatalogObserved,'area']],
   validateTsvFile(key,raw){catalogPriceRows(raw,key==='plan'?'Approved':'Readback');},
   normalizeExample:(_key,raw)=>normalizeFixedSample(raw),
   clearExamplePeersWhen(key,raw){return normalizeFixedSample(raw)!==(key==='plan'?fixedCatalogPlan:fixedCatalogObserved);},
   isFictionalRun({plan,observed}){return normalizeFixedSample(plan)===fixedCatalogPlan||normalizeFixedSample(observed)===fixedCatalogObserved||[plan,observed].some(isMappedCatalogFixture);},
   reviewCsv(input){return ['approved_line,readback_line,issue',...catalogPriceCompare(input).findings.map(row=>row.join(','))].join('\r\n')+'\r\n';},
   run(input){
    const {a,b,matched,notes}=catalogPriceCompare(input);
    return ['Approved price rows: '+a.size,'Readback price rows: '+b.size,'Exact price matches: '+matched,'Findings: '+notes.length,...notes].join('\n');
   },expected:'Approved price rows: 3\nReadback price rows: 3\nExact price matches: 0\nFindings: 3\nApproved line 2 / readback line 2: compare-at: expected 29.00, found blank\nApproved line 3 / readback line 3: fixed price: expected 19.95, found 20.95\nApproved line 4 / readback line 4: currency differs (EUR vs GBP); amounts not compared'},
  {id:'packaging-label-listing-log-review',title:'Packaging label vs listing review log',zh:'包装标签与商品页校对日志核对',
   desc:'Open the local SKU-by-field worksheet. Keep unreadable or absent label evidence separate from actual edits, and check that recorded decisions agree with the transcribed text.',
   zhDesc:'本地打开按 SKU 和字段记录的包装校对表，分开标记图片不可读、标签未载明与可编辑事项，并复核人工结论是否符合已录文字。',
   evidence:['https://www.freelancer.com/api/projects/0.1/projects/40852452/?full_description=true','https://github.com/openfoodfacts/openfoodfacts-server/issues/4501','https://github.com/openfoodfacts/openfoodfacts-server/issues/2037'],
   fields:[['source','Local packaging label worksheet CSV',packagingExample,'area']],
   quickDemos:packagingDemos,
   isFictionalRun({source}){return Object.values(packagingDemos).some(d=>packagingNorm(source)===d.source);},
   validateCsvFile(_key,text){packagingReview(text);},holdFailedFileInputs:true,discardPriorOnFile:true,normalizeExample:(_key,raw)=>packagingNorm(raw),
   run({source}){
    const {total,counts:c,findings,flagged,hints}=packagingReview(source);
    return ['Worksheet rows: '+total+'. Recorded MATCH: '+c.MATCH+'; EDIT: '+c.EDIT+'; holds: '+(c.HOLD_UNREADABLE+c.HOLD_NO_LABEL_VALUE)+'.',
     'Rows to review: '+flagged+'; findings: '+findings.length+'.',
     ...findings.slice(0,80).map(([n,p,code])=>'Line '+n+': '+packagingLabels[code]+(p?' (first at line '+p+')':'')+'.'+
      (code==='match_values_differ'||code==='edit_proposal_not_label'?hints.get(n):'')),
     ...(findings.length>80?['First 80 findings shown. The CSV includes every finding.']:[]),
     'Checks worksheet decisions only. No photos, compliance, variant identity, or live listings were verified.'].join('\n');
   },
   reviewCsv({source}){return 'line,first_line,issue\r\n'+packagingReview(source).findings.map(r=>r.join(',')+'\r\n').join('');},
   expected:'Worksheet rows: 5. Recorded MATCH: 1; EDIT: 2; holds: 2.\nRows to review: 2; findings: 2.\nLine 3: unreadable evidence; request a clearer photo.\nLine 4: field not established by the label; verify another source.\nChecks worksheet decisions only. No photos, compliance, variant identity, or live listings were verified.'},
  {id:'amazon-listings-feed-issue-readback',title:'Amazon listings feed issue readback by SKU',zh:'Amazon 刊登 Feed 问题按 SKU 回读',
   desc:'Match v2 JSON listings processing issues to the original message IDs and SKUs. Separate feed-wide issues, and do not infer individual acceptance or live listing status.',
   zhDesc:'将 v2 JSON 刊登处理问题与原消息编号和 SKU 对照，区分整批问题，不推断单条已受理或商品已上线。',
   evidence:['https://github.com/amzn/selling-partner-api-models/blob/main/schemas/feeds/listings-feed-processing-report-schema-v2.json','https://github.com/amzn/selling-partner-api-models/issues/4815','https://github.com/amzn/selling-partner-api-models/issues/4801'],
   fields:[['feed','Feed ID from submission receipt (not a document ID)','90001','text'],
    ['submission','Original JSON_LISTINGS_FEED body (v2.0)','{"header":{"sellerId":"DEMO","version":"2.0"},"messages":[{"messageId":1,"sku":"PARENT","operationType":"DELETE"},{"messageId":2,"sku":"CHILD","operationType":"DELETE"}]}','area'],
    ['report','Downloaded processing report JSON (v2.0)','{"header":{"sellerId":"DEMO","version":"2.0","feedId":"90001"},"issues":[{"messageId":2,"severity":"ERROR","code":"BAD_REQUEST","message":"Invalid payload."},{"severity":"WARNING","message":"Feed warning."}],"summary":{"errors":1,"warnings":1,"messagesProcessed":2,"messagesAccepted":1,"messagesInvalid":1}}','area']],
   normalizeRawExample:(key,input)=>normalizeJsonSample(['submission','report'],key,input),
   run(input){return amazonIssues(input).text;},
   reviewCsv(input){return amazonIssues(input).csv;},
   isFictionalRun({feed,submission,report}){
    if(String(feed).trim()!=='F1')return false;
    const norm=x=>normalizeJsonSample(['sample'],'sample',x);
    return norm(submission)===norm(amazonExampleSubmission)&&amazonExampleReports.includes(norm(report));
   },expected:'Submitted messages in supplied file: 2\nReported processed / accepted / invalid: 2 / 1 / 1\nReported errors / warnings: 1 / 1\nSubmitted messages linked to issues: 1\nFeed-level / unattributed issues: 1 / 0\nSilence is not a per-message acceptance or publication verdict.\nIssue 1 ERROR [BAD_REQUEST]: message 2, SKU "CHILD"\nIssue 2 WARNING: feed-level (no message ID)'},
  {id:'ebay-required-aspects-presence-check',title:'eBay required item specifics presence check',zh:'eBay 必填商品属性漏填复核',
   desc:'Check listing rows for the aspect names explicitly required in one supplied eBay Taxonomy category response. Does not validate chosen values, variations or publication.',
   zhDesc:'依据一份 eBay 类目响应中明确必填的名称查漏。不判断所填值、变体结构或能否刊登。',
   evidence:['https://developer.ebay.com/api-docs/commerce/taxonomy/openapi/3/commerce_taxonomy_v1_oas3.json','https://github.com/chrisbachmaxwell/product-pipeline/pull/237'],
   fields:[['taxonomy','Taxonomy API getItemAspectsForCategory JSON from the exact target marketplace and leaf category','{"aspects":[{"localizedAspectName":"Brand","aspectConstraint":{"aspectRequired":true}},{"localizedAspectName":"Type","aspectConstraint":{"aspectRequired":true}},{"localizedAspectName":"Colour","aspectConstraint":{"aspectRequired":false}}]}','area'],
    ['items','Listing TSV: listing_key, aspect, value (one item-level aspect per row)','listing_key\taspect\tvalue\nA-01\tBrand\tDemo Works\nA-01\tType\t\nA-02\tBrand\tDemo Works\nA-02\tType\tDesk lamp','area']],
   normalizeRawExample:(key,input)=>normalizeJsonSample(['taxonomy'],key,input),
   run({taxonomy,items}){
    const raw=String(taxonomy??'').replace(/^\uFEFF/,'');
    if(!raw||raw.length>160000)bail('Supply Taxonomy JSON up to 160,000 characters.');
    let d;
    try{d=JSON.parse(raw);}catch{bail('Paste valid Taxonomy JSON.');}
    if(!Array.isArray(d?.aspects)||!d.aspects.length||d.aspects.length>500)bail('Supply a category response with 1 to 500 aspects.');
    const names=new Set(),required=[];
    let unknown=0;
    for(const a of d.aspects){
     const n=a?.localizedAspectName,c=a?.aspectConstraint?.aspectRequired;
     if(typeof n!=='string'||!n||n!==n.trim()||n.length>160||/[\u0000-\u001f\u007f]/.test(n)||names.has(n)||c!==undefined&&typeof c!=='boolean')bail('Use unique localized names and a boolean aspectRequired flag when present.');
     names.add(n);if(c)required.push(n);else if(c===undefined)unknown++;
    }
    if(required.length>100)bail('This presence check supports at most 100 required aspects.');
    const index=new Map();
    for(const {cells:[key,aspect,value],line} of handoffRows(items,'listing_key\taspect\tvalue','Listing',2048)){
     if(!key||!aspect&&value)bail('Listing line '+line+': give a listing key and an aspect name for any value.');
     if(!index.has(key))index.set(key,{seen:new Map(),declaredEmpty:false,line});
     const entry=index.get(key);
     if(entry.declaredEmpty||!aspect&&entry.seen.size||entry.seen.has(aspect))bail('Listing line '+line+': use one row per listing/aspect, or one blank aspect row for a listing with no supplied aspects.');
     if(!aspect)entry.declaredEmpty=true;
     else entry.seen.set(aspect,Boolean(value));
    }
    if(!index.size||index.size>250)bail('Supply 1 to 250 listing keys for this category.');
    const notes=[];
    for(const row of index.values()){
     const absent=required.filter(n=>!row.seen.get(n));
     if(absent.length)notes.push('Listing beginning on line '+row.line+': missing or blank '+absent.map(n=>JSON.stringify(n)).join(', '));
    }
    return ['Listings supplied: '+index.size,'Explicitly required aspects in snapshot: '+required.length,
     'Listings with missing required values: '+notes.length,
     ...(unknown?['Aspects without a requirement flag (not evaluated): '+unknown]:[]),
     ...(required.length?[]:['No aspects are marked required in the supplied snapshot. This is not a publication check.']),...notes].join('\n');
   },expected:'Listings supplied: 2\nExplicitly required aspects in snapshot: 2\nListings with missing required values: 1\nListing beginning on line 2: missing or blank "Type"'},
  {id:'pcb-bom-placement-designator-check',title:'PCB BOM and placement designator handoff',zh:'PCB BOM 与贴装位号交接复核',
   desc:'Compare a BOM intent TSV with a native KiCad placement CSV, ASCII POS or a reference TSV. Check fitted, DNP and duplicate references without editing the files.',
   zhDesc:'比对装配意图 TSV 与 KiCad 原生贴装 CSV、ASCII POS 或位号 TSV，核查应装、不装和重复位号，不修改文件。',
   evidence:['https://jlcpcb.com/help/article/bill-of-materials-for-pcb-assembly','https://docs.kicad.org/9.0/en/pcbnew/pcbnew.html#component_placement_files','https://github.com/KiCad/kicad-source-mirror/blob/9.0.0/pcbnew/exporters/place_file_exporter.cpp','https://github.com/FindMyCat/hardware-files/issues/8','https://github.com/nikki-uwu/Meower/issues/7'],
   dnpReviewNote:'A DNP reference in the placement file may be intentional. Confirm the export setting and the assembler’s instructions for this build before changing either file.',
   fields:[['bom','KiCad BOM CSV or designators, intent TSV (comma lists with FIT or DNP)','designators\tintent\nR1,R2\tFIT\nC1\tDNP\nU1\tFIT','area'],
    ['placement','JLCPCB CPL CSV, KiCad CSV or ASCII POS, or normalized designator TSV','designator\nR1\nR2\nC1\nTP1','area'],
    ['second','Paste second placement CSV or POS (optional)','','area']],
   holdFailedFileInputs:true,failedFileLabels:{bom:'BOM',placement:'placement',second:'second placement'},
   kicadBomFixture(){
    return ['"Refs","Value","Footprint","Qty","DNP"',...['R1','R2','C1','U1'].map(id=>
     '"'+id+'","Fictional, only","Demo_Footprint","1","'+(id==='C1'?'DNP':'')+'"')].join('\n')+'\n';
   },
   kicadGroupedFixture(){
    return 'Refs,Value,Footprint,Qty,DNP\n"R1, R2, R3",Demo,Demo_Footprint,3,\n"C1,C2",Demo,Demo_Footprint,2,DNP\n';
   },
   kicadMembershipFixture(){
    return placementCsvHeader+'\n'+this.fields[1][2].split('\n').slice(1)
      .map(id=>'"'+id+'","Fictional, only","Demo_Footprint",10,20,0,top').join('\n');
   },
   kicadPosFixture(){
    return ['### Footprint positions - created on 2026-12-10T00:00:00 ###','### Printed by KiCad version 9.0.0',
     '## Unit = mm, Angle = deg.','## Side : All','# Ref  Val   Package  PosX     PosY     Rot     Side',
     ...this.fields[1][2].split('\n').slice(1).map(id=>id+'     Demo  Fiction  10.0000  20.0000  0.0000  top'),'## End'].join('\n');
   },
   validateCsvFile(key,raw){
    if(key==='bom'){kicadBomRows(raw);return;}
    if(key!=='placement'&&key!=='second')bail('Choose a BOM or placement CSV.');
    const {rows}=placementDesignators(raw,true);
    for(const {id,line} of rows)
     if(!/^[A-Za-z0-9][A-Za-z0-9_.+-]{0,63}$/.test(id))bail('Placement line '+line+': use explicit references, not ranges or wildcard patterns.');
   },
   normalizeExample(key,raw){
    const text=String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd();
    if(key==='placement')try{return JSON.stringify(placementDesignators(text).rows.map(r=>r.id).sort());}catch{}
    return text;
   },
   clearExamplePeersWhen:(key,raw)=>['bom','placement','second'].includes(key)&&Boolean(raw.trim()),
   clearExamplePeersOnCsv:true,preserveEditedExamplePeers:true,preserveImportedExamplePeers:true,
   examplePeerFields:['bom','placement'],
   examplePeerNotice:'The other fictional input was cleared. Open the matching BOM or placement export before running the comparison.',
   isFictionalRun({placement,bom}){
    return this.normalizeExample('placement',placement)===this.normalizeExample('placement',this.fields[1][2])||
      this.normalizeExample('bom',bom)===this.normalizeExample('bom',this.fields[0][2])||
      this.normalizeExample('bom',bom)===this.normalizeExample('bom',this.kicadBomFixture())||
      this.normalizeExample('bom',bom)===this.normalizeExample('bom',this.kicadGroupedFixture());
   },
   run(values){return this.review(values).text;},
   reviewCsv(values){return pcbCsv(this.review(values));},
   detailExportSuffix:'positions',
   detailCsv(values){return this.review(values,true).positionCsv;},
   review({bom,placement,second=''},positionsOnly=false){
    const validate=(id,label)=>{if(!/^[A-Za-z0-9][A-Za-z0-9_.+-]{0,63}$/.test(id))bail(label+': use explicit references, not ranges or wildcard patterns.');};
    const a=new Map(),b=new Map(),findings=[];
    const note=(id,code,detail)=>findings.push([id,code,detail]);
    const csvBom=/^\uFEFF?"?(?:Refs|Comment)"?,/.test(String(bom??''));
    const bomRows=csvBom?kicadBomRows(bom):handoffRows(bom,'designators\tintent','BOM');
    const membershipOnly=csvBom&&bomRows[0].cells[1]==='LISTED';
    for(const {cells:[raw,intent],line} of bomRows){
     if(!membershipOnly&&intent!=='FIT'&&intent!=='DNP')bail('BOM line '+line+': explicitly declare FIT or DNP.');
     for(const id of raw.split(',').map(s=>s.trim())){
      validate(id,'BOM line '+line);
      if(!a.has(id))a.set(id,[]);
      a.get(id).push({line,intent});
      if(a.size>2000)bail('Limit the expanded BOM to 2,000 distinct designators.');
     }
    }
    if(!a.size)bail('Provide at least one BOM designator.');
    const {format,rows:placementRows}=placementDesignators(placement);
    const extra=second?placementDesignators(second,true):null;
    if(extra&&placementRows.length+extra.rows.length>2000)bail('Limit the combined placements to 2,000 records.');
    for(const [prefix,rows] of extra?[['A:',placementRows],['B:',extra.rows]]:[['',placementRows]])
    for(const {id,line:sourceLine} of rows){
     const line=prefix?prefix+sourceLine:sourceLine;
     validate(id,'Placement line '+line);
     if(!b.has(id))b.set(id,[]);
     b.get(id).push(line);
    }
    let fit=0,dnp=0,matched=0;
    for(const [id,rows] of a){
     const at=b.get(id)??[];
     if(rows.length!==1){
      note(id,'repeated_bom','repeated BOM reference on lines '+rows.map(x=>x.line).join(', ')+'; resolve before classifying it');continue;
     }
     if(rows[0].intent==='DNP'){
      dnp++;
      if(at.length)note(id,'dnp_in_placement','marked DNP but present in placement');
     }else{
      if(!membershipOnly)fit++;
      if(!at.length&&membershipOnly)note(id,'listed_missing','listed in vendor BOM but absent from placement; check export scope');
      else if(!at.length)note(id,'fit_missing','marked FIT but missing from supplied placement');
      else if(at.length===1)matched++;
     }
    }
    for(const [id,lines] of b){
     if(!a.has(id))note(id,'not_in_bom','in placement but not in BOM');
     if(lines.length>1)note(id,'repeated_placement','repeated placement reference on lines '+lines.join(', '));
    }
    if(positionsOnly&&extra){
     const column=(file,kind)=>'placement_'+file+'_'+kind+(kind==='csv'?'_start_lines':'_lines');
     const header=[csvBom?'bom_csv_start_lines':'bom_tsv_lines',column('A',format),column('B',extra.format),'issue_code'];
     const rows=findings.map(([id,code])=>{
      const lines=prefix=>(b.get(id)??[]).filter(x=>x.startsWith(prefix)).map(x=>x.slice(2)).join('|');
      return [(a.get(id)??[]).map(row=>row.line).join('|'),lines('A:'),lines('B:'),code];
     });
     return {positionCsv:[header,...rows].map(row=>row.join(',')+'\r\n').join('')};
    }
    if(positionsOnly)return {positionCsv:(csvBom?'bom_csv_start_lines,':'bom_tsv_lines,')+({csv:'placement_csv_start_lines',pos:'placement_pos_lines',tsv:'placement_tsv_lines'})[format]+',issue_code\r\n'+findings.map(([id,code])=>
     (a.get(id)??[]).map(row=>row.line).join('|')+','+(b.get(id)??[]).join('|')+','+code+'\r\n').join('')};
    // Only point to one-to-one candidates. Exact identity still governs both exports.
    const uniqueFolded=source=>{
     const index=new Map();
     for(const [id,rows] of source){
      const key=id.toUpperCase();
      index.set(key,rows.length===1&&!index.has(key)?id:null);
     }
     return index;
    };
    const byBOM=uniqueFolded(a),byPlacement=uniqueFolded(b),hints=[];
    for(const [id,code] of findings){
     if(code!=='fit_missing'&&code!=='listed_missing')continue;
     const key=id.toUpperCase(),other=byPlacement.get(key);
     if(byBOM.get(key)===id&&other)
      hints.push('Case-only difference (not matched): BOM line '+a.get(id)[0].line+' '+id+' vs placement line '+b.get(other)[0]+' '+other+'.');
    }
    return {findings,text:[...(membershipOnly?['KiBot JLCPCB BOM: membership only. No assembly intent inferred.']:csvBom?['KiCad BOM CSV: blank DNP treated as FIT. Confirm the build variant.',
      ...(bomRows.some(row=>row.cells[0].includes(','))?['Grouped BOM: every reference inherits its row’s DNP status. Verify all members share that intent.']:[])]:[]),'BOM references: '+a.size+(membershipOnly?'':' (unambiguous FIT '+fit+', DNP '+dnp+')'),'Placement references: '+b.size,
     ...(extra?['Placement rows: A '+placementRows.length+', B '+extra.rows.length+'. File labels do not verify board side.']:[]),
     (membershipOnly?'Unique listed references present exactly once: ':'FIT references present exactly once: ')+matched,'Findings: '+findings.length,...findings.map(([id,,detail])=>id+': '+detail),
     ...hints,
     ...(findings.some(([,code])=>code==='dnp_in_placement')?[this.dnpReviewNote]:[])].join('\n')};
   },expected:'BOM references: 4 (unambiguous FIT 3, DNP 1)\nPlacement references: 4\nFIT references present exactly once: 2\nFindings: 3\nC1: marked DNP but present in placement\nU1: marked FIT but missing from supplied placement\nTP1: in placement but not in BOM\nA DNP reference in the placement file may be intentional. Confirm the export setting and the assembler’s instructions for this build before changing either file.'},
  {id:'pcb-placement-coordinate-readback',title:'PCB placement coordinates and rotation readback',zh:'PCB 贴装坐标与角度回读',
   desc:'Compare approved and later PCB coordinates from KiCad placement CSV in millimetres or normalized TSV with the same origin and conventions. Checks side and rotation without board transforms.',
   zhDesc:'直接对比毫米制 KiCad 贴装 CSV 或已整理 TSV。核对同原点同约定的贴装坐标、板面和角度，不自动变换。',
   evidence:['https://github.com/KiCad/kicad-source-mirror/blob/9.0.0/pcbnew/exporters/place_file_exporter.cpp','https://docs.kicad.org/9.0/en/pcbnew/pcbnew.html#component_placement_files','https://jlcpcb.com/help/article/pick-place-file-for-pcb-assembly','https://github.com/tscircuit/circuit-json-to-pnp-csv/issues/41','https://github.com/Bouni/kicad-jlcpcb-tools/issues/901'],
   fields:[['plan','Approved placement CSV or TSV in millimetres','designator\tside\tx_mm\ty_mm\trotation_deg\nU1\tTop\t3.00\t5.00\t359\nD1\tBottom\t4.00\t6.00\t90\nR1\tBottom\t4.00\t5.00\t0','area'],
    ['observed','Later placement CSV or TSV with the same frame of reference','designator\tside\tx_mm\ty_mm\trotation_deg\nU1\tTop\t3.15\t5.00\t1\nD1\tBottom\t4.00\t6.00\t270\nR1\tTop\t4.00\t5.00\t0','area'],
    ['xy','Maximum change per coordinate axis in mm (inclusive)','0.05','number'],
    ['angle','Maximum angular distance in degrees (inclusive)','2','number']],
   kicadFixture(key){
    const lines=this.fields.find(field=>field[0]===key)[2].split('\n').slice(1);
    return placementCsvHeader+'\n'+lines.map(line=>{
     const [id,side,x,y,rotation]=line.split('\t');
     return `"${id}","Fictional, only","Demo_Footprint",${x},${y},${rotation},${side.toLowerCase()}`;
    }).join('\n');
   },
   validateCsvFile(key,raw){
    if(!['plan','observed'].includes(key))bail('Unknown placement field.');
    placementReadbackRows(raw,key==='plan'?'Approved':'Readback',true);
   },
   normalizeExample(key,raw){
    const text=String(raw??'').replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd();
    if(['plan','observed'].includes(key))try{
     return JSON.stringify([...placementReadbackRows(text,'Placement')].sort(([a],[b])=>a<b?-1:a>b?1:0)
       .map(([id,{side,x,y,r}])=>[id,side,String(x),String(y),String(r)]));
    }catch{}
    return text;
   },
   clearExamplePeersWhen(key,raw){return ['plan','observed'].includes(key)&&this.normalizeExample(key,raw)!==this.normalizeExample(key,this.fields.find(f=>f[0]===key)[2]);},
   clearExamplePeersOnCsv:true,preserveEditedExamplePeers:true,
   exampleIgnoreFields:['xy','angle'],
   examplePeerFields:['plan','observed'],
   examplePeerNotice:'The other fictional input was cleared. Open the matching placement export before running the comparison.',
   run(values){return this.review(values).text;},
   reviewCsv(values){return pcbCsv(this.review(values));},
   review({plan,observed,xy,angle}){
    const abs=n=>n<0n?-n:n,full=360000000n,half=full/2n;
    const axisLimit=placementDecimal(xy,'Axis tolerance'),angleLimit=placementDecimal(angle,'Angle tolerance');
    if(axisLimit<0n||angleLimit<0n||angleLimit>half)bail('Use a nonnegative axis tolerance and 0–180 degrees for angle tolerance.');
    const fmt=n=>{const a=abs(n),tail=String(a%1000000n).padStart(6,'0').replace(/0+$/,'');return (n<0n?'-':'')+a/1000000n+(tail?'.'+tail:'');};
    const a=placementReadbackRows(plan,'Approved'),b=placementReadbackRows(observed,'Readback'),findings=[];
    const note=(id,code,detail)=>findings.push([id,code,detail]);
    if(!a.size)bail('Supply at least one approved placement.');
    let matched=0,compared=0,firstX,firstY,uniform=true;
    for(const [id,v] of a){
     const got=b.get(id);
     if(!got){note(id,'missing_readback','missing from supplied readback');continue;}
     if(v.side!==got.side){note(id,'side_differs','side differs ('+v.side+' → '+got.side+'); coordinates and rotation not compared');continue;}
     const dx=got.x-v.x,dy=got.y-v.y,raw=abs(v.r-got.r)%full,turn=raw>half?full-raw:raw;
     if(compared===0){firstX=dx;firstY=dy;}
     else if(dx!==firstX||dy!==firstY)uniform=false;
     compared++;
     const diffs=[];
     if(abs(dx)>axisLimit)diffs.push('X change '+fmt(dx)+' mm');
     if(abs(dy)>axisLimit)diffs.push('Y change '+fmt(dy)+' mm');
     if(turn>angleLimit)diffs.push('angular distance '+fmt(turn)+'°');
     if(diffs.length)note(id,'outside_tolerance',diffs.join('; '));else matched++;
    }
    for(const id of b.keys())if(!a.has(id))note(id,'not_in_approval','readback reference not in approval');
    const commonShift=uniform&&compared>=3&&compared===a.size&&compared===b.size&&
      (abs(firstX)>axisLimit||abs(firstY)>axisLimit);
    const hint=commonShift?['All '+compared+' placements share the same offset (later minus approved): X '+fmt(firstX)+' mm, Y '+fmt(firstY)+' mm.',
      'Check both export origins before editing individual placements. No coordinates were adjusted.']:[];
    return {findings,text:['Approved placements: '+a.size,'Readback placements: '+b.size,...hint,'Within tolerance on the same side: '+matched,'Findings: '+findings.length,...findings.map(([id,,detail])=>id+': '+detail)].join('\n')};
   },expected:'Approved placements: 3\nReadback placements: 3\nWithin tolerance on the same side: 0\nFindings: 3\nU1: X change 0.15 mm\nD1: angular distance 180°\nR1: side differs (Bottom → Top); coordinates and rotation not compared'}
 ];
})();
