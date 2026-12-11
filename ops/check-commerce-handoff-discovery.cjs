'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require(process.argv[2]||'playwright');
const origin='https://kit.chcbz.net';
const cases=[
  ['Which approved URLs are missing from both redirect maps?','两份跳转表都漏了同一个网址怎么办','/collections/commerce/soft-404-after-migration.html#redirect-inventory-acceptance'],
  ['Two supplier credits share the same reference','两笔供应商贷项共用一个参考号','/collections/commerce/supplier-statement-ap-exception-handoff.html#ambiguous-credit-reference'],
  ['Does the importer read the XML SKU child or attribute?','XML SKU 子元素还是属性','/collections/commerce/variant-media-and-catalog-prices.html#supplier-sku-child-probe']
];
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try {
  const context=await browser.newContext({viewport:{width:360,height:640},serviceWorkers:'block'});
  const page=await context.newPage(),requests=[];
  await page.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  await page.route('**/*',r=>{
    const q=r.request(),u=new URL(q.url());requests.push(q.url());
    if(q.method()!=='GET'||u.origin!==origin||u.pathname.startsWith('/api/'))return r.abort();
    const stage=process.env.KIT_SEARCH_FILTER;
    if(stage&&u.pathname==='/portal-assets/filter.js')return r.fulfill({path:path.resolve(stage),contentType:'application/javascript'});
    return r.continue();
  });
  const baseline=process.env.KIT_SEARCH_BASELINE==='1';
  for(const [prefix,lang] of [['',0],['/zh',1]])for(const suffix of ['/','/collections/commerce/']){
    await context.setOffline(false);
    assert.equal((await page.goto(origin+prefix+suffix)).status(),200);
    const search=page.getByRole('searchbox'),guides=page.locator('#related-worked-guides');
    await guides.waitFor({state:'attached'});
    await context.setOffline(true);
    for(const row of cases){
       const before=requests.length,query=row[lang],target=row[2];
       await search.fill(query);
       const link=guides.getByRole('link').and(guides.locator('a[href="'+target+'"]'));
       if(baseline)assert.equal(await link.count(),0,query);
       else {assert.ok(await link.isVisible(),query);assert.equal(await guides.getByRole('link').count(),1,query);}
       await search.fill('https://example.invalid/'+encodeURIComponent(query));
       assert.equal(await guides.isHidden(),true);
       assert.equal(requests.length,before,'Typing must not request any URL');
    }
    await search.fill(lang?'重定向':'redirect');
    assert.equal(await guides.locator('a[href$="#redirect-inventory-acceptance"]').count(),0);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
  }
  if(!baseline){
   await context.setOffline(false);
   for(const [,,target] of cases){
     assert.equal((await page.goto(origin+target)).status(),200);
     assert.equal(await page.locator('#'+target.split('#')[1]).count(),1);
   }
   const cta=page.getByRole('link',{name:'see the optional US$19 single-file review and sample deliverables'});
   await page.goto(origin+cases[0][2]);
   await cta.click();
   assert.equal(await page.locator('#review-scope').count(),1);
   assert.match(await page.locator('#review-scope').innerText(),/US\$19/);
  }
  console.log(baseline?'12 missing live guide routes reproduced':'12 offline matches, broad and URL controls, three anchors and US$19 sample handoff verified');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
