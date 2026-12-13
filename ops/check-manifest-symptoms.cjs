'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]);
const site='https://kit.chcbz.net',guide='/collections/commerce/pwa-open-with-handoff.html',examples='/invitations/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const ctx=await browser.newContext({viewport:{width:320,height:700},serviceWorkers:'block'});
  await ctx.route('**/*',r=>{
   const u=new URL(r.request().url());
   if(u.origin!==site||u.pathname.startsWith('/api/'))return r.abort();
   if(process.argv[4]&&[guide,examples].includes(u.pathname))
    return r.fulfill({path:process.argv[4]+u.pathname+(u.pathname===examples?'index.html':''),contentType:'text/html; charset=utf-8'});
   return r.continue();
  });
  const p=await ctx.newPage();
  p.setDefaultTimeout(5500);
  for(const [path,id,expected] of [
   [guide,'start-url-resolution',/app\.example\/web\/install \(document fallback\)/],
   [guide,'effective-scope-preview',/app\.example\/shop\/ \(start directory fallback\)/],
   [guide,'shortcut-target-coverage',/Shortcut 1: in scope.\nShortcut 2: outside scope/],
   [examples,'display-mode-fallback',/Chosen: minimal-ui/],
   [examples,'orientation-token-review',/Valid requested orientation: portrait-secondary/],
   [examples,'icon-purpose-token-review',/Top-level icons: 4\nExplicit recognized purposes: 1\nDefault any: 2\nRejected by purpose step: 1/]
  ]){
   await p.goto(site+path);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320,path);
   const href='/tools/web-manifest-'+id+'/#'+(id.startsWith('icon-')?'worked-example':'example');
   await p.locator('a[href="'+href+'"]').click();
   await p.waitForURL(site+href);
   await p.waitForFunction(()=>document.querySelector('#f-data')?.value);
   await ctx.setOffline(true);
   await p.click('#tool-run');
   assert.match(await p.inputValue('#tool-output'),expected);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),320,id);
   await ctx.setOffline(false);
   console.log('PASS',id);
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
