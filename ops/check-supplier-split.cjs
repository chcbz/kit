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
  await p.goto(host+'/collections/commerce/inventory-handoff.html#case-sharing');
  await p.click('a[href$="/#split-requests"]');
  await p.locator('#split-requests').waitFor();
  await p.context().setOffline(true);
  await p.evaluate(()=>{window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
  for(const width of [320,360]){
   await p.setViewportSize({width,height:720});
   await p.click('[data-kit-demo="splitRequests"]');
   assert.match(await p.inputValue('#tool-output'),/2 cases separately vs 1 case together; extra units: 12 vs 0/);
   const dl=p.waitForEvent('download');
   await p.click('#supplier-case-download');
   const data=fs.readFileSync(await (await dl).path(),'utf8');
   assert.deepEqual(data.trim().split('\r\n').slice(1),['"1","PEN","5","12","1","12","7",""','"2","PEN","7","12","1","12","5",""']);
   await p.click('[data-kit-demo="combinedRequest"]');
   assert.equal(await p.inputValue('#tool-output'),'PEN: 1 case; 0 extra units');
   assert(await p.evaluate(()=>window.runs===0&&document.documentElement.scrollWidth<=innerWidth));
  }
  await p.fill('#f-csv','sku,needed,case_pack\nPEN,5,12\nPEN,7,6');
  await p.click('#tool-run');
  assert.doesNotMatch(await p.inputValue('#tool-output'),/together/);
  assert(await p.isVisible('#supplier-mixed-warning'));
  console.log('Guide, offline split vs combined, separate CSV, 320/360px, example exclusion and mixed pack warning passed.');
 }finally{await browser.close()}
})();
