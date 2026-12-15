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
  for(const width of [320,360]){
   await p.setViewportSize({width,height:720});
   for(const cadence of [false,true]){
    await p.context().setOffline(false);
    await p.goto(host+'/tools/mp4-stts-decode-'+(cadence?'cadence-review/#same-average':'duration-tieout/#same-totals'));
    await p.context().setOffline(true);
    await p.evaluate(()=>{window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
    for(const mixed of [true,false]){
     await p.click('[data-kit-demo="'+(mixed?'mixed':'uniform')+'"]');
     const output=await p.inputValue('#tool-output');
     if(cadence)assert(output.includes('Distinct sample deltas: '+(mixed?2:1)+'. Average: 30 samples/s.'));
     else{
      assert.equal(output,'Table sample count: 4 (difference 0).\nTable decode duration: 4000 ticks (difference 0).');
      const dl=p.waitForEvent('download');
      await p.click('#tool-review-csv');
      const data=fs.readFileSync(await (await dl).path(),'utf8');
      assert.deepEqual(data.trim().split('\r\n').slice(1),mixed?['1,1,2,500,0,1000','2,3,4,1500,1000,4000']:['1,1,4,1000,0,4000']);
     }
     assert(await p.evaluate(()=>window.runs===0&&document.documentElement.scrollWidth<=innerWidth));
    }
   }
  }
  console.log('MP4 tie-out, full run ranges, decode cadence, example exclusion, offline 320/360px passed.');
 }finally{await browser.close()}
})();
