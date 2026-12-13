'use strict';
const {chromium}=require(process.argv[2]);
const fs=require('node:fs'),assert=require('node:assert/strict');
const origin=process.env.KIT_REDIRECT_ORIGIN||'https://kit.chcbz.net',base=origin+'/redirect-desk/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  for(const width of [320,1200]){
   const p=await browser.newPage({acceptDownloads:true,viewport:{width,height:680},serviceWorkers:'block'});
   p.setDefaultTimeout(4000);
   await p.addInitScript(()=>{Object.defineProperty(navigator,'doNotTrack',{value:'1'});window.runs=0;document.addEventListener('kit:real-tool-run',()=>window.runs++,true)});
   await p.route(url=>url.href!==base+'shopify-redirect-template.csv',r=>{
    const req=r.request(),u=new URL(req.url());
    if(req.method()!=='GET'||u.origin!==origin||u.pathname.startsWith('/api/')||u.pathname.includes('analytics'))return r.abort();
    return r.continue();
   });
   await p.goto(base+'check.html');
   await p.click('a[href="./#redirect-template"]');
   const section=p.locator('#redirect-template');
   await section.locator('summary').press('Enter');
   assert.ok(await section.locator('details p').isVisible());
   assert.ok(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
   const [download]=await Promise.all([p.waitForEvent('download'),section.locator('[download]').click()]);
   const header=fs.readFileSync(await download.path(),'utf8');
   assert.equal(header,'Redirect from,Redirect to\n');
   assert.equal(await section.locator('code').textContent(),header+'/old-rug,/products/rug');
   for(const [example,total,findings] of [['one-row-import',1,0],['map-findings',9,6],['map-reviewed',6,0]]){
    await p.click('a[href="check.html?example='+example+'#result"]');
    await p.waitForSelector('#result:visible');
    const summary=await p.innerText('#summary');
    const [,rows,errors,reviews]=summary.match(/(\d+) records? · \d+ flagged · (\d+) error findings · (\d+) review findings/);
    assert.equal(+rows,total);assert.equal(+errors + +reviews,findings);
    assert.equal(await p.evaluate(()=>window.runs),0);
    await p.goto(base);
   }
   console.log(width,'blank template, keyboard help and 1/9/6 record examples passed');
   await p.close();
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
