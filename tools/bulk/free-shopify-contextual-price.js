(() => {
'use strict';
const id='shopify-contextual-price-readback';
const variant='gid://shopify/ProductVariant/701';
const fixture=JSON.stringify({data:{productVariant:{id:variant,country_CA:{
 price:{amount:'24.50',currencyCode:'CAD'},compareAtPrice:null,
}}}},null,2);
const bail=message=>{throw Error(message);};
const gid=value=>typeof value==='string'&&/^gid:\/\/shopify\/ProductVariant\/[1-9]\d{0,24}$/.test(value);
const alias=value=>/^country_[A-Z]{2}$/.test(value);
const currency=value=>typeof value==='string'&&/^[A-Z]{3}$/.test(value);
const decimal=value=>{
 if(typeof value!=='string'||!/^\d{1,24}(?:\.\d{1,18})?$/.test(value))return null;
 const [integer,fraction='']=value.split('.');
 const a=integer.replace(/^0+(?=\d)/,''),b=fraction.replace(/0+$/,'');
 return a+(b?'.'+b:'');
};
const normalize=value=>String(value??'').replace(/^\uFEFF/,'').trim();
const money=raw=>{
 const amount=decimal(raw?.amount);
 if(amount===null||!currency(raw?.currencyCode))bail('Use the saved MoneyV2 decimal string and currencyCode for both prices.');
 return {amount,currency:raw.currencyCode};
};
function capture(response){
 const text=normalize(response);
 if(text.length>160000)bail('Limit the response to 160,000 characters.');
 let doc;
 try{doc=JSON.parse(text);}catch{bail('Open a saved Shopify Admin GraphQL JSON response.');}
 if(!doc||typeof doc!=='object'||Array.isArray(doc)||('errors' in doc&&(!Array.isArray(doc.errors)||doc.errors.length)))
  bail('The response has GraphQL errors or is not a GraphQL object. No comparison made.');
 const record=doc.data?.productVariant;
 if(!gid(record?.id))bail('Capture one data.productVariant with the response id.');
 const prices=new Map();
 for(const key of Object.keys(record).filter(alias)){
  const row=record[key];
  if(!row||!Object.hasOwn(row,'compareAtPrice'))bail('Capture both price and compareAtPrice under the country alias; a missing field is not null.');
  const price=money(row.price),compareAt=row.compareAtPrice===null?null:money(row.compareAtPrice);
  if(compareAt&&compareAt.currency!==price.currency)bail('The two amounts in the country record use different currencies. No comparison made.');
  prices.set(key,{price,compareAt});
 }
 if(!prices.size)bail('Capture contextualPricing under a country alias such as country_CA. A shop base price is not a substitute.');
 return {id:record.id,prices};
}
const fields=[
 ['response','Saved Admin GraphQL response JSON',fixture,'area'],
 ['variant','Approved variant GID',variant,'text'],
 ['country','Country used in the saved query (for example CA)','CA','text'],
 ['currency','Expected currency code','CAD','text'],
 ['price','Expected selling price','24.500','text'],
 ['compareAt','Expected compare-at price, or none','30.00','text'],
];
const samples=new Map(fields.map(([key,,sample])=>[key,sample]));
const isSample=(key,value)=>{
 const raw=normalize(value);
 if(key!=='response')return raw===samples.get(key);
 try{
  const r=capture(raw),priced=r.prices.get('country_CA');
  return r.id===variant&&r.prices.size===1&&priced?.price.amount==='24.5'&&
   priced.price.currency==='CAD'&&priced.compareAt===null;
 }catch{return false;}
};
globalThis.KitPack=[{
 id,title:'Shopify country contextual price readback',
 zh:'Shopify 指定国家变体售价与划线价核对',
 desc:'Compare one approved country price and compare-at price against a saved Shopify contextualPricing response for the exact variant. No currency conversion, API calls or checkout check.',
 zhDesc:'按指定国家和变体 ID 核对 Shopify contextualPricing 回执中的售价和划线价。不换汇、不调用 API，也不验证结账。',
 evidence:['https://shopify.dev/docs/api/admin-graphql/latest/objects/ProductVariant#field-ProductVariant.fields.contextualPricing',
  'https://shopify.dev/docs/api/admin-graphql/latest/objects/ProductVariantContextualPricing',
  'https://github.com/estuary/connectors/issues/5575','https://github.com/Shreekama/product-feed-manager/pull/55'],
 fields,
 validateJsonFile(_key,raw){capture(raw);},
 isFictionalField:isSample,
 isFictionalRun:({response})=>isSample('response',response),
 resetDependentFields:{response:['variant','country','currency','price','compareAt']},
 resetDependentMessage:'Enter the independently approved values and the country from the saved query before comparing.',
 clearExamplePeersWhen:(key,raw)=>key==='response'&&!isSample(key,raw),
 run(input){
  const variantId=normalize(input.variant), country=normalize(input.country), expectedCurrency=normalize(input.currency);
  const expectedPrice=decimal(normalize(input.price)), expectedCompareRaw=normalize(input.compareAt);
  const expectedCompare=expectedCompareRaw==='none'?null:decimal(expectedCompareRaw);
  if(!gid(variantId)||!/^[A-Z]{2}$/.test(country)||!currency(expectedCurrency)||expectedPrice===null||
     (expectedCompare===null&&expectedCompareRaw!=='none'))
   bail('Provide an approved Variant GID, uppercase country and currency codes, a decimal price, and a decimal compare-at price or none.');
  const r=capture(input.response);
  if(r.id!==variantId)bail('The saved response is for a different variant.');
  const row=r.prices.get('country_'+country);
  if(!row){
   const aliases=[...r.prices.keys()].sort();
   bail('The requested country alias is missing from the saved response. Captured aliases: '+
    aliases.slice(0,8).join(', ')+(aliases.length>8?' (+'+(aliases.length-8)+' more)':'')+
    '. Verify the original query country; no base-price or same-currency fallback used.');
  }
  const note='Saved response only. Verify the query country independently; storefront and checkout were not checked.';
  if(row.price.currency!==expectedCurrency)return 'Currency: different; amounts not compared.\n'+note;
  const compareAt=row.compareAt?.amount??null;
  const compareMessage=compareAt===expectedCompare?'matches.':compareAt===null?'missing in the saved response.':
   expectedCompare===null?'unexpected amount in the saved response.':'differs.';
  return ['Currency: matches.','Selling price: '+(row.price.amount===expectedPrice?'matches.':'differs.'),
   'Compare-at price: '+compareMessage,note].join('\n');
 },
 expected:'Currency: matches.\nSelling price: matches.\nCompare-at price: missing in the saved response.\nSaved response only. Verify the query country independently; storefront and checkout were not checked.',
}];
})();
