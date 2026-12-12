'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
const origin=process.argv[4]||'https://kit.chcbz.net';
const tool='/tools/woo-flat-rate-class-coverage/';
const cases=[
 [['/','/collections/commerce/'],[
  'WooCommerce flat rate shipping class cost missing for a zone',
  'WooCommerce no shipping class cost blank versus zero',
  'WooCommerce check missing flat rate shipping class costs before checkout'
 ]],
 [['/zh/','/zh/collections/commerce/'],[
  'WooCommerce 配送区域 固定运费类别漏配',
  'WooCommerce 无运费类别 费用留空还是零',
  'WooCommerce 结账前检查缺失的固定运费类别费用'
 ]]
];
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const context=await browser.newContext({viewport:{width:360,height:720},serviceWorkers:'block'});
  let requests=0;
  await context.route('**/*',route=>{
   requests++;
   const url=new URL(route.request().url());
   return url.origin===origin&&route.request().method()==='GET'&&!/analytics|^\/api\//.test(url.pathname)?route.continue():route.abort();
  });
  const page=await context.newPage(), search=page.getByRole('searchbox');
  const card=page.locator(`[data-tool="${tool.slice(1,-1)}"]`);
  for(const [routes,queries] of cases)for(const source of routes){
   await context.setOffline(false);
   assert.equal((await page.goto(origin+source)).status(),200);
   await search.waitFor({timeout:8000});
   await context.setOffline(true);
   const before=requests;
   const first=page.locator('.grid [data-tool]:visible h3 a').first();
   for(const query of queries){
    await search.fill(query);
    assert.equal(await first.getAttribute('href',{timeout:2500}),tool,`${source}: ${query}`);
   }
   for(const query of ['WooCommerce CSV parent blank orphan variation product import','WooCommerce WPML shipping translation','WooCommerce UPS live carrier rates']){
    await search.fill(query);
    assert.ok(await card.isHidden(),`${source}: unrelated query ${query}`);
   }
   assert.equal(requests,before,'search must not make network requests');
   await search.fill(queries[0]);
   await context.setOffline(false);
   await first.press('Enter');
   await page.waitForURL(origin+tool,{timeout:8000});
   assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),'https://kit.chcbz.net'+tool);
  }
  const staticContext=await browser.newContext({javaScriptEnabled:false,viewport:{width:320,height:720}});
  await staticContext.route('**/*',route=>new URL(route.request().url()).origin===origin&&route.request().method()==='GET'?route.continue():route.abort());
  const staticPage=await staticContext.newPage();
  for(const source of ['/collections/commerce/','/zh/collections/commerce/']){
   await staticPage.goto(origin+source);
   const example=staticPage.locator(`#examples a[href="${tool}#maintenance-workflow"]`);
   await example.press('Enter',{timeout:3000});
   await staticPage.waitForURL(origin+tool+'#maintenance-workflow',{timeout:8000});
   assert.equal(await staticPage.locator('#maintenance-workflow').count(),1);
  }
  console.log('WooCommerce: 12 first-result checks offline; unrelated routes excluded; bilingual keyboard links open the canonical tool and its static workflow.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
