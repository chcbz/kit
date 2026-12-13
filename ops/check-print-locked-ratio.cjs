'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const site='https://kit.chcbz.net',base='/print-size-check/';
(async()=>{
 const browser=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
  const page=await browser.newPage({viewport:{width:360,height:720},extraHTTPHeaders:{DNT:'1'},serviceWorkers:'block'});
  page.setDefaultTimeout(5500);
  await page.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==site||!u.pathname.startsWith(base)||r.request().method()!=='GET')return r.abort();
   return process.argv[4]?r.fulfill({path:path.join(process.argv[4],u.pathname+(u.pathname===base?'index.html':''))}):r.continue();
  });
  await page.goto(site+base+'metric-frame-guide.html');
  assert.ok(await page.locator('.hero .cta').isVisible());
  await page.locator('.hero a[href="#locked-ratio"]').click();
  await page.locator('#locked-ratio a').click();
  await page.waitForURL(site+base+'#pixel-target');
  await page.context().setOffline(true);
  const calc=async(w,h,unit)=>{
   await page.fill('#target-width',String(w));await page.fill('#target-height',String(h));
   await page.selectOption('#target-unit',unit);
   await page.locator('#target-pixels-form').evaluate(el=>el.requestSubmit());
   return page.innerText('#target-rounding');
  };
  assert.match(await calc(30,40,'cm'),/3:4.*3,546 × 4,728 px/);
  assert.match(await page.innerText('#target-result'),/3,544 × 4,725/);
  const [download]=await Promise.all([page.waitForEvent('download'),page.click('#target-download')]);
  assert.match(await fs.readFile(await download.path(),'utf8'),/3:4.*3,546 × 4,728/);
  assert.match(await calc(40,30,'cm'),/4:3.*4,728 × 3,546/);
  assert.doesNotMatch(await calc(12,16,'in'),/exact match/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
  console.log('360 px guide navigation, offline ratio and text export passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
