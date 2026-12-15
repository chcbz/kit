'use strict';
const {chromium}=require(process.argv[2]||'playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
const host='https://kit.chcbz.net',id='/tools/merchant-variant-axis-gaps/';
const good=['Google Merchant Center missing size','GMC missing color','item_group_id missing age_group','Google Shopping variant attribute gaps','Merchant feed missing gender','Google 商品变体缺少颜色','GMC 尺码缺失'];
const unrelated=['GMC shipping weight','Merchant Center missing GTIN','CSS missing color','Google Shopping price mismatch','Shopify missing size','Merchant Center image size','Google Shopping image missing size'];
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:680},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==host||/analytics|\/api\//.test(u.pathname))return r.abort();
   if(process.argv[4]&&u.pathname==='/portal-assets/filter.js')return r.fulfill({body:fs.readFileSync(process.argv[4]),contentType:'application/javascript'});
   return r.continue();
  });
  let count=0;
  for(const path of ['/','/zh/','/collections/commerce/','/zh/collections/commerce/']){
   await p.goto(host+path);
   for(const q of [...good,...unrelated]){
    await p.getByRole('searchbox').fill(q);
    const results=await p.locator('.grid [data-tool]:visible h3 a').evaluateAll(a=>a.map(link=>link.pathname));
    if(good.includes(q))count+=Number(results[0]===id);
    else assert(!results.includes(id),q);
   }
  }
  console.log('Matching first:',count,'of',4*good.length);
  assert.equal(count,4*good.length);
 }finally{await b.close()}
})();
