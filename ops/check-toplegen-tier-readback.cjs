'use strict';
const assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const vm=require('node:vm'),{stripTypeScriptTypes}=require('node:module');
const upstream='https://raw.githubusercontent.com/manya4ello/toplegen-oms/8d420f3cedbbf1189e06ead8abd5e189ffc2f067/apps/api/src/procurement/supplier-price-tiers.ts';
async function pinned(url,sha){
  const response=await fetch(url,{signal:AbortSignal.timeout(10000)});
  assert.ok(response.ok,url);
  const bytes=Buffer.from(await response.arrayBuffer());
  assert.equal(createHash('sha256').update(bytes).digest('hex'),sha,url);
  return bytes.toString('utf8');
}
(async()=>{
  const [ts,decimal]=await Promise.all([
    pinned(upstream,'689a63c83d9aad9592e510c0e8f3eeda769f035802c4d18855f0301dc39aa932'),
    pinned('https://cdn.jsdelivr.net/npm/decimal.js@10.5.0/decimal.js','361962bc6852797ec70a2dd49b0ddc8f7e70c077408d0eb582686fe90ebcc394'),
  ]);
  const program=stripTypeScriptTypes(ts,{mode:'strip'})
    .replace(/^import .*;$/gm,'').replace(/^export /gm,'');
  const limits={timeout:2000,contextCodeGeneration:{strings:false,wasm:false}};
  const code='const Prisma={Decimal}; class BadRequestException extends Error {}\n'+program+
    '\n;({readSupplierPriceSchedule,evaluateSupplierPrice,supplierTierBasis});';
  const box=Object.create(null);
  vm.runInNewContext(decimal,box,limits);
  const {readSupplierPriceSchedule,evaluateSupplierPrice,supplierTierBasis}=vm.runInNewContext(code,box,limits);
  const schedule=(mode,second='11.00')=>readSupplierPriceSchedule({mode,tiers:[
    {fromQuantity:'1',unitPrice:'12.50'},{fromQuantity:'20',unitPrice:second},
  ]});
  const amounts=mode=>['19','20','21'].map(q=>Number(evaluateSupplierPrice(schedule(mode),q).lineTotal).toFixed(2));
  assert.deepEqual(amounts('all_units'),['237.50','220.00','231.00']);
  assert.deepEqual(amounts('graduated'),['237.50','248.50','259.50']);
  const previous=JSON.stringify(supplierTierBasis(schedule('all_units'),'20','USD','USD','1'));
  assert.equal(supplierTierBasis(schedule('all_units','10.00'),'20','USD','USD','1').lineTotal,'200');
  assert.equal(JSON.parse(previous).lineTotal,'220');
  assert.equal(JSON.parse(previous).appliedTier.unitPrice,'11');
  console.log('Pinned v0.2.0 pricing module passed both tier modes and a serialized-price control; no UI, import, DB or document workflow was run.');
})().catch(e=>{console.error(e);process.exitCode=1;});
