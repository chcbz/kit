'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs/promises'),path=require('node:path');
const {chromium}=require(process.argv[2]),origin='https://kit.chcbz.net';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
 const p=await b.newPage({viewport:{width:320,height:660},serviceWorkers:'block',acceptDownloads:true});
 p.setDefaultTimeout(5000);
 await p.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
 await p.route('**/*',r=>{
  const u=new URL(r.request().url());
  if(u.origin!==origin||r.request().method()!=='GET'||u.pathname.startsWith('/api/'))return r.abort();
  if(process.env.KIT_TEST_PORTAL_OUT&&u.pathname.endsWith('/'))return r.fulfill({path:path.join(process.env.KIT_TEST_PORTAL_OUT,u.pathname,'index.html')});
  return r.continue();
 });
 await p.goto(origin+'/tools/catalog-product-page-capture-check/');
 await p.context().setOffline(true);
 await p.getByText('Add one saved WooCommerce product page',{exact:true}).click();
 const page=p.locator('#catalog-rest-request-page'),src=p.locator('#f-src');
 const open=()=>p.locator('#catalog-rest-page-file').setInputFiles({name:'sample.json',mimeType:'application/json',buffer:Buffer.from('[{"id":7}]')});
 const before=await src.inputValue();
 await page.focus();await p.keyboard.insertText('10000');await open();
 await p.getByText(/Enter the request page number/).waitFor();
 assert.equal(await page.inputValue(),'10000');
 assert.equal(await src.inputValue(),before);
 await page.fill('2000');await open();
 await p.getByText(/Added 1 product ID for page 2000/).waitFor();
 assert.equal(await src.inputValue(),'page,product_id\n2000,7');
 assert.equal(await page.inputValue(),'');
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await p.context().setOffline(false);
 await p.goto(origin+'/tools/bin-replenishment-moves/#example');
 await p.context().setOffline(true);
 await p.locator('#tool-run').click();
 const bin=p.locator('#bin-move-review-pick-bin'),download=p.locator('#bin-move-review-download');
 const label='A'.repeat(120);
 const downloads=[];p.on('download',d=>downloads.push(d));
 await bin.focus();await p.keyboard.insertText(label+'B');await download.click();
 assert.equal(await bin.inputValue(),label+'B');
 assert.match(await p.innerText('#tool-status'),/up to 120 characters/);
 assert.equal(downloads.length,0);
 await bin.fill(label);
 const [file]=await Promise.all([p.waitForEvent('download'),download.click()]);
 const csv=await fs.readFile(await file.path(),'utf8');
 assert(csv.includes(label));assert.equal(downloads.length,1);
 assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 console.log('PASS 320px, offline: page 10000 rejected, 2000 appended; 121-character bin rejected and 120 exported.');
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
