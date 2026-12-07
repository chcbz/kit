(() => {
'use strict';
const header='variant_gid\tcountry\tcurrency\tprice\tcompare_at';
const gid=n=>'gid://shopify/ProductVariant/'+n;
const preview=[header,
 `${gid(701)}\tDE\tEUR\t24.50\t30.00`,
 `${gid(701)}\tUS\tUSD\t29.99\tnone`,
 `${gid(702)}\tDE\tEUR\t30\tnone`,
 `${gid(703)}\tDE\tEUR\t10\tnone`].join('\n');
const readback=[header,
 `${gid(702)}\tDE\tUSD\t30\t40`,
 `${gid(701)}\tDE\tEUR\t24.500\tnone`,
 `${gid(701)}\tUS\tUSD\t29.99\tnone`,
 `${gid(704)}\tDE\tEUR\t15\tnone`].join('\n');
const normalize=value=>String(value??'').replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').replace(/\n+$/,'');
const decimal=value=>{
 if(!/^\d{1,24}(?:\.\d{1,18})?$/.test(value))return null;
 const [whole,frac='']=value.split('.'), tail=frac.replace(/0+$/,'');
 return whole.replace(/^0+(?=\d)/,'')+(tail?'.'+tail:'');
};
function parse(raw,label){
 const normalized=normalize(raw);
 if(normalized.length>160000)throw Error(label+': limit each table to 160,000 characters.');
 const lines=normalized.split('\n');
 if(lines[0]!==header)throw Error(label+': use the exact five-column TSV header shown in the example.');
 if(lines.length<2||lines.length>1001)throw Error(label+': include 1–1,000 data rows.');
 const rows=new Map();
 for(let i=1;i<lines.length;i++){
  const cells=lines[i].split('\t');
  const [variant='',country='',currency='',amount='',reference='']=cells;
  const price=decimal(amount), compare=reference==='none'?null:decimal(reference);
  const where=label+' line '+(i+1);
  if(cells.length!==5||!/^gid:\/\/shopify\/ProductVariant\/[1-9]\d{0,24}$/.test(variant)||
     !/^[A-Z]{2}$/.test(country)||!/^[A-Z]{3}$/.test(currency)||price===null||(compare===null&&reference!=='none'))
   throw Error(where+': invalid row. Use a full variant GID, uppercase country and currency codes, decimal price, and decimal compare-at or explicit none.');
  const key=variant+'|'+country;
  if(rows.has(key))throw Error(where+': duplicate variant-country key; first seen on line '+rows.get(key).line+'. No comparison made.');
  rows.set(key,{line:i+1,currency,price,compare});
 }
 return rows;
}
const labels={preview:'Preview',readback:'Readback'};
const fixtures={preview,readback};
const isFictionalField=(key,value)=>normalize(value)===fixtures[key];
globalThis.KitPack=[{
 id:'shopify-market-price-preview-parity-review',
 title:'Shopify Markets campaign preview vs price readback',
 zh:'Shopify Markets 促销预览与价格回读批量核对',
 desc:'Compare frozen campaign previews with saved market price rows by exact variant GID and country. Flag currency, selling price and compare-at differences locally.',
 zhDesc:'按变体 GID 和国家比对两份已保存表，定位币种、售价、划线价差异。无上传、不调用 Shopify。',
 evidence:['https://github.com/rishu605/bulk-price-editor/issues/840',
  'https://github.com/Shreekama/product-feed-manager/pull/55'],
 fields:[['preview','Frozen campaign preview TSV',preview,'area'],['readback','Saved result TSV',readback,'area']],
 validateTsvFile(key,raw){parse(raw,labels[key]);},
 isFictionalField,
 isFictionalRun:({preview,readback})=>isFictionalField('preview',preview)||isFictionalField('readback',readback),
 run(input){
  const left=parse(input.preview,'Preview'),right=parse(input.readback,'Readback');
  let matched=0,review=0,previewOnly=0,readbackOnly=0;
  const findings=[];
  for(const [key,a] of left){
   const b=right.get(key);
   if(!b){previewOnly++;findings.push(`Preview line ${a.line}: MISSING_READBACK`);continue;}
   const problems=[];
   if(a.currency!==b.currency)problems.push('CURRENCY_DIFF (amounts not compared)');
   else{
    if(a.price!==b.price)problems.push('PRICE_DIFF');
    if(a.compare!==b.compare)problems.push('COMPARE_AT_DIFF');
   }
   if(problems.length){review++;findings.push(`Preview line ${a.line} / readback line ${b.line}: ${problems.join(', ')}`);}
   else matched++;
  }
  for(const [key,b] of right)if(!left.has(key)){readbackOnly++;findings.push(`Readback line ${b.line}: EXTRA_READBACK`);}
  return [`Equal pairs: ${matched}; differing pairs: ${review}; preview only: ${previewOnly}; readback only: ${readbackOnly}.`,
   ...findings,'Saved values only. This does not verify the market context, a complete export, or checkout prices.'].join('\n');
 },
 expected:'Equal pairs: 1; differing pairs: 2; preview only: 1; readback only: 1.\nPreview line 2 / readback line 3: COMPARE_AT_DIFF\nPreview line 4 / readback line 2: CURRENCY_DIFF (amounts not compared)\nPreview line 5: MISSING_READBACK\nReadback line 5: EXTRA_READBACK\nSaved values only. This does not verify the market context, a complete export, or checkout prices.',
}];
})();
