'use strict';
const assert=require('node:assert/strict'),{chromium}=require(process.argv[2]||'playwright');
const site=process.env.KIT_TEST_ORIGIN||'https://kit.chcbz.net';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
 const p=await browser.newPage({viewport:{width:360,height:740},extraHTTPHeaders:{DNT:'1'},serviceWorkers:'block'});
 p.setDefaultTimeout(5000);
 await p.route('**/*',r=>new URL(r.request().url()).origin===site&&!/analytics|\/api\//.test(r.request().url())?r.continue():r.abort());
 const root='/collections/commerce/',path=root+'variant-media-and-catalog-prices.html#three-catalog-files';
 await p.goto(site+path);await p.locator('#three-catalog-files').waitFor();
 const file=await p.evaluate(async root=>{const res=await fetch(root+'catalog-three-store.csv');return res.text()},root);
 assert(file.startsWith('source,sku,Image Src,title,alt'));
 await p.locator('a[href="/tools/csv-composite-key-integer-collision/"]').filter({hasText:'CSV key checker'}).click();
 await p.locator('#cast-exclusions').waitFor();
 await p.context().setOffline(true);
 await p.setInputFiles('#integer-key-file',{name:'store.csv',mimeType:'text/csv',buffer:Buffer.from(file)});
 await p.waitForFunction(()=>document.querySelector('#f-data').value.includes('Café mug'));
 await p.fill('#f-scope','Image Src');await p.fill('#f-identifier','sku');
 await p.selectOption('#f-delimiter','comma');await p.click('#tool-run');
 const output=()=>p.inputValue('#tool-output');
 console.log(await output());assert.match(await output(),/New cast-collision groups: 1. Cast exclusions: 0/);
 await p.fill('#f-scope','account');await p.fill('#f-identifier','item_id');
 for(const val of ['7.0','07']){
  await p.fill('#f-data',(await p.locator('#cast-exclusions pre').textContent()).replace('7.0',val));
  await p.click('#tool-run');console.log(await output());
  assert((await output()).includes(val==='07'?'New cast-collision groups: 1. Cast exclusions: 0':'New cast-collision groups: 0. Cast exclusions: 1'));
 }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
