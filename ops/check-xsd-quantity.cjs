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
  await p.goto(host+'/tools/xsd-decimal-digit-facet-review/');
  await p.context().setOffline(true);
  await p.evaluate(()=>{window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
  await p.click('#quantity-digits summary');
  for(const width of [320,360]){
   await p.setViewportSize({width,height:720});
   for(const [key,row] of [['integerTooLong','4,0,3,0,ok,exceeded,fits'],['integerFits','3,0,3,0,ok,fits,fits'],['fractionFails','3,1,3,0,ok,fits,exceeded']]){
    await p.click('[data-kit-demo="'+key+'"]');
    const dl=p.waitForEvent('download');
    await p.click('#tool-review-csv');
    const data=fs.readFileSync(await (await dl).path(),'utf8');
    assert.equal(data.split('\r\n')[1],row);
    assert(await p.evaluate(()=>window.runs===0&&document.documentElement.scrollWidth<=innerWidth));
   }
  }
  await p.fill('#f-value','1e3');
  await p.click('#tool-run');
  assert(await p.isHidden('#tool-result'));
  console.log('All three decimal controls, offline 320/360px, redacted CSV, sample exclusion, invalid value cleared.');
 }finally{await browser.close()}
})();
