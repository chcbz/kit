'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
const origin='https://kit.chcbz.net';
const guide='/collections/commerce/timesheet-export-discrepancy-preview.html';
const heading='#minimum-versus-increment';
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
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
