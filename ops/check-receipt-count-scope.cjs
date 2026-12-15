'use strict';
const {chromium}=require(process.argv[2]||'playwright'),assert=require('node:assert/strict'),fs=require('node:fs');
const site='https://kit.chcbz.net',stage=process.argv[4];
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const context=await browser.newContext({viewport:{width:320,height:680},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  context.setDefaultTimeout(4500);
  await context.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==site||/analytics|\/api\//.test(u.pathname))return r.abort();
   const file=stage+u.pathname+(u.pathname.endsWith('/')?'index.html':'');
   return stage&&fs.existsSync(file)?r.fulfill({path:file}):r.continue();
  });
  await context.addInitScript(()=>{
   window.realRuns=0;document.addEventListener('kit:real-tool-run',()=>window.realRuns++,true);
  });
  const page=await context.newPage();
  await page.goto(site+'/tools/receipt-pilot-csv-capacity-check/');
  await page.click('[data-kit-demo="countScopePair"]');
  assert.equal((await page.inputValue('#tool-output')).match(/2 data records; within/g).length,2);
  assert(await page.isHidden('#receipt-capacity-carry'));
  const opened=page.waitForEvent('popup');
  await page.click('#count-vs-scope a[href$="#example"]');
  const scope=await opened;
  await scope.waitForLoadState();if(await scope.isHidden("#tool-result"))await scope.click("#tool-run");
  await scope.locator('#tool-result').waitFor();
  assert.match(await scope.inputValue('#tool-output'),/Scope findings: 2/);
  assert(await scope.isHidden('#receipt-scope-offer'));
  for(const key of ['bank','index'])assert.equal(await page.inputValue('#f-'+key),await scope.inputValue('#f-'+key));
  await context.setOffline(true);
  await scope.click('[data-kit-demo="regionalScope"]');
  for(const p of [scope,page]){
   assert(await p.evaluate(()=>window.realRuns===0&&document.documentElement.scrollWidth<=innerWidth));
   for(const key of ["bank","index"])await p.locator("#f-"+key).evaluate(e=>{e.closest("details").open=true;});
   await p.fill('#f-bank','payment_date,currency\n2026-12-11,USD');
   assert.equal(await p.inputValue('#f-index'),'');
   await p.fill('#f-index','document_date,currency\n2026-10-23,USD');
   await p.fill('#f-bank','payment_date,currency\n2026-12-19,USD');
   assert.match(await p.inputValue('#f-index'),/2026-10-23/);
  }
  page.once('dialog',d=>d.dismiss());
  await page.click('[data-kit-demo="countScopePair"]');
  assert.match(await page.inputValue('#f-bank'),/2026-12-19/);
  console.log('Count and scope match; example exclusions, mobile layout and draft protection OK.');
 }finally{await browser.close()}
})();
