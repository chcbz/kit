'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require(process.argv[2]||'playwright');
const origin='https://kit.chcbz.net';
(async()=>{
  const browser=await chromium.launch({executablePath:process.argv[3],timeout:10000});
  try{
    const page=await browser.newPage({viewport:{width:360,height:780}}),blocked=[];
    await page.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
    await page.route('**/*',r=>{
      const req=r.request(),u=new URL(req.url());
      if(u.origin===origin&&req.method()==='GET'&&!u.pathname.startsWith('/api/'))return r.continue();
      blocked.push(u.pathname);return r.abort();
    });
    await page.goto(origin+'/invitations/');
    const link=page.getByRole('link',{name:'Find a 200 ms mismatch in a two-cue example'});
    await link.click();
    await page.waitForURL('**/bilingual-cue-pairer/#worked-example');
    await page.waitForFunction(()=>document.getElementById('f-other')?.value.includes('06,200'));
    const run=page.locator('#tool-run'),result=page.locator('#tool-result'),other=page.locator('#f-other');
    await run.click();
    assert.ok(await result.isHidden());
    assert.match(await page.locator('#tool-status').innerText(),/Cue position 2 differs.*00:00:06,000.*00:00:06,200.*start 0 ms, end \+200 ms.*No SRT was created/);
    const mismatched=await other.inputValue();
    await other.fill(mismatched.replace('06,200','06,000'));
    await run.click();
    const [file]=await Promise.all([page.waitForEvent('download'),page.locator('#tool-download').click()]);
    assert.match(file.suggestedFilename(),/\.srt$/);
    assert.equal(fs.readFileSync(await file.path(),'utf8'),
      '1\n00:00:01,000 --> 00:00:03,000\nSet the marker.\nPlacez le repère.\n\n2\n00:00:04,000 --> 00:00:06,000\nReview the end.\nVérifiez la fin.\n');
    await other.fill(mismatched.replace('00:00:01,000','00:00:00,995'));
    assert.ok(await result.isHidden());
    await run.click();
    assert.match(await page.locator('#tool-status').innerText(),/Cue position 1 differs.*start -5 ms, end 0 ms.*Cue position 2 differs.*end \+200 ms.*2 positional timing differences/);
    assert.equal(await page.locator('#tool-download').isVisible(),false);
    await other.fill(mismatched.split('\n\n')[0]);
    assert.ok(await result.isHidden());
    await run.click();
    assert.match(await page.locator('#tool-status').innerText(),/Cue position 2 has no matching cue/);
    assert.ok(await result.isHidden());
    assert.deepEqual(blocked,[]);
    console.log('Live invite → example; signed timing differences, exact corrected SRT, missing-cue guard and no external requests.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1});
