'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const config={playwright:process.argv[3]||'playwright',executable:process.argv[4]};
const origin='https://kit.chcbz.net';
const stage=process.argv[2];
(async()=>{
 const browser=await require(config.playwright).chromium.launch({executablePath:config.executable});
 try{
  const page=await browser.newPage({viewport:{width:320,height:710},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(r.request().method()!=='GET'||u.origin!==origin||/analytics|^\/api\//.test(u.pathname))return r.abort();
   if(stage){
    const path=stage+'/public'+u.pathname+(u.pathname.endsWith("/")?'index.html':'');
    if(fs.existsSync(path))return r.fulfill({path});
   }
   return r.continue();
  });
 page.setDefaultTimeout(5000);
 await page.goto(origin+'/print-size-check/');
 await page.context().setOffline(true);
 const result=page.locator('#print-frame-choice-result'),button=result.locator('button');
 const submit=async(w,h)=>{
  await page.fill('#width',String(w));await page.fill('#height',String(h));
  await page.locator('#dims').evaluate(f=>f.requestSubmit());
 };
 const expect=async label=>{
  assert.equal(await button.innerText(),'Preview '+label);
  await button.click();
  assert.equal(await page.locator('#crop-size option:checked').innerText(),label);
  assert.equal(await page.evaluate(()=>document.activeElement.id),'crop-preview-title');
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
 };
 await page.click('#sample');await expect('12 × 16 in');
 await page.selectOption('#crop-mode','fit');assert(await result.isHidden());
 await page.selectOption('#crop-mode','fill');await expect('12 × 16 in');
 await page.selectOption('#minimum','150');await expect('18 × 24 in');
 await page.selectOption('#minimum','300');
 await submit(4800,3600);await expect('12 × 16 in');
 await submit(3000,3000);await expect('10 × 10 in');
 await submit(1800,1200);await expect('4 × 6 in');
 await submit(2400,3000);await expect('8 × 10 in');
 await submit(4032,3024);await expect('5 × 7 in');
 await page.locator('details:has(#opening-width) > summary').first().click();
 await page.fill('#opening-width','12');await page.fill('#opening-height','9');
 await page.selectOption('#opening-unit','in');
 await page.locator('#custom-frame').evaluate(f=>f.requestSubmit());
 await expect('Custom opening: 12 × 9 in');
 await page.click('#opening-clear');await expect('5 × 7 in');
 await submit(100,100);assert.match(await result.innerText(),/No listed frame/);
 assert.equal(await button.count(),0);
 assert.deepEqual(errors,[]);console.log('Frame selection, PPI changes, orientation, fit, custom size and undersized input passed.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
