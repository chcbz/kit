'use strict';
const assert=require('node:assert/strict');
const {chromium}=require(process.argv[2]);
const origin='https://kit.chcbz.net';
(async()=>{
  const browser=await chromium.launch({executablePath:process.argv[3]});
  try{
    const context=await browser.newContext({viewport:{width:360,height:640}});
    await context.addInitScript(()=>{
      Object.defineProperty(navigator,'doNotTrack',{value:'1'});
      window.runs=0;
      document.addEventListener('DOMContentLoaded',()=>document.querySelector('main')
        ?.addEventListener('kit:real-tool-run',()=>window.runs++));
    });
    await context.route('**/*',r=>r.request().url().startsWith(origin+'/')&&r.request().method()==='GET'?r.continue():r.abort());
    const page=await context.newPage();
    assert.equal((await page.goto(origin+'/print-size-check/')).status(),200);
    await page.getByRole('link',{name:'A4 PDF to a 36 × 48 in poster',exact:true}).click();
    await page.waitForURL('**/metric-frame-guide.html#a4-to-36x48-poster');
    const section=page.locator('#a4-to-36x48-poster');
    assert.match(await section.innerText(),/137\.8[\s\S]*146\.2[\s\S]*5,400 × 7,200/);
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),360);
    const [sample]=await Promise.all([context.waitForEvent('page'),section.getByRole('link',{name:/Run the 36/}).click()]);
    await sample.waitForLoadState();
    assert.equal(await sample.locator('#minimum').inputValue(),'150');
    assert.match(await sample.locator('#crop-size option:checked').textContent(),/36 × 48 in/);
    assert.match(await sample.locator('#selected-frame-resolution').textContent(),/137 PPI \(below 150 PPI target\).*146 PPI \(below 150 PPI target\)/);
    assert.match(await sample.locator('#crop-note').textContent(),/2\.86% off the top and bottom, each/);
    await context.setOffline(true);
    await sample.locator('#crop-mode').selectOption('fit');
    assert.match(await sample.locator('#crop-note').textContent(),/1\.03 in on each side/);
    assert.match(await sample.locator('#frame-reply').inputValue(),/^SAMPLE ONLY/);
    assert.equal(await sample.evaluate(()=>window.runs),0);
    assert.equal(await sample.evaluate(()=>document.documentElement.scrollWidth),360);
    console.log('360px guide → sample → offline borders; sample not counted.');
  }finally{await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
