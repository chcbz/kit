'use strict';
const {chromium}=require(process.argv[2]||'playwright');
const assert=require('node:assert/strict');
const url='https://kit.chcbz.net/caption-preflight/';
(async()=>{
 const b=await chromium.launch({executablePath:process.argv[3]});
 try{
  for(const width of [320,375,768,1280]){
   const p=await b.newPage({viewport:{width,height:568},serviceWorkers:'block'});
   p.setDefaultTimeout(5000);
   await p.addInitScript(()=>{Object.defineProperty(navigator,'doNotTrack',{value:'1'});window.realChecks=0;document.addEventListener('kit:real-tool-run',()=>window.realChecks++,true)});
   await p.route('**/*',r=>r.request().method()==='GET' && /^https:\/\/kit\.chcbz\.net\/(caption-preflight|portal-assets)\//.test(r.request().url())?r.continue():r.abort());
   if(process.argv[4])await p.route(url,r=>r.fulfill({path:process.argv[4],contentType:'text/html'}));
   await p.goto(url);await p.locator('#demo:enabled').waitFor();
   const bottoms=await p.evaluate(()=>['label[for=file]','#demo','#srt-paste summary'].map(s=>Math.ceil(document.querySelector(s).getBoundingClientRect().bottom)));
   console.log(width,bottoms);
   assert.ok(Math.max(...bottoms)<=568);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
   await p.context().setOffline(true);
   assert.equal(await p.locator('#quick-results').isVisible(),false);
   await p.locator('#demo').press('Enter');
   await p.locator('#quick-results').press('Enter');
   assert.equal(p.url(),url+'#results');
   assert.match(await p.innerText('#summary'),/3 cues checked/);
   await p.locator('a[href="#caption-limits-heading"]').press('Enter');
   await p.fill('#speed','12');
   await p.locator('#limits-results').press('Enter');
   assert.match(await p.innerText('#summary'),/12 CPS/);
   assert.equal(await p.evaluate(()=>window.realChecks),0);
   await p.click('#clear-input');
   assert.equal(await p.locator('#limits-results').isVisible(),false);
   await p.click('#srt-paste summary');
   await p.fill('#paste','1\n00:00:00,000 --> 00:00:02,000\nFictional subtitle');
   await p.click('#run');
   assert.match(await p.innerText('#summary'),/1 cues checked.*12 CPS/);
   assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),width);
   if(width===320){
    await p.context().setOffline(false);
    await p.goto(url+'worked-example.html#resolve-srt-blink');
    await p.click('a[href*="example=srt-blink-gap"]');
    await p.waitForURL(url+'?example=srt-blink-gap#results');
    await p.context().setOffline(true);
    assert.match(await p.innerText('#rows'),/40 ms after block 1/);
    assert.match(await p.innerText('#active-rule-note'),/41 ms gap/);
    await p.fill('#gap','40');
    assert.match(await p.innerText('#summary'),/0 findings/);
    assert.match(await p.innerText('#active-rule-note'),/40 ms gap/);
    await p.click('#reset-limits');
    assert.match(await p.innerText('#active-rule-note'),/^Defaults:/);
    assert.equal(await p.evaluate(()=>window.realChecks),0);
   }
   await p.close();
  }
 }finally{await b.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
