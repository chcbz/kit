'use strict';
const {chromium}=require(process.argv[2]||'playwright');
const fs=require('node:fs'),assert=require('node:assert/strict');
const host='https://kit.chcbz.net';
const groups=[
 ['commerce','stripe-volume-graduated-tier-comparison',['Stripe tiered pricing calculator','volume vs graduated pricing','Stripe tier boundary','Stripe 阶梯计价'],['Stripe failed payout','Shopify volume discount','Stripe webhook']],
 ['print','usps-postcard-dimension-screen',['USPS postcard thickness','usps postcard stock 9 mil','美国邮政明信片尺寸','USPS 明信片厚度'],['USPS postage','postcard template','USPS tracking']]
];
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
  for(const [section,slug,good,unrelated] of groups){
   const id='/tools/'+slug+'/';
   for(const path of ['/','/zh/','/collections/'+section+'/','/zh/collections/'+section+'/']){
   await p.goto(host+path);
   for(const q of [...good,...unrelated]){
    await p.getByRole('searchbox').fill(q);
    const results=await p.locator('.grid [data-tool]:visible h3 a').evaluateAll(a=>a.map(link=>link.pathname));
    if(good.includes(q)){assert.equal(results[0],id,q+path);count++;}
    else assert(!results.includes(id),q);
   }
  }
  }
  console.log('Matching first:',count);
  assert.equal(count,32);
 }finally{await b.close()}
})();
