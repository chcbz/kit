'use strict';
const assert=require('node:assert/strict');
const origin='https://kit.chcbz.net', entry='/tools/csv-import-header-collision-review/';
(async()=>{
 const browser=await require(process.argv[2]).chromium.launch({executablePath:process.argv[3]});
 try{
  const p=await browser.newPage({viewport:{width:320,height:660},serviceWorkers:'block'});
  p.setDefaultTimeout(4500);
  const errors=[];
  p.on('pageerror',e=>errors.push(e.message));
  await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  await p.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==origin||r.request().method()!=='GET'||u.pathname.startsWith('/api/'))return r.abort();
   if(process.argv[4]&&u.pathname.endsWith('csv-header-review-navigation-v3.js'))return r.fulfill({path:process.argv[4],contentType:'text/javascript'});
   return r.continue();
  });
  await p.goto(origin+entry+'#f-data');
  await p.context().setOffline(true);
  await p.evaluate(()=>{window.runs=0;document.querySelector('main').addEventListener('kit:real-tool-run',()=>window.runs++)});
  const data=p.locator('#f-data'),button=p.locator('#csv-check-cells'),mode=p.locator('#f-delimiter');
  const sample='sku\tquantity\tsku';
  await button.waitFor({state:'attached'});
  for(const value of ['"sku\tquantity"','name,name','sep=;\nname\tname','sku\nA\tB']){
   await data.fill(value);assert(await button.isHidden());
  }
  await data.fill(sample);
  assert(await button.isVisible());
  assert.equal(await mode.inputValue(),'comma');
  assert.equal(await p.evaluate(()=>window.runs),0);
  await button.press('Enter');
  assert.equal(await mode.inputValue(),'tab');
  assert.equal(await data.inputValue(),sample);
  assert(await button.isHidden());
  assert.match(await p.inputValue('#tool-output'),/Columns: 3; findings: 1/);
  assert.equal(await p.evaluate(()=>window.runs),1);
  await mode.selectOption('comma');
  assert(await p.isHidden('#tool-result'));
  await p.locator('#importer-readback summary').click();
  await p.fill('#f-observed','sku,quantity,sku2');
  assert(await button.isHidden());
  await p.fill('#f-observed','');
  assert(await button.isVisible());
  await p.locator('#import-header-file').setInputFiles({name:'sample.csv',mimeType:'text/csv',buffer:Buffer.from('file\theader\nsecret\trow')});
  await p.waitForFunction(()=>document.querySelector('#tool-status').textContent.includes('loaded locally'));
  assert(await button.isHidden());
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.equal(await data.inputValue(),'file\theader');
  assert.equal(await p.evaluate(()=>window.runs),1);
  assert.deepEqual(errors,[]);
  console.log('320px offline: explicit TSV check, source preserved, one run, no file or comparison override.');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
