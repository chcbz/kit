'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
const origin='https://kit.chcbz.net',home=origin+'/caption-preflight/';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const page=await browser.newPage({viewport:{width:320,height:680},extraHTTPHeaders:{DNT:'1'}});
  await page.addInitScript(()=>{
   Object.defineProperty(navigator,'doNotTrack',{value:'1'});
   window.realChecks=0;
   document.addEventListener('kit:real-tool-run',()=>window.realChecks++,true);
  });
  await page.route('**/*',r=>{
   const req=r.request(),u=new URL(req.url());
   if(u.origin===origin && req.method()==='GET' && !u.pathname.startsWith('/api/'))return r.continue();
   return r.abort();
  });
  page.setDefaultTimeout(6000);
  await page.goto(home);
  const help=page.locator('#webvtt-help'),error=page.locator('#error');
  await page.locator('#file:enabled').setInputFiles({name:'private.srt',mimeType:'text/plain',buffer:Buffer.from('\uFEFFWEBVTT - exported\r\n\r\n00:00.000 --> 00:02.000\r\nprivate caption')});
  await help.waitFor();
  assert.match(await error.innerText(),/export as SubRip/);
  assert.doesNotMatch(await error.innerText(),/private/);
  assert.equal(await page.locator('#results').isVisible(),false);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),320);
  await page.locator('#clear-input').click();
  assert.equal(await help.isVisible(),false);
  await page.locator('summary').filter({hasText:'Or paste SRT text'}).click();
  await page.fill('#paste','WEBVTT\n\n00:00.000 --> 00:02.000\nHi');
  await page.click('#run');
  await help.waitFor();
  assert.equal(await page.evaluate(()=>window.realChecks),0);
  await page.fill('#paste','1\n00:00:00,000 --> 00:00:02,000\nWEBVTT');
  await page.click('#run');
  await page.locator('#results').waitFor();
  assert.equal(await help.isVisible(),false);
  await page.fill('#paste','WEBVTT');
  await page.click('#run');
  assert.equal(await page.locator('#results').isVisible(),false);
  await help.locator('a').click();
  assert.equal(page.url(),home+'webvtt-for-html-video.html#served-format-not-url');
  await page.click('#served-format-run');
  await page.locator('#served-format-results').filter({hasText:'WEBVTT'}).waitFor();
  console.log(await page.locator('#served-format-results').innerText());
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
