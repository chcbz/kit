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
  const path='/tools/pdf-page-size-outliers/';
  await p.goto(host+path);
  await p.context().setOffline(true);
  await p.evaluate(()=>{window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
  async function check(rows){
   const dl=p.waitForEvent('download');
   await p.click('#tool-review-csv');
   const data=fs.readFileSync(await (await dl).path(),'utf8');
   assert.equal(data,'page,width_delta_mm,height_delta_mm,outside_tolerance\r\n'+rows);
   assert(await p.evaluate(()=>window.runs===0&&document.documentElement.scrollWidth<=innerWidth));
  }
  for(const width of [320,360]){
   await p.setViewportSize({width,height:720});
   await p.click('[data-kit-demo="trimStrict"]');
   await check('1,0.05,0.05,both\r\n');
   await p.click('[data-kit-demo="trimEdge"]');
   await check('');
  }
  await p.setInputFiles('#trim-file',(stage||'public')+path+'fictional-trim.tsv');
  await p.waitForFunction(()=>document.querySelector('#f-pages').value.includes('420'),null,{timeout:3000});
  await p.click('#tool-run');
  await check('3,210,0,width\r\n');
  await p.setInputFiles('#trim-file',{name:'bad.tsv',mimeType:'text/plain',buffer:Buffer.from('bad')});
  await p.waitForFunction(()=>document.querySelector('#tool-status').textContent.includes('replace or edit'),null,{timeout:3000});
  assert(await p.isHidden('#tool-result'));
  console.log('Offline 320/360px tolerance controls, local template, exact deltas, broken replacement and example exclusion passed.');
 }finally{await browser.close()}
})();
