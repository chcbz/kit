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
  const path='/tools/sqlite-bind-parameter-batch-plan/';
  await p.goto(host+'/tools/sqlite-csv-destination-column-review/');
  await p.click('a[href="'+path+'#sqlite-variable-limit"]');
  await p.waitForURL(host+path+'#sqlite-variable-limit');
  const source=fs.readFileSync(require('node:path').join(__dirname,'../tools/bulk/sqlite-bind-example.py'),'utf8');
  const download=!stage&&await p.request.get(host+path+'sqlite-bind-example.txt');
  if(!stage)assert.equal(await download.text(),source);
  await p.context().setOffline(true);
  await p.click('#sqlite-variable-limit summary');
  assert.equal(await p.textContent('#sqlite-variable-limit pre code'),source);
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  for(const [values,pattern] of [
   [[10,1,3,7],/Maximum rows per batch: 3\.\nBatches: 3\.\nLast batch rows: 1\.\nLast batch parameter slots: 4\./],
   [[10,1,3,6],/Last batch parameter slots: 10/],[[3,1,3,7],/Not even one row/],
   [[999,3,7,5000],/Maximum rows per batch: 142/]
  ]){
   for(const [i,k] of ['limit','fixed','row','rows'].entries())await p.fill('#f-'+k,String(values[i]));
   await p.click('#tool-run');
   assert.match(await p.inputValue('#tool-output'),pattern);
  }
  console.log('320px offline: Python source, three batches, exact fill, no room and default example passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
