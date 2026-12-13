'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
const origin='https://kit.chcbz.net';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
 const ctx=await browser.newContext({viewport:{width:320,height:700},javaScriptEnabled:false});
 const routes=['/','/zh/','/collections/commerce/','/zh/collections/commerce/'];
 await ctx.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==origin||u.pathname.startsWith('/api/'))return r.abort();
   if(process.argv[4]&&routes.includes(u.pathname))return r.fulfill({path:process.argv[4]+'/public'+u.pathname+'index.html'});
   return r.continue();
 });
 const page=await ctx.newPage();
 page.setDefaultTimeout(7000);
 for(const route of routes){
  assert.equal((await page.goto(origin+route)).status(),200);
  const links=page.locator('main .hero .lead a');
  const paths=['/redirect-desk/check.html','/tools/csv-import-header-collision-review/#csv-local-input',
   ...(route.includes('commerce')?['/tools/xlsx-workbook-date-system-readback/','/redirect-desk/compare.html']:['/print-size-check/','/caption-preflight/'])];
  assert.deepEqual(await links.evaluateAll(ls=>ls.map(l=>l.getAttribute('href'))),paths);
  const words=await page.locator('main .hero .lead').textContent();
  for(const selector of ['meta[name=description]','meta[property="og:description"]'])assert.equal(await page.locator(selector).getAttribute('content'),words);
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.equal(await page.locator('link[rel=canonical]').getAttribute('href'),origin+route);
  await links.first().press('Enter');
  assert.equal(page.url(),origin+paths[0]);
  await page.waitForSelector('#paste-csv');
 }
 console.log('PASS: 4 directories, 16 direct links, canonical + descriptions, 320px without JS, keyboard to single-map checker');
 }finally{await browser.close()}
})()
