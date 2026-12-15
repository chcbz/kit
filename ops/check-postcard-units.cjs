'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:710},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  const host='https://kit.chcbz.net',stage=process.argv[4];
  p.setDefaultTimeout(4500);
  await p.route('**/*',route=>{
   const u=new URL(route.request().url());
   if(u.origin!==host||/analytics|\/api\//.test(u.pathname))return route.abort();
   const f=stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   return stage&&fs.existsSync(f)?route.fulfill({path:f}):route.continue();
  });
  p.on("pageerror",console.error);
  await p.goto(host+'/print-size-check/metric-frame-guide.html#postcard-pdf-readback');
  await p.click('a[href="/tools/usps-postcard-dimension-screen/"]');
  await p.waitForLoadState('load');
  await p.context().setOffline(true);
  for(const [l,h,t,pattern] of [
   ['152.4 mm','101.6 mm','8 mil',/^Supplied/],
   ['7','5','8 mil',/^Thickness: must be 0.009/],
   ['7','5','0.2286 mm',/^Supplied/]
  ]){
   await p.fill('#f-length',l);await p.fill('#f-height',h);await p.fill('#f-thickness',t);
   await p.click('#tool-run');
   assert.match(await p.inputValue('#tool-output'),pattern);
   assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  }
  await p.fill('#f-thickness','300gsm');await p.click('#tool-run');
  assert(await p.isHidden('#tool-result'));
  assert.match(await p.innerText('#tool-status'),/decimal/);
  console.log('Print guide link, metric, mil, inches and invalid gsm on 320px offline passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
