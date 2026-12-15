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
  await p.goto(host+'/tools/stripe-volume-graduated-tier-comparison/');
  await p.context().setOffline(true);
  await p.click('#tool-example');
  await p.click('#tool-run');
  assert.match(await p.inputValue('#tool-output'),/15 → 16: volume 7500 → 6600 \(drop 900\)/);
  await p.fill('#f-quantity','10');
  await p.fill('#f-tiers','10,200,0\ninf,100,0');
  assert(await p.isHidden('#tool-review-csv'));
  await p.click('#tool-run');
  assert.match(await p.inputValue('#tool-output'),/10 → 11: volume 2000 → 1100 \(drop 900\); graduated 2000 → 2100/);
  const [dl]=await Promise.all([p.waitForEvent('download'),p.click('#tool-review-csv')]);
  assert.deepEqual(fs.readFileSync(await dl.path(),'utf8').split('\r\n').slice(1),['10,11,2000,1100,-900,2000,2100,100,yes','']);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await p.fill('#f-tiers','10,200,0');
  await p.click('#tool-run');
  assert(await p.isHidden('#tool-review-csv'));
  console.log('Offline mobile tier crossings, stale results, CSV and incomplete table passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
