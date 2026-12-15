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
  const path='/tools/dxf-reference-line-length-review/';
  await p.goto(host+path+'#dxf-length-tolerance');
  await p.context().setOffline(true);
  await p.evaluate(()=>{window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
  async function check(pass){
   assert.match(await p.inputValue('#tool-output'),pass?/Within entered tolerance/:/Outside entered tolerance/);
   const dl=p.waitForEvent('download');
   await p.click('#tool-review-csv');
   const data=fs.readFileSync(await (await dl).path(),'utf8');
   assert.equal(data,'check,result\r\nreference_line_length,'+(pass?'within':'outside')+'_tolerance\r\n');
   assert(await p.evaluate(()=>window.runs===0&&document.documentElement.scrollWidth<=innerWidth));
  }
  for(const width of [320,360]){
   await p.setViewportSize({width,height:720});
   await p.click('[data-kit-demo="atLimit"]');
   await check(true);
   await p.click('[data-kit-demo="overLimit"]');
   await check(false);
  }
  await p.setInputFiles('#dxf-line-local',(stage||'public')+path+'fictional-reference-line.dxf');
  await p.waitForFunction(()=>document.querySelector('#dxf-line-status').textContent.includes('Local structure loaded'),null,{timeout:3000});
  await p.selectOption('#f-unit','mm');
  await p.fill('#f-approved','13.05');
  await p.fill('#f-tolerance','0.05');
  await p.click('#tool-run');
  await check(true);
  console.log('Offline both limits, tighter control, CSV, no real events for samples, 320/360px passed.');
 }finally{await browser.close()}
})();
