'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require(process.argv[2]||'playwright');
const qa=require('../../public/caption-preflight/checker.js');
const origin='https://kit.chcbz.net';
(async()=>{
  const browser=await chromium.launch({executablePath:process.argv[3],timeout:10000});
  try {
    const page=await browser.newPage({viewport:{width:360,height:780}}),blocked=[];
    await page.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
    await page.route('**/*',r=>{
      const req=r.request(),u=new URL(req.url());
      if(u.origin===origin&&req.method()==='GET'&&!u.pathname.startsWith('/api/'))return r.continue();
      blocked.push(u.pathname);return r.abort();
    });
    await page.goto(origin+'/caption-preflight/srt-upload-troubleshooting.html');
    await page.getByRole('link',{name:'Try the seven-cue example'}).click();
    await page.getByText(/7 cues. Check the preview/,{selector:'#status'}).waitFor();
    const mode=page.locator('#source-encoding'),btn=page.locator('#download'),reviewed=page.locator('#reviewed');
    assert.equal(await mode.inputValue(),'windows-1252');
    assert.match(await page.locator('#preview-text').innerText(),/Café — €5/);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
    assert.equal(await btn.isDisabled(),true);
    await reviewed.check();
    await mode.selectOption('unicode');
    assert.match(await page.locator('#status').innerText(),/Cannot decode as UTF-8/);
    assert.equal(await btn.isHidden(),true);
    await mode.selectOption('windows-1252');
    assert.equal(await btn.isDisabled(),true);
    await reviewed.check();
    const [d]=await Promise.all([page.waitForEvent('download'),btn.click()]);
    assert.equal(d.suggestedFilename(),'sample-captions-utf8.srt');
    assert.deepEqual(fs.readFileSync(await d.path()),Buffer.from(qa.lateAccentSample));
    await page.locator('#source').setInputFiles({name:'renamed.srt',mimeType:'application/x-subrip',buffer:Buffer.from(qa.lateAccentSample)});
    await page.getByText(/Fictional example file.*7 cues/,{selector:'#status'}).waitFor();
    assert.equal(await btn.innerText(),'Download sample SRT');
    assert.equal(await page.locator('#legacy-preview').isHidden(),true);
    assert.deepEqual(blocked,[]);
    console.log('Live mobile guide and late-accent preview; mode reset; exact UTF-8 download and renamed-sample exclusion; no API/cross-site requests.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
