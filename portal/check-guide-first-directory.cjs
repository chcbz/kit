'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {chromium}=require(process.argv[2]||'playwright');
const origin='https://kit.chcbz.net';
const anchor='/caption-preflight/webvtt-for-html-video.html#served-format-not-url';
(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  for(const [route,query] of [
   ['/collections/media/','type=srt returns WebVTT'],
   ['/zh/collections/media/','网址标 SRT 却返回 WebVTT'],
  ]){
   const page=await browser.newPage({viewport:{width:360,height:640}}),lookups=[];
   await page.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
   await page.route('**/*',r=>{
    const request=r.request(),url=new URL(request.url());
    if(request.method()!=='GET'||url.origin!==origin||url.pathname.startsWith('/api/'))return r.abort();
    if(url.pathname.startsWith('/portal-assets/directory-outside-'))lookups.push(url.pathname+url.search);
    if(process.argv.includes('--local-script')&&url.pathname==='/portal-assets/filter.js')
     return r.fulfill({body:fs.readFileSync(path.join(__dirname,'filter.js')),contentType:'application/javascript'});
    return r.continue();
   });
   assert.equal((await page.goto(origin+route)).status(),200);
   const index=await page.locator('#tools').getAttribute('data-directory-index');
   const search=page.getByRole('searchbox'),expand=page.locator('#check-other-categories');
   assert.deepEqual(lookups,[]);
   await search.fill(query);
   assert.equal(await page.locator('.grid [data-tool]:visible').count(),0,'guide-only result');
   assert.equal(await page.locator('#related-worked-guides a').getAttribute('href'),anchor);
   // Wait past the 300ms automatic fallback delay to distinguish suppression
   // from a request that simply has not started yet.
   await page.evaluate(()=>new Promise(resolve=>setTimeout(resolve,450)));
   if(process.argv.includes('--expect-previous')){
    assert.deepEqual(lookups,[index]);
    assert.equal(await expand.isHidden(),true);
    await page.close();
    continue;
   }
   assert.equal(await expand.isVisible(),true);
   assert.deepEqual(lookups,[]);
   const indexResponse=page.waitForResponse(response=>response.url()===origin+index);
   await expand.press('Enter');
   assert.equal((await indexResponse).status(),200);
   assert.deepEqual(lookups,[index]);
   assert.equal(await page.locator('#related-worked-guides a').getAttribute('href'),anchor);
   await search.fill('');
   await search.fill(query);
   assert.equal(await expand.isVisible(),true);
   assert.deepEqual(lookups,[index]);
   await page.goto(origin+route);
   const outside='/tools/billing-time-entry-rounding-scope/';
   await search.fill(outside);
   const match=page.locator('#other-directory-results a');
   await match.waitFor();
   assert.equal(await match.getAttribute('href'),outside);
   assert.deepEqual(lookups,[index,index],'URL outside this category still gets automatic lookup');
   await page.close();
  }
  console.log(process.argv.includes('--expect-previous')
   ?'Prior release fetched the index automatically for two guide-only cases.'
   :'Two bilingual guide-only cases use no automatic download; keyboard expansion fetches one fixed index.');
 }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
