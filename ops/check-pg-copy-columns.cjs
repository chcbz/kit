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
  await p.goto(host+'/tools/postgres-copy-csv-header-match-review/');
  await p.context().setOffline(true);
  await p.selectOption('#f-delimiter','comma');
  for(const [header,columns,match] of [
   ['sku,Name','sku,Name',false],
   ['sku,Name','sku,"Name"',true],
   ['sku,name','sku,Name',true],
   ['sku,"Color, code"','sku,"Color, code"',true]
  ]){
   await p.fill('#f-data',header);await p.fill('#f-expected',columns);
   await p.click('#copy-column-convert');
   assert.equal(JSON.parse(await p.inputValue('#f-expected')).length,2);
   await p.click('#tool-run');
   assert.match(await p.inputValue('#tool-output'),match?/Header names and order match/:/Column 2: expected name is absent/);
  }
  await p.fill('#f-expected','id,ID');await p.click('#copy-column-convert');
  assert.equal(await p.inputValue('#f-expected'),'id,ID');
  assert.match(await p.textContent('#copy-column-status'),/same name/);
  await p.click('#tool-example');await p.click('#tool-run');
  assert.match(await p.inputValue('#tool-output'),/observed at column 3/);
  assert.equal(await p.textContent('#copy-column-status'),'');
  assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  console.log('320px offline: four PGlite cases, duplicate rejection and legacy sample passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
