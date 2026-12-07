'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const tool=vm.runInNewContext(fs.readFileSync(require.resolve('./free-shopify-contextual-price.js'),'utf8')+'\nKitPack[0]');
const input=Object.fromEntries(tool.fields.map(([key,,value])=>[key,value]));
function change(edit){
 const doc=JSON.parse(input.response),variant=doc.data.productVariant;
 edit(variant.country_CA,variant,doc);
 return {...input,response:JSON.stringify(doc)};
}
test('decimal normalization, null vs zero and no currency conversion',()=>{
 assert.equal(tool.run(input),tool.expected);
 assert.match(tool.run({...input,compareAt:'none'}),/Compare-at price: matches/);
 assert.match(tool.run({...input,compareAt:'0'}),/Compare-at price: missing/);
 const zero=change(row=>row.compareAtPrice={amount:'0.00',currencyCode:'CAD'});
 assert.match(tool.run({...zero,compareAt:'0'}),/Compare-at price: matches/);
 assert.match(tool.run({...zero,compareAt:'none'}),/Compare-at price: unexpected amount/);
 assert.doesNotMatch(tool.run({...input,currency:'USD'}),/Selling price|Compare-at price/);
 assert.match(tool.run({...change(row=>row.price.amount='9007199254740992.01'),price:'9007199254740992.02'}),/Selling price: differs/);
});
test('correct variant and country alias required; no base-price fallback',()=>{
 assert.throws(()=>tool.run({...input,variant:'gid://shopify/ProductVariant/1'}),/different variant/);
 assert.throws(()=>tool.run({...input,country:'US'}),/country alias is missing.*Captured aliases: country_CA\..*no base-price or same-currency fallback/);
 const multi=change((row,v)=>{v.country_DE=row; v.country_AU=row;v.privateNote='secret';});
 assert.throws(()=>tool.run({...multi,country:'US'}),error=>
  error.message.includes('Captured aliases: country_AU, country_CA, country_DE.')&&!/secret|24\.50|CAD/.test(error.message));
 assert.throws(()=>tool.run(change((_,v)=>{v.price='24.5';delete v.country_CA;})),/base price is not a substitute/);
 assert.throws(()=>tool.run({...input,compareAt:''}),/decimal compare-at price or none/);
});
test('partial or malformed results do not become absent compare-at prices',()=>{
 assert.throws(()=>tool.run(change((_,v,d)=>d.errors=[{message:'private-error'}])),/GraphQL errors/);
 assert.throws(()=>tool.run(change(row=>delete row.compareAtPrice)),/missing field is not null/);
 assert.throws(()=>tool.run(change(row=>row.price.amount=24.50)),/MoneyV2 decimal string/);
 assert.throws(()=>tool.run(change(row=>row.compareAtPrice={amount:'20',currencyCode:'USD'})),/different currencies/);
});
test('example detection is semantic and output does not repeat private values',()=>{
 assert.equal(tool.isFictionalRun(change(row=>row.price.amount='024.5000')),true);
 const real=change((row,v)=>{v.id='gid://shopify/ProductVariant/901233';v.title='private title';row.price.amount='23.121';});
 assert.equal(tool.isFictionalRun(real),false);
 assert.doesNotMatch(tool.run({...real,variant:'gid://shopify/ProductVariant/901233'}),/901233|private title|23\.121/);
});
