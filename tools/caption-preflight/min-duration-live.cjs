'use strict';
const assert=require('node:assert/strict');
const {readFile}=require('node:fs/promises');
const {chromium}=require(process.argv[2]);
const origin='https://kit.chcbz.net';

(async()=>{
  const browser=await chromium.launch({executablePath:process.argv[3]});
  try {
    const context=await browser.newContext({viewport:{width:360,height:780},acceptDownloads:true});
    const page=await context.newPage();
    const outbound=[];
    await page.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{get:()=>'1'}));
    await page.route('**/*',route=>{
      const req=route.request(), url=new URL(req.url());
      if(url.origin===origin && req.method()==='GET' && !url.pathname.startsWith('/api/'))return route.continue();
      outbound.push(req.url());return route.abort();
    });
    assert.equal((await page.goto(origin+'/invitations/')).status(),200);
    await page.getByRole('link',{name:'Try a short cue that passes reading speed but fails minimum duration'}).click();
    await page.getByRole('link',{name:'Try the fictional 700 ms minimum'}).click();
    await page.waitForURL('**/?example=short-cue#results');
    await context.setOffline(true);
    const threshold=page.getByLabel('Minimum cue duration (ms)',{exact:true});
    assert.equal(await threshold.inputValue(),'700');
    assert.match(await page.locator('#summary').textContent(),/2 cues checked · 1 findings/);
    assert.match(await page.locator('#rows').textContent(),/Cue duration too short600 ms on screen; minimum 700 ms/);
    const [file]=await Promise.all([page.waitForEvent('download'),page.locator('#download').click()]);
    const csv=await readFile(await file.path(),'utf8');
    assert.match(csv,/"min_cue_duration_ms"\r\n.*,"700"\r\n$/);
    assert.doesNotMatch(csv,/Beacon Gate|Bay 4/);
    await threshold.fill('600');
    assert.match(await page.locator('#summary').textContent(),/0 findings/);
    await threshold.fill('');
    assert.equal(await page.locator('#results').isHidden(),true);
    assert.match(await page.locator('#error').textContent(),/minimum cue duration/);
    await page.locator('#reset-limits').click();
    assert.equal(await threshold.inputValue(),'0');
    assert.match(await page.locator('#summary').textContent(),/0 findings/);
    assert.deepEqual(outbound,[]);
    console.log('Production at 360px: invitation to worked check, offline 700/600 ms, CSV, invalid input and reset; no outbound requests.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
