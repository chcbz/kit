'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require(process.argv[2]||'playwright');
const site='https://kit.chcbz.net',route='/tools/adr-three-beep/';
(async()=>{
  const browser=await chromium.launch({executablePath:process.argv[3]});
  try{
    const context=await browser.newContext({viewport:{width:360,height:780},acceptDownloads:true});
    await context.addInitScript(()=>Object.defineProperty(navigator,'doNotTrack',{value:'1'}));
    const page=await context.newPage(),blocked=[];
    await context.route('**/*',r=>{
      const q=r.request(),u=new URL(q.url());
      if(q.method()!=='GET'||u.origin!==site||u.pathname.startsWith('/api/')){
        blocked.push(u.origin+u.pathname);return r.abort();
      }
      const stage=process.env.KIT_PORTAL_OUT;
      return stage?r.fulfill({path:path.join(stage,u.pathname+(u.pathname.endsWith('/')?'index.html':''))}):r.continue();
    });
    await page.goto(site+'/collections/media/adr-point-label-handoff.html');
    await page.locator('a[href="'+route+'#worked-example"]').click();
    const run=page.locator('#tool-run'),save=page.locator('#adr-label-download'),start=page.locator('#f-start');
    await start.evaluate(el=>{if(el.value!=='00:01:00,250')throw Error('Expected fictional start');});
    await context.setOffline(true);
    const download=async (name,bytes)=>{
      const [d]=await Promise.all([page.waitForEvent('download'),save.click()]);
      assert.equal(d.suggestedFilename(),name);
      assert.deepEqual(fs.readFileSync(await d.path()),Buffer.from(bytes));
    };
    await run.click();
    await download('adr-point-labels-example.txt','57.250\t57.250\tBeep 1\n58.250\t58.250\tBeep 2\n59.250\t59.250\tBeep 3\n60.250\t60.250\tLine in\n');
    await start.fill('00:00:02,999');
    assert.ok(await save.isHidden());
    await run.click();
    assert.ok(await save.isHidden());
    await start.fill('00:00:03,000');
    await run.click();
    await download('adr-point-labels.txt','0.000\t0.000\tBeep 1\n1.000\t1.000\tBeep 2\n2.000\t2.000\tBeep 3\n3.000\t3.000\tLine in\n');
    await page.click('#adr-origin summary');
    const zero=page.locator('#adr-zero'),line=page.locator('#adr-line'),notice=page.locator('#adr-notice');
    await zero.fill('01:00:00.000');
    await line.fill('01:01:00,250');
    await line.press('Enter');
    assert.equal(await start.inputValue(),'00:01:00.250');
    await run.click();
    await download('adr-point-labels-example.txt','57.250\t57.250\tBeep 1\n58.250\t58.250\tBeep 2\n59.250\t59.250\tBeep 3\n60.250\t60.250\tLine in\n');
    for(const [value,re] of [['01:00:02.999',/preroll/],['00:59:59.000',/precedes/],['01:00:05:01',/milliseconds/]]){
      await line.fill(value);
      await page.click('#adr-apply');
      assert.match(await notice.textContent(),re);
      assert.equal(await start.inputValue(),'');
      assert.ok(await save.isHidden());
    }
    await zero.fill('00:59:59.875');
    await line.fill('01:00:03.000');
    await page.click('#adr-apply');
    assert.equal(await start.inputValue(),'00:00:03.125');
    await run.click();
    await download('adr-point-labels.txt','0.125\t0.125\tBeep 1\n1.125\t1.125\tBeep 2\n2.125\t2.125\tBeep 3\n3.125\t3.125\tLine in\n');
    await start.fill('00:00:15.000');
    await zero.fill('01:00:00.000');
    assert.equal(await start.inputValue(),'00:00:15.000');
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
    assert.deepEqual(blocked,[]);
    console.log('360px offline ADR sample and zero-boundary point-label downloads are byte-exact; stale and invalid exports hidden.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
