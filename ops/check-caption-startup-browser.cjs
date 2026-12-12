'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]||'playwright');
const origin=process.env.KIT_CAPTION_STARTUP_ORIGIN||'https://kit.chcbz.net';
const guide=origin+'/caption-preflight/webvtt-for-html-video.html#caption-handoff';
const target=origin+'/caption-preflight/?via=kit-webvtt-guide#caption-input-heading';
const file={name:'synthetic-handoff.srt',mimeType:'text/plain',
 buffer:Buffer.from('1\n00:00:01,000 --> 00:00:03,000\nA local handoff check.\n')};

(async()=>{
 const browser=await chromium.launch({executablePath:process.argv[3]});
 try{
  const context=await browser.newContext({viewport:{width:320,height:640},serviceWorkers:'block',acceptDownloads:true});
  const page=await context.newPage(),writes=[];
  page.setDefaultTimeout(9000);
  await page.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
  let release,intercepted;
  const paused=new Promise(r=>{release=r;}),hit=new Promise(r=>{intercepted=r;});
  await page.route('**/*',async route=>{
   const req=route.request(), url=new URL(req.url());
   if(req.method()!=='GET'||url.origin!==origin||url.pathname.startsWith('/api/')){
    if(req.method()!=='GET')writes.push(req.method());
    return route.abort();
   }
   if(url.pathname==='/caption-preflight/ui.js'){
    intercepted();
    await paused;
   }
   return route.continue();
  });
  try{
   await page.goto(guide);
   const link=page.getByRole('link',{name:/check the original SRT locally/});
   await link.focus();
   const navigation=page.waitForURL(target,{waitUntil:'commit'});
   await page.keyboard.press('Enter');
   await navigation;
   await hit;
   const picker=page.locator('#file');
   await picker.waitFor({state:'attached'});
   assert.equal(await picker.evaluate(e=>e.onchange),null);
   if(process.env.KIT_CAPTION_STARTUP_BASELINE==='1'){
    assert.equal(await picker.isEnabled(),true);
    await picker.setInputFiles(file);
    release();
    await page.waitForLoadState('load');
    assert.equal(await picker.evaluate(e=>e.files.length),1);
    assert.equal(await page.locator('#results').isHidden(),true);
    console.log('Baseline reproduced: enabled picker loses its first file selection before UI script loads.');
    return;
   }
   for(const id of ['file','demo','clear-input','run','load-limits','save-limits','reset-limits'])
    assert.equal(await page.locator('#'+id).isDisabled(),true,id);
   assert.match(await page.locator('#caption-startup-status').innerText(),/controls become available/i);
   release();
   await page.waitForLoadState('load');
   assert.equal(await picker.isEnabled(),true);
   await context.setOffline(true);
   await picker.setInputFiles(file);
   await page.locator('#summary').filter({hasText:/^1 cues checked/}).waitFor();
   assert.match(await page.locator('#summary').innerText(),/0 findings/);
   const [download]=await Promise.all([page.waitForEvent('download'),page.locator('#download').click()]);
   assert.equal(download.suggestedFilename(),'caption-preflight-qa.csv');
   await context.setOffline(false);
   let checkerBlocked=false;
   await page.route(u=>u.pathname==='/caption-preflight/checker.js',r=>{checkerBlocked=true;return r.abort();},{times:1});
   await page.reload();
   assert.equal(checkerBlocked,true);
   assert.equal(await picker.isDisabled(),true);
   assert.match(await page.locator('#caption-startup-status').innerText(),/could not load/i);
   assert.deepEqual(writes,[]);
   const plain=await browser.newPage({javaScriptEnabled:false,viewport:{width:320,height:640}});
   await plain.goto(target);
   assert.equal(await plain.locator('#file').isDisabled(),true);
   assert.match(await plain.locator('#caption-startup-status').innerText(),/needs JavaScript/i);
   assert.equal(await plain.getByRole('link',{name:'Read the worked timing example'}).isVisible(),true);
   await plain.close();
   console.log('Slow caption startup, first offline SRT, report download, missing checker and no-JS fallback verified.');
  }finally{release();}
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
