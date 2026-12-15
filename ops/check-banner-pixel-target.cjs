'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require(process.argv[2]||'playwright');
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await b.newPage({viewport:{width:320,height:700},serviceWorkers:'block',extraHTTPHeaders:{DNT:'1'}});
  const host='https://kit.chcbz.net';
  p.setDefaultTimeout(4000);
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==host||/analytics|\/api\//.test(u.pathname))return r.abort();
   if(process.argv[4]&&u.pathname==='/print-size-check/')return r.fulfill({body:fs.readFileSync(process.argv[4]),contentType:'text/html; charset=UTF-8'});
   return r.continue();
  });
  await p.goto(host+'/print-size-check/#pixel-target');
  await p.context().setOffline(true);
  await p.selectOption('#paper-size','304,110,cm');
  assert.match(await p.textContent('#paper-preview'),/35,906 × 12,993/);
  for(const n of [0,1]){
   await p.fill('#target-observed-width',String(35905+n));
   await p.fill('#target-observed-height',String(12992+n));
   await p.click('#target-pixels-form button[type=submit]');
   assert.match(await p.textContent('#target-observed-result'),n?/meets both/:/short by 1 px in width and 1 px in height/);
   if(!n)assert.equal((await p.textContent('#target-density-result')).match(/just below 300 PPI/g).length,2);
  }
  await p.locator('summary').filter({hasText:'304 × 110'}).click();
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log('320px offline banner: both axes just under vs both minimums met');
 }finally{await b.close()}
})();
