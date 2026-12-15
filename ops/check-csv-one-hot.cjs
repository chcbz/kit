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
  await p.goto(host+path+'#one-hot-csv');
  await p.context().setOffline(true);
  await p.evaluate(()=>{window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
  for(const width of [320,360]){
   await p.setViewportSize({width,height:740});
   for(const control of [false,true]){
    await p.click('[data-kit-demo="'+(control?'oneHotSafe':'oneHot')+'"]');
    const output=await p.inputValue('#tool-output');
    assert.match(output,control?/Columns: 4; findings: 0/:/Column 3: exact duplicate of column 1/);
    const dl=p.waitForEvent('download');
    await p.click('#tool-review-csv');
    const csv=fs.readFileSync(await (await dl).path(),'utf8');
    assert.equal(csv,'column,first_column,issue\r\n'+(control?'':'3,1,duplicate_exact_header\r\n3,,observed_label_changed\r\n'));
    assert(await p.evaluate(()=>window.runs===0&&document.documentElement.scrollWidth<=innerWidth));
   }
  }
  console.log('One-hot export/readback, distinct prefixes, positions-only downloads, 320/360px offline and sample exclusion passed');
 }finally{await browser.close()}
})();
