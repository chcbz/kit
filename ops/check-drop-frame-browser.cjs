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
  await p.goto(host+'/tools/shot-handle-pull/');
  const path='/tools/drop-frame-slate/';
  await p.click('a[href="'+path+'"]');
  await p.waitForURL(host+path);
  await p.context().setOffline(true);
  const label=p.locator('#df-label'),frame=p.locator('#f-frame'),run=p.locator('#tool-run');
  for(const [tc,n] of [['00:00:00;00',0],['00:01:00;02',1800],['00:10:00;00',17982],['01:00:00;00',107892],['23:59:59;29',2589407]]){
   await label.fill(tc);assert.equal(await frame.inputValue(),String(n));await run.click();
   assert.equal(await p.inputValue('#tool-output'),tc);
  }
  await label.fill('00:01:00;01');
  assert(await run.isDisabled());assert(await p.isHidden('#tool-result'));
  assert.match(await p.innerText('#df-status'),/00:01:00;02/);
  await frame.fill('108000');assert.equal(await label.inputValue(),'');await run.click();
  assert.equal(await p.inputValue('#tool-output'),'01:00:03;18');
  await label.fill('00:01:00:01');assert(await run.isDisabled());
  await p.click('#tool-example');assert(await run.isEnabled());assert.equal(await label.inputValue(),'');
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log('320px offline, label, direct and sample transitions passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
