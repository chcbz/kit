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
  await p.goto(host+'/collections/commerce/stripe-invoice-line-pagination.html#earlier-final');
  await p.getByRole('link',{name:'Open the checker',exact:true}).click();
  await p.locator('#earlier-final').waitFor();
  await p.context().setOffline(true);
  await p.evaluate(()=>{window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
  for(const [key,rows] of [['earlierFinal',['earlier_final,,']],['earlierMore',['no_overlap_last,,']],['repeatedLines',['overlap,2,1','overlap,1,2']]]){
   await p.click('[data-kit-demo="'+key+'"]');
   const download=p.waitForEvent('download');
   await p.click('#tool-review-csv');
   const f=await download;
   assert.match(f.suggestedFilename(),/-example-findings.csv$/);
   assert.deepEqual(fs.readFileSync(await f.path(),'utf8').trim().split(/\r?\n/),['transition,earlier_position,following_position',...rows]);
   assert(await p.evaluate(()=>window.runs===0&&document.documentElement.scrollWidth<=innerWidth));
  }
  console.log('Three offline transitions, 320px, exact redacted CSV positions, no real runs.');
 }finally{await browser.close()}
})();
