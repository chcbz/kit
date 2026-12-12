'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
const origin='https://kit.chcbz.net';
const guide='/collections/commerce/timesheet-export-discrepancy-preview.html';
const heading='#minimum-versus-increment';
async function verifySearch(browser){
 const context=await browser.newContext({viewport:{width:360,height:640}});
 try{
  const requests=[];
  await context.route('**/*',r=>{
   const request=r.request(), url=new URL(request.url());
   requests.push(url.href);
   if(url.origin!==origin||request.method()!=='GET'||/analytics|^\/api\//.test(url.pathname))return r.abort();
   if(process.env.KIT_MINIMUM_STAGED_FILTER&&url.pathname==='/portal-assets/filter.js')
    return r.fulfill({path:process.env.KIT_MINIMUM_STAGED_FILTER,contentType:'application/javascript'});
   return r.continue();
  });
  const page=await context.newPage();
  for(const [paths,queries,controls] of [
   [['/','/collections/commerce/'],['are minimum billable minutes the same as rounding?','per-entry minimum vs rounding'],['round an invoice to 15 minutes','minimum wage per hour','https://example.invalid/minimum-billable-minutes']],
   [['/zh/','/zh/collections/commerce/'],['最低计费分钟数和工时取整有什么区别','最低计费时长和工时取整一样吗'],['最低工资怎么算','工时取整到15分钟','https://example.invalid/最低计费分钟']]
  ])for(const path of paths){
   await context.setOffline(false);
   assert.equal((await page.goto(origin+path)).status(),200);
   const input=page.getByRole('searchbox');
   const result=page.locator('#related-worked-guides a[href$="'+heading+'"]');
   await context.setOffline(true);
   const before=requests.length;
   for(const query of queries){
    await input.fill(query);
    await result.waitFor({timeout:2000});
    assert.equal(await result.getAttribute('href'),guide+heading);
   }
   for(const query of controls){
    await input.fill(query);
    await result.waitFor({state:'detached',timeout:2000});
   }
   assert.equal(requests.length,before,'typing does not make a request');
   await input.fill(queries[0]);
   await context.setOffline(false);
   await result.press('Enter');
   await page.waitForURL(origin+guide+heading);
   assert.equal(await page.locator(heading).count(),1);
  }
  console.log('Four live directory routes: bilingual offline search, exact anchor and unrelated-query controls verified.');
 }finally{await context.close();}
}
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const context=await browser.newContext({viewport:{width:320,height:640},javaScriptEnabled:false});
  await context.route('**/*',r=>{
   const url=new URL(r.request().url());
   return url.origin===origin&&r.request().method()==='GET'&&!/analytics|^\/api\//.test(url.pathname)?r.continue():r.abort();
  });
  const page=await context.newPage();
  assert.equal((await page.goto(origin+'/tools/billing-time-entry-rounding-scope/')).status(),200);
  const boundary=page.locator('#minimum-charge-boundary');
  assert.match(await boundary.textContent(),/does not apply a per-entry minimum/);
  const link=boundary.getByRole('link');
  assert.equal(await link.getAttribute('href'),guide+heading);
  await link.press('Enter');
  await page.waitForURL(origin+guide+heading);
  assert.equal(await page.getAttribute('link[rel="canonical"]','href'),origin+guide);
  assert.match(await page.title(),/Billing Minimums and Rounding/);
  const example=page.getByRole('region',{name:/10-minute minimum is not rounding/});
  assert.deepEqual(await example.locator('tbody tr td:last-child').allTextContents(),['21 min','30 min','20 min']);
  assert.equal(await example.getByRole('link',{name:'time rounding checker'}).getAttribute('href'),
   '/tools/billing-time-entry-rounding-scope/#time-rounding-tsv');
  console.log('320px, JavaScript disabled: keyboard-accessible tool-to-guide link, canonical and all three worked totals verified.');
  await verifySearch(browser);
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
