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
  const path='/tools/csv-import-header-collision-review/';
  await p.goto(host+'/collections/commerce/r-read-csv-duplicate-column-names.html');
  await p.getByRole('link',{name:/Compare all four example headers/}).click();
  await p.waitForURL(host+path+'#r-name-repair');
  await p.context().setOffline(true);
  await p.evaluate(()=>{window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
  const samples=[
   ['rAmount',3,2,'3,,observed_label_changed'],
   ['rLiteral',3,2,'3,2,observed_duplicate_exact_header'],
   ['rBase',2,1,'2,,observed_label_changed'],
   ['rReadr',2,1,'1,,observed_label_changed','2,,observed_label_changed']
  ];
  for(const width of [320,360]){
   await p.setViewportSize({width,height:740});
   for(const [key,pos,first,...observed] of samples){
    await p.click('[data-kit-demo="'+key+'"]');
    await p.click('#tool-run');
    const dl=p.waitForEvent('download');
    await p.click('#tool-review-csv');
    const csv=fs.readFileSync(await (await dl).path(),'utf8');
    assert.equal(csv,['column,first_column,issue',pos+','+first+',duplicate_exact_header',...observed,''].join('\r\n'));
    assert(await p.evaluate(()=>window.runs===0&&document.documentElement.scrollWidth<=innerWidth));
   }
  }
  await p.click('[data-kit-demo="rAmount"]');
  if(!await p.isVisible("#f-observed"))await p.click("#importer-readback summary");
  await p.locator('#f-observed').fill('"sku","Amount","Amount.2","Amount.1"');
  await p.click('#tool-run');
  assert.equal(await p.evaluate(()=>window.runs),0);
  await p.locator('#f-observed').fill('sku,Amount,Other,Amount.1');
  await p.click('#tool-run');
  assert.equal(await p.evaluate(()=>window.runs),1);
  console.log('R guide handoff, four CSV comparisons, sample exclusion and edited control passed offline.');
 }finally{await browser.close()}
})();
